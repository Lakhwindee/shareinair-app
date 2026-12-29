/**
 * ShareInAir Central Security Utilities
 *
 * Provides:
 * - Cryptographic HMAC token signing/verification for anonymous sessions,
 *   room host ownership, room access (password-protected rooms), and short-lived download tokens
 * - Strict input & schema validation (room codes, filenames, ETags, path traversal confinement)
 * - Server-side MIME / magic-byte inspection and dangerous file blocking
 * - Tiered IP & account rate limiting
 * - Strict production CORS origin matching
 * - Persistent R2 Multipart Upload session tracking with automatic abandoned-upload cleanup
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

// ---------------------------------------------------------------------------
// 1. Cryptographic Signing Secret (Server-Only)
// ---------------------------------------------------------------------------
let ephemeralFallbackSecret: string | null = null;

function getSigningSecret(): string {
  const envSecret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.APP_SIGNING_SECRET?.trim() ||
    process.env.ADMIN_SECRET_KEY?.trim();

  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }

  if (!ephemeralFallbackSecret) {
    // Cryptographically random per-process fallback (never a hardcoded string)
    ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralFallbackSecret;
}

function hmacHex(purpose: string, payload: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${purpose}:${payload}`)
    .digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Perform a dummy comparison to avoid leaking length via timing
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// 2. Signed Anonymous Session Tokens (Anti-Spoofing)
// Format: anon_<24hex>.<32hex_sig>
// ---------------------------------------------------------------------------
const ANON_TOKEN_RE = /^anon_([a-f0-9]{16,40})\.([a-f0-9]{32})$/;

export function issueSignedAnonymousId(): string {
  const rawId = `anon_${crypto.randomBytes(12).toString('hex')}`;
  const sig = hmacHex('anon_id', rawId).slice(0, 32);
  return `${rawId}.${sig}`;
}

export function verifySignedAnonymousId(token?: string | null): { valid: boolean; canonicalId: string | null } {
  if (!token || typeof token !== 'string') {
    return { valid: false, canonicalId: null };
  }
  const trimmed = token.trim();
  const match = trimmed.match(ANON_TOKEN_RE);
  if (!match) {
    return { valid: false, canonicalId: null };
  }
  const rawId = `anon_${match[1]}`;
  const providedSig = match[2];
  const expectedSig = hmacHex('anon_id', rawId).slice(0, 32);
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return { valid: false, canonicalId: null };
  }
  return { valid: true, canonicalId: rawId };
}

// ---------------------------------------------------------------------------
// 3. Room Host & Access Tokens (Signed Stateless + Room-Secret Bound)
// ---------------------------------------------------------------------------
export function generateRoomHostSecret(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function createHostToken(roomCode: string, hostSecret: string): string {
  const code = roomCode.trim().toUpperCase();
  const sig = hmacHex('room_host', `${code}:${hostSecret}`).slice(0, 48);
  return `hst_${code}_${sig}`;
}

export function verifyHostToken(token: string | undefined | null, roomCode: string, hostSecret: string | undefined): boolean {
  if (!token || !hostSecret) return false;
  const expected = createHostToken(roomCode, hostSecret);
  return timingSafeEqualStr(token.trim(), expected);
}

export function createRoomAccessToken(roomCode: string, passwordVersion: string, expiresAtMs?: number): string {
  const code = roomCode.trim().toUpperCase();
  const exp = expiresAtMs || Date.now() + 24 * 60 * 60 * 1000; // 24h
  const payload = `${code}:${passwordVersion}:${exp}`;
  const sig = hmacHex('room_access', payload).slice(0, 40);
  return `rmt_${exp}_${sig}`;
}

export function verifyRoomAccessToken(
  token: string | undefined | null,
  roomCode: string,
  passwordVersion: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.trim().split('_');
  if (parts.length !== 3 || parts[0] !== 'rmt') return false;
  const exp = Number(parts[1]);
  const providedSig = parts[2];
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const code = roomCode.trim().toUpperCase();
  const expectedSig = hmacHex('room_access', `${code}:${passwordVersion}:${exp}`).slice(0, 40);
  return timingSafeEqualStr(providedSig, expectedSig);
}

export function hashPasswordSecret(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordSecret(password: string, stored: string): boolean {
  if (!password || !stored) return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derivedHex = crypto.scryptSync(password, salt, 32).toString('hex');
    return timingSafeEqualStr(derivedHex, expectedHex);
  }
  // Backward compatibility with legacy plaintext room passwords
  return timingSafeEqualStr(password, stored);
}

export function getRoomPasswordVersion(room: { roomPasswordHash?: string; roomPassword?: string }): string {
  const seed = room.roomPasswordHash || room.roomPassword || 'open';
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
}

// ---------------------------------------------------------------------------
// 4. Short-Lived Signed File Download Tokens (for browser media/anchor tags)
// ---------------------------------------------------------------------------
export function createFileDownloadToken(roomCode: string, fileId: string, ttlSeconds = 300): string {
  const code = roomCode.trim().toUpperCase();
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = hmacHex('file_dl', `${code}:${fileId}:${exp}`).slice(0, 32);
  return `${exp}.${sig}`;
}

export function verifyFileDownloadToken(token: string | undefined | null, roomCode: string, fileId: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  const providedSig = parts[1];
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const code = roomCode.trim().toUpperCase();
  const expectedSig = hmacHex('file_dl', `${code}:${fileId}:${exp}`).slice(0, 32);
  return timingSafeEqualStr(providedSig, expectedSig);
}

// ---------------------------------------------------------------------------
// 5. Strict Input, Path & File Validators
// ---------------------------------------------------------------------------
const ROOM_CODE_RE = /^[A-Z0-9_-]{3,32}$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;
const ETAG_RE = /^"?([a-fA-F0-9]{32}(-\d+)?|[a-fA-F0-9]{16,64})"?$/;

export function isValidRoomCode(code: unknown): code is string {
  if (typeof code !== 'string') return false;
  return ROOM_CODE_RE.test(code.trim().toUpperCase());
}

export function isValidFileId(fileId: unknown): fileId is string {
  if (typeof fileId !== 'string') return false;
  return FILE_ID_RE.test(fileId.trim());
}

export function isValidEtag(etag: unknown): etag is string {
  if (typeof etag !== 'string') return false;
  const trimmed = etag.trim();
  // Explicitly reject invented fallback ETags like "part-1"
  if (/^"?part-\d+"?$/i.test(trimmed)) return false;
  return ETAG_RE.test(trimmed);
}

export function sanitizeFilename(rawName: unknown, fallback = 'file'): string {
  if (typeof rawName !== 'string' || !rawName.trim()) return fallback;
  // Take only basename to strip directory traversal like ../../etc/passwd
  const base = path.basename(rawName.replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\x00-\x1F\x7F]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^\.+/, '_')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned.slice(0, 180);
}

export function sanitizeStorageSegment(raw: unknown): string {
  if (typeof raw !== 'string') return 'item';
  return raw.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 120) || 'item';
}

export function isSafeResolvedPath(baseDir: string, candidatePath: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(candidatePath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

// Blocked executable / active-content extensions that pose direct XSS or server-side execution risks
const BLOCKED_EXTENSIONS = new Set([
  '.html', '.htm', '.xhtml', '.shtml', '.svg', '.svgz',
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx',
  '.php', '.phtml', '.php5', '.jsp', '.jspx', '.asp', '.aspx', '.cgi',
  '.exe', '.msi', '.bat', '.cmd', '.com', '.scr', '.pif', '.vbs', '.vbe', '.ps1', '.sh',
  '.htaccess', '.htpasswd', '.jar', '.war',
]);

// Safe extension -> canonical MIME map (server-authoritative, never trusting arbitrary client MIME)
const SAFE_EXTENSION_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.tiff': 'image/tiff',
  '.tif': 'image/tiff',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
  '.dmg': 'application/octet-stream',
  '.iso': 'application/octet-stream',
  '.apk': 'application/vnd.android.package-archive',
  '.ipa': 'application/octet-stream',
  '.psd': 'image/vnd.adobe.photoshop',
  '.ai': 'application/postscript',
  '.fig': 'application/octet-stream',
  '.blend': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

// Inline-safe MIME types allowed for Content-Disposition: inline (never HTML/SVG/JS!)
const INLINE_SAFE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/flac',
  'audio/aac',
  'application/pdf',
  'text/plain',
]);

export function isInlineSafeMime(mime: string): boolean {
  return INLINE_SAFE_MIMES.has((mime || '').toLowerCase().split(';')[0].trim());
}

/**
 * Inspect magic bytes of an uploaded buffer to detect spoofed dangerous content
 * (e.g., HTML/SVG/PE executable disguised as .png or .pdf)
 */
export function detectMagicMime(buf?: Buffer | Uint8Array | null): string | null {
  if (!buf || buf.length < 4) return null;
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);

  // PNG
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  // JPEG
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  // GIF
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  // WebP
  if (b.length >= 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  // PDF
  if (b.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  // ZIP / Office / APK
  if (b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07)) return 'application/zip';
  // MP4 / QuickTime
  if (b.length >= 12 && b.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';
  // Windows PE executable (MZ)
  if (b[0] === 0x4d && b[1] === 0x5a) return 'application/x-msdownload';
  // ELF executable
  if (b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return 'application/x-elf';

  // Detect active HTML/SVG/Script disguised inside an uploaded file
  const headText = b.subarray(0, Math.min(512, b.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?php')
  ) {
    return 'text/html';
  }
  return null;
}

export interface FileValidationResult {
  valid: boolean;
  safeName: string;
  serverMime: string;
  reason?: string;
}

export function validateUploadedFile(
  rawFilename: string,
  _clientMime?: string,
  magicHeader?: Buffer | Uint8Array | null
): FileValidationResult {
  const safeName = sanitizeFilename(rawFilename);
  const ext = path.extname(safeName).toLowerCase();

  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      safeName,
      serverMime: 'application/octet-stream',
      reason: `File extension "${ext}" is blocked for security reasons.`,
    };
  }

  const detected = detectMagicMime(magicHeader);
  if (detected === 'text/html' || detected === 'application/x-msdownload' || detected === 'application/x-elf') {
    return {
      valid: false,
      safeName,
      serverMime: 'application/octet-stream',
      reason: 'Active script, HTML/SVG, or native executable content is not permitted.',
    };
  }

  // Server-authoritative MIME: prefer magic-detected safe type or extension map; never trust client HTML/SVG MIME
  let serverMime = SAFE_EXTENSION_MIME_MAP[ext] || 'application/octet-stream';
  if (detected && detected !== 'application/zip') {
    // Only override with magic bytes when it is a concrete media/PDF type (keep .docx/.xlsx as office MIME over zip)
    serverMime = detected;
  }

  return {
    valid: true,
    safeName,
    serverMime,
  };
}

// ---------------------------------------------------------------------------
// 6. Strict Production CORS Allowlist
// ---------------------------------------------------------------------------
const DEFAULT_ALLOWED_ORIGINS = [
  'https://shareinair.com',
  'https://www.shareinair.com',
  'https://shareinair.pages.dev',
  'https://airshare.pages.dev',
];

export function isAllowedOrigin(origin?: string | null): boolean {
  if (!origin) return true; // Same-origin or non-browser server-to-server requests
  try {
    const parsed = new URL(origin);
    const normalized = `${parsed.protocol}//${parsed.host}`.toLowerCase();

    const envOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().toLowerCase())
      .filter(Boolean);

    const appUrl = process.env.APP_URL?.trim().toLowerCase().replace(/\/$/, '');
    const allowedSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins, ...(appUrl ? [appUrl] : [])]);

    if (allowedSet.has(normalized)) return true;

    // Allow ShareInAir subdomains
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.shareinair.com')) return true;

    // Allow AI Studio preview & local dev hosts
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname.endsWith('.web.app') ||
      parsed.hostname.endsWith('.firebaseapp.com') ||
      parsed.hostname.endsWith('.shareinair.pages.dev')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 7. Rate Limiter (Sliding Window per IP / Custom Key)
// ---------------------------------------------------------------------------
interface RateWindow {
  count: number;
  resetAt: number;
}

const rateLimitStores = new Map<string, Map<string, RateWindow>>();

export function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}) {
  let store = rateLimitStores.get(options.name);
  if (!store) {
    store = new Map();
    rateLimitStores.set(options.name, store);
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = options.keyGenerator ? options.keyGenerator(req) : getClientIp(req);
    let entry = store!.get(key);

    if (!entry || now > entry.resetAt) {
      entry = { count: 1, resetAt: now + options.windowMs };
      store!.set(key, entry);
    } else {
      entry.count += 1;
    }

    // Periodic pruning to avoid memory growth
    if (store!.size > 5000) {
      for (const [k, v] of store!.entries()) {
        if (now > v.resetAt) store!.delete(k);
      }
    }

    const remaining = Math.max(0, options.maxRequests - entry.count);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > options.maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        error: options.message || 'Too many requests. Please slow down and try again shortly.',
        retryAfterSeconds: retryAfter,
      });
    }

    return next();
  };
}

export function resetRateLimiterStore(name?: string): void {
  if (name) {
    rateLimitStores.get(name)?.clear();
  } else {
    for (const s of rateLimitStores.values()) s.clear();
  }
}

// ---------------------------------------------------------------------------
// 8. Persistent R2 Multipart Upload Session Registry
// ---------------------------------------------------------------------------
export interface R2MultipartSession {
  sessionId: string;
  uploadId: string;
  r2Key: string;
  roomCode: string;
  fileId: string;
  fileName: string;
  expectedSize: number;
  mimeType: string;
  ownerId: string;
  ownerIp: string;
  maxParts: number;
  signedParts: number[];
  status: 'active' | 'completed' | 'aborted';
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

const MULTIPART_SESSIONS_FILE = path.join(process.cwd(), 'uploads', 'r2_multipart_sessions.json');
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const multipartSessionsMap = new Map<string, R2MultipartSession>();
let multipartSessionsLoaded = false;

function ensureMultipartSessionsLoaded(): void {
  if (multipartSessionsLoaded) return;
  multipartSessionsLoaded = true;
  try {
    if (fs.existsSync(MULTIPART_SESSIONS_FILE)) {
      const raw = fs.readFileSync(MULTIPART_SESSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const s of parsed) {
          if (s && s.sessionId && s.status === 'active') {
            multipartSessionsMap.set(s.sessionId, s);
          }
        }
      }
    }
  } catch {
    // Ignore corrupt cache file; start clean
  }
}

function persistMultipartSessions(): void {
  try {
    const dir = path.dirname(MULTIPART_SESSIONS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const active = Array.from(multipartSessionsMap.values()).filter((s) => s.status === 'active');
    const tmp = `${MULTIPART_SESSIONS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(active, null, 2), 'utf8');
    fs.renameSync(tmp, MULTIPART_SESSIONS_FILE);
  } catch {
    // Non-fatal in read-only runtimes
  }
}

export function createMultipartSession(params: {
  uploadId: string;
  r2Key: string;
  roomCode: string;
  fileId: string;
  fileName: string;
  expectedSize: number;
  mimeType: string;
  ownerId: string;
  ownerIp: string;
  maxParts: number;
}): R2MultipartSession {
  ensureMultipartSessionsLoaded();
  const now = Date.now();
  const sessionId = `mps_${crypto.randomBytes(16).toString('hex')}`;
  const session: R2MultipartSession = {
    sessionId,
    uploadId: params.uploadId,
    r2Key: params.r2Key,
    roomCode: params.roomCode.toUpperCase(),
    fileId: params.fileId,
    fileName: params.fileName,
    expectedSize: params.expectedSize,
    mimeType: params.mimeType,
    ownerId: params.ownerId,
    ownerIp: params.ownerIp,
    maxParts: Math.min(10000, Math.max(1, params.maxParts)),
    signedParts: [],
    status: 'active',
    createdAt: now,
    updatedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  multipartSessionsMap.set(sessionId, session);
  persistMultipartSessions();
  return session;
}

export function getMultipartSession(sessionId: string): R2MultipartSession | null {
  ensureMultipartSessionsLoaded();
  if (!sessionId || typeof sessionId !== 'string') return null;
  return multipartSessionsMap.get(sessionId.trim()) || null;
}

export function markMultipartPartSigned(sessionId: string, partNumber: number): void {
  ensureMultipartSessionsLoaded();
  const s = multipartSessionsMap.get(sessionId);
  if (!s) return;
  if (!s.signedParts.includes(partNumber)) {
    s.signedParts.push(partNumber);
  }
  s.updatedAt = Date.now();
  persistMultipartSessions();
}

export function closeMultipartSession(sessionId: string, finalStatus: 'completed' | 'aborted'): void {
  ensureMultipartSessionsLoaded();
  const s = multipartSessionsMap.get(sessionId);
  if (!s) return;
  s.status = finalStatus;
  s.updatedAt = Date.now();
  multipartSessionsMap.delete(sessionId);
  persistMultipartSessions();
}

export function getExpiredMultipartSessions(now = Date.now()): R2MultipartSession[] {
  ensureMultipartSessionsLoaded();
  const expired: R2MultipartSession[] = [];
  for (const s of multipartSessionsMap.values()) {
    if (s.status === 'active' && s.expiresAt <= now) {
      expired.push(s);
    }
  }
  return expired;
}

export function getActiveMultipartSessionCountForOwner(ownerId: string): number {
  ensureMultipartSessionsLoaded();
  let count = 0;
  for (const s of multipartSessionsMap.values()) {
    if (s.status === 'active' && s.ownerId === ownerId) count++;
  }
  return count;
}

// ---------------------------------------------------------------------------
// 9. Clean Error Sanitization (Never Expose Stack Traces / Internal Secrets)
// ---------------------------------------------------------------------------
export function sanitizePublicError(err: unknown, fallback = 'An unexpected server error occurred.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any accidental secret patterns or file paths
  if (
    /cfsk_|sk_live|sk_test|AIza|password|secret|token|\/app\/|\/Users\/|node_modules|at\s+\w+\s+\(/i.test(raw)
  ) {
    return fallback;
  }
  return raw.slice(0, 220) || fallback;
}
