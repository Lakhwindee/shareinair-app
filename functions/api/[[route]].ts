// Cloudflare Pages Functions / Worker — Hardened Production API Router for ShareInAir
// Zero isolate-only persistence for production data, zero hardcoded secrets,
// strict Web Crypto HMAC auth, durable R2 + Firestore metadata, and safe Cashfree payments.

interface RoomFileRecord {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: number;
  downloadUrl: string;
  storagePath: string;
  r2Key?: string;
  thumbnailUrl?: string;
  folderName?: string;
  uploaderId?: string;
  uploaderName?: string;
  uploaderColor?: string;
}

interface RoomRecord {
  code: string;
  roomName: string;
  isPaused: boolean;
  isEnded: boolean;
  allowMemberUploads: boolean;
  isPasswordProtected: boolean;
  roomPasswordHash?: string;
  hostSecretHash?: string;
  hostId?: string;
  hostName?: string;
  members: any[];
  files: RoomFileRecord[];
  signals?: Record<string, any>;
  createdAt: number;
  updatedAt: number;
}

interface MultipartSessionRecord {
  sessionId: string;
  roomCode: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  declaredSize: number;
  r2Key: string;
  uploadId: string;
  ownerId: string;
  uploaderName?: string;
  uploaderColor?: string;
  folderName?: string;
  totalChunks?: number;
  createdAt: number;
  expiresAt: number;
  status: 'active' | 'completed' | 'aborted';
}

interface CashfreeOrderRecord {
  orderId: string;
  planId: string;
  billingCycle: string;
  amount: number;
  currency: string;
  userId?: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  credited: boolean;
  cfPaymentId?: string;
  createdAt: number;
  updatedAt: number;
}

const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0314158911';
const DEFAULT_FIREBASE_DB_ID = 'ai-studio-airshare-live';

const BLOCKED_EXTENSIONS = new Set([
  'html', 'htm', 'xhtml', 'svg', 'svgz', 'js', 'mjs', 'cjs', 'jsx',
  'php', 'phtml', 'phar', 'asp', 'aspx', 'jsp', 'jspx', 'cgi', 'pl', 'py', 'rb',
  'sh', 'bash', 'zsh', 'bat', 'cmd', 'com', 'exe', 'msi', 'msp', 'dll', 'scr',
  'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'psm1', 'hta', 'jar', 'war', 'ear',
  'app', 'dmg', 'pkg', 'deb', 'rpm', 'elf', 'so', 'dylib', 'swf', 'lnk', 'reg',
]);

const INLINE_SAFE_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/aac', 'audio/flac',
  'application/pdf', 'text/plain',
]);

const CANONICAL_PLAN_PRICING: Record<string, { monthly: number; annual: number; name: string }> = {
  pro: { monthly: 937, annual: 8989, name: 'Pro Plan' },
  business: { monthly: 2812, annual: 28114, name: 'Business Plan' },
  agency: { monthly: 7499, annual: 78739, name: 'Agency Plan' },
  enterprise: { monthly: 18749, annual: 191239, name: 'Enterprise Plan' },
};

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
const ANON_QUOTA_LIMIT_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB default anonymous quota
const MULTIPART_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_SIGNAL_PAYLOAD_BYTES = 64 * 1024;
const MAX_SIGNALS_PER_ROOM = 80;

// Ephemeral in-isolate rate-limit bucket (best-effort defense-in-depth at edge)
const edgeRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkEdgeRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = edgeRateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    edgeRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    if (edgeRateBuckets.size > 5000) {
      for (const [k, v] of edgeRateBuckets.entries()) {
        if (now >= v.resetAt) edgeRateBuckets.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

// ============================================================
// Web Crypto Security Helpers (Cloudflare Workers + Node 20+)
// ============================================================

const textEncoder = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function randomHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

let volatileSigningSecret = '';
function getSigningSecret(env: any): string {
  const configured = (
    env?.SESSION_SECRET ||
    env?.APP_SIGNING_SECRET ||
    env?.ADMIN_SECRET_KEY ||
    ''
  ).trim();
  if (configured.length >= 16) return configured;
  if (!volatileSigningSecret) {
    volatileSigningSecret = randomHex(32);
  }
  return volatileSigningSecret;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return toHex(sig);
}

async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return toBase64(sig);
}

async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(message));
  return toHex(digest);
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomHex(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: textEncoder.encode(salt), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${salt}$${toHex(derived)}`;
}

async function verifyPassword(password: string, storedHash?: string): Promise<boolean> {
  if (!password || !storedHash) return false;
  if (!storedHash.startsWith('pbkdf2$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: textEncoder.encode(salt), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return timingSafeEqualStr(toHex(derived), expectedHex);
}

async function issueSignedAnonymousId(env: any): Promise<{ canonicalId: string; signedToken: string }> {
  const canonicalId = `anon_${randomHex(12)}`;
  const sig = (await hmacSha256Hex(getSigningSecret(env), `anon:${canonicalId}`)).slice(0, 32);
  return { canonicalId, signedToken: `${canonicalId}.${sig}` };
}

async function verifySignedAnonymousId(env: any, token: string | null): Promise<{ canonicalId: string } | null> {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const dot = trimmed.indexOf('.');
  if (dot <= 0) return null;
  const canonicalId = trimmed.slice(0, dot);
  const sig = trimmed.slice(dot + 1);
  if (!/^anon_[a-f0-9]{16,40}$/.test(canonicalId)) return null;
  const expected = (await hmacSha256Hex(getSigningSecret(env), `anon:${canonicalId}`)).slice(0, 32);
  if (!timingSafeEqualStr(sig, expected)) return null;
  return { canonicalId };
}

async function createHostToken(env: any, roomCode: string, hostSecretHash: string): Promise<string> {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = `host:${roomCode.toUpperCase()}:${hostSecretHash.slice(0, 16)}:${exp}`;
  const sig = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return `${exp}.${sig}`;
}

async function verifyHostToken(env: any, room: RoomRecord, token: string | null): Promise<boolean> {
  if (!token || !room.hostSecretHash) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const exp = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `host:${room.code.toUpperCase()}:${room.hostSecretHash.slice(0, 16)}:${exp}`;
  const expected = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return timingSafeEqualStr(sig, expected);
}

async function createRoomAccessToken(env: any, room: RoomRecord): Promise<string> {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const pv = (room.roomPasswordHash || 'open').slice(0, 16);
  const payload = `room:${room.code.toUpperCase()}:${pv}:${exp}`;
  const sig = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return `${exp}.${sig}`;
}

async function verifyRoomAccessToken(env: any, room: RoomRecord, token: string | null): Promise<boolean> {
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const exp = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const pv = (room.roomPasswordHash || 'open').slice(0, 16);
  const payload = `room:${room.code.toUpperCase()}:${pv}:${exp}`;
  const expected = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return timingSafeEqualStr(sig, expected);
}

async function createDownloadToken(env: any, roomCode: string, fileId: string): Promise<string> {
  const exp = Date.now() + 5 * 60 * 1000; // 5 minutes
  const payload = `dl:${roomCode.toUpperCase()}:${fileId}:${exp}`;
  const sig = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return `${exp}.${sig}`;
}

async function verifyDownloadToken(env: any, roomCode: string, fileId: string, token: string | null): Promise<boolean> {
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const exp = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `dl:${roomCode.toUpperCase()}:${fileId}:${exp}`;
  const expected = (await hmacSha256Hex(getSigningSecret(env), payload)).slice(0, 32);
  return timingSafeEqualStr(sig, expected);
}

// ============================================================
// Validation & Sanitization Helpers
// ============================================================

function isValidRoomCode(code: string): boolean {
  return typeof code === 'string' && /^[A-Z0-9_-]{3,32}$/.test(code);
}

function isValidFileId(fileId: string): boolean {
  return typeof fileId === 'string' && /^[A-Za-z0-9_.-]{3,128}$/.test(fileId) && !fileId.includes('..');
}

function isValidEtag(etag: unknown): boolean {
  if (typeof etag !== 'string') return false;
  const clean = etag.trim().replace(/^W\//i, '').replace(/^"+|"+$/g, '');
  if (!clean || /^part-\d+$/i.test(clean)) return false;
  return /^[a-fA-F0-9]{16,64}(-\d+)?$/.test(clean);
}

function sanitizeFilename(name: string): string {
  const base = String(name || 'file').replace(/\\/g, '/').split('/').pop() || 'file';
  const cleaned = base.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '_').replace(/^\.+/, '').trim();
  return (cleaned || 'file').slice(0, 180);
}

function sanitizeStorageSegment(seg: string): string {
  return String(seg || 'item').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 120);
}

function validateFileSecurity(
  rawName: string,
  declaredMime?: string,
  headerBytes?: Uint8Array
): { valid: boolean; safeName: string; serverMime: string; reason?: string } {
  const safeName = sanitizeFilename(rawName);
  const ext = safeName.includes('.') ? safeName.split('.').pop()!.toLowerCase() : '';
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, safeName, serverMime: 'application/octet-stream', reason: `File type .${ext} is blocked for security.` };
  }

  if (headerBytes && headerBytes.byteLength >= 4) {
    // Reject PE/ELF binaries
    if (headerBytes[0] === 0x4d && headerBytes[1] === 0x5a) {
      return { valid: false, safeName, serverMime: 'application/octet-stream', reason: 'Executable binary payload rejected.' };
    }
    if (headerBytes[0] === 0x7f && headerBytes[1] === 0x45 && headerBytes[2] === 0x4c && headerBytes[3] === 0x46) {
      return { valid: false, safeName, serverMime: 'application/octet-stream', reason: 'ELF executable payload rejected.' };
    }
    const sample = new TextDecoder().decode(headerBytes.subarray(0, Math.min(512, headerBytes.byteLength))).trimStart().toLowerCase();
    if (
      sample.startsWith('<!doctype html') ||
      sample.startsWith('<html') ||
      sample.startsWith('<script') ||
      sample.startsWith('<svg') ||
      sample.startsWith('<?php')
    ) {
      return { valid: false, safeName, serverMime: 'application/octet-stream', reason: 'Active script/HTML/SVG payload rejected.' };
    }
  }

  const extMimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    avif: 'image/avif',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    json: 'application/json',
    zip: 'application/zip',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    '7z': 'application/x-7z-compressed',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };

  const serverMime = extMimeMap[ext] || (declaredMime && INLINE_SAFE_MIMES.has(declaredMime.toLowerCase()) ? declaredMime.toLowerCase() : 'application/octet-stream');
  return { valid: true, safeName, serverMime };
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function isAllowedOrigin(origin: string | null, env: any): boolean {
  if (!origin) return true;
  const configured = String(env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(origin)) return true;
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    if (
      host === 'shareinair.com' ||
      host === 'www.shareinair.com' ||
      host.endsWith('.shareinair.com') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.workers.dev') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function buildSecurityHeaders(request: Request, env: any, extra: Record<string, string> = {}): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Cache-Control': 'no-store',
    ...extra,
  };
  if (origin && isAllowedOrigin(origin, env)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD';
    headers['Access-Control-Allow-Headers'] =
      'Content-Type, Authorization, X-Host-Token, X-Room-Token, X-Room-Password, X-Anonymous-User-Id, X-Uploader-Id, X-Uploader-Name, X-Uploader-Color, X-Folder-Name, X-File-Id, X-File-Name, X-File-Size, X-Mime-Type, X-Chunk-Index, X-Total-Chunks, X-Chunk-Offset';
    headers['Access-Control-Expose-Headers'] = 'ETag, Content-Length, Content-Range, Content-Disposition';
  }
  return headers;
}

function jsonResponse(request: Request, env: any, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildSecurityHeaders(request, env, { 'Content-Type': 'application/json' }),
  });
}

function sanitizeRoomForClient(room: RoomRecord): Record<string, unknown> {
  return {
    code: room.code,
    roomName: room.roomName,
    isPaused: room.isPaused,
    isEnded: room.isEnded,
    allowMemberUploads: room.allowMemberUploads,
    isPasswordProtected: Boolean(room.isPasswordProtected && room.roomPasswordHash),
    hostId: room.hostId,
    hostName: room.hostName,
    members: room.members || [],
    files: room.files || [],
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

// ============================================================
// Durable Cross-Isolate Persistence (R2 Metadata + Firestore REST)
// Zero isolate-only Maps for persistent production state!
// ============================================================

async function readDurableJson<T>(env: any, key: string): Promise<T | null> {
  // 1. Optional KV / custom durable store binding
  if (env?.EDGE_KV && typeof env.EDGE_KV.get === 'function') {
    try {
      const raw = await env.EDGE_KV.get(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {}
  }
  // 2. Durable Cloudflare R2 object store (cross-isolate consistent across all Workers)
  if (env?.R2_BUCKET && typeof env.R2_BUCKET.get === 'function') {
    try {
      const obj = await env.R2_BUCKET.get(`_meta/${key}.json`);
      if (obj) {
        const text = await obj.text();
        return JSON.parse(text) as T;
      }
    } catch {}
  }
  return null;
}

async function writeDurableJson(env: any, key: string, value: unknown): Promise<void> {
  const payload = JSON.stringify(value);
  if (env?.EDGE_KV && typeof env.EDGE_KV.put === 'function') {
    try {
      await env.EDGE_KV.put(key, payload);
    } catch {}
  }
  if (env?.R2_BUCKET && typeof env.R2_BUCKET.put === 'function') {
    try {
      await env.R2_BUCKET.put(`_meta/${key}.json`, payload, {
        httpMetadata: { contentType: 'application/json' },
      });
    } catch {}
  }
}

async function deleteDurableKey(env: any, key: string): Promise<void> {
  if (env?.EDGE_KV && typeof env.EDGE_KV.delete === 'function') {
    try {
      await env.EDGE_KV.delete(key);
    } catch {}
  }
  if (env?.R2_BUCKET && typeof env.R2_BUCKET.delete === 'function') {
    try {
      await env.R2_BUCKET.delete(`_meta/${key}.json`);
    } catch {}
  }
}

async function writeRoomFileDurable(env: any, roomCode: string, fileItem: RoomFileRecord): Promise<void> {
  const normCode = roomCode.toUpperCase();
  await writeDurableJson(env, `room_files/${normCode}/${sanitizeStorageSegment(fileItem.id)}`, fileItem);
}

async function listRoomFilesDurable(env: any, roomCode: string): Promise<RoomFileRecord[]> {
  const normCode = roomCode.toUpperCase();
  if (!env?.R2_BUCKET || typeof env.R2_BUCKET.list !== 'function') return [];
  try {
    const listed = await env.R2_BUCKET.list({ prefix: `_meta/room_files/${normCode}/` });
    const files: RoomFileRecord[] = [];
    for (const obj of listed?.objects || []) {
      try {
        const res = await env.R2_BUCKET.get(obj.key);
        if (res) {
          const parsed = JSON.parse(await res.text()) as RoomFileRecord;
          if (parsed && parsed.id) files.push(parsed);
        }
      } catch {}
    }
    files.sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0));
    return files;
  } catch {
    return [];
  }
}

async function cleanupRoomFilesDurable(env: any, roomCode: string): Promise<void> {
  const normCode = roomCode.toUpperCase();
  if (!env?.R2_BUCKET || typeof env.R2_BUCKET.list !== 'function') return;
  try {
    const listed = await env.R2_BUCKET.list({ prefix: `_meta/room_files/${normCode}/` });
    for (const obj of listed?.objects || []) {
      try {
        await env.R2_BUCKET.delete(obj.key);
      } catch {}
    }
  } catch {}
}

async function cleanupMultipartPartReceipts(env: any, sessionId: string): Promise<void> {
  if (!env?.R2_BUCKET || typeof env.R2_BUCKET.list !== 'function') return;
  try {
    const listed = await env.R2_BUCKET.list({ prefix: `_meta/multipart_parts/${sessionId}/` });
    for (const obj of listed?.objects || []) {
      try {
        await env.R2_BUCKET.delete(obj.key);
      } catch {}
    }
  } catch {}
}

function mergeRoomFiles(embedded: RoomFileRecord[] = [], perFileDocs: RoomFileRecord[] = []): RoomFileRecord[] {
  const map = new Map<string, RoomFileRecord>();
  for (const f of embedded) {
    if (f && f.id) map.set(f.id, f);
  }
  for (const f of perFileDocs) {
    if (f && f.id) map.set(f.id, f);
  }
  return Array.from(map.values()).sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0));
}

async function loadRoomDurable(env: any, code: string): Promise<RoomRecord | null> {
  const normCode = code.toUpperCase();
  const r2Room = await readDurableJson<RoomRecord>(env, `rooms/${normCode}`);
  if (r2Room) {
    if (!r2Room.isEnded) {
      const atomicFiles = await listRoomFilesDurable(env, normCode);
      if (atomicFiles.length > 0) {
        r2Room.files = mergeRoomFiles(r2Room.files || [], atomicFiles);
      }
    }
    return r2Room;
  }

  // Fallback read from Firestore REST if env explicitly provides FIREBASE_API_KEY
  if (env?.FIREBASE_API_KEY) {
    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
    const databaseId = env.FIREBASE_DATABASE_ID || DEFAULT_FIREBASE_DB_ID;
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${encodeURIComponent(normCode)}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const doc: any = await res.json();
        const f = doc?.fields;
        if (f) {
          let files: RoomFileRecord[] = [];
          let members: any[] = [];
          try {
            if (f.filesJson?.stringValue) files = JSON.parse(f.filesJson.stringValue);
          } catch {}
          try {
            if (f.membersJson?.stringValue) members = JSON.parse(f.membersJson.stringValue);
          } catch {}
          const atomicFiles = await listRoomFilesDurable(env, normCode);
          return {
            code: normCode,
            roomName: f.roomName?.stringValue || `Room #${normCode}`,
            isPaused: f.isPaused?.booleanValue ?? false,
            isEnded: f.isEnded?.booleanValue ?? false,
            allowMemberUploads: f.allowMemberUploads?.booleanValue ?? false,
            isPasswordProtected: f.isPasswordProtected?.booleanValue ?? false,
            roomPasswordHash: f.roomPasswordHash?.stringValue || undefined,
            hostSecretHash: f.hostSecretHash?.stringValue || undefined,
            hostId: f.hostId?.stringValue || 'host',
            hostName: f.hostName?.stringValue || 'Host',
            members,
            files: mergeRoomFiles(files, atomicFiles),
            createdAt: Number(f.createdAt?.integerValue || Date.now()),
            updatedAt: Number(f.updatedAt?.integerValue || Date.now()),
          };
        }
      }
    } catch {}
  }

  return null;
}

async function saveRoomDurable(env: any, room: RoomRecord): Promise<void> {
  await writeDurableJson(env, `rooms/${room.code.toUpperCase()}`, room);

  if (env?.FIREBASE_API_KEY) {
    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
    const databaseId = env.FIREBASE_DATABASE_ID || DEFAULT_FIREBASE_DB_ID;
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${encodeURIComponent(room.code.toUpperCase())}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`;
    try {
      await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            code: { stringValue: room.code.toUpperCase() },
            roomName: { stringValue: room.roomName || `Room #${room.code}` },
            isPaused: { booleanValue: Boolean(room.isPaused) },
            isEnded: { booleanValue: Boolean(room.isEnded) },
            allowMemberUploads: { booleanValue: Boolean(room.allowMemberUploads) },
            isPasswordProtected: { booleanValue: Boolean(room.isPasswordProtected && room.roomPasswordHash) },
            roomPasswordHash: { stringValue: room.roomPasswordHash || '' },
            hostSecretHash: { stringValue: room.hostSecretHash || '' },
            hostId: { stringValue: room.hostId || 'host' },
            hostName: { stringValue: room.hostName || 'Host' },
            filesJson: { stringValue: JSON.stringify(room.files || []) },
            membersJson: { stringValue: JSON.stringify(room.members || []) },
            createdAt: { integerValue: String(room.createdAt || Date.now()) },
            updatedAt: { integerValue: String(room.updatedAt || Date.now()) },
          },
        }),
      });
    } catch {}
  }
}

async function hasRoomReadAccess(env: any, room: RoomRecord, request: Request, url: URL): Promise<boolean> {
  if (!room.isPasswordProtected || !room.roomPasswordHash) return true;
  if (await verifyHostToken(env, room, request.headers.get('x-host-token'))) return true;
  const token = request.headers.get('x-room-token') || url.searchParams.get('roomToken');
  if (await verifyRoomAccessToken(env, room, token)) return true;
  const pwd = request.headers.get('x-room-password');
  if (pwd && (await verifyPassword(pwd, room.roomPasswordHash))) return true;
  return false;
}

async function hasRoomUploadAccess(env: any, room: RoomRecord, request: Request, url: URL): Promise<boolean> {
  if (room.isEnded) return false;
  const isHost = await verifyHostToken(env, room, request.headers.get('x-host-token'));
  if (isHost) return true;
  if (room.isPaused) return false;
  if (!room.allowMemberUploads) return false;
  return hasRoomReadAccess(env, room, request, url);
}

async function checkAndReserveAnonQuota(
  env: any,
  ownerId: string,
  addBytes: number
): Promise<{ allowed: boolean; usedBytes: number; limitBytes: number }> {
  const key = `quotas/${sanitizeStorageSegment(ownerId)}`;
  const existing = (await readDurableJson<{ usedBytes: number; updatedAt: number }>(env, key)) || {
    usedBytes: 0,
    updatedAt: Date.now(),
  };
  if (existing.usedBytes + addBytes > ANON_QUOTA_LIMIT_BYTES) {
    return { allowed: false, usedBytes: existing.usedBytes, limitBytes: ANON_QUOTA_LIMIT_BYTES };
  }
  return { allowed: true, usedBytes: existing.usedBytes, limitBytes: ANON_QUOTA_LIMIT_BYTES };
}

async function recordAnonQuotaUsage(env: any, ownerId: string, addBytes: number): Promise<void> {
  const key = `quotas/${sanitizeStorageSegment(ownerId)}`;
  const existing = (await readDurableJson<{ usedBytes: number; updatedAt: number }>(env, key)) || {
    usedBytes: 0,
    updatedAt: Date.now(),
  };
  await writeDurableJson(env, key, {
    usedBytes: existing.usedBytes + Math.max(0, addBytes),
    updatedAt: Date.now(),
  });
}

// ============================================================
// Main Cloudflare Worker / Pages Function Handler
// ============================================================

export const onRequest = async (context: any): Promise<Response> => {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const clientIp = getClientIp(request);

  // Reject cross-origin requests from unauthorized domains
  const origin = request.headers.get('Origin');
  if (origin && !isAllowedOrigin(origin, env)) {
    return new Response(JSON.stringify({ error: 'Origin not allowed by CORS policy' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildSecurityHeaders(request, env),
    });
  }

  // If BACKEND_URL is provided, proxy directly to the dedicated hardened Express backend
  if (env && env.BACKEND_URL) {
    try {
      const backendUrl = new URL(pathname + url.search, env.BACKEND_URL);
      const proxyReq = new Request(backendUrl.toString(), request);
      return await fetch(proxyReq);
    } catch {
      return jsonResponse(request, env, { error: 'Upstream backend unavailable' }, 502);
    }
  }

  // 1. Health & Capabilities
  if (pathname === '/api/health') {
    return jsonResponse(request, env, {
      status: 'ok',
      service: 'shareinair-edge',
      persistentStorage: Boolean(env?.R2_BUCKET || env?.EDGE_KV),
      timestamp: Date.now(),
    });
  }

  if (pathname === '/api/storage/capabilities') {
    const hasWorkerR2 = Boolean(env && env.R2_BUCKET);
    return jsonResponse(request, env, {
      success: true,
      provider: hasWorkerR2 ? 'cloudflare_r2_binding' : 'unconfigured',
      directR2: false,
      workerR2Binding: hasWorkerR2,
      maxUploadBytes: hasWorkerR2 ? MAX_UPLOAD_SIZE_BYTES : 0,
    });
  }

  // 1c. Signed Anonymous Session issuance (anti-spoofing)
  if (pathname === '/api/anonymous/session' && method === 'GET') {
    if (!checkEdgeRateLimit(`anon_session:${clientIp}`, 20, 60_000)) {
      return jsonResponse(request, env, { error: 'Too many session requests. Please wait.' }, 429);
    }
    const existingHeader = request.headers.get('x-anonymous-user-id');
    const verified = await verifySignedAnonymousId(env, existingHeader);
    if (verified) {
      const quota = await checkAndReserveAnonQuota(env, verified.canonicalId, 0);
      return jsonResponse(request, env, {
        success: true,
        anonymousUserId: existingHeader,
        anonymousId: existingHeader,
        canonicalId: verified.canonicalId,
        quota,
      });
    }
    const issued = await issueSignedAnonymousId(env);
    return jsonResponse(request, env, {
      success: true,
      anonymousUserId: issued.signedToken,
      anonymousId: issued.signedToken,
      canonicalId: issued.canonicalId,
      quota: { allowed: true, usedBytes: 0, limitBytes: ANON_QUOTA_LIMIT_BYTES },
    });
  }

  // Explicitly block arbitrary R2 download proxy to eliminate bucket-wide IDOR
  if (pathname.startsWith('/api/storage/r2/download/')) {
    return jsonResponse(
      request,
      env,
      { error: 'Direct storage key downloads are forbidden. Use authorized room file download endpoints.' },
      403
    );
  }

  // ============================================================
  // 2. Rooms APIs (Durable cross-isolate persistence + Auth)
  // ============================================================

  if (pathname === '/api/rooms' || pathname === '/api/rooms/') {
    if (method === 'POST') {
      if (!checkEdgeRateLimit(`rooms_post:${clientIp}`, 30, 60_000)) {
        return jsonResponse(request, env, { error: 'Rate limit exceeded. Please wait.' }, 429);
      }
      try {
        const body: any = await request.json();
        const code = String(body.code || '').trim().toUpperCase();
        if (!isValidRoomCode(code)) {
          return jsonResponse(request, env, { error: 'Invalid room code format' }, 400);
        }

        const isJoin = body.isJoin === true;
        let room = await loadRoomDurable(env, code);

        if (isJoin) {
          if (!room) {
            return jsonResponse(request, env, { error: 'Room not found. Please verify the code.', code }, 404);
          }
          if (room.isEnded) {
            return jsonResponse(request, env, { error: 'This room session has ended.', code, isEnded: true }, 410);
          }
          if (room.isPasswordProtected && room.roomPasswordHash) {
            const suppliedPwd = String(body.roomPassword || body.password || request.headers.get('x-room-password') || '');
            const tokenOk = await verifyRoomAccessToken(env, room, request.headers.get('x-room-token'));
            const hostOk = await verifyHostToken(env, room, request.headers.get('x-host-token'));
            if (!hostOk && !tokenOk && !(await verifyPassword(suppliedPwd, room.roomPasswordHash))) {
              return jsonResponse(request, env, { error: 'Incorrect room password.', requiresPassword: true }, 403);
            }
          }
          const roomToken = await createRoomAccessToken(env, room);
          return jsonResponse(request, env, {
            success: true,
            roomToken,
            room: sanitizeRoomForClient(room),
          });
        }

        // Create new room OR host updating existing room
        if (!room) {
          const hostSecret = randomHex(24);
          const hostSecretHash = await sha256Hex(hostSecret);
          const plainPwd = String(body.roomPassword || '').trim();
          const roomPasswordHash = body.isPasswordProtected && plainPwd ? await hashPassword(plainPwd) : undefined;

          room = {
            code,
            roomName: String(body.roomName || `Room #${code}`).slice(0, 80),
            isPaused: false,
            isEnded: false,
            allowMemberUploads: body.allowMemberUploads !== false,
            isPasswordProtected: Boolean(body.isPasswordProtected && roomPasswordHash),
            roomPasswordHash,
            hostSecretHash,
            hostId: String(body.hostId || 'host').slice(0, 80),
            hostName: String(body.hostName || 'Host').slice(0, 60),
            members: Array.isArray(body.members) ? body.members.slice(0, 15) : [],
            files: [],
            signals: {},
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };

          await saveRoomDurable(env, room);
          const hostToken = await createHostToken(env, room.code, hostSecretHash);
          const roomToken = await createRoomAccessToken(env, room);

          return jsonResponse(request, env, {
            success: true,
            hostToken,
            roomToken,
            room: sanitizeRoomForClient(room),
          });
        } else {
          // Existing room: require verified host token to mutate settings or metadata!
          const isHost = await verifyHostToken(env, room, request.headers.get('x-host-token'));
          if (!isHost) {
            return jsonResponse(request, env, { error: 'Forbidden: only the room host can modify this room.' }, 403);
          }
          if (room.isEnded) {
            return jsonResponse(request, env, { error: 'Cannot modify an ended room.' }, 410);
          }
          if (typeof body.roomName === 'string' && body.roomName.trim()) {
            room.roomName = body.roomName.trim().slice(0, 80);
          }
          if (typeof body.allowMemberUploads === 'boolean') {
            room.allowMemberUploads = body.allowMemberUploads;
          }
          room.updatedAt = Date.now();
          await saveRoomDurable(env, room);
          return jsonResponse(request, env, { success: true, room: sanitizeRoomForClient(room) });
        }
      } catch {
        return jsonResponse(request, env, { error: 'Invalid JSON body' }, 400);
      }
    }
  }

  // 3. Room Details / Delete: /api/rooms/:code
  const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)$/);
  if (roomMatch) {
    const code = roomMatch[1].toUpperCase();
    if (!isValidRoomCode(code)) {
      return jsonResponse(request, env, { error: 'Invalid room code format' }, 400);
    }

    if (method === 'GET') {
      const room = await loadRoomDurable(env, code);
      if (!room) {
        return jsonResponse(request, env, { error: 'Room not found.', code }, 404);
      }
      if (room.isEnded) {
        return jsonResponse(request, env, { error: 'This room session has ended.', code, isEnded: true }, 410);
      }
      if (!(await hasRoomReadAccess(env, room, request, url))) {
        return jsonResponse(
          request,
          env,
          {
            code: room.code,
            roomName: room.roomName,
            isPasswordProtected: true,
            requiresPassword: true,
            error: 'Room password required.',
          },
          403
        );
      }
      // Attach short-lived signed download tokens for protected rooms
      const clientRoom = sanitizeRoomForClient(room);
      if (room.isPasswordProtected && Array.isArray(room.files)) {
        const signedFiles = await Promise.all(
          room.files.map(async (f) => {
            const dlToken = await createDownloadToken(env, room.code, f.id);
            return {
              ...f,
              downloadUrl: `/api/rooms/${room.code}/files/${encodeURIComponent(f.id)}/download?dlToken=${encodeURIComponent(dlToken)}`,
            };
          })
        );
        clientRoom.files = signedFiles;
      }
      return jsonResponse(request, env, clientRoom, 200);
    }

    if (method === 'DELETE') {
      const room = await loadRoomDurable(env, code);
      if (!room) {
        return jsonResponse(request, env, { error: 'Room not found' }, 404);
      }
      if (!(await verifyHostToken(env, room, request.headers.get('x-host-token')))) {
        return jsonResponse(request, env, { error: 'Forbidden: only the room host can delete this room.' }, 403);
      }
      // Delete associated R2 objects & per-file metadata docs
      if (env?.R2_BUCKET && Array.isArray(room.files)) {
        for (const f of room.files) {
          if (f.r2Key) {
            try {
              await env.R2_BUCKET.delete(f.r2Key);
            } catch {}
          }
        }
      }
      await cleanupRoomFilesDurable(env, code);
      room.isEnded = true;
      room.files = [];
      room.members = [];
      room.updatedAt = Date.now();
      await saveRoomDurable(env, room);
      return jsonResponse(request, env, { success: true, isEnded: true, code });
    }
  }

  // 3b. Host-only Room Controls: allow-uploads, pause, end, settings
  const roomControlMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/(allow-uploads|pause|end|settings)$/);
  if (roomControlMatch && (method === 'PATCH' || method === 'POST')) {
    const code = roomControlMatch[1].toUpperCase();
    const action = roomControlMatch[2];
    const room = await loadRoomDurable(env, code);
    if (!room) {
      return jsonResponse(request, env, { error: 'Room not found' }, 404);
    }
    if (!(await verifyHostToken(env, room, request.headers.get('x-host-token')))) {
      return jsonResponse(request, env, { error: 'Forbidden: host authorization required.' }, 403);
    }
    if (room.isEnded && action !== 'end') {
      return jsonResponse(request, env, { error: 'Room has ended' }, 410);
    }

    const body: any = await request.json().catch(() => ({}));
    if (action === 'allow-uploads') {
      room.allowMemberUploads =
        typeof body.allowMemberUploads === 'boolean' ? body.allowMemberUploads : !room.allowMemberUploads;
    } else if (action === 'pause') {
      room.isPaused = typeof body.isPaused === 'boolean' ? body.isPaused : !room.isPaused;
    } else if (action === 'end') {
      room.isEnded = true;
      if (env?.R2_BUCKET && Array.isArray(room.files)) {
        for (const f of room.files) {
          if (f.r2Key) {
            try {
              await env.R2_BUCKET.delete(f.r2Key);
            } catch {}
          }
        }
      }
      await cleanupRoomFilesDurable(env, code);
      room.files = [];
    } else if (action === 'settings') {
      if (typeof body.allowMemberUploads === 'boolean') room.allowMemberUploads = body.allowMemberUploads;
      if (typeof body.isPasswordProtected === 'boolean') room.isPasswordProtected = body.isPasswordProtected;
      if (body.roomPassword !== undefined) {
        const plain = String(body.roomPassword || '').trim();
        room.roomPasswordHash = plain ? await hashPassword(plain) : undefined;
        if (!plain) room.isPasswordProtected = false;
      }
    }

    room.updatedAt = Date.now();
    await saveRoomDurable(env, room);
    const roomToken = await createRoomAccessToken(env, room);
    return jsonResponse(request, env, {
      success: true,
      isPaused: room.isPaused,
      isEnded: room.isEnded,
      allowMemberUploads: room.allowMemberUploads,
      roomToken,
      room: sanitizeRoomForClient(room),
    });
  }

  // ============================================================
  // 4. R2 Multipart Endpoints (Durable across Worker isolates!)
  // ============================================================

  if (pathname === '/api/storage/r2/multipart/init' && method === 'POST') {
    if (!checkEdgeRateLimit(`r2_init:${clientIp}`, 30, 60_000)) {
      return jsonResponse(request, env, { error: 'Upload init rate limit exceeded.' }, 429);
    }
    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'Cloudflare R2 storage binding is not configured.' }, 503);
    }
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }

    const body: any = await request.json().catch(() => ({}));
    const roomCode = String(body.roomCode || '').trim().toUpperCase();
    const rawFileName = String(body.fileName || '').trim();
    const declaredMime = String(body.mimeType || 'application/octet-stream');
    const declaredSize = Number(body.fileSize);

    if (!isValidRoomCode(roomCode) || !rawFileName || !Number.isFinite(declaredSize) || declaredSize <= 0) {
      return jsonResponse(request, env, { error: 'Valid roomCode, fileName, and positive fileSize are required.' }, 400);
    }
    if (declaredSize > MAX_UPLOAD_SIZE_BYTES) {
      return jsonResponse(request, env, { error: 'File exceeds maximum 10 GB upload limit.' }, 413);
    }

    const fileCheck = validateFileSecurity(rawFileName, declaredMime);
    if (!fileCheck.valid) {
      return jsonResponse(request, env, { error: fileCheck.reason || 'File type not permitted.' }, 400);
    }

    const room = await loadRoomDurable(env, roomCode);
    if (!room) {
      return jsonResponse(request, env, { error: 'Room not found' }, 404);
    }
    if (room.isEnded) {
      return jsonResponse(request, env, { error: 'Room has ended' }, 410);
    }
    if (!(await hasRoomUploadAccess(env, room, request, url))) {
      return jsonResponse(request, env, { error: 'Forbidden: upload permission denied for this room.' }, 403);
    }

    const quota = await checkAndReserveAnonQuota(env, verifiedAnon.canonicalId, declaredSize);
    if (!quota.allowed) {
      return jsonResponse(request, env, { error: 'Anonymous storage quota exceeded.' }, 403);
    }

    const sessionId = `mps_${randomHex(16)}`;
    const fileId = `f_${Date.now()}_${randomHex(6)}`;
    const r2Key = `rooms/${roomCode}/${fileId}/${sanitizeStorageSegment(fileCheck.safeName)}`;

    const created = await env.R2_BUCKET.createMultipartUpload(r2Key, {
      httpMetadata: { contentType: fileCheck.serverMime },
    });

    const session: MultipartSessionRecord = {
      sessionId,
      roomCode,
      fileId,
      fileName: fileCheck.safeName,
      mimeType: fileCheck.serverMime,
      declaredSize,
      r2Key,
      uploadId: created.uploadId,
      ownerId: verifiedAnon.canonicalId,
      uploaderName: typeof body.uploaderName === 'string' ? body.uploaderName.slice(0, 60) : undefined,
      uploaderColor: typeof body.uploaderColor === 'string' ? body.uploaderColor.slice(0, 30) : undefined,
      folderName: typeof body.folderName === 'string' ? sanitizeFilename(body.folderName).slice(0, 80) : undefined,
      createdAt: Date.now(),
      expiresAt: Date.now() + MULTIPART_TTL_MS,
      status: 'active',
    };

    await writeDurableJson(env, `multipart/${sessionId}`, session);

    return jsonResponse(request, env, {
      success: true,
      sessionId,
      fileId,
      maxParts: 10000,
      expiresAt: session.expiresAt,
    });
  }

  // Upload a single part directly through Worker R2 binding (cross-isolate race-free via per-part receipt objects)
  if (pathname === '/api/storage/r2/multipart/upload-part' && method === 'PUT') {
    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'R2 storage not configured' }, 503);
    }
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }
    const sessionId = url.searchParams.get('sessionId') || request.headers.get('x-session-id') || '';
    const partNumber = Number(url.searchParams.get('partNumber') || request.headers.get('x-part-number'));
    if (!sessionId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
      return jsonResponse(request, env, { error: 'Valid sessionId and partNumber (1..10000) required.' }, 400);
    }
    const session = await readDurableJson<MultipartSessionRecord>(env, `multipart/${sessionId}`);
    if (!session || session.status !== 'active' || Date.now() > session.expiresAt) {
      return jsonResponse(request, env, { error: 'Upload session not found or expired.' }, 404);
    }
    if (session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { error: 'Forbidden: you do not own this upload session.' }, 403);
    }

    const bytes = new Uint8Array(await request.arrayBuffer());
    if (partNumber === 1) {
      const magicCheck = validateFileSecurity(session.fileName, session.mimeType, bytes.subarray(0, 4096));
      if (!magicCheck.valid) {
        return jsonResponse(request, env, { error: magicCheck.reason || 'Hazardous file content detected.' }, 400);
      }
    }

    const mp = env.R2_BUCKET.resumeMultipartUpload(session.r2Key, session.uploadId);
    const uploadedPart = await mp.uploadPart(partNumber, bytes);

    if (!isValidEtag(uploadedPart?.etag)) {
      return jsonResponse(request, env, { error: 'Storage did not return a valid ETag for uploaded part.' }, 502);
    }

    // Write independent per-part receipt object (eliminates concurrent read-modify-write races across isolates!)
    await writeDurableJson(env, `multipart_parts/${sessionId}/part-${String(partNumber).padStart(5, '0')}`, {
      partNumber,
      etag: uploadedPart.etag,
      size: bytes.byteLength,
    });

    return jsonResponse(request, env, {
      success: true,
      partNumber,
      etag: uploadedPart.etag,
    });
  }

  // Sign-part endpoint (rejects arbitrary r2Key/uploadId; enforces ownership)
  if (pathname === '/api/storage/r2/multipart/sign-part' && method === 'POST') {
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const sessionId = String(body.sessionId || '').trim();
    const partNumber = Number(body.partNumber);

    if (!sessionId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
      return jsonResponse(request, env, { error: 'Valid server-issued sessionId and partNumber (1..10000) are required.' }, 400);
    }
    const session = await readDurableJson<MultipartSessionRecord>(env, `multipart/${sessionId}`);
    if (!session || session.status !== 'active' || Date.now() > session.expiresAt) {
      return jsonResponse(request, env, { error: 'Upload session not found or expired.' }, 404);
    }
    if (session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { error: 'Forbidden: you do not own this upload session.' }, 403);
    }

    // Worker R2 bindings accept authenticated PUTs on /api/storage/r2/multipart/upload-part
    return jsonResponse(request, env, {
      success: true,
      signedUrl: `/api/storage/r2/multipart/upload-part?sessionId=${encodeURIComponent(sessionId)}&partNumber=${partNumber}`,
      partNumber,
      expiresIn: 900,
    });
  }

  // Complete R2 multipart upload with ownership, ETag & actual object size verification
  if (pathname === '/api/storage/r2/multipart/complete' && method === 'POST') {
    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'R2 storage not configured' }, 503);
    }
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const sessionId = String(body.sessionId || '').trim();
    const parts = Array.isArray(body.parts) ? body.parts : [];

    if (!sessionId || parts.length === 0) {
      return jsonResponse(request, env, { error: 'Valid sessionId and uploaded parts list required.' }, 400);
    }

    const session = await readDurableJson<MultipartSessionRecord>(env, `multipart/${sessionId}`);
    if (!session) {
      return jsonResponse(request, env, { error: 'Upload session not found.' }, 404);
    }
    if (session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { error: 'Forbidden: you do not own this upload session.' }, 403);
    }
    if (session.status !== 'active') {
      return jsonResponse(request, env, { error: `Upload session is already ${session.status}.` }, 409);
    }

    const seenParts = new Set<number>();
    const validatedParts: { partNumber: number; etag: string }[] = [];
    for (const p of parts) {
      const num = Number(p.PartNumber ?? p.partNumber);
      const etag = String(p.ETag ?? p.etag ?? '').trim();
      if (!Number.isInteger(num) || num < 1 || num > 10000 || seenParts.has(num)) {
        return jsonResponse(request, env, { error: 'Invalid or duplicate part numbers.' }, 400);
      }
      if (!isValidEtag(etag)) {
        return jsonResponse(request, env, { error: `Invalid ETag for part ${num}. Fallback ETags are rejected.` }, 400);
      }
      seenParts.add(num);
      validatedParts.push({ partNumber: num, etag });
    }
    validatedParts.sort((a, b) => a.partNumber - b.partNumber);

    const mp = env.R2_BUCKET.resumeMultipartUpload(session.r2Key, session.uploadId);
    await mp.complete(validatedParts);

    // Verify actual completed object size on R2
    const headObj = await env.R2_BUCKET.head(session.r2Key);
    const actualSize = headObj?.size ?? 0;
    if (!headObj || actualSize <= 0 || actualSize > MAX_UPLOAD_SIZE_BYTES) {
      try {
        await env.R2_BUCKET.delete(session.r2Key);
      } catch {}
      return jsonResponse(request, env, { error: 'Completed object failed size verification and was removed.' }, 400);
    }

    // Re-check quota against actual object size
    const quota = await checkAndReserveAnonQuota(env, verifiedAnon.canonicalId, actualSize);
    if (!quota.allowed) {
      try {
        await env.R2_BUCKET.delete(session.r2Key);
      } catch {}
      return jsonResponse(request, env, { error: 'Completed file exceeds anonymous quota and was removed.' }, 403);
    }

    const room = await loadRoomDurable(env, session.roomCode);
    if (!room || room.isEnded) {
      try {
        await env.R2_BUCKET.delete(session.r2Key);
      } catch {}
      return jsonResponse(request, env, { error: 'Room no longer active.' }, 410);
    }

    session.status = 'completed';
    await writeDurableJson(env, `multipart/${sessionId}`, session);
    await cleanupMultipartPartReceipts(env, sessionId);

    const fileItem: RoomFileRecord = {
      id: session.fileId,
      name: session.fileName,
      size: actualSize,
      type: session.mimeType,
      uploadedAt: Date.now(),
      downloadUrl: `/api/rooms/${room.code}/files/${encodeURIComponent(session.fileId)}/download`,
      storagePath: `r2:${session.r2Key}`,
      r2Key: session.r2Key,
      folderName: session.folderName,
      uploaderId: session.ownerId,
      uploaderName: session.uploaderName,
      uploaderColor: session.uploaderColor,
    };

    // Atomic per-file metadata write prevents concurrent file completions from clobbering each other
    await writeRoomFileDurable(env, room.code, fileItem);
    const refreshedRoom = (await loadRoomDurable(env, room.code)) || room;
    refreshedRoom.updatedAt = Date.now();
    await saveRoomDurable(env, refreshedRoom);
    await recordAnonQuotaUsage(env, verifiedAnon.canonicalId, actualSize);

    return jsonResponse(request, env, {
      success: true,
      file: fileItem,
      room: sanitizeRoomForClient(refreshedRoom),
    });
  }

  // Abort R2 multipart upload (strict owner verification + part-receipt cleanup)
  if (pathname === '/api/storage/r2/multipart/abort' && method === 'POST') {
    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'R2 storage not configured' }, 503);
    }
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const sessionId = String(body.sessionId || '').trim();
    if (!sessionId) {
      return jsonResponse(request, env, { error: 'sessionId is required.' }, 400);
    }
    const session = await readDurableJson<MultipartSessionRecord>(env, `multipart/${sessionId}`);
    if (!session) {
      return jsonResponse(request, env, { error: 'Upload session not found.' }, 404);
    }
    if (session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { error: 'Forbidden: you do not own this upload session.' }, 403);
    }
    try {
      const mp = env.R2_BUCKET.resumeMultipartUpload(session.r2Key, session.uploadId);
      await mp.abort();
    } catch {}
    session.status = 'aborted';
    await writeDurableJson(env, `multipart/${sessionId}`, session);
    await cleanupMultipartPartReceipts(env, sessionId);
    return jsonResponse(request, env, { success: true, aborted: true });
  }

  // ============================================================
  // 5. Durable Chunk Upload Status & Chunk Upload (Cross-Isolate!)
  // ============================================================

  const chunkStatusMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/chunk-upload-status\/([A-Za-z0-9_.-]+)$/);
  if (chunkStatusMatch && method === 'GET') {
    const code = chunkStatusMatch[1].toUpperCase();
    const fileId = chunkStatusMatch[2];
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }
    const sessionKey = `chunk_sess/${code}_${sanitizeStorageSegment(fileId)}`;
    const session = await readDurableJson<MultipartSessionRecord>(env, sessionKey);
    if (!session || session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { receivedChunks: [] });
    }
    const receivedChunks: number[] = [];
    if (env?.R2_BUCKET && typeof env.R2_BUCKET.list === 'function') {
      const listed = await env.R2_BUCKET.list({ prefix: `_meta/chunk_parts/${session.sessionId}/part-` });
      for (const obj of listed?.objects || []) {
        const m = obj.key.match(/part-(\d+)\.json$/);
        if (m) receivedChunks.push(parseInt(m[1], 10) - 1);
      }
    }
    return jsonResponse(request, env, { receivedChunks });
  }

  const chunkMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/chunk-upload$/);
  if (chunkMatch && method === 'POST') {
    const code = chunkMatch[1].toUpperCase();
    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'Cloudflare R2 storage binding is required for edge uploads.' }, 503);
    }
    const verifiedAnon = await verifySignedAnonymousId(env, request.headers.get('x-anonymous-user-id'));
    if (!verifiedAnon) {
      return jsonResponse(request, env, { error: 'Valid signed anonymous session required.' }, 401);
    }

    const room = await loadRoomDurable(env, code);
    if (!room) return jsonResponse(request, env, { error: 'Room not found' }, 404);
    if (room.isEnded) return jsonResponse(request, env, { error: 'Room has ended' }, 410);
    if (!(await hasRoomUploadAccess(env, room, request, url))) {
      return jsonResponse(request, env, { error: 'Forbidden: upload permission denied.' }, 403);
    }

    const fileId = (request.headers.get('x-file-id') || '').trim();
    const chunkIndex = parseInt(request.headers.get('x-chunk-index') || '-1', 10);
    const totalChunks = parseInt(request.headers.get('x-total-chunks') || '0', 10);
    const rawFileName = request.headers.get('x-file-name');
    const decodedName = rawFileName ? decodeURIComponent(rawFileName) : 'file';
    const fileSize = parseInt(request.headers.get('x-file-size') || '0', 10);
    const mimeType = request.headers.get('x-mime-type') || 'application/octet-stream';

    if (!isValidFileId(fileId) || chunkIndex < 0 || totalChunks < 1 || totalChunks > 10000 || chunkIndex >= totalChunks) {
      return jsonResponse(request, env, { error: 'Invalid chunk headers.' }, 400);
    }
    if (fileSize > MAX_UPLOAD_SIZE_BYTES) {
      return jsonResponse(request, env, { error: 'File exceeds 10 GB maximum limit.' }, 413);
    }

    const chunkBuffer = new Uint8Array(await request.arrayBuffer());
    const fileValidation = validateFileSecurity(decodedName, mimeType, chunkIndex === 0 ? chunkBuffer.subarray(0, 4096) : undefined);
    if (!fileValidation.valid) {
      return jsonResponse(request, env, { error: fileValidation.reason || 'File blocked by security policy.' }, 400);
    }

    const quota = await checkAndReserveAnonQuota(env, verifiedAnon.canonicalId, fileSize || chunkBuffer.byteLength);
    if (!quota.allowed) {
      return jsonResponse(request, env, { error: 'Anonymous storage quota exceeded.' }, 403);
    }

    const sanitizedName = sanitizeStorageSegment(fileValidation.safeName);
    const r2Key = `rooms/${code}/${sanitizeStorageSegment(fileId)}/${sanitizedName}`;

    if (totalChunks === 1) {
      await env.R2_BUCKET.put(r2Key, chunkBuffer, {
        httpMetadata: { contentType: fileValidation.serverMime },
      });
      const fileItem: RoomFileRecord = {
        id: fileId,
        name: fileValidation.safeName,
        size: chunkBuffer.byteLength,
        type: fileValidation.serverMime,
        uploadedAt: Date.now(),
        downloadUrl: `/api/rooms/${code}/files/${encodeURIComponent(fileId)}/download`,
        storagePath: `r2:${r2Key}`,
        r2Key,
        uploaderId: verifiedAnon.canonicalId,
        uploaderName: decodeURIComponent(request.headers.get('x-uploader-name') || '').slice(0, 60) || undefined,
        uploaderColor: decodeURIComponent(request.headers.get('x-uploader-color') || '').slice(0, 30) || undefined,
        folderName: sanitizeFilename(decodeURIComponent(request.headers.get('x-folder-name') || '')).slice(0, 80) || undefined,
      };
      await writeRoomFileDurable(env, code, fileItem);
      const refreshedRoom = (await loadRoomDurable(env, code)) || room;
      refreshedRoom.updatedAt = Date.now();
      await saveRoomDurable(env, refreshedRoom);
      await recordAnonQuotaUsage(env, verifiedAnon.canonicalId, chunkBuffer.byteLength);
      return jsonResponse(request, env, { success: true, assembled: true, complete: true, file: fileItem });
    }

    // Durable cross-isolate multipart chunk handling
    const sessionKey = `chunk_sess/${code}_${sanitizeStorageSegment(fileId)}`;
    let session = await readDurableJson<MultipartSessionRecord>(env, sessionKey);
    if (!session) {
      const created = await env.R2_BUCKET.createMultipartUpload(r2Key, {
        httpMetadata: { contentType: fileValidation.serverMime },
      });
      session = {
        sessionId: `${code}_${sanitizeStorageSegment(fileId)}`,
        roomCode: code,
        fileId,
        fileName: fileValidation.safeName,
        mimeType: fileValidation.serverMime,
        declaredSize: fileSize,
        r2Key,
        uploadId: created.uploadId,
        ownerId: verifiedAnon.canonicalId,
        totalChunks,
        createdAt: Date.now(),
        expiresAt: Date.now() + MULTIPART_TTL_MS,
        status: 'active',
      };
      await writeDurableJson(env, sessionKey, session);
    } else if (session.ownerId !== verifiedAnon.canonicalId) {
      return jsonResponse(request, env, { error: 'Forbidden: chunk session belongs to another user.' }, 403);
    }

    const mp = env.R2_BUCKET.resumeMultipartUpload(session.r2Key, session.uploadId);
    const partNumber = chunkIndex + 1;
    const uploadedPart = await mp.uploadPart(partNumber, chunkBuffer);
    if (!isValidEtag(uploadedPart?.etag)) {
      return jsonResponse(request, env, { error: 'Storage failed to return valid part ETag.' }, 502);
    }

    await writeDurableJson(env, `chunk_parts/${session.sessionId}/part-${String(partNumber).padStart(5, '0')}`, {
      partNumber,
      etag: uploadedPart.etag,
      size: chunkBuffer.byteLength,
    });

    // Check how many distinct parts are persisted across ALL isolates
    const listed = await env.R2_BUCKET.list({ prefix: `_meta/chunk_parts/${session.sessionId}/part-` });
    const partObjs = listed?.objects || [];
    if (partObjs.length < totalChunks) {
      return jsonResponse(request, env, {
        success: true,
        complete: false,
        chunkIndex,
        totalChunks,
        received: partObjs.length,
      });
    }

    const partsList: { partNumber: number; etag: string }[] = [];
    for (const obj of partObjs) {
      const partData = await env.R2_BUCKET.get(obj.key);
      if (partData) {
        const parsed = JSON.parse(await partData.text());
        partsList.push({ partNumber: parsed.partNumber, etag: parsed.etag });
      }
    }
    partsList.sort((a, b) => a.partNumber - b.partNumber);
    await mp.complete(partsList);

    // Cleanup part receipt markers & session record
    for (const obj of partObjs) {
      try {
        await env.R2_BUCKET.delete(obj.key);
      } catch {}
    }
    await deleteDurableKey(env, sessionKey);

    const headObj = await env.R2_BUCKET.head(session.r2Key);
    const actualSize = headObj?.size ?? fileSize;

    const latestRoom = (await loadRoomDurable(env, code)) || room;
    const fileItem: RoomFileRecord = {
      id: fileId,
      name: session.fileName,
      size: actualSize,
      type: session.mimeType,
      uploadedAt: Date.now(),
      downloadUrl: `/api/rooms/${code}/files/${encodeURIComponent(fileId)}/download`,
      storagePath: `r2:${session.r2Key}`,
      r2Key: session.r2Key,
      uploaderId: verifiedAnon.canonicalId,
    };
    await writeRoomFileDurable(env, code, fileItem);
    const refreshedRoom = (await loadRoomDurable(env, code)) || latestRoom;
    refreshedRoom.updatedAt = Date.now();
    await saveRoomDurable(env, refreshedRoom);
    await recordAnonQuotaUsage(env, verifiedAnon.canonicalId, actualSize);

    return jsonResponse(request, env, { success: true, assembled: true, complete: true, file: fileItem });
  }

  // ============================================================
  // 6. Authorized File Download & View (Strict Room Binding!)
  // ============================================================

  const downloadOrViewMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/files\/([A-Za-z0-9_.-]+)\/(download|view)$/);
  if (downloadOrViewMatch && (method === 'GET' || method === 'HEAD')) {
    const code = downloadOrViewMatch[1].toUpperCase();
    const fileId = downloadOrViewMatch[2];
    const mode = downloadOrViewMatch[3];

    if (!isValidRoomCode(code) || !isValidFileId(fileId)) {
      return jsonResponse(request, env, { error: 'Invalid room or file identifier.' }, 400);
    }

    const room = await loadRoomDurable(env, code);
    if (!room) {
      return jsonResponse(request, env, { error: 'Room not found.' }, 404);
    }
    if (room.isEnded) {
      return jsonResponse(request, env, { error: 'This room has ended.' }, 410);
    }

    const isHost = await verifyHostToken(env, room, request.headers.get('x-host-token'));
    if (room.isPaused && !isHost) {
      return jsonResponse(request, env, { error: 'Downloads are paused by the room host.' }, 403);
    }

    // Verify room access OR short-lived signed download token
    const dlToken = url.searchParams.get('dlToken');
    const hasAccess =
      (await hasRoomReadAccess(env, room, request, url)) ||
      (await verifyDownloadToken(env, code, fileId, dlToken));
    if (!hasAccess) {
      return jsonResponse(request, env, { error: 'Unauthorized: room access or valid download token required.' }, 403);
    }

    // STRICT ROOM-TO-FILE BINDING (prevents cross-room IDOR!)
    const targetFile = (room.files || []).find((f) => f.id === fileId);
    if (!targetFile || !targetFile.r2Key || !targetFile.r2Key.startsWith(`rooms/${code}/`)) {
      return jsonResponse(request, env, { error: 'File not found in this room.' }, 404);
    }

    if (!env?.R2_BUCKET) {
      return jsonResponse(request, env, { error: 'Storage backend not configured.' }, 503);
    }

    const rangeHeader = request.headers.get('Range') || request.headers.get('range');
    const r2Obj = await env.R2_BUCKET.get(targetFile.r2Key, rangeHeader ? { range: request.headers } : undefined);
    if (!r2Obj) {
      return jsonResponse(request, env, { error: 'File object not found or expired.' }, 404);
    }

    const safeName = sanitizeFilename(targetFile.name || 'download');
    const contentType = targetFile.type || r2Obj.httpMetadata?.contentType || 'application/octet-stream';
    const allowInline = mode === 'view' && INLINE_SAFE_MIMES.has(contentType.toLowerCase());
    const disposition = allowInline
      ? `inline; filename="${safeName}"`
      : `attachment; filename="${safeName}"`;

    const headers = buildSecurityHeaders(request, env, {
      'Content-Type': contentType,
      'Content-Length': String(r2Obj.size),
      'Accept-Ranges': 'bytes',
      'Content-Disposition': disposition,
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });

    if (r2Obj.range && 'offset' in r2Obj.range && 'length' in r2Obj.range) {
      const start = r2Obj.range.offset || 0;
      const len = r2Obj.range.length || r2Obj.size;
      headers['Content-Range'] = `bytes ${start}-${start + len - 1}/${r2Obj.size}`;
      headers['Content-Length'] = String(len);
      return new Response(method === 'HEAD' ? null : r2Obj.body, { status: 206, headers });
    }

    return new Response(method === 'HEAD' ? null : r2Obj.body, { status: 200, headers });
  }

  // ============================================================
  // 7. WebRTC Signaling (Room access & flood protection)
  // ============================================================

  const signalMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/signal$/);
  if (signalMatch) {
    const code = signalMatch[1].toUpperCase();
    if (!checkEdgeRateLimit(`signal:${clientIp}:${code}`, 120, 60_000)) {
      return jsonResponse(request, env, { error: 'Signaling rate limit exceeded.' }, 429);
    }
    const room = await loadRoomDurable(env, code);
    if (!room) return jsonResponse(request, env, { error: 'Room not found' }, 404);
    if (room.isEnded) return jsonResponse(request, env, { error: 'Room has ended' }, 410);
    if (!(await hasRoomReadAccess(env, room, request, url))) {
      return jsonResponse(request, env, { error: 'Room access required for signaling.' }, 403);
    }

    if (method === 'POST') {
      const rawText = await request.text();
      if (rawText.length > MAX_SIGNAL_PAYLOAD_BYTES) {
        return jsonResponse(request, env, { error: 'Signal payload too large.' }, 413);
      }
      try {
        const signalBody: any = JSON.parse(rawText);
        if (!signalBody || typeof signalBody !== 'object' || Array.isArray(signalBody)) {
          return jsonResponse(request, env, { error: 'Invalid signal payload.' }, 400);
        }
        const merged = { ...(room.signals || {}), ...signalBody };
        const keys = Object.keys(merged);
        if (keys.length > MAX_SIGNALS_PER_ROOM) {
          for (const k of keys.slice(0, keys.length - MAX_SIGNALS_PER_ROOM)) {
            delete merged[k];
          }
        }
        room.signals = merged;
        room.updatedAt = Date.now();
        await saveRoomDurable(env, room);
        return jsonResponse(request, env, { success: true });
      } catch {
        return jsonResponse(request, env, { error: 'Invalid signal JSON' }, 400);
      }
    } else if (method === 'GET') {
      return jsonResponse(request, env, room.signals || {});
    }
  }

  // ============================================================
  // 8. Cashfree Payment Gateway (ZERO hardcoded secrets, ZERO bypasses)
  // ============================================================

  const cfAppId = String(env?.CASHFREE_APP_ID || '').trim();
  const cfSecretKey = String(env?.CASHFREE_SECRET_KEY || '').trim();
  const cfWebhookSecret = String(env?.CASHFREE_WEBHOOK_SECRET || cfSecretKey).trim();
  const cfEnv = String(env?.CASHFREE_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const cfBaseUrl = cfEnv === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
  const hasCfCreds = Boolean(cfAppId && cfSecretKey);

  if (pathname === '/api/payments/cashfree/config' || pathname === '/api/cashfree/config') {
    return jsonResponse(request, env, {
      success: true,
      hasCredentials: hasCfCreds,
      environment: cfEnv,
      apiVersion: '2023-08-01',
    });
  }

  if (pathname === '/api/payments/cashfree/create-order' || pathname === '/api/cashfree/create-order') {
    if (method !== 'POST') return jsonResponse(request, env, { error: 'Method not allowed' }, 405);
    if (!hasCfCreds) {
      return jsonResponse(request, env, { success: false, error: 'Payment gateway credentials not configured.' }, 503);
    }
    if (!checkEdgeRateLimit(`cf_create:${clientIp}`, 15, 60_000)) {
      return jsonResponse(request, env, { error: 'Too many checkout requests.' }, 429);
    }

    const body: any = await request.json().catch(() => ({}));
    const planId = String(body.planId || '').toLowerCase();
    const rawCycle = String(body.billingCycle || 'monthly').toLowerCase();
    const billingCycle = rawCycle === 'annual' || rawCycle === 'yearly' ? 'annual' : 'monthly';
    const plan = CANONICAL_PLAN_PRICING[planId];
    if (!plan) {
      return jsonResponse(request, env, { success: false, error: 'Invalid subscription plan selected.' }, 400);
    }

    const canonicalAmount = billingCycle === 'annual' ? plan.annual : plan.monthly;
    const currency = 'INR';
    const orderId = `cf_${Date.now()}_${randomHex(5)}`;
    const appOrigin = String(env?.APP_URL || 'https://shareinair.com').replace(/\/+$/, '');

    const cfRes = await fetch(`${cfBaseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': cfAppId,
        'x-client-secret': cfSecretKey,
        'x-api-version': '2023-08-01',
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: canonicalAmount,
        order_currency: currency,
        customer_details: {
          customer_id: String(body.userId || `cust_${randomHex(6)}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50),
          customer_name: String(body.customerName || 'ShareInAir User').slice(0, 80),
          customer_email: String(body.customerEmail || 'user@shareinair.com').slice(0, 120),
          customer_phone: String(body.customerPhone || '9999999999').replace(/\D/g, '').slice(-10) || '9999999999',
        },
        order_meta: {
          return_url: `${appOrigin}/api/payments/cashfree/return?order_id={order_id}`,
          notify_url: `${appOrigin}/api/payments/cashfree/webhook`,
        },
        order_note: `ShareInAir ${plan.name} (${billingCycle})`,
      }),
    });

    const cfData: any = await cfRes.json().catch(() => ({}));
    if (!cfRes.ok || !cfData?.payment_session_id) {
      return jsonResponse(request, env, { success: false, error: 'Payment gateway rejected order creation.' }, 400);
    }

    const orderRecord: CashfreeOrderRecord = {
      orderId,
      planId,
      billingCycle,
      amount: canonicalAmount,
      currency,
      userId: typeof body.userId === 'string' ? body.userId : undefined,
      status: 'PENDING',
      credited: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await writeDurableJson(env, `orders/${orderId}`, orderRecord);

    return jsonResponse(request, env, {
      success: true,
      orderId,
      paymentSessionId: cfData.payment_session_id,
      orderAmount: canonicalAmount,
      orderCurrency: currency,
      environment: cfEnv,
    });
  }

  // Get known order status (NEVER fabricates SUCCESS for unknown orders!)
  const orderGetMatch = pathname.match(/^\/api\/(?:payments\/)?cashfree\/orders\/([A-Za-z0-9_-]+)$/);
  if (orderGetMatch && method === 'GET') {
    const orderId = orderGetMatch[1];
    const order = await readDurableJson<CashfreeOrderRecord>(env, `orders/${orderId}`);
    if (!order) {
      return jsonResponse(request, env, { success: false, error: 'Order not found.' }, 404);
    }
    return jsonResponse(request, env, {
      success: true,
      orderId: order.orderId,
      status: order.status,
      isPaid: order.status === 'SUCCESS',
      planId: order.planId,
      amount: order.amount,
      currency: order.currency,
    });
  }

  // Verify Order directly against Cashfree API (NO simulateSuccess, NO unknown-order fabrication)
  if (pathname === '/api/payments/cashfree/verify-order' || pathname === '/api/cashfree/verify-order') {
    if (method !== 'POST') return jsonResponse(request, env, { error: 'Method not allowed' }, 405);
    const body: any = await request.json().catch(() => ({}));

    if (body.simulateSuccess !== undefined) {
      return jsonResponse(request, env, { success: false, error: 'Payment simulation is forbidden.' }, 403);
    }

    const orderId = String(body.orderId || '').trim();
    if (!orderId || !/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
      return jsonResponse(request, env, { success: false, error: 'Valid orderId is required.' }, 400);
    }

    const localOrder = await readDurableJson<CashfreeOrderRecord>(env, `orders/${orderId}`);
    if (!localOrder) {
      return jsonResponse(request, env, { success: false, error: 'Unknown order ID.' }, 404);
    }

    if (localOrder.status === 'SUCCESS' && localOrder.credited) {
      return jsonResponse(request, env, {
        success: true,
        isPaid: true,
        status: 'SUCCESS',
        orderId,
        idempotent: true,
      });
    }

    if (!hasCfCreds) {
      return jsonResponse(request, env, { success: false, error: 'Payment verification unavailable.' }, 503);
    }

    const [orderRes, paymentsRes] = await Promise.all([
      fetch(`${cfBaseUrl}/orders/${encodeURIComponent(orderId)}`, {
        headers: { 'x-client-id': cfAppId, 'x-client-secret': cfSecretKey, 'x-api-version': '2023-08-01' },
      }),
      fetch(`${cfBaseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
        headers: { 'x-client-id': cfAppId, 'x-client-secret': cfSecretKey, 'x-api-version': '2023-08-01' },
      }),
    ]);

    if (!orderRes.ok) {
      return jsonResponse(request, env, { success: false, isPaid: false, error: 'Order not confirmed by payment gateway.' }, 404);
    }

    const cfOrder: any = await orderRes.json().catch(() => ({}));
    const cfPayments: any[] = await paymentsRes.json().catch(() => []);
    const successPayment = Array.isArray(cfPayments)
      ? cfPayments.find((p) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS')
      : null;

    const amountMatches = Math.abs(Number(cfOrder?.order_amount) - localOrder.amount) < 0.01;
    const currencyMatches = String(cfOrder?.order_currency || '').toUpperCase() === localOrder.currency;
    const isPaid =
      cfOrder?.order_id === orderId &&
      String(cfOrder?.order_status || '').toUpperCase() === 'PAID' &&
      amountMatches &&
      currencyMatches &&
      Boolean(successPayment);

    if (isPaid && !localOrder.credited) {
      localOrder.status = 'SUCCESS';
      localOrder.credited = true;
      localOrder.cfPaymentId = String(successPayment.cf_payment_id || '');
      localOrder.updatedAt = Date.now();
      await writeDurableJson(env, `orders/${orderId}`, localOrder);
    }

    return jsonResponse(request, env, {
      success: true,
      isPaid,
      status: isPaid ? 'SUCCESS' : String(cfOrder?.order_status || 'PENDING'),
      orderId,
    });
  }

  // Cashfree Webhook with mandatory HMAC-SHA256 verification
  if (pathname === '/api/payments/cashfree/webhook' || pathname === '/api/cashfree/webhook') {
    if (method !== 'POST') return jsonResponse(request, env, { error: 'Method not allowed' }, 405);
    if (!cfWebhookSecret) {
      return jsonResponse(request, env, { error: 'Webhook verification secret not configured.' }, 503);
    }

    const signature = request.headers.get('x-webhook-signature') || '';
    const timestamp = request.headers.get('x-webhook-timestamp') || '';
    const rawBody = await request.text();

    if (!signature || !timestamp) {
      return jsonResponse(request, env, { error: 'Missing required webhook signature headers.' }, 401);
    }

    const tsNum = Number(timestamp);
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 10 * 60 * 1000) {
      return jsonResponse(request, env, { error: 'Expired or invalid webhook timestamp.' }, 401);
    }

    const expectedSig = await hmacSha256Base64(cfWebhookSecret, `${timestamp}${rawBody}`);
    if (!timingSafeEqualStr(signature.trim(), expectedSig)) {
      return jsonResponse(request, env, { error: 'Invalid webhook signature.' }, 401);
    }

    let event: any = {};
    try {
      event = JSON.parse(rawBody);
    } catch {
      return jsonResponse(request, env, { error: 'Invalid webhook JSON.' }, 400);
    }

    const orderId = String(event?.data?.order?.order_id || '').trim();
    const paymentStatus = String(event?.data?.payment?.payment_status || '').toUpperCase();
    const paymentAmount = Number(event?.data?.payment?.payment_amount ?? event?.data?.order?.order_amount);
    const paymentCurrency = String(event?.data?.payment?.payment_currency || event?.data?.order?.order_currency || '').toUpperCase();

    if (orderId && paymentStatus === 'SUCCESS') {
      const localOrder = await readDurableJson<CashfreeOrderRecord>(env, `orders/${orderId}`);
      if (
        localOrder &&
        !localOrder.credited &&
        Math.abs(paymentAmount - localOrder.amount) < 0.01 &&
        paymentCurrency === localOrder.currency
      ) {
        localOrder.status = 'SUCCESS';
        localOrder.credited = true;
        localOrder.cfPaymentId = String(event?.data?.payment?.cf_payment_id || '');
        localOrder.updatedAt = Date.now();
        await writeDurableJson(env, `orders/${orderId}`, localOrder);
      }
    }

    return jsonResponse(request, env, { received: true });
  }

  // Cashfree Return URL — strictly read-only redirect, NEVER activates subscriptions!
  if (pathname === '/api/payments/cashfree/return' || pathname === '/api/cashfree/return') {
    const orderId = String(url.searchParams.get('order_id') || '').replace(/[^A-Za-z0-9_-]/g, '');
    const appOrigin = String(env?.APP_URL || url.origin).replace(/\/+$/, '');
    const redirectTo = orderId
      ? `${appOrigin}/?payment_return=1&order_id=${encodeURIComponent(orderId)}`
      : `${appOrigin}/?payment_return=1`;
    return new Response(null, {
      status: 302,
      headers: { Location: redirectTo, 'Cache-Control': 'no-store' },
    });
  }

  return jsonResponse(request, env, { error: 'Not Found' }, 404);
};
