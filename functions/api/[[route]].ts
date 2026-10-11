// Cloudflare Pages Functions - Full API Router for ShareInAir
// Handles /api/health, /api/rooms, /api/rooms/:code/upload, chunk-upload, downloads & WebRTC signaling

interface RoomRecord {
  code: string;
  roomName: string;
  isPaused: boolean;
  isEnded: boolean;
  allowMemberUploads?: boolean;
  isPasswordProtected?: boolean;
  roomPassword?: string;
  hostId?: string;
  hostName?: string;
  members: any[];
  files: any[];
  signals?: Record<string, any>;
  createdAt: number;
  updatedAt: number;
}

// In-worker in-memory store (persists across warm requests per edge instance)
const roomsMap = new Map<string, RoomRecord>();
const fileChunksMap = new Map<string, Map<number, Uint8Array>>();
const fileMetaMap = new Map<string, { name: string; size: number; type: string; bytes?: Uint8Array }>();

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, HEAD',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': '*',
  };
}

export const onRequest = async (context: any): Promise<Response> => {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(),
    });
  }

  // If BACKEND_URL environment variable is provided, proxy directly to the dedicated backend
  if (env && env.BACKEND_URL) {
    try {
      const backendUrl = new URL(pathname + url.search, env.BACKEND_URL);
      const proxyReq = new Request(backendUrl.toString(), request);
      return await fetch(proxyReq);
    } catch (e) {
      console.warn('Backend proxy failed, falling back to edge worker:', e);
    }
  }

  // 1. Health check
  if (pathname === '/api/health') {
    return new Response(
      JSON.stringify({
        status: 'ok',
        service: 'shareinair-edge',
        timestamp: Date.now(),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders(),
        },
      }
    );
  }

  // 2. Room APIs: /api/rooms
  if (pathname === '/api/rooms' || pathname === '/api/rooms/') {
    if (method === 'POST') {
      try {
        const body = await request.json();
        const code = String(body.code || '').trim().toUpperCase();
        if (!code) {
          return new Response(JSON.stringify({ error: 'Room code required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          });
        }

        let room = roomsMap.get(code);
        if (!room) {
          room = {
            code,
            roomName: body.roomName || `Room #${code}`,
            isPaused: false,
            isEnded: false,
            allowMemberUploads: body.allowMemberUploads !== false,
            isPasswordProtected: Boolean(body.isPasswordProtected),
            roomPassword: body.roomPassword || '',
            hostId: body.hostId || 'host',
            hostName: body.hostName || 'Host',
            members: body.members || [],
            files: body.files || [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          roomsMap.set(code, room);
        } else {
          room.updatedAt = Date.now();
          if (body.files && Array.isArray(body.files)) {
            if (body.replaceFiles) {
              room.files = body.files;
            } else {
              const existingIds = new Set(room.files.map((f: any) => f.id));
              for (const f of body.files) {
                if (!existingIds.has(f.id)) {
                  room.files.push(f);
                }
              }
            }
          }
          if (body.members && Array.isArray(body.members)) {
            room.members = body.members;
          }
        }

        return new Response(JSON.stringify({ success: true, room }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: err.message || 'Invalid JSON' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      }
    }
  }

  // 3. Room Details: GET /api/rooms/:code
  const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)$/);
  if (roomMatch) {
    const code = roomMatch[1].toUpperCase();
    if (method === 'GET') {
      const room = roomsMap.get(code);
      if (!room || room.isEnded) {
        // Return blank default structure rather than 404
        return new Response(
          JSON.stringify({
            code,
            roomName: `Room #${code}`,
            isPaused: false,
            isEnded: false,
            members: [],
            files: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }
      return new Response(JSON.stringify(room), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 4. File Upload: POST /api/rooms/:code/upload
  const uploadMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/upload$/);
  if (uploadMatch && method === 'POST') {
    const code = uploadMatch[1].toUpperCase();
    try {
      const formData = await request.formData();
      const file = (formData.get('files') || formData.get('file')) as File | null;
      const fileId = (formData.get('fileId') as string) || `f_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const uploaderId = (formData.get('uploaderId') as string) || '';
      const uploaderName = (formData.get('uploaderName') as string) || '';
      const uploaderColor = (formData.get('uploaderColor') as string) || '';
      const folderName = (formData.get('folderName') as string) || '';
      const thumbnailUrl = (formData.get('thumbnailUrl') as string) || '';

      if (!file) {
        return new Response(JSON.stringify({ error: 'No file received in upload payload' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      }

      const fileBuffer = new Uint8Array(await file.arrayBuffer());
      const fileName = file.name || 'unnamed-file';
      const fileSize = file.size || fileBuffer.byteLength;
      const fileType = file.type || 'application/octet-stream';

      fileMetaMap.set(fileId, {
        name: fileName,
        size: fileSize,
        type: fileType,
        bytes: fileBuffer,
      });

      const downloadUrl = `/api/rooms/${code}/files/${fileId}/download`;

      const newFileItem = {
        id: fileId,
        name: fileName,
        size: fileSize,
        type: fileType,
        uploadedAt: Date.now(),
        downloadUrl,
        storagePath: `edge:${fileId}`,
        thumbnailUrl: thumbnailUrl || '',
        folderName: folderName || undefined,
        uploaderId,
        uploaderName,
        uploaderColor,
      };

      // Record into room
      let room = roomsMap.get(code);
      if (!room) {
        room = {
          code,
          roomName: `Room #${code}`,
          isPaused: false,
          isEnded: false,
          members: [],
          files: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        roomsMap.set(code, room);
      }
      room.files = [newFileItem, ...room.files.filter((f: any) => f.id !== fileId)];
      room.updatedAt = Date.now();

      return new Response(
        JSON.stringify({
          success: true,
          files: [newFileItem],
          room,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message || 'File upload error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 4b. Sync files list: POST /api/rooms/:code/files
  const filesSyncMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/files$/);
  if (filesSyncMatch && method === 'POST') {
    const code = filesSyncMatch[1].toUpperCase();
    try {
      const body = await request.json();
      let room = roomsMap.get(code);
      if (!room) {
        room = {
          code,
          roomName: `Room #${code}`,
          isPaused: false,
          isEnded: false,
          members: [],
          files: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        roomsMap.set(code, room);
      }
      if (body.files && Array.isArray(body.files)) {
        const existingIds = new Set(room.files.map((f: any) => f.id));
        for (const f of body.files) {
          if (!existingIds.has(f.id)) {
            room.files.unshift(f);
          } else {
            const idx = room.files.findIndex((item: any) => item.id === f.id);
            if (idx >= 0) room.files[idx] = { ...room.files[idx], ...f };
          }
        }
      }
      room.updatedAt = Date.now();
      return new Response(JSON.stringify({ success: true, room }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message || 'Error syncing files' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 4c. Chunk Upload Status: GET /api/rooms/:code/chunk-upload-status/:fileId
  const statusMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/chunk-upload-status\/([A-Za-z0-9_.-]+)$/);
  if (statusMatch && method === 'GET') {
    const fileId = statusMatch[2];
    const chunks = fileChunksMap.get(fileId);
    const receivedChunks = chunks ? Array.from(chunks.keys()) : [];
    return new Response(JSON.stringify({ receivedChunks }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders() },
    });
  }

  // 5. Chunk Upload: POST /api/rooms/:code/chunk-upload
  const chunkMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/chunk-upload$/);
  if (chunkMatch && method === 'POST') {
    const code = chunkMatch[1].toUpperCase();
    try {
      const fileId = request.headers.get('x-file-id') || `chunk_${Date.now()}`;
      const chunkIndex = parseInt(request.headers.get('x-chunk-index') || '0', 10);
      const totalChunks = parseInt(request.headers.get('x-total-chunks') || '1', 10);
      const rawFileName = request.headers.get('x-file-name');
      const fileName = rawFileName ? decodeURIComponent(rawFileName) : 'file';
      const fileSize = parseInt(request.headers.get('x-file-size') || '0', 10);
      const mimeType = request.headers.get('x-mime-type') || 'application/octet-stream';
      const uploaderId = decodeURIComponent(request.headers.get('x-uploader-id') || '');
      const uploaderName = decodeURIComponent(request.headers.get('x-uploader-name') || '');
      const uploaderColor = decodeURIComponent(request.headers.get('x-uploader-color') || '');
      const folderName = decodeURIComponent(request.headers.get('x-folder-name') || '');

      const chunkBuffer = new Uint8Array(await request.arrayBuffer());

      let chunks = fileChunksMap.get(fileId);
      if (!chunks) {
        chunks = new Map<number, Uint8Array>();
        fileChunksMap.set(fileId, chunks);
      }
      chunks.set(chunkIndex, chunkBuffer);

      // If all chunks uploaded, assemble file
      if (chunks.size >= totalChunks) {
        let totalLen = 0;
        for (let i = 0; i < totalChunks; i++) {
          const c = chunks.get(i);
          if (c) totalLen += c.byteLength;
        }

        const assembled = new Uint8Array(totalLen);
        let offset = 0;
        for (let i = 0; i < totalChunks; i++) {
          const c = chunks.get(i);
          if (c) {
            assembled.set(c, offset);
            offset += c.byteLength;
          }
        }

        fileChunksMap.delete(fileId);
        fileMetaMap.set(fileId, {
          name: fileName,
          size: fileSize || totalLen,
          type: mimeType,
          bytes: assembled,
        });

        const downloadUrl = `/api/rooms/${code}/files/${fileId}/download`;

        const newFileItem = {
          id: fileId,
          name: fileName,
          size: fileSize || totalLen,
          type: mimeType,
          uploadedAt: Date.now(),
          downloadUrl,
          storagePath: `edge:${fileId}`,
          folderName: folderName || undefined,
          uploaderId,
          uploaderName,
          uploaderColor,
        };

        let room = roomsMap.get(code);
        if (!room) {
          room = {
            code,
            roomName: `Room #${code}`,
            isPaused: false,
            isEnded: false,
            members: [],
            files: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          roomsMap.set(code, room);
        }
        room.files = [newFileItem, ...room.files.filter((f: any) => f.id !== fileId)];
        room.updatedAt = Date.now();

        return new Response(
          JSON.stringify({
            success: true,
            assembled: true,
            file: newFileItem,
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          chunkIndex,
          totalChunks,
          received: chunks.size,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message || 'Chunk upload error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 6. File Download: GET /api/rooms/:code/files/:fileId/download
  const downloadMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/files\/([A-Za-z0-9_.-]+)\/download$/);
  if (downloadMatch && (method === 'GET' || method === 'HEAD')) {
    const fileId = downloadMatch[2];
    const meta = fileMetaMap.get(fileId);

    if (!meta || !meta.bytes) {
      return new Response('File not found or expired', {
        status: 404,
        headers: { 'Content-Type': 'text/plain', ...corsHeaders() },
      });
    }

    if (method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': meta.type || 'application/octet-stream',
          'Content-Length': String(meta.bytes.byteLength),
          'Content-Disposition': `attachment; filename="${encodeURIComponent(meta.name)}"`,
          ...corsHeaders(),
        },
      });
    }

    return new Response(meta.bytes, {
      status: 200,
      headers: {
        'Content-Type': meta.type || 'application/octet-stream',
        'Content-Length': String(meta.bytes.byteLength),
        'Content-Disposition': `attachment; filename="${encodeURIComponent(meta.name)}"`,
        ...corsHeaders(),
      },
    });
  }

  // 7. WebRTC Signaling: /api/rooms/:code/signal
  const signalMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/signal$/);
  if (signalMatch) {
    const code = signalMatch[1].toUpperCase();
    let room = roomsMap.get(code);
    if (!room) {
      room = {
        code,
        roomName: `Room #${code}`,
        isPaused: false,
        isEnded: false,
        members: [],
        files: [],
        signals: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      roomsMap.set(code, room);
    }
    if (!room.signals) room.signals = {};

    if (method === 'POST') {
      try {
        const signalBody = await request.json();
        room.signals = { ...room.signals, ...signalBody };
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      } catch {
        return new Response(JSON.stringify({ error: 'Invalid signal JSON' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      }
    } else if (method === 'GET') {
      return new Response(JSON.stringify(room.signals || {}), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // Fallback for unknown API routes
  return new Response(JSON.stringify({ error: 'Not Found', path: pathname }), {
    status: 404,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  });
};
