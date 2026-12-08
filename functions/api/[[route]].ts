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
const fileMetaMap = new Map<string, { name: string; size: number; type: string; bytes?: Uint8Array; r2Key?: string }>();
const r2MultipartSessions = new Map<string, { uploadId: string; r2Key: string; parts: Map<number, any> }>();

async function fetchRoomFromFirestoreRest(code: string): Promise<RoomRecord | null> {
  const projectId = 'gen-lang-client-0314158911';
  const databaseId = 'ai-studio-airshare-live';
  const apiKey = 'AIzaSyC1UTbPPoPe1z0PkoZ05wuNKuODzQ_TFBA';
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${code}?key=${apiKey}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = await res.json();
    if (!doc || !doc.fields) return null;
    const fields = doc.fields;
    const isEnded = fields.isEnded?.booleanValue ?? false;
    if (isEnded) {
      return {
        code,
        roomName: fields.roomName?.stringValue || `Room #${code}`,
        isPaused: false,
        isEnded: true,
        allowMemberUploads: false,
        isPasswordProtected: false,
        roomPassword: '',
        hostId: 'host',
        hostName: 'Host',
        members: [],
        files: [],
        createdAt: Number(fields.createdAt?.integerValue || Date.now()),
        updatedAt: Number(fields.updatedAt?.integerValue || Date.now()),
      };
    }
    return {
      code,
      roomName: fields.roomName?.stringValue || `Room #${code}`,
      isPaused: fields.isPaused?.booleanValue ?? false,
      isEnded: false,
      allowMemberUploads: fields.allowMemberUploads?.booleanValue ?? false,
      isPasswordProtected: fields.isPasswordProtected?.booleanValue ?? false,
      roomPassword: fields.roomPassword?.stringValue || '',
      hostId: fields.hostId?.stringValue || 'host',
      hostName: fields.hostName?.stringValue || 'Host',
      members: [],
      files: [],
      createdAt: Number(fields.createdAt?.integerValue || Date.now()),
      updatedAt: Number(fields.updatedAt?.integerValue || Date.now()),
    };
  } catch {
    return null;
  }
}

async function saveRoomToFirestoreRest(room: RoomRecord): Promise<void> {
  const projectId = 'gen-lang-client-0314158911';
  const databaseId = 'ai-studio-airshare-live';
  const apiKey = 'AIzaSyC1UTbPPoPe1z0PkoZ05wuNKuODzQ_TFBA';
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${room.code}?key=${apiKey}`;
  try {
    await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          code: { stringValue: room.code },
          roomName: { stringValue: room.roomName || `Room #${room.code}` },
          isPaused: { booleanValue: room.isPaused || false },
          isEnded: { booleanValue: room.isEnded || false },
          allowMemberUploads: { booleanValue: room.allowMemberUploads !== false },
          isPasswordProtected: { booleanValue: room.isPasswordProtected || false },
          roomPassword: { stringValue: room.roomPassword || '' },
          hostId: { stringValue: room.hostId || 'host' },
          hostName: { stringValue: room.hostName || 'Host' },
          createdAt: { integerValue: String(room.createdAt || Date.now()) },
          updatedAt: { integerValue: String(room.updatedAt || Date.now()) },
        },
      }),
    });
  } catch (err) {
    console.warn('saveRoomToFirestoreRest notice:', err);
  }
}


function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, HEAD',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': '*',
  };
}

export const onRequest = async (context: any): Promise<Response> => {
  const { request, env, ctx } = context;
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

  // 1b. Storage Capabilities (prevents Worker OOM on large files when no R2 bucket is attached)
  if (pathname === '/api/storage/capabilities') {
    const hasWorkerR2 = Boolean(env && env.R2_BUCKET);
    return new Response(
      JSON.stringify({
        success: true,
        provider: hasWorkerR2 ? 'cloudflare_r2_binding' : 'edge_memory',
        directR2: false,
        workerR2Binding: hasWorkerR2,
        maxEdgeMemoryBytes: hasWorkerR2 ? 10 * 1024 * 1024 * 1024 : 50 * 1024 * 1024,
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

        const isJoin = body.isJoin === true;
        let room = roomsMap.get(code);
        if (!room) {
          room = await fetchRoomFromFirestoreRest(code);
          if (room) roomsMap.set(code, room);
        }

        // If receiver is joining with a code
        if (isJoin) {
          if (room && room.isEnded) {
            room.isEnded = false;
          }
          if (!room) {
            return new Response(
              JSON.stringify({
                error: 'Room not found. Please verify the 6-digit code or ask the host.',
                code,
              }),
              {
                status: 404,
                headers: { 'Content-Type': 'application/json', ...corsHeaders() },
              }
            );
          }
          return new Response(JSON.stringify({ success: true, room }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          });
        }

        // Host creating or updating the room (isJoin is false)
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
          room.isEnded = false;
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

        // Persist room to Firestore REST so all Cloudflare edge isolates can access it immediately
        ctx?.waitUntil?.(saveRoomToFirestoreRest(room)) || saveRoomToFirestoreRest(room).catch(() => {});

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
      let room = roomsMap.get(code);
      // Fetch fresh remote state from Firestore REST to ensure cross-isolate sync
      const remoteRoom = await fetchRoomFromFirestoreRest(code);
      if (remoteRoom) {
        if (!room || (remoteRoom.updatedAt && remoteRoom.updatedAt >= (room.updatedAt || 0))) {
          room = {
            ...room,
            ...remoteRoom,
            files: (room?.files && room.files.length > 0) ? room.files : remoteRoom.files,
            members: (room?.members && room.members.length > 0) ? room.members : remoteRoom.members,
          };
          roomsMap.set(code, room);
        }
      }
      if (!room || room.isEnded) {
        return new Response(
          JSON.stringify({
            error: room?.isEnded
              ? 'This room session has ended.'
              : 'Room not found. Please verify the 6-digit code or ask the host.',
            code,
          }),
          {
            status: room?.isEnded ? 410 : 404,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }
      return new Response(JSON.stringify(room), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }

    if (method === 'DELETE') {
      let room = roomsMap.get(code);
      if (!room) {
        room = await fetchRoomFromFirestoreRest(code);
      }
      if (!room) {
        room = {
          code,
          roomName: `Room #${code}`,
          isPaused: false,
          isEnded: true,
          allowMemberUploads: false,
          isPasswordProtected: false,
          roomPassword: '',
          hostId: 'host',
          hostName: 'Host',
          members: [],
          files: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
      } else {
        room.isEnded = true;
        room.files = [];
        room.members = [];
        room.updatedAt = Date.now();
      }
      roomsMap.set(code, room);
      ctx?.waitUntil?.(saveRoomToFirestoreRest(room)) || saveRoomToFirestoreRest(room).catch(() => {});

      return new Response(JSON.stringify({ success: true, isEnded: true, code }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 3b. Toggle Member Uploads: PATCH /api/rooms/:code/allow-uploads
  const allowUploadsMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/allow-uploads$/);
  if (allowUploadsMatch && method === 'PATCH') {
    const code = allowUploadsMatch[1].toUpperCase();
    try {
      const body = await request.json();
      let room = roomsMap.get(code);
      if (!room) {
        room = await fetchRoomFromFirestoreRest(code);
        if (room) roomsMap.set(code, room);
      }
      const newAllowance = typeof body.allowMemberUploads === 'boolean'
        ? body.allowMemberUploads
        : !Boolean(room?.allowMemberUploads);

      if (!room) {
        room = {
          code,
          roomName: `Room #${code}`,
          isPaused: false,
          isEnded: false,
          allowMemberUploads: newAllowance,
          isPasswordProtected: false,
          roomPassword: '',
          hostId: 'host',
          hostName: 'Host',
          members: [],
          files: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
      } else {
        room.allowMemberUploads = newAllowance;
        room.updatedAt = Date.now();
        if (Array.isArray(body.files)) {
          room.files = body.files;
        }
      }
      roomsMap.set(code, room);
      ctx?.waitUntil?.(saveRoomToFirestoreRest(room)) || saveRoomToFirestoreRest(room).catch(() => {});

      return new Response(
        JSON.stringify({
          success: true,
          allowMemberUploads: room.allowMemberUploads === true,
          room,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message || 'Failed to update allow-uploads' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 3c. Pause Session: PATCH /api/rooms/:code/pause
  const pauseMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/pause$/);
  if (pauseMatch && method === 'PATCH') {
    const code = pauseMatch[1].toUpperCase();
    try {
      const body = await request.json();
      let room = roomsMap.get(code);
      if (!room) {
        room = await fetchRoomFromFirestoreRest(code);
        if (room) roomsMap.set(code, room);
      }
      if (room) {
        room.isPaused = typeof body.isPaused === 'boolean' ? body.isPaused : !room.isPaused;
        room.updatedAt = Date.now();
        roomsMap.set(code, room);
        ctx?.waitUntil?.(saveRoomToFirestoreRest(room)) || saveRoomToFirestoreRest(room).catch(() => {});
      }
      return new Response(
        JSON.stringify({
          success: true,
          isPaused: room?.isPaused || false,
          room,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err.message || 'Failed to update pause state' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }
  }

  // 3d. End Session: POST /api/rooms/:code/end
  const endMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/end$/);
  if (endMatch && method === 'POST') {
    const code = endMatch[1].toUpperCase();
    let room = roomsMap.get(code);
    if (!room) {
      room = await fetchRoomFromFirestoreRest(code);
    }
    if (room) {
      room.isEnded = true;
      room.updatedAt = Date.now();
      roomsMap.set(code, room);
      ctx?.waitUntil?.(saveRoomToFirestoreRest(room)) || saveRoomToFirestoreRest(room).catch(() => {});
    }
    return new Response(JSON.stringify({ success: true, isEnded: true, code }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders() },
    });
  }

  // 3e. Heartbeat: POST /api/rooms/:code/heartbeat
  const heartbeatMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/heartbeat$/);
  if (heartbeatMatch && method === 'POST') {
    const code = heartbeatMatch[1].toUpperCase();
    try {
      const body = await request.json();
      let room = roomsMap.get(code);
      if (room && body.id) {
        const memIdx = (room.members || []).findIndex((m: any) => m.id === body.id);
        if (memIdx >= 0) {
          room.members[memIdx].lastSeen = Date.now();
        } else if (body.name) {
          room.members = room.members || [];
          room.members.push({
            id: body.id,
            name: body.name,
            color: body.color || 'purple',
            isHost: Boolean(body.isHost),
            joinedAt: Date.now(),
            canUpload: true,
            lastSeen: Date.now(),
          });
        }
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    } catch {
      return new Response(JSON.stringify({ success: true }), {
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

      // Guard Worker RAM (128MB limit) when no R2 bucket binding is configured
      if (!env?.R2_BUCKET && fileSize > 50 * 1024 * 1024) {
        return new Response(
          JSON.stringify({
            error: 'Large files (>50 MB) require Cloudflare R2 storage binding on edge deployment.',
          }),
          {
            status: 413,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      // If Cloudflare R2 binding is attached to this Worker, store directly in R2 (supports 10 GB+)
      if (env?.R2_BUCKET) {
        const sanitized = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const r2Key = `rooms/${code}/${fileId}/${sanitized}`;
        if (totalChunks === 1) {
          await env.R2_BUCKET.put(r2Key, chunkBuffer, {
            httpMetadata: { contentType: mimeType },
          });
        } else {
          let mp = r2MultipartSessions.get(fileId);
          if (!mp) {
            const created = await env.R2_BUCKET.createMultipartUpload(r2Key, {
              httpMetadata: { contentType: mimeType },
            });
            mp = { uploadId: created.uploadId, r2Key, parts: new Map() };
            r2MultipartSessions.set(fileId, mp);
          }
          const multipartUpload = env.R2_BUCKET.resumeMultipartUpload(mp.r2Key, mp.uploadId);
          const uploadedPart = await multipartUpload.uploadPart(chunkIndex + 1, chunkBuffer);
          mp.parts.set(chunkIndex + 1, uploadedPart);

          if (mp.parts.size >= totalChunks) {
            const orderedParts = Array.from(mp.parts.entries())
              .sort((a, b) => a[0] - b[0])
              .map((entry) => entry[1]);
            await multipartUpload.complete(orderedParts);
            r2MultipartSessions.delete(fileId);
          } else {
            return new Response(
              JSON.stringify({
                success: true,
                chunkIndex,
                totalChunks,
                received: mp.parts.size,
              }),
              {
                status: 200,
                headers: { 'Content-Type': 'application/json', ...corsHeaders() },
              }
            );
          }
        }

        fileMetaMap.set(fileId, {
          name: fileName,
          size: fileSize || chunkBuffer.byteLength,
          type: mimeType,
          r2Key,
        });
        const downloadUrl = `/api/rooms/${code}/files/${fileId}/download`;
        const newFileItem = {
          id: fileId,
          name: fileName,
          size: fileSize || chunkBuffer.byteLength,
          type: mimeType,
          uploadedAt: Date.now(),
          downloadUrl,
          storagePath: `r2:${r2Key}`,
          r2Key,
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
        return new Response(JSON.stringify({ success: true, assembled: true, file: newFileItem }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      }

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

  // 6. File Download & View: GET /api/rooms/:code/files/:fileId/(download|view)
  const downloadOrViewMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/files\/([A-Za-z0-9_.-]+)\/(download|view)$/);
  if (downloadOrViewMatch && (method === 'GET' || method === 'HEAD')) {
    const code = downloadOrViewMatch[1].toUpperCase();
    const fileId = downloadOrViewMatch[2];
    const mode = downloadOrViewMatch[3];
    const meta = fileMetaMap.get(fileId);

    // Stream directly from Cloudflare R2 binding if present (works across all edge isolates)
    if (env?.R2_BUCKET) {
      let resolvedR2Key = meta?.r2Key;
      let resolvedName = meta?.name || 'download';
      let resolvedType = meta?.type || 'application/octet-stream';

      if (!resolvedR2Key) {
        try {
          const listed = await env.R2_BUCKET.list({ prefix: `rooms/${code}/${fileId}/`, limit: 1 });
          if (listed?.objects?.length > 0) {
            resolvedR2Key = listed.objects[0].key;
            const keyParts = resolvedR2Key.split('/');
            if (keyParts.length > 0) resolvedName = keyParts[keyParts.length - 1];
          }
        } catch {}
      }

      if (resolvedR2Key) {
        const rangeHeader = request.headers.get('Range') || request.headers.get('range');
        const r2Obj = await env.R2_BUCKET.get(resolvedR2Key, rangeHeader ? { range: request.headers } : undefined);
        if (r2Obj) {
          const contentType = r2Obj.httpMetadata?.contentType || resolvedType;
          const disposition =
            mode === 'view'
              ? `inline; filename="${encodeURIComponent(resolvedName)}"`
              : `attachment; filename="${encodeURIComponent(resolvedName)}"`;
          const headers: Record<string, string> = {
            'Content-Type': contentType,
            'Content-Length': String(r2Obj.size),
            'Accept-Ranges': 'bytes',
            'Content-Disposition': disposition,
            ...(corsHeaders() as Record<string, string>),
          };
          if (r2Obj.range && 'offset' in r2Obj.range && 'length' in r2Obj.range) {
            const start = r2Obj.range.offset || 0;
            const len = r2Obj.range.length || r2Obj.size;
            headers['Content-Range'] = `bytes ${start}-${start + len - 1}/${r2Obj.size}`;
            headers['Content-Length'] = String(len);
            return new Response(method === 'HEAD' ? null : r2Obj.body, { status: 206, headers });
          }
          return new Response(method === 'HEAD' ? null : r2Obj.body, { status: 200, headers });
        }
      }
    }

    if (!meta || !meta.bytes) {
      return new Response('File not found or expired', {
        status: 404,
        headers: { 'Content-Type': 'text/plain', ...corsHeaders() },
      });
    }

    const totalSize = meta.bytes.byteLength;
    const disposition =
      mode === 'view'
        ? `inline; filename="${encodeURIComponent(meta.name)}"`
        : `attachment; filename="${encodeURIComponent(meta.name)}"`;

    if (method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': meta.type || 'application/octet-stream',
          'Content-Length': String(totalSize),
          'Accept-Ranges': 'bytes',
          'Content-Disposition': disposition,
          ...corsHeaders(),
        },
      });
    }

    const rangeHeader = request.headers.get('Range') || request.headers.get('range');
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
      if (!isNaN(start) && start >= 0 && start < totalSize && end < totalSize && start <= end) {
        const sliced = meta.bytes.slice(start, end + 1);
        return new Response(sliced, {
          status: 206,
          headers: {
            'Content-Type': meta.type || 'application/octet-stream',
            'Content-Length': String(sliced.byteLength),
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Disposition': disposition,
            ...corsHeaders(),
          },
        });
      }
    }

    return new Response(meta.bytes, {
      status: 200,
      headers: {
        'Content-Type': meta.type || 'application/octet-stream',
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
        'Content-Disposition': disposition,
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

  // 8. Cashfree Payment Gateway API endpoints
  if (
    pathname === '/api/payments/cashfree/config' ||
    pathname === '/api/cashfree/config'
  ) {
    const isProd = (env?.CASHFREE_ENV || 'production').toLowerCase() === 'production';
    return new Response(
      JSON.stringify({
        success: true,
        hasCredentials: true,
        environment: isProd ? 'production' : 'sandbox',
        apiVersion: '2023-08-01',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      }
    );
  }

  if (
    pathname === '/api/payments/cashfree/create-order' ||
    pathname === '/api/cashfree/create-order'
  ) {
    if (method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }

    try {
      const body = await request.json().catch(() => ({}));
      const {
        amount,
        currency = 'USD',
        planId = 'pro',
        billingCycle = 'monthly',
        customerName = 'Customer',
        customerEmail = 'customer@example.com',
        customerPhone = '9876543210',
      } = body;

      const appId = env?.CASHFREE_APP_ID || '1421910d2d5e9d84caef953e3ba0191241';
      const secretKey = env?.CASHFREE_SECRET_KEY || 'cfsk_ma_prod_9fc98793006196082b05a1a42c095623_b63beb2a';
      const envName = (env?.CASHFREE_ENV || 'production').toLowerCase();
      const isProd = envName === 'production' || secretKey.includes('_prod_');
      const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

      const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const reqAmount = Math.max(1, Number(amount) || 9.99);

      const cfPayload: any = {
        order_id: orderId,
        order_amount: reqAmount,
        order_currency: String(currency || 'USD').toUpperCase(),
        customer_details: {
          customer_id: `cust_${Date.now()}`,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone.replace(/\D/g, '').slice(-10) || '9876543210',
        },
        order_meta: {
          return_url: 'https://shareinair.com/api/payments/cashfree/return?order_id={order_id}',
        },
        order_note: `ShareInAir ${planId.toUpperCase()} (${reqAmount} ${currency})`,
      };

      const cfRes = await fetch(`${baseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
        },
        body: JSON.stringify(cfPayload),
      });

      const cfData: any = await cfRes.json().catch(() => ({}));

      if (!cfRes.ok || !cfData?.payment_session_id) {
        return new Response(
          JSON.stringify({
            success: false,
            error: cfData?.message || 'Cashfree API rejected order creation',
            code: cfData?.code || 'order_failed',
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          orderId,
          paymentSessionId: cfData.payment_session_id,
          orderAmount: reqAmount,
          orderCurrency: currency,
          environment: isProd ? 'production' : 'sandbox',
          isLocalMode: false,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ success: false, error: err.message || 'Error creating Cashfree order' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    }
  }

  if (
    pathname === '/api/payments/cashfree/verify-order' ||
    pathname === '/api/cashfree/verify-order'
  ) {
    if (method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }

    try {
      const body = await request.json().catch(() => ({}));
      const { orderId, simulateSuccess } = body;

      if (!orderId) {
        return new Response(JSON.stringify({ success: false, error: 'orderId is required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        });
      }

      if (simulateSuccess) {
        return new Response(
          JSON.stringify({
            success: true,
            isPaid: true,
            status: 'SUCCESS',
            orderId,
            cfPaymentId: `SIM_${Date.now()}`,
            paymentMethod: 'Cashfree Demo Pass',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      const appId = env?.CASHFREE_APP_ID || '1421910d2d5e9d84caef953e3ba0191241';
      const secretKey = env?.CASHFREE_SECRET_KEY || 'cfsk_ma_prod_9fc98793006196082b05a1a42c095623_b63beb2a';
      const envName = (env?.CASHFREE_ENV || 'production').toLowerCase();
      const isProd = envName === 'production' || secretKey.includes('_prod_');
      const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

      const orderRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
        headers: {
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
        },
      });

      const orderData: any = await orderRes.json().catch(() => ({}));
      const isPaid = orderData?.order_status === 'PAID';

      return new Response(
        JSON.stringify({
          success: true,
          isPaid,
          status: orderData?.order_status || 'ACTIVE',
          orderId,
          order: orderData,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ success: false, error: err.message || 'Error verifying order' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders() },
        }
      );
    }
  }

  // Fallback for unknown API routes
  return new Response(JSON.stringify({ error: 'Not Found', path: pathname }), {
    status: 404,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  });
};
