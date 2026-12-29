import dotenv from "dotenv";
dotenv.config({ override: true });

import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import { createAdminRouter } from "./server/adminRoutes.ts";
import { createCashfreeRouter } from "./server/cashfreeRoutes.ts";
import {
  trackFileDownload,
  getOrCreateAnonymousUser,
  resolveSignedAnonymousSession,
  checkAnonymousQuota,
  recordAnonymousUpload,
  recordAnonymousDownload,
  recordAnonymousShare,
  checkRateLimit,
  requireAdmin,
  requireSuperAdmin,
  verifyAdminToken,
  syncRegisteredUser,
  getRegisteredUsersList,
} from "./server/adminManager.ts";
import {
  initCampaignStore,
  getAllCampaigns,
  saveCampaign,
  deleteCampaign,
  updateCampaignStatus,
  recordImpression,
  recordClick,
  saveUploadedVisual,
  saveUploadedVisualBase64,
  getCachedVisual,
} from "./server/campaignManager.ts";
import { sendRealOtpEmail, getMailConfig, saveMailConfig, sendRealEmail } from "./server/mailService.ts";
import {
  getStorageConfig,
  isR2Configured,
  uploadToCloudflareR2,
  getR2DownloadUrl,
  deleteFromCloudflareR2,
  initR2MultipartUpload,
  signR2MultipartPart,
  completeR2MultipartUpload,
  abortR2MultipartUpload,
  headR2Object,
} from "./server/storageManager.ts";
import {
  createRateLimiter,
  getClientIp,
  isAllowedOrigin,
  isValidRoomCode,
  isValidFileId,
  isValidEtag,
  sanitizeFilename,
  sanitizeStorageSegment,
  isSafeResolvedPath,
  validateUploadedFile,
  isInlineSafeMime,
  generateRoomHostSecret,
  createHostToken,
  verifyHostToken,
  createRoomAccessToken,
  verifyRoomAccessToken,
  getRoomPasswordVersion,
  hashPasswordSecret,
  verifyPasswordSecret,
  createFileDownloadToken,
  verifyFileDownloadToken,
  createMultipartSession,
  getMultipartSession,
  markMultipartPartSigned,
  closeMultipartSession,
  getExpiredMultipartSessions,
  getActiveMultipartSessionCountForOwner,
  verifySignedAnonymousId,
  sanitizePublicError,
} from "./server/securityUtils.ts";
import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";

const RANDOM_ROOM_NAMES = [
  'Cosmic Vault',
  'Swift Drop',
  'Apex Share',
  'Nebula Hub',
  'Quantum Stream',
  'Stellar Vault',
  'Horizon Drop',
  'Pulse Share',
  'Vortex Transfer',
  'Echo Vault',
  'Zenith Share',
  'Cyber Drop',
];

function getRandomRoomName(): string {
  return RANDOM_ROOM_NAMES[Math.floor(Math.random() * RANDOM_ROOM_NAMES.length)];
}

// Prevent unhandled errors or client connection aborts from terminating the server process
process.on("uncaughtException", (err) => {
  console.error("[AirShare Server] Uncaught exception prevented:", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[AirShare Server] Unhandled rejection prevented:", reason);
});

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storageEngine = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const clientFileId = req.body && typeof req.body.fileId === "string" && req.body.fileId ? req.body.fileId : "";
    const uniqueSuffix = Date.now() + (clientFileId ? `-${clientFileId}` : "-" + Math.round(Math.random() * 1e9));
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${uniqueSuffix}-${sanitizedName}`);
  }
});

const upload = multer({ 
  storage: storageEngine,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 } // 2GB limit
});

interface ServerMember {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  joinedAt: number;
  canUpload?: boolean;
  lastSeen?: number;
}

interface ServerFileInfo {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  downloadUrl?: string;
  storagePath?: string;
  thumbnailUrl?: string;
  isChunkedInFirestore?: boolean;
  chunkCount?: number;
  uploadedAt: number;
  category: 'image' | 'video' | 'audio' | 'document' | 'code' | 'archive' | 'other';
  folderName?: string;
  uploaderId?: string;
  uploaderName?: string;
  uploaderColor?: string;
}

interface ServerRoom {
  code: string;
  roomName?: string;
  isPaused: boolean;
  isEnded: boolean;
  allowMemberUploads?: boolean;
  isPasswordProtected?: boolean;
  roomPassword?: string;
  roomPasswordHash?: string;
  hostSecret?: string;
  customBranding?: any;
  planTier?: string;
  hostId?: string;
  hostName?: string;
  hostUserId?: string;
  hostEmail?: string;
  members?: ServerMember[];
  createdAt: number;
  updatedAt: number;
  sessionDurationDays?: number;
  storageLimitGb?: number;
  lastHostActivityTimestamp?: number;
  hostDisconnectedAt?: number;
  files: ServerFileInfo[];
  deletedFileIds?: string[];
}

function getRoomHostTokenFromReq(req: express.Request): string {
  return String(req.headers["x-host-token"] || req.query.hostToken || "").trim();
}

function getRoomAccessTokenFromReq(req: express.Request): string {
  return String(req.headers["x-room-token"] || req.query.roomToken || "").trim();
}

function isRequestVerifiedAdmin(req: express.Request): boolean {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith("Bearer ") ? auth.slice(7).trim() : String(req.headers["x-admin-token"] || "").trim();
  return Boolean(token && verifyAdminToken(token));
}

function isRequestVerifiedHost(room: ServerRoom, req: express.Request): boolean {
  if (isRequestVerifiedAdmin(req)) return true;
  if (!room.hostSecret) return false;
  const token = getRoomHostTokenFromReq(req);
  return verifyHostToken(token, room.code, room.hostSecret);
}

function hasRoomReadAccess(room: ServerRoom, req: express.Request): boolean {
  if (isRequestVerifiedAdmin(req)) return true;
  if (isRequestVerifiedHost(room, req)) return true;
  const hasPassword = Boolean(room.isPasswordProtected && (room.roomPasswordHash || room.roomPassword));
  if (!hasPassword) return true;
  const token = getRoomAccessTokenFromReq(req);
  if (verifyRoomAccessToken(token, room.code, getRoomPasswordVersion(room))) return true;
  // Also allow explicit password passed in header for API clients
  const headerPass = String(req.headers["x-room-password"] || "").trim();
  if (headerPass && verifyPasswordSecret(headerPass, room.roomPasswordHash || room.roomPassword || "")) {
    return true;
  }
  return false;
}

function hasRoomUploadAccess(room: ServerRoom, req: express.Request): boolean {
  if (!hasRoomReadAccess(room, req)) return false;
  if (isRequestVerifiedHost(room, req)) return true;
  if (room.allowMemberUploads === true) return true;
  return false;
}

function attachSignedDownloadTokensIfProtected(room: ServerRoom, files: ServerFileInfo[]): ServerFileInfo[] {
  const isProtected = Boolean(room.isPasswordProtected && (room.roomPasswordHash || room.roomPassword));
  return files.map((f) => {
    const baseDl = `/api/rooms/${room.code}/files/${f.id}/download`;
    const downloadUrl = isProtected
      ? `${baseDl}?dlToken=${encodeURIComponent(createFileDownloadToken(room.code, f.id, 300))}`
      : (f.downloadUrl && !f.downloadUrl.startsWith("/uploads/") ? f.downloadUrl : baseDl);
    return {
      ...f,
      downloadUrl,
    };
  });
}

async function cleanupRoomFileObject(file: ServerFileInfo): Promise<void> {
  if ((file as any).r2Key) {
    await deleteFromCloudflareR2(String((file as any).r2Key)).catch(() => {});
  }
  if (file.storagePath && !file.storagePath.startsWith("r2:") && isSafeResolvedPath(uploadsDir, file.storagePath)) {
    if (fs.existsSync(file.storagePath)) {
      try { fs.unlinkSync(file.storagePath); } catch {}
    }
  }
}

const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  const digits = "0123456789";
  let result = "";
  // 6 characters MUST BE numbers (0-9)
  for (let i = 0; i < 6; i++) {
    result += digits.charAt(Math.floor(Math.random() * digits.length));
  }
  // Ensure uniqueness among currently active rooms
  if (rooms.has(result) && !rooms.get(result)!.isEnded) {
    return generateRoomCode();
  }
  return result;
}

function sanitizeMembers(members?: ServerMember[]): any[] {
  if (!members) return [];
  return members.map((m) => ({ ...m }));
}

// Disk persistence path for active rooms
const ROOMS_DATA_PATH = path.join(uploadsDir, "rooms_data.json");

// Deduplicate files by ID, downloadUrl, storagePath, or exact name + size
function deduplicateServerFiles(existing: ServerFileInfo[], incoming: ServerFileInfo[], deletedFileIds?: string[]): ServerFileInfo[] {
  const delSet = new Set(deletedFileIds || []);
  const list = existing.filter(f => !delSet.has(f.id));
  for (const item of incoming) {
    if (delSet.has(item.id)) continue;
    const idx = list.findIndex(f => 
      f.id === item.id ||
      (f.downloadUrl && item.downloadUrl && f.downloadUrl === item.downloadUrl) ||
      (f.storagePath && item.storagePath && f.storagePath === item.storagePath) ||
      (f.name === item.name && Number(f.size) === Number(item.size))
    );
    if (idx >= 0) {
      const ex = list[idx];
      const exReady = Boolean(ex.downloadUrl || (ex as any).r2Key || ex.storagePath || ex.dataUrl || ex.isChunkedInFirestore || Number((ex as any).uploadProgress) >= 100 || (ex as any).isUploading === false);
      const itemReady = Boolean(item.downloadUrl || (item as any).r2Key || item.storagePath || item.dataUrl || item.isChunkedInFirestore || Number((item as any).uploadProgress) >= 100 || (item as any).isUploading === false);
      const isDone = exReady || itemReady;
      list[idx] = {
        ...ex,
        ...item,
        id: item.id || ex.id,
        downloadUrl: item.downloadUrl || ex.downloadUrl,
        storagePath: ex.storagePath || item.storagePath,
        r2Key: (ex as any).r2Key || (item as any).r2Key,
        dataUrl: item.dataUrl || ex.dataUrl,
        thumbnailUrl: item.thumbnailUrl || ex.thumbnailUrl,
        isChunkedInFirestore: Boolean(item.isChunkedInFirestore || ex.isChunkedInFirestore),
        chunkCount: Number(item.chunkCount || ex.chunkCount || 0),
        uploadedAt: ex.uploadedAt || item.uploadedAt,
        uploaderId: item.uploaderId || ex.uploaderId,
        uploaderName: item.uploaderName || ex.uploaderName,
        uploaderColor: item.uploaderColor || ex.uploaderColor,
        isUploading: isDone ? false : Boolean((item as any).isUploading),
        uploadProgress: isDone ? 100 : Number((item as any).uploadProgress ?? 0),
      } as ServerFileInfo;
    } else {
      list.push(item);
    }
  }
  return list;
}

function cleanFileDuplicates(files: ServerFileInfo[]): ServerFileInfo[] {
  const unique: ServerFileInfo[] = [];
  for (const f of files) {
    const idx = unique.findIndex(u => 
      u.id === f.id ||
      (u.downloadUrl && f.downloadUrl && u.downloadUrl === f.downloadUrl) ||
      (u.storagePath && f.storagePath && u.storagePath === f.storagePath) ||
      (u.name === f.name && Number(u.size) === Number(f.size))
    );
    if (idx >= 0) {
      unique[idx] = {
        ...unique[idx],
        ...f,
        id: f.uploaderName ? f.id : unique[idx].id,
        downloadUrl: f.downloadUrl || unique[idx].downloadUrl,
        storagePath: f.storagePath || unique[idx].storagePath,
        dataUrl: f.dataUrl || unique[idx].dataUrl,
        thumbnailUrl: f.thumbnailUrl || unique[idx].thumbnailUrl,
        isChunkedInFirestore: Boolean(f.isChunkedInFirestore || unique[idx].isChunkedInFirestore),
        chunkCount: Number(f.chunkCount || unique[idx].chunkCount || 0),
        uploadedAt: unique[idx].uploadedAt || f.uploadedAt,
        uploaderId: f.uploaderId || unique[idx].uploaderId,
        uploaderName: f.uploaderName || unique[idx].uploaderName,
        uploaderColor: f.uploaderColor || unique[idx].uploaderColor,
      };
    } else {
      unique.push(f);
    }
  }
  return unique;
}

function ensureHostInRoom(
  room: ServerRoom,
  preferredHostId?: string,
  preferredHostName?: string,
  preferredHostColor?: string
): void {
  if (!room.members) {
    room.members = [];
  }
  const hostId = preferredHostId || room.hostId || "host";
  const hostName = preferredHostName || room.hostName || "Host";
  const hostColor = preferredHostColor || "sky";

  room.hostId = hostId;
  room.hostName = hostName;

  // 1. Remove all duplicate hosts or host-like entries
  const nonHostMembers = room.members.filter(
    (m) => !m.isHost && m.id !== "host" && m.id !== hostId
  );

  // 2. Insert exactly one clean, authoritative Host entry at the beginning
  const singleHost: ServerMember = {
    id: hostId,
    name: hostName,
    color: hostColor,
    isHost: true,
    joinedAt: room.createdAt || Date.now(),
    canUpload: true,
    lastSeen: Date.now(),
  };

  room.members = [singleHost, ...nonHostMembers];
}

function pruneStaleMembers(room: ServerRoom): boolean {
  if (!room.members) return false;
  const now = Date.now();
  const STALE_TIMEOUT = 120000; // 2 minutes of silence = disconnected/left
  const initialLength = room.members.length;
  room.members = room.members.filter((m) => {
    if (m.isHost || m.id === "host" || m.id === room.hostId) return true;
    // Never prune members who have uploaded files in this session
    if (room.files && room.files.some((f) => f.uploaderId === m.id)) return true;
    if (m.lastSeen && m.lastSeen > 0 && (now - m.lastSeen > STALE_TIMEOUT)) {
      return false;
    }
    return true;
  });
  ensureHostInRoom(room);
  return room.members.length !== initialLength;
}

function loadRoomsFromDisk(): void {
  try {
    if (fs.existsSync(ROOMS_DATA_PATH)) {
      const content = fs.readFileSync(ROOMS_DATA_PATH, "utf-8");
      const list: ServerRoom[] = JSON.parse(content);
      if (Array.isArray(list)) {
        for (const r of list) {
          if (r && r.code) {
            const existingInMemory = rooms.get(r.code);
            if (existingInMemory) {
              const combinedFiles = deduplicateServerFiles(r.files || [], existingInMemory.files || [], r.deletedFileIds);
              r.files = combinedFiles;
            }
            if (Array.isArray(r.files)) {
              if (r.deletedFileIds && r.deletedFileIds.length > 0) {
                const delSet = new Set(r.deletedFileIds);
                r.files = r.files.filter((f) => !delSet.has(f.id));
              }
              r.files = cleanFileDuplicates(r.files);
            }
            ensureHostInRoom(r);
            rooms.set(r.code, r);
          }
        }
      }
    }
  } catch (err) {
    console.warn("Could not load rooms from disk:", err);
  }
}

function saveRoomsToDisk(): void {
  try {
    // Clean deleted files from all in-memory rooms prior to persisting
    for (const room of rooms.values()) {
      if (room.deletedFileIds && room.deletedFileIds.length > 0) {
        const delSet = new Set(room.deletedFileIds);
        room.files = (room.files || []).filter((f) => !delSet.has(f.id));
      }
      if (Array.isArray(room.files)) {
        room.files = cleanFileDuplicates(room.files);
      }
    }
    const list = Array.from(rooms.values());
    fs.writeFileSync(ROOMS_DATA_PATH, JSON.stringify(list, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not save rooms to disk:", err);
  }
}

function getOrLoadRoom(code: string): ServerRoom | undefined {
  const normCode = (code || "").trim().toUpperCase();
  if (!normCode) return undefined;
  let room = rooms.get(normCode);
  if (!room) {
    loadRoomsFromDisk();
    room = rooms.get(normCode);
  }
  return room;
}

// Active Server-Sent Events (SSE) connections for multi-device zero-latency sync
const roomClients = new Map<string, Set<express.Response>>();

function broadcastToRoom(code: string, eventType: string, payload: any): void {
  const normCode = (code || "").trim().toUpperCase();
  if (!normCode) return;
  const clients = roomClients.get(normCode);
  if (!clients || clients.size === 0) return;
  const data = JSON.stringify({ type: eventType, roomCode: normCode, ...payload, timestamp: Date.now() });
  const message = `event: ${eventType}\ndata: ${data}\n\n`;
  for (const client of Array.from(clients)) {
    try {
      client.write(message);
    } catch {
      clients.delete(client);
    }
  }
}

// 24 hours timeout for abandoned empty rooms so host and receivers have plenty of time to connect
const EMPTY_ROOM_INACTIVITY_LIMIT_MS = 24 * 60 * 60 * 1000;

// Track expired/deleted room codes to return immediate 410 Gone
const expiredEmptyRooms = new Set<string>();

/**
 * Checks if a room has 0 files uploaded and has been completely abandoned for > 24 hours.
 */
function isRoomAbandonedEmpty(room: ServerRoom): boolean {
  if (!room || room.isEnded) return false;
  if (room.code === "AIR888") return false; // Preserve demo room

  // Only applies to rooms with ZERO files uploaded
  const fileCount = Array.isArray(room.files) ? room.files.length : 0;
  if (fileCount > 0) {
    room.hostDisconnectedAt = undefined;
    return false;
  }

  // Check if there are active connected SSE clients (e.g. host or peer viewing room)
  const clients = roomClients.get(room.code);
  const activeClientsCount = clients ? clients.size : 0;
  if (activeClientsCount > 0) {
    room.lastHostActivityTimestamp = Date.now();
    room.hostDisconnectedAt = undefined;
    return false;
  }

  const now = Date.now();
  if (!room.hostDisconnectedAt) {
    return false;
  }

  const elapsed = now - room.hostDisconnectedAt;
  return elapsed >= EMPTY_ROOM_INACTIVITY_LIMIT_MS;
}

/**
 * Expires an abandoned empty room after extended inactivity.
 */
function expireAbandonedEmptyRoom(code: string): void {
  const normCode = (code || "").trim().toUpperCase();
  const room = rooms.get(normCode);
  if (!room) return;

  console.log(`[Auto-Removal] Empty room #${normCode} had 0 files and was inactive. Expiring room.`);

  room.isEnded = true;
  expiredEmptyRooms.add(normCode);
  rooms.delete(normCode);

  const roomDir = path.join(uploadsDir, normCode);
  if (fs.existsSync(roomDir)) {
    try {
      fs.rmSync(roomDir, { recursive: true, force: true });
    } catch {}
  }

  saveRoomsToDisk();

  broadcastToRoom(normCode, "room_ended", {
    code: normCode,
    isEnded: true,
    reason: "empty_room_timeout",
    message: "This room session has expired."
  });
}

/**
 * Checks room expiration based on session duration.
 * Returns true if room is ended/expired.
 */
function checkRoomExpiration(room: ServerRoom): boolean {
  if (!room) return true;
  if (room.code === "AIR888") return false; // Preserve demo room

  // Check session duration days
  const now = Date.now();
  const durationDays = room.sessionDurationDays && room.sessionDurationDays > 0 ? room.sessionDurationDays : 1;
  const durationMs = durationDays * 24 * 60 * 60 * 1000;
  if (now - (room.createdAt || now) > durationMs) {
    room.isEnded = true;
    return true;
  }

  return false;
}

// Background cleanup interval checking for abandoned empty rooms every 15 seconds
// And purge expired files based on Auto-Delete Days policy to prevent storage accumulation
setInterval(async () => {
  let changed = false;
  for (const [code, room] of Array.from(rooms.entries())) {
    if (isRoomAbandonedEmpty(room)) {
      expireAbandonedEmptyRoom(code);
      changed = true;
    }
  }

  // Auto-expiry cleanup for files older than autoDeleteDays
  try {
    const storageCfg = getStorageConfig();
    const expiryDays = storageCfg.autoDeleteDays || 3;
    const expiryMs = expiryDays * 24 * 60 * 60 * 1000;
    const now = Date.now();

    for (const [code, room] of Array.from(rooms.entries())) {
      if (code === "AIR888") continue; // keep demo room intact
      const filesBefore = room.files.length;
      const survivingFiles: ServerFileInfo[] = [];

      for (const file of room.files) {
        const fileAge = now - (file.uploadedAt || room.createdAt || now);
        if (fileAge > expiryMs) {
          // File has expired, delete local file if present
          if (file.storagePath && fs.existsSync(file.storagePath)) {
            try { fs.unlinkSync(file.storagePath); } catch {}
          }
          // Delete from Cloudflare R2 if applicable
          if ((file as any).r2Key) {
            deleteFromCloudflareR2((file as any).r2Key).catch(() => {});
          }
          changed = true;
        } else {
          survivingFiles.push(file);
        }
      }

      if (survivingFiles.length !== filesBefore) {
        room.files = survivingFiles;
        room.updatedAt = Date.now();
        changed = true;
      }
    }
  } catch (cleanErr) {
    console.warn('[StorageEngine] Auto-cleanup check notice:', cleanErr);
  }

  if (changed) {
    saveRoomsToDisk();
  }
}, 15000);

// Load previously active rooms from disk on server startup
loadRoomsFromDisk();

// Seed sample room for immediate discovery and testing if desired
const demoCode = "AIR888";
expiredEmptyRooms.delete(demoCode);
const existingDemo = rooms.get(demoCode);
if (existingDemo) {
  existingDemo.isEnded = false;
  existingDemo.createdAt = Date.now();
  existingDemo.updatedAt = Date.now();
} else {
  rooms.set(demoCode, {
    code: demoCode,
    isPaused: false,
    isEnded: false,
    createdAt: Date.now() - 1000 * 60 * 15,
    updatedAt: Date.now() - 1000 * 60 * 15,
    files: [
      {
        id: "demo-doc-1",
        name: "Welcome_to_AirShare_Quickstart.pdf",
        size: 142800,
        type: "application/pdf",
        uploadedAt: Date.now() - 1000 * 60 * 10,
        category: "document",
        dataUrl: "data:application/pdf;base64,JVBERi0xLjQKJcTl8uXrp/Og0MTGCjQgMCBvYmoKPDwKL0tpZHMgWyAzIDAgUiBdCi9Db3VudCAxCj4+CmVuZG9iagoxIDAgb2JqCjw8Ci9UeXBlIC9DYXRhbG9nCi9QYWdlcyA0IDAgUgo+PgplbmRvYmoKMyAwIG9iago8PAovVHlwZSAvUGFnZQovUGFyZW50IDQgMCBSCi9NZWRpYUJveCBbIDAgMCA1OTUgODQyIF0KL0NvbnRlbnRzIDUgMCBSCi9SZXNvdXJjZXMgPDwKL0ZvbnQgPDwKL0YxIDYgMCBSCj4+Cj4+Cj4+CmVuZG9iag=="
      },
      {
        id: "demo-code-2",
        name: "airshare-config.json",
        size: 450,
        type: "application/json",
        uploadedAt: Date.now() - 1000 * 60 * 5,
        category: "code",
        dataUrl: "data:application/json;base64," + Buffer.from(JSON.stringify({
          appName: "AirShare",
          protocol: "Real-time 6-digit drop",
          maxSyncSize: "15MB per file",
          features: ["zero-login", "instant-drop", "cross-device", "instant-preview"]
        }, null, 2)).toString("base64")
      }
    ]
  });
}

async function startServer() {
  const app = express();
  const args = process.argv.slice(2);
  const portIndex = args.indexOf('--port');
  const portArg = portIndex !== -1 && args[portIndex + 1] ? Number(args[portIndex + 1]) : null;
  const PORT = portArg || (process.env.NODE_ENV === 'development' ? 3000 : (Number(process.env.PORT) || 3000));

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  // POST /api/gemini/analyze-wallpaper-theme - Analyze wallpaper theme and return adaptive transparent header theme
  app.post("/api/gemini/analyze-wallpaper-theme", express.json({ limit: "10mb" }), async (req, res) => {
    try {
      const { title, category } = req.body;
      const cleanTitle = (title || '').toLowerCase();
      const cleanCat = (category || '').toLowerCase();

      let accent = '#38bdf8';
      let bg = 'rgba(15, 23, 42, 0.35)';
      let border = 'rgba(255, 255, 255, 0.15)';

      if (cleanTitle.includes('kyoto') || cleanTitle.includes('golden') || cleanCat.includes('nature') || cleanTitle.includes('pagoda')) {
        accent = '#fbbf24';
        bg = 'rgba(20, 15, 10, 0.4)';
        border = 'rgba(251, 191, 36, 0.25)';
      } else if (cleanTitle.includes('neon') || cleanTitle.includes('cyber') || cleanCat.includes('abstract')) {
        accent = '#f43f5e';
        bg = 'rgba(15, 10, 25, 0.4)';
        border = 'rgba(244, 63, 94, 0.25)';
      } else if (cleanTitle.includes('ocean') || cleanTitle.includes('blue') || cleanCat.includes('minimal')) {
        accent = '#38bdf8';
        bg = 'rgba(10, 20, 35, 0.4)';
        border = 'rgba(56, 189, 248, 0.25)';
      }

      try {
        const prompt = `Generate a matching transparent glassmorphism header theme for wallpaper titled "${title || 'Wallpaper'}" (Category: "${category || 'art'}"). Return JSON with bgRgba, borderColor, textColor ("#ffffff"), accentColor, glassGlow.`;
        const response = await ai.models.generateContent({
          model: "gemini-3.8-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bgRgba: { type: Type.STRING },
                borderColor: { type: Type.STRING },
                textColor: { type: Type.STRING },
                accentColor: { type: Type.STRING },
                glassGlow: { type: Type.STRING }
              },
              required: ["bgRgba", "borderColor", "textColor", "accentColor"]
            }
          }
        });
        if (response && response.text) {
          const jsonTheme = JSON.parse(response.text.trim());
          return res.json(jsonTheme);
        }
      } catch (aiErr: any) {
        // Graceful fallback on quota / rate limit
      }

      res.json({
        bgRgba: bg,
        borderColor: border,
        textColor: "#ffffff",
        accentColor: accent,
        glassGlow: "0 8px 32px rgba(0, 0, 0, 0.3)"
      });
    } catch (err: any) {
      res.json({
        bgRgba: "rgba(15, 23, 42, 0.35)",
        borderColor: "rgba(255, 255, 255, 0.12)",
        textColor: "#ffffff",
        accentColor: "#38bdf8",
        glassGlow: "0 8px 32px rgba(0, 0, 0, 0.2)"
      });
    }
  });

  // Trust reverse proxy so client IP and protocol are accurate
  app.set("trust proxy", true);

  // Production Security Headers (allow AI Studio Preview iframe on *.run.app / localhost)
  app.use((req, res, next) => {
    const host = String(req.headers.host || req.hostname || "").toLowerCase();
    const isAiStudioOrLocal =
      process.env.NODE_ENV !== "production" ||
      host.includes("localhost") ||
      host.includes("127.0.0.1") ||
      host.endsWith(".run.app") ||
      host.includes(".run.app:");

    res.setHeader("X-Content-Type-Options", "nosniff");
    if (isAiStudioOrLocal) {
      res.setHeader(
        "Content-Security-Policy",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
      );
    } else {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
    }
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  // In-Memory Rate Limiting Tracker
  const ipRateLimitMap = new Map<string, { count: number; resetAt: number }>();
  function checkRateLimitGuard(key: string, maxHits: number, windowMs: number): boolean {
    const now = Date.now();
    const record = ipRateLimitMap.get(key);
    if (!record || now > record.resetAt) {
      ipRateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    record.count += 1;
    if (record.count > maxHits) {
      return false;
    }
    return true;
  }

  // Periodic cleanup for rate limit records
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of ipRateLimitMap.entries()) {
      if (now > v.resetAt) {
        ipRateLimitMap.delete(k);
      }
    }
  }, 60 * 1000);

  // Blocked dangerous executable extensions
  const BLOCKED_FILE_EXTENSIONS = new Set([
    '.exe', '.bat', '.cmd', '.sh', '.vbs', '.scr', '.msi', '.php', '.phtml', '.php3', '.php4', '.php5',
    '.cgi', '.pl', '.py', '.jar', '.com', '.gadget', '.hta', '.cpl', '.msc', '.wsf', '.vb'
  ]);

  function isBlockedFileType(filename: string): boolean {
    const ext = path.extname(filename || '').toLowerCase();
    return BLOCKED_FILE_EXTENSIONS.has(ext);
  }

  // Strict CORS, Security Headers & Keep-Alive (Production allowlist — never wildcard on authenticated routes)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (isAllowedOrigin(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
      } else if (req.method === "OPTIONS") {
        return res.status(403).json({ error: "Origin not allowed by CORS policy." });
      }
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization, x-admin-token, x-anonymous-user-id, x-host-token, x-room-token, x-room-password, x-folder-name, x-client-version, x-is-host, x-uploader-id, x-uploader-name, x-uploader-color, x-file-id, x-file-name, x-file-size, x-mime-type, x-chunk-index, x-total-chunks, x-chunk-offset, Range"
    );
    res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Content-Disposition, X-RateLimit-Remaining");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("X-XSS-Protection", "0");
    if (req.secure || req.headers["x-forwarded-proto"] === "https") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    res.setHeader("Connection", "keep-alive");
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    next();
  });

  // Liveness / readiness probe endpoints for Cloud Run health checks
  app.get("/health", (_req, res) => {
    res.status(200).send("OK");
  });
  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "healthy", timestamp: Date.now() });
  });

  // Strict global body size limit (2MB) with rawBody preservation for Cashfree webhook HMAC verification
  app.use(express.json({
    limit: "2mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString('utf-8');
    }
  }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));

  // Public visual assets ONLY for advertiser campaign wallpapers (private room uploads are NEVER served publicly!)
  app.get("/uploads/campaigns/:filename", (req, res) => {
    const filename = sanitizeFilename(req.params.filename.split('?')[0]);
    if (!filename || filename.includes('..') || filename.includes('\0')) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    const cached = getCachedVisual(filename);
    if (cached) {
      res.setHeader("Content-Type", isInlineSafeMime(cached.mimeType) ? cached.mimeType : "image/jpeg");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(cached.buffer);
    }
    const campaignsDir = path.join(uploadsDir, 'campaigns');
    const diskPath = path.resolve(campaignsDir, filename);
    if (isSafeResolvedPath(campaignsDir, diskPath) && fs.existsSync(diskPath)) {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.sendFile(diskPath);
    }
    return res.redirect('https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop');
  });

  // Block direct unauthenticated access to private room files in /uploads/*
  app.all("/uploads/*", (_req, res) => {
    res.status(403).json({
      error: "Direct access to private upload storage is disabled. Use authorized room download endpoints.",
    });
  });

  // Production-Ready AirShare Admin Panel API
  app.use("/api/admin", createAdminRouter(rooms, saveRoomsToDisk, broadcastToRoom, uploadsDir));

  // Cashfree Payment Gateway API
  app.use("/api/payments/cashfree", createCashfreeRouter());
  app.use("/api/cashfree", createCashfreeRouter());


  // Strictly resolve disk path ONLY for an already-authorized ServerFileInfo belonging to the room
  function findDiskFileForAuthorizedRoomFile(file: ServerFileInfo): string | null {
    if (!file) return null;
    if (file.storagePath && !file.storagePath.startsWith("r2:")) {
      const candidate = path.resolve(file.storagePath);
      if (isSafeResolvedPath(uploadsDir, candidate) && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    if (file.downloadUrl && file.downloadUrl.startsWith("/uploads/")) {
      const fn = path.basename(file.downloadUrl.split("?")[0]);
      if (fn && !fn.includes("..") && !fn.includes("\0")) {
        const candidate = path.resolve(uploadsDir, fn);
        if (isSafeResolvedPath(uploadsDir, candidate) && fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
    return null;
  }

  function hasRoomFileDownloadAuthorization(room: ServerRoom, fileId: string, req: express.Request): boolean {
    if (hasRoomReadAccess(room, req)) return true;
    const dlToken = String(req.query.dlToken || req.headers["x-download-token"] || "").trim();
    if (dlToken && verifyFileDownloadToken(dlToken, room.code, fileId)) return true;
    return false;
  }

  const r2InitLimiter = createRateLimiter({
    name: "r2_multipart_init",
    windowMs: 15 * 60 * 1000,
    maxRequests: 60,
    message: "Too many multipart upload initializations. Please wait a moment.",
  });

  const r2SignPartLimiter = createRateLimiter({
    name: "r2_multipart_sign",
    windowMs: 5 * 60 * 1000,
    maxRequests: 1500,
    message: "Too many part signing requests. Please slow down.",
  });

  const r2CompleteLimiter = createRateLimiter({
    name: "r2_multipart_complete",
    windowMs: 15 * 60 * 1000,
    maxRequests: 120,
    message: "Too many multipart completion requests.",
  });

  const downloadLimiter = createRateLimiter({
    name: "room_file_download",
    windowMs: 5 * 60 * 1000,
    maxRequests: 240,
    message: "Too many file download requests. Please wait a moment.",
  });

  // Periodic abandoned R2 multipart cleanup (aborts orphaned uploads older than 2 hours)
  setInterval(async () => {
    try {
      const expired = getExpiredMultipartSessions();
      for (const s of expired) {
        await abortR2MultipartUpload(s.r2Key, s.uploadId).catch(() => {});
        closeMultipartSession(s.sessionId, "aborted");
      }
    } catch {}
  }, 15 * 60 * 1000);

  // Dedicated download endpoint with Strict Room Ownership, Password/Token Auth & Anti-IDOR Protection
  app.get("/api/rooms/:code/files/:fileId/download", downloadLimiter, async (req, res) => {
    const rawCode = req.params.code ? String(req.params.code).trim().toUpperCase() : "";
    const fileId = String(req.params.fileId || "").trim();

    if (!isValidRoomCode(rawCode) || !isValidFileId(fileId)) {
      return res.status(400).json({ error: "Invalid room code or file identifier" });
    }

    const room = getOrLoadRoom(rawCode);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (room.isEnded || checkRoomExpiration(room)) {
      return res.status(410).json({ error: "This room session has expired or been closed", isEnded: true });
    }

    // Enforce room password / room-token / signed dlToken authorization
    if (!hasRoomFileDownloadAuthorization(room, fileId, req)) {
      return res.status(403).json({
        error: "Unauthorized: valid room access or password authentication is required to download this file.",
        requiresPassword: Boolean(room.isPasswordProtected),
      });
    }

    const isVerifiedHost = isRequestVerifiedHost(room, req);
    if (room.isPaused && !isVerifiedHost) {
      return res.status(403).json({
        error: "File transfers and downloads are currently paused by the room host",
        isPaused: true,
      });
    }

    // Strict room-to-file binding: file MUST exist inside THIS room's files array (blocks cross-room IDOR!)
    const file = (room.files || []).find((f) => f.id === fileId);
    if (!file) {
      return res.status(404).json({ error: "File not found in this room" });
    }

    const safeDownloadName = sanitizeFilename(file.name || "download");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    if ((file as any).r2Key) {
      try {
        // Short-lived (5-minute) presigned R2 URL issued strictly AFTER authorization
        const presignedUrl = await getR2DownloadUrl((file as any).r2Key, safeDownloadName, false, file.type, 300);
        if (presignedUrl) {
          trackFileDownload(file.id, file.size || 0);
          return res.redirect(302, presignedUrl);
        }
      } catch {
        // Fallback to disk below if present
      }
    }

    const diskPath = findDiskFileForAuthorizedRoomFile(file);
    if (diskPath) {
      try {
        const stat = fs.statSync(diskPath);
        trackFileDownload(file.id, file.size || stat.size || 0);
      } catch {}
      res.setHeader("Content-Type", "application/octet-stream");
      return res.download(diskPath, safeDownloadName);
    }

    if (file.dataUrl && file.dataUrl.startsWith("data:")) {
      try {
        const matches = file.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const buffer = Buffer.from(matches[2], "base64");
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="${safeDownloadName.replace(/"/g, "_")}"; filename*=UTF-8''${encodeURIComponent(safeDownloadName)}`
          );
          trackFileDownload(file.id, buffer.length);
          return res.send(buffer);
        }
      } catch {}
    }

    return res.status(404).json({ error: "File binary not available on server" });
  });

  // Dedicated inline file preview endpoint with Strict Room Auth, Anti-IDOR & Safe Content-Type Enforcement
  app.get("/api/rooms/:code/files/:fileId/view", downloadLimiter, async (req, res) => {
    const rawCode = req.params.code ? String(req.params.code).trim().toUpperCase() : "";
    const fileId = String(req.params.fileId || "").trim();

    if (!isValidRoomCode(rawCode) || !isValidFileId(fileId)) {
      return res.status(400).json({ error: "Invalid room code or file identifier" });
    }

    const room = getOrLoadRoom(rawCode);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (room.isEnded || checkRoomExpiration(room)) {
      return res.status(410).json({ error: "This room session has expired or been closed", isEnded: true });
    }

    if (!hasRoomFileDownloadAuthorization(room, fileId, req)) {
      return res.status(403).json({
        error: "Unauthorized: valid room access or password authentication is required to preview this file.",
        requiresPassword: Boolean(room.isPasswordProtected),
      });
    }

    const isVerifiedHost = isRequestVerifiedHost(room, req);
    if (room.isPaused && !isVerifiedHost) {
      return res.status(403).json({ error: "Room is paused by host", isPaused: true });
    }

    const file = (room.files || []).find((f) => f.id === fileId);
    if (!file) {
      return res.status(404).json({ error: "File not found in this room" });
    }

    const safeName = sanitizeFilename(file.name || "file");
    const validated = validateUploadedFile(safeName, file.type);
    const safeMime = isInlineSafeMime(validated.serverMime) ? validated.serverMime : "application/octet-stream";
    const allowInline = isInlineSafeMime(safeMime);

    if ((file as any).r2Key) {
      try {
        const inlineR2Url = await getR2DownloadUrl((file as any).r2Key, safeName, allowInline, safeMime, 300);
        if (inlineR2Url) {
          return res.redirect(302, inlineR2Url);
        }
      } catch {}
    }

    const diskPath = findDiskFileForAuthorizedRoomFile(file);
    if (diskPath) {
      const stat = fs.statSync(diskPath);
      const fileSize = stat.size;

      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", safeMime);
      res.setHeader(
        "Content-Disposition",
        `${allowInline ? "inline" : "attachment"}; filename="${safeName.replace(/"/g, "_")}"`
      );

      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

        if (isNaN(start) || isNaN(end) || start < 0 || start >= fileSize || end >= fileSize || start > end) {
          return res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
        }

        const chunksize = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        res.setHeader("Content-Length", chunksize);

        const stream = fs.createReadStream(diskPath, { start, end });
        stream.on("error", () => {
          if (!res.headersSent) res.status(500).end();
        });
        return stream.pipe(res);
      }

      res.setHeader("Content-Length", fileSize);
      const stream = fs.createReadStream(diskPath);
      stream.on("error", () => {
        if (!res.headersSent) res.status(500).end();
      });
      return stream.pipe(res);
    }

    if (file.dataUrl && file.dataUrl.startsWith("data:")) {
      try {
        const matches = file.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const buffer = Buffer.from(matches[2], "base64");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Content-Type", safeMime);
          res.setHeader("Content-Disposition", `${allowInline ? "inline" : "attachment"}; filename="${safeName.replace(/"/g, "_")}"`);
          return res.send(buffer);
        }
      } catch {}
    }

    return res.status(404).json({ error: "File preview not found" });
  });

  // Storage Engine Capabilities Discovery
  app.get("/api/storage/capabilities", (_req, res) => {
    const cfg = getStorageConfig();
    res.json({
      success: true,
      provider: cfg.provider,
      directR2: isR2Configured(),
      recommendedChunkBytes: 16 * 1024 * 1024,
      maxDirectFileBytes: 10 * 1024 * 1024 * 1024,
    });
  });

  // HARDENED: Arbitrary storageKey R2 download proxy is DISABLED to prevent bucket-wide IDOR.
  // All private room file downloads must be authorized through /api/rooms/:code/files/:fileId/download.
  app.get("/api/storage/r2/download/*", (_req, res) => {
    return res.status(403).json({
      error: "Direct R2 storage key access is disabled for security. Use /api/rooms/:code/files/:fileId/download.",
    });
  });

  // Helper: Resolve verified owner identity for R2 multipart uploads (never trusts spoofed anonymous IDs)
  function resolveMultipartOwner(req: express.Request): {
    ok: boolean;
    ownerId: string;
    ip: string;
    status?: number;
    error?: string;
  } {
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "";
    const anonHeader = (req.headers["x-anonymous-user-id"] as string) || (req.body?.anonymousUserId as string);
    const sessionCheck = resolveSignedAnonymousSession(anonHeader, ip, ua, false);
    if (!sessionCheck.ok) {
      return {
        ok: false,
        ownerId: "",
        ip,
        status: sessionCheck.forgedAttempt ? 401 : 401,
        error: sessionCheck.error || "Valid signed anonymous session required. Call GET /api/anonymous/session first.",
      };
    }
    return {
      ok: true,
      ownerId: sessionCheck.canonicalId,
      ip,
    };
  }

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 1. Init (Server-controlled sessionId, r2Key & uploadId)
  app.post("/api/storage/r2/multipart/init", r2InitLimiter, async (req, res) => {
    try {
      if (!isR2Configured()) {
        return res.status(400).json({ error: "Cloudflare R2 direct storage is not configured" });
      }

      const owner = resolveMultipartOwner(req);
      if (!owner.ok) {
        return res.status(owner.status || 401).json({ error: owner.error });
      }

      const { roomCode, fileName, fileSize, mimeType } = req.body || {};
      const cleanCode = String(roomCode || "").trim().toUpperCase();
      if (!isValidRoomCode(cleanCode)) {
        return res.status(400).json({ error: "Invalid room code format" });
      }

      const room = getOrLoadRoom(cleanCode);
      if (!room) {
        return res.status(404).json({ error: "Room not found" });
      }
      if (room.isEnded || checkRoomExpiration(room)) {
        return res.status(410).json({ error: "Room session has ended", isEnded: true });
      }
      if (room.isPaused && !isRequestVerifiedHost(room, req)) {
        return res.status(403).json({ error: "Uploads are paused by the room host", isPaused: true });
      }
      if (!hasRoomUploadAccess(room, req)) {
        return res.status(403).json({
          error: "Unauthorized: you do not have upload permission for this room.",
        });
      }

      const numericFileSize = Number(fileSize);
      const maxDirectBytes = 10 * 1024 * 1024 * 1024; // 10 GB
      if (!Number.isFinite(numericFileSize) || numericFileSize <= 0 || numericFileSize > maxDirectBytes) {
        return res.status(400).json({
          error: "File size must be greater than 0 bytes and within the 10 GB direct upload limit.",
        });
      }

      const validation = validateUploadedFile(String(fileName || ""), String(mimeType || ""));
      if (!validation.valid) {
        return res.status(400).json({ error: validation.reason || "Blocked file type" });
      }

      // Enforce per-session + IP-aggregate storage quota BEFORE allocating storage
      const quotaCheck = checkAnonymousQuota(owner.ownerId, numericFileSize, owner.ip);
      if (!quotaCheck.allowed) {
        return res.status(403).json({ error: quotaCheck.message || "Storage quota exceeded" });
      }

      if (getActiveMultipartSessionCountForOwner(owner.ownerId) >= 12) {
        return res.status(429).json({ error: "Too many concurrent active uploads. Complete or abort existing uploads first." });
      }

      // Server generates authoritative fileId and storage key (never trusts client-provided r2Key!)
      const serverFileId = `file_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
      const safeStorageName = sanitizeStorageSegment(validation.safeName);
      const r2Key = `rooms/${cleanCode}/${serverFileId}/${crypto.randomBytes(4).toString("hex")}_${safeStorageName}`;
      const minPartSize = 5 * 1024 * 1024; // S3/R2 minimum 5 MB per non-final part
      const maxParts = Math.min(10000, Math.max(1, Math.ceil(numericFileSize / minPartSize) + 2));

      const initRes = await initR2MultipartUpload(r2Key, validation.serverMime);
      if (!initRes) {
        return res.status(500).json({ error: "Could not initialize R2 multipart upload" });
      }

      const session = createMultipartSession({
        uploadId: initRes.uploadId,
        r2Key: initRes.key,
        roomCode: cleanCode,
        fileId: serverFileId,
        fileName: validation.safeName,
        expectedSize: numericFileSize,
        mimeType: validation.serverMime,
        ownerId: owner.ownerId,
        ownerIp: owner.ip,
        maxParts,
      });

      return res.json({
        success: true,
        sessionId: session.sessionId,
        fileId: session.fileId,
        maxParts: session.maxParts,
        recommendedChunkBytes: 16 * 1024 * 1024,
      });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "R2 multipart init error") });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 2. Sign Part URL (Strictly verifies session ownership!)
  app.post("/api/storage/r2/multipart/sign-part", r2SignPartLimiter, async (req, res) => {
    try {
      const owner = resolveMultipartOwner(req);
      if (!owner.ok) {
        return res.status(owner.status || 401).json({ error: owner.error });
      }

      const { sessionId, partNumber } = req.body || {};
      if (!sessionId || typeof sessionId !== "string") {
        return res.status(400).json({ error: "Valid server-issued sessionId is required." });
      }

      const session = getMultipartSession(sessionId);
      if (!session || session.status !== "active") {
        return res.status(404).json({ error: "Upload session not found or expired." });
      }
      if (session.expiresAt <= Date.now()) {
        await abortR2MultipartUpload(session.r2Key, session.uploadId).catch(() => {});
        closeMultipartSession(session.sessionId, "aborted");
        return res.status(410).json({ error: "Upload session has expired." });
      }

      // Strict ownership verification: prevent unauthorized users from signing parts for another user's upload
      if (session.ownerId !== owner.ownerId) {
        return res.status(403).json({ error: "Forbidden: you do not own this upload session." });
      }

      // Verify room is still active and accessible
      const room = getOrLoadRoom(session.roomCode);
      if (!room || room.isEnded || checkRoomExpiration(room)) {
        return res.status(410).json({ error: "Room session is no longer active." });
      }

      const pn = Number(partNumber);
      if (!Number.isInteger(pn) || pn < 1 || pn > session.maxParts || pn > 10000) {
        return res.status(400).json({
          error: `Invalid partNumber. Must be an integer between 1 and ${session.maxParts}.`,
        });
      }

      const url = await signR2MultipartPart(session.r2Key, session.uploadId, pn);
      if (!url) {
        return res.status(500).json({ error: "Failed to sign R2 part URL" });
      }

      markMultipartPartSigned(session.sessionId, pn);
      return res.json({ success: true, url, partNumber: pn });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "R2 sign-part error") });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 3. Complete (Verifies ownership, ETags, & actual object size!)
  app.post("/api/storage/r2/multipart/complete", r2CompleteLimiter, async (req, res) => {
    try {
      const owner = resolveMultipartOwner(req);
      if (!owner.ok) {
        return res.status(owner.status || 401).json({ error: owner.error });
      }

      const {
        sessionId,
        parts,
        folderName,
        uploaderId,
        uploaderName,
        uploaderColor,
        thumbnailUrl,
      } = req.body || {};

      if (!sessionId || typeof sessionId !== "string" || !Array.isArray(parts) || parts.length === 0) {
        return res.status(400).json({ error: "Valid sessionId and non-empty parts array are required." });
      }

      const session = getMultipartSession(sessionId);
      if (!session || session.status !== "active") {
        return res.status(404).json({ error: "Upload session not found or already closed." });
      }

      // Strict ownership check
      if (session.ownerId !== owner.ownerId) {
        return res.status(403).json({ error: "Forbidden: you do not own this upload session." });
      }

      const room = getOrLoadRoom(session.roomCode);
      if (!room || room.isEnded || checkRoomExpiration(room)) {
        await abortR2MultipartUpload(session.r2Key, session.uploadId).catch(() => {});
        closeMultipartSession(session.sessionId, "aborted");
        return res.status(410).json({ error: "Room session has ended." });
      }

      // Prevent duplicate registration
      if ((room.files || []).some((f) => f.id === session.fileId)) {
        return res.status(409).json({ error: "This upload has already been registered." });
      }

      // Validate part numbers and real ETags strictly (never allow invented "part-N" ETags!)
      if (parts.length > session.maxParts || parts.length > 10000) {
        return res.status(400).json({ error: "Parts count exceeds session limit." });
      }
      const seenPartNums = new Set<number>();
      for (const p of parts) {
        const pn = Number(p?.PartNumber);
        if (!Number.isInteger(pn) || pn < 1 || pn > session.maxParts || seenPartNums.has(pn)) {
          return res.status(400).json({ error: `Invalid or duplicate part number: ${p?.PartNumber}` });
        }
        if (!isValidEtag(p?.ETag)) {
          return res.status(400).json({ error: `Invalid ETag supplied for part ${pn}. Real R2 ETag is required.` });
        }
        seenPartNums.add(pn);
      }

      // Complete multipart upload using ONLY server-controlled r2Key & uploadId
      const completed = await completeR2MultipartUpload(session.r2Key, session.uploadId, parts);
      if (!completed) {
        return res.status(500).json({ error: "Failed to complete R2 multipart upload" });
      }

      // Verify actual completed object size on R2 against expectedSize & user quota!
      const verifiedSize = completed.actualSize >= 0 ? completed.actualSize : session.expectedSize;
      const maxDirectBytes = 10 * 1024 * 1024 * 1024;
      const quotaRecheck = checkAnonymousQuota(owner.ownerId, verifiedSize, owner.ip);
      if (
        verifiedSize <= 0 ||
        verifiedSize > maxDirectBytes ||
        verifiedSize > session.expectedSize + 1024 * 1024 ||
        !quotaRecheck.allowed
      ) {
        // Tampered or oversized completed object: immediately delete from R2 and reject!
        await deleteFromCloudflareR2(session.r2Key).catch(() => {});
        closeMultipartSession(session.sessionId, "aborted");
        return res.status(403).json({
          error: !quotaRecheck.allowed
            ? quotaRecheck.message || "Completed object exceeds storage quota."
            : "Completed object size does not match declared upload size.",
        });
      }

      closeMultipartSession(session.sessionId, "completed");

      const downloadUrl = `/api/rooms/${session.roomCode}/files/${session.fileId}/download`;
      const safeFolder = typeof folderName === "string" && folderName.trim() ? sanitizeFilename(folderName).slice(0, 80) : undefined;
      const safeThumb =
        typeof thumbnailUrl === "string" && thumbnailUrl.startsWith("data:image/") && thumbnailUrl.length <= 200_000
          ? thumbnailUrl
          : undefined;

      const fileItem: ServerFileInfo = {
        id: session.fileId,
        name: session.fileName,
        folderName: safeFolder,
        size: verifiedSize,
        type: session.mimeType,
        category: getServerFileCategory(session.fileName, session.mimeType),
        uploadedAt: Date.now(),
        downloadUrl,
        storagePath: `r2:${session.r2Key}`,
        thumbnailUrl: safeThumb,
        uploaderId: typeof uploaderId === "string" ? uploaderId.slice(0, 80) : owner.ownerId,
        uploaderName: typeof uploaderName === "string" ? uploaderName.slice(0, 60) : "",
        uploaderColor: typeof uploaderColor === "string" ? uploaderColor.slice(0, 30) : "",
      };
      (fileItem as any).r2Key = session.r2Key;

      room.files.push(fileItem);
      room.updatedAt = Date.now();
      room.lastHostActivityTimestamp = Date.now();
      saveRoomsToDisk();

      recordAnonymousUpload(owner.ownerId, verifiedSize);

      const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
      broadcastToRoom(session.roomCode, "files_updated", {
        files: clientFiles,
        room: {
          code: room.code,
          isPaused: room.isPaused,
          isEnded: room.isEnded,
          allowMemberUploads: room.allowMemberUploads === true,
          hostId: room.hostId,
          hostName: room.hostName,
          members: room.members || [],
          files: clientFiles,
          updatedAt: room.updatedAt,
        },
      });

      return res.json({
        success: true,
        file: attachSignedDownloadTokensIfProtected(room, [fileItem])[0],
      });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "R2 multipart complete error") });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 4. Abort (Strictly verifies session ownership!)
  app.post("/api/storage/r2/multipart/abort", r2CompleteLimiter, async (req, res) => {
    try {
      const owner = resolveMultipartOwner(req);
      if (!owner.ok) {
        return res.status(owner.status || 401).json({ error: owner.error });
      }

      const { sessionId } = req.body || {};
      if (!sessionId || typeof sessionId !== "string") {
        return res.status(400).json({ error: "Valid server-issued sessionId is required." });
      }

      const session = getMultipartSession(sessionId);
      if (!session) {
        return res.status(404).json({ error: "Upload session not found." });
      }
      if (session.ownerId !== owner.ownerId) {
        return res.status(403).json({ error: "Forbidden: you do not own this upload session." });
      }

      await abortR2MultipartUpload(session.r2Key, session.uploadId);
      closeMultipartSession(session.sessionId, "aborted");
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "R2 multipart abort error") });
    }
  });

  // HARDENED: Legacy direct filename download is disabled (prevents bypassing room membership/password checks)
  app.get("/api/download/*", (_req, res) => {
    return res.status(403).json({
      error: "Direct filename download is disabled. Use authorized room file download endpoints.",
    });
  });

  // Active in-memory tracking for chunk uploads to eliminate intermediate part files and disk re-reading
  interface ChunkSession {
    receivedChunks: Set<number>;
    totalChunks: number;
    fileName: string;
    fileSize: number;
    mimeType: string;
    inProgressFilePath: string;
    lastActive: number;
    folderName?: string;
    uploaderId?: string;
    uploaderName?: string;
    uploaderColor?: string;
  }
  const activeChunkSessions = new Map<string, ChunkSession>();

  // Periodic cleanup of stale temporary upload sessions
  setInterval(() => {
    const now = Date.now();
    for (const [key, session] of activeChunkSessions.entries()) {
      if (now - session.lastActive > 2 * 60 * 60 * 1000) {
        activeChunkSessions.delete(key);
        try {
          if (fs.existsSync(session.inProgressFilePath)) {
            fs.unlinkSync(session.inProgressFilePath);
          }
        } catch {}
      }
    }
  }, 15 * 60 * 1000);

  // GET /api/rooms/:code/chunk-upload-status/:fileId - Check upload progress for resumption
  app.get("/api/rooms/:code/chunk-upload-status/:fileId", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const fileId = req.params.fileId;
    const sessionKey = `${code}_${fileId}`;
    const session = activeChunkSessions.get(sessionKey);
    
    if (session) {
      res.json({ receivedChunks: Array.from(session.receivedChunks) });
    } else {
      res.json({ receivedChunks: [] });
    }
  });

  // POST /api/rooms/:code/chunk-upload - High-speed streaming chunked upload (Hardened auth, quota & validation)
  app.post("/api/rooms/:code/chunk-upload", async (req, res) => {
    try {
      const code = req.params.code.trim().toUpperCase();
      const clientIp = getClientIp(req);

      if (!isValidRoomCode(code)) {
        return res.status(400).json({ error: "Invalid room code format" });
      }

      // Rate limit check for chunk uploads: max 1500 chunks / minute per IP
      if (!checkRateLimitGuard('chunk_up_' + clientIp, 1500, 60000)) {
        return res.status(429).json({ error: "Upload rate limit exceeded. Please wait a moment." });
      }

      // Require valid HMAC-signed anonymous session (anti-spoofing)
      const anonHeader = req.headers["x-anonymous-user-id"] as string | undefined;
      const ua = req.headers["user-agent"] || "";
      const resolvedAnon = resolveSignedAnonymousSession(anonHeader, clientIp, ua, false);
      if (!resolvedAnon.ok) {
        return res.status(401).json({ error: resolvedAnon.error || "Valid signed anonymous session required." });
      }

      const fileId = String(req.headers["x-file-id"] || "").trim();
      const rawFileName = decodeURIComponent((req.headers["x-file-name"] as string) || "file");
      const chunkIndex = parseInt(req.headers["x-chunk-index"] as string, 10);
      const totalChunks = parseInt(req.headers["x-total-chunks"] as string, 10);
      const fileSize = parseInt(req.headers["x-file-size"] as string, 10);
      const declaredMime = (req.headers["x-mime-type"] as string) || "application/octet-stream";
      const headerOffset = parseInt(req.headers["x-chunk-offset"] as string, 10);

      const rawUploaderId = req.headers["x-uploader-id"] as string;
      const rawUploaderName = req.headers["x-uploader-name"] as string;
      const rawUploaderColor = req.headers["x-uploader-color"] as string;
      const rawFolderName = req.headers["x-folder-name"] as string;
      const uploaderId = rawUploaderId ? decodeURIComponent(rawUploaderId).slice(0, 80) : resolvedAnon.canonicalId;
      const uploaderName = rawUploaderName ? decodeURIComponent(rawUploaderName).slice(0, 60) : undefined;
      const uploaderColor = rawUploaderColor ? decodeURIComponent(rawUploaderColor).slice(0, 30) : undefined;
      const folderName = rawFolderName ? sanitizeFilename(decodeURIComponent(rawFolderName)).slice(0, 80) : undefined;

      if (!isValidFileId(fileId) || isNaN(chunkIndex) || isNaN(totalChunks) || chunkIndex < 0 || totalChunks < 1 || totalChunks > 10000 || chunkIndex >= totalChunks) {
        return res.status(400).json({ error: "Invalid or missing chunk upload headers" });
      }

      const validation = validateUploadedFile(rawFileName, declaredMime);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.reason || "Executable or hazardous file extensions are not permitted." });
      }
      const fileName = validation.safeName;
      const mimeType = validation.serverMime;

      const room = getOrLoadRoom(code);
      if (!room) {
        return res.status(404).json({ error: "Room not found" });
      }
      if (room.isEnded || checkRoomExpiration(room)) {
        return res.status(410).json({ error: "Room session has ended. Cannot upload files.", isEnded: true });
      }
      if (room.isPaused && !isRequestVerifiedHost(room, req)) {
        return res.status(403).json({ error: "Uploads are paused by the room host.", isPaused: true });
      }
      if (!hasRoomUploadAccess(room, req)) {
        return res.status(403).json({ error: "Unauthorized: you do not have upload permission in this room." });
      }

      if (chunkIndex === 0 && Number.isFinite(fileSize) && fileSize > 0) {
        const quotaCheck = checkAnonymousQuota(resolvedAnon.canonicalId, fileSize, clientIp);
        if (!quotaCheck.allowed) {
          return res.status(403).json({ error: quotaCheck.message || "Storage quota exceeded" });
        }
      }

      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const sessionKey = `${code}_${fileId}`;
      const inProgressFilePath = path.resolve(uploadsDir, `temp_${sanitizeStorageSegment(code)}_${sanitizeStorageSegment(fileId)}.tmp`);
      if (!isSafeResolvedPath(uploadsDir, inProgressFilePath)) {
        return res.status(400).json({ error: "Invalid upload session path" });
      }

      // Ensure temporary file exists synchronously on disk before fileHandle open
      if (!fs.existsSync(inProgressFilePath)) {
        try {
          const fd = fs.openSync(inProgressFilePath, "w+");
          fs.closeSync(fd);
        } catch (e) {
          console.error("Error creating chunk temp file:", e);
        }
      }

      let session = activeChunkSessions.get(sessionKey);
      if (!session) {
        session = {
          receivedChunks: new Set<number>(),
          totalChunks,
          fileName,
          fileSize,
          mimeType,
          inProgressFilePath,
          lastActive: Date.now(),
          folderName,
          uploaderId,
          uploaderName,
          uploaderColor,
        };
        activeChunkSessions.set(sessionKey, session);
      } else {
        if (!session.folderName && folderName) session.folderName = folderName;
        if (!session.uploaderId && uploaderId) session.uploaderId = uploaderId;
        if (!session.uploaderName && uploaderName) session.uploaderName = uploaderName;
        if (!session.uploaderColor && uploaderColor) session.uploaderColor = uploaderColor;
      }
      session.lastActive = Date.now();

      // Zero-copy stream pipe directly from HTTP request stream to target file offset
      const targetOffset = !isNaN(headerOffset) ? headerOffset : (chunkIndex * 4 * 1024 * 1024);
      const writeStream = fs.createWriteStream(inProgressFilePath, { flags: 'r+', start: targetOffset });

      await new Promise<void>((resolve, reject) => {
        req.pipe(writeStream);
        writeStream.on('finish', () => resolve());
        req.on('error', (err) => reject(err));
        writeStream.on('error', (err) => reject(err));
      });

      session.receivedChunks.add(chunkIndex);

      // When all chunks have safely arrived, inspect magic bytes, rename, and register securely
      if (session.receivedChunks.size === totalChunks) {
        activeChunkSessions.delete(sessionKey);

        // Read first 4KB header to verify file magic bytes against dangerous payloads
        let headBuf = Buffer.alloc(0);
        try {
          const fd = fs.openSync(inProgressFilePath, "r");
          const tmp = Buffer.alloc(4096);
          const bytesRead = fs.readSync(fd, tmp, 0, 4096, 0);
          fs.closeSync(fd);
          headBuf = tmp.subarray(0, bytesRead);
        } catch {}

        const assembledValidation = validateUploadedFile(fileName, mimeType, headBuf);
        if (!assembledValidation.valid) {
          try { fs.unlinkSync(inProgressFilePath); } catch {}
          return res.status(400).json({ error: assembledValidation.reason || "Uploaded file content failed security validation." });
        }

        const actualSize = fs.existsSync(inProgressFilePath) ? fs.statSync(inProgressFilePath).size : fileSize;
        const finalQuotaCheck = checkAnonymousQuota(resolvedAnon.canonicalId, actualSize, clientIp);
        if (!finalQuotaCheck.allowed) {
          try { fs.unlinkSync(inProgressFilePath); } catch {}
          return res.status(403).json({ error: finalQuotaCheck.message || "Storage quota exceeded." });
        }

        const sanitizedName = sanitizeStorageSegment(assembledValidation.safeName);
        const finalFileName = `${Date.now()}-${sanitizeStorageSegment(fileId)}-${sanitizedName}`;
        const finalFilePath = path.resolve(uploadsDir, finalFileName);
        if (!isSafeResolvedPath(uploadsDir, finalFilePath)) {
          try { fs.unlinkSync(inProgressFilePath); } catch {}
          return res.status(400).json({ error: "Invalid destination path" });
        }

        if (fs.existsSync(finalFilePath)) {
          try { fs.unlinkSync(finalFilePath); } catch {}
        }
        fs.renameSync(inProgressFilePath, finalFilePath);

        const downloadUrl = `/api/rooms/${code}/files/${encodeURIComponent(fileId)}/download`;
        const category = getServerFileCategory(assembledValidation.safeName, assembledValidation.serverMime);

        const finalFolderName = folderName || session.folderName;
        const finalUploaderId = uploaderId || session.uploaderId || resolvedAnon.canonicalId;
        const finalUploaderName = uploaderName || session.uploaderName || '';
        const finalUploaderColor = uploaderColor || session.uploaderColor || '';

        const fileItem: ServerFileInfo = {
          id: fileId,
          name: assembledValidation.safeName,
          folderName: finalFolderName,
          size: actualSize,
          type: assembledValidation.serverMime,
          category,
          uploadedAt: Date.now(),
          downloadUrl,
          storagePath: finalFilePath,
          uploaderId: finalUploaderId,
          uploaderName: finalUploaderName,
          uploaderColor: finalUploaderColor,
        };

        // Hybrid Engine: If Cloudflare R2 is configured, asynchronously offload to R2 edge while keeping authorized download proxy URL
        const storageCfg = getStorageConfig();
        if (storageCfg.provider === 'cloudflare_r2') {
          const r2Key = `rooms/${code}/${sanitizeStorageSegment(fileId)}/${sanitizedName}`;
          (fileItem as any).r2Key = r2Key;
          uploadToCloudflareR2(finalFilePath, r2Key, assembledValidation.serverMime)
            .then(() => {
              saveRoomsToDisk();
              console.log(`[StorageEngine] File ${fileId} offloaded to Cloudflare R2 successfully.`);
            })
            .catch((e) => console.warn('[StorageEngine] Background R2 sync notice:', e));
        }

        const existingIdx = room.files.findIndex(
          (f) => f.id === fileId || (f.name === fileItem.name && f.size === fileItem.size)
        );
        if (existingIdx >= 0) {
          room.files[existingIdx] = {
            ...room.files[existingIdx],
            ...fileItem,
            uploadedAt: room.files[existingIdx].uploadedAt || fileItem.uploadedAt,
          };
        } else {
          room.files.push(fileItem);
        }
        room.updatedAt = Date.now();
        room.lastHostActivityTimestamp = Date.now();
        saveRoomsToDisk();
        recordAnonymousUpload(resolvedAnon.canonicalId, actualSize);

        const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
        const clientFileItem = attachSignedDownloadTokensIfProtected(room, [fileItem])[0];

        // Broadcast to room
        broadcastToRoom(code, "files_updated", {
          files: clientFiles,
          room: {
            code: room.code,
            isPaused: room.isPaused,
            isEnded: room.isEnded,
            allowMemberUploads: room.allowMemberUploads === true,
            hostId: room.hostId,
            hostName: room.hostName,
            members: room.members || [],
            files: clientFiles,
            updatedAt: room.updatedAt
          }
        });

        return res.json({
          success: true,
          complete: true,
          file: clientFileItem
        });
      }

      if (session.receivedChunks.size === 1 || session.receivedChunks.size % 3 === 0) {
        const mergedFiles = getMergedRoomFiles(code, room ? room.files : []);
        broadcastToRoom(code, "files_updated", { files: mergedFiles });
      }

      return res.json({
        success: true,
        complete: false,
        chunkIndex,
        receivedChunks: session.receivedChunks.size,
        totalChunks
      });
    } catch (err: any) {
      console.error("Chunk upload error:", err);
      res.status(500).json({ error: err.message || "Failed to process chunk" });
    }
  });

  // Helper for server file category
  function getServerFileCategory(name: string, mimeType: string): 'image' | 'video' | 'audio' | 'document' | 'code' | 'archive' | 'other' {
    const ext = name.split('.').pop()?.toLowerCase() || '';
    if (mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'bmp', 'ico', 'heic', 'avif'].includes(ext)) return 'image';
    if (mimeType.startsWith('video/') || ['mp4', 'webm', 'mov', 'avi', 'mkv', 'flv', 'wmv', 'm4v'].includes(ext)) return 'video';
    if (mimeType.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a', 'wma'].includes(ext)) return 'audio';
    if (mimeType === 'application/pdf' || mimeType.includes('word') || mimeType.includes('document') || ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'md'].includes(ext)) return 'document';
    if (mimeType.includes('javascript') || mimeType.includes('json') || ['js', 'jsx', 'ts', 'tsx', 'json', 'html', 'css', 'py', 'java', 'sql', 'sh'].includes(ext)) return 'code';
    if (mimeType.includes('zip') || ['zip', 'rar', '7z', 'tar', 'gz', 'iso'].includes(ext)) return 'archive';
    return 'other';
  }

  // Merge active in-progress uploading chunk sessions with saved room files so all room members/receivers see live upload progress across devices
  function getMergedRoomFiles(code: string, roomFiles: ServerFileInfo[]): ServerFileInfo[] {
    const activeUploadingMap = new Map<string, ServerFileInfo>();
    for (const [sKey, sess] of activeChunkSessions.entries()) {
      if (sKey.startsWith(`${code}_`)) {
        const fileId = sKey.substring(code.length + 1);
        const total = sess.totalChunks || 1;
        const currentRec = sess.receivedChunks?.size || 0;
        const progress = Math.min(99, Math.round((currentRec / total) * 100));
        const upItem: ServerFileInfo = {
          id: fileId,
          name: sess.fileName,
          folderName: sess.folderName,
          size: sess.fileSize,
          type: sess.mimeType,
          category: getServerFileCategory(sess.fileName, sess.mimeType),
          uploadedAt: sess.lastActive || Date.now(),
          downloadUrl: '',
          storagePath: '',
          uploaderId: sess.uploaderId || '',
          uploaderName: sess.uploaderName || '',
          uploaderColor: sess.uploaderColor || '',
          isUploading: true,
          uploadProgress: progress,
        } as any;
        activeUploadingMap.set(fileId, upItem);
      }
    }

    const clean = cleanFileDuplicates(roomFiles || []);
    const merged: ServerFileInfo[] = [];

    for (const f of clean) {
      const fIsCompleted =
        (f as any).isUploading !== true &&
        Boolean(f.downloadUrl || f.storagePath || (f as any).r2Key || f.dataUrl || f.isChunkedInFirestore);
      if (fIsCompleted) {
        // Completed file ALWAYS wins over any stale leftover chunk session!
        activeUploadingMap.delete(f.id);
        merged.push(f);
        continue;
      }
      if (activeUploadingMap.has(f.id)) {
        merged.push(activeUploadingMap.get(f.id)!);
        activeUploadingMap.delete(f.id);
      } else {
        const upMatching = Array.from(activeUploadingMap.values()).find(
          (up) => up.name === f.name && Number(up.size) === Number(f.size)
        );
        if (upMatching) {
          merged.push(upMatching);
          activeUploadingMap.delete(upMatching.id);
        } else {
          merged.push(f);
        }
      }
    }

    for (const upItem of activeUploadingMap.values()) {
      merged.unshift(upItem);
    }

    return merged;
  }

  // GET /api/anonymous/session - Issues or verifies an HMAC-signed anonymous session (anti-spoofing + IP cap)
  const anonSessionLimiter = createRateLimiter({
    name: "anonymous_session_init",
    windowMs: 15 * 60 * 1000,
    maxRequests: 60,
    message: "Too many anonymous session requests. Please wait a few minutes.",
  });

  app.get("/api/anonymous/session", anonSessionLimiter, (req, res) => {
    const anonIdHeader = req.headers["x-anonymous-user-id"] as string | undefined;
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "";
    const resolved = resolveSignedAnonymousSession(anonIdHeader, ip, ua, true);

    if (!resolved.ok || !resolved.user) {
      return res.status(resolved.rateLimited ? 429 : 403).json({
        success: false,
        error: resolved.error || "Unable to issue anonymous session.",
      });
    }

    const user = resolved.user;
    return res.json({
      success: true,
      anonymousUserId: resolved.signedToken,
      anonymousId: resolved.signedToken,
      canonicalId: resolved.canonicalId,
      storageUsedBytes: user.storageUsedBytes,
      storageQuotaBytes: user.storageQuotaBytes,
      fileCount: user.fileCount,
      uploadCount: user.uploadCount,
      downloadCount: user.downloadCount,
      shareCount: user.shareCount,
      status: user.status,
    });
  });

  // POST /api/rooms/:code/upload - Upload files via multipart/form-data (Hardened auth, magic-byte & quota checks)
  app.post("/api/rooms/:code/upload", upload.array("files"), (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const clientIp = getClientIp(req);

    const cleanupUploadedDisk = (files?: Express.Multer.File[]) => {
      for (const f of files || []) {
        try { fs.unlinkSync(f.path); } catch {}
      }
    };

    const uploadedFiles = req.files as Express.Multer.File[];
    if (!isValidRoomCode(code)) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(400).json({ error: "Invalid room code format" });
    }

    // Rate limit check for standard uploads: max 120 requests / minute per IP
    if (!checkRateLimitGuard('std_up_' + clientIp, 120, 60000)) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(429).json({ error: "Upload rate limit reached. Please wait a moment." });
    }

    if (!uploadedFiles || uploadedFiles.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    // Require valid HMAC-signed anonymous session (prevents anonymous ID spoofing & quota bypass!)
    const anonHeader = (req.headers["x-anonymous-user-id"] as string) || req.body?.anonymousUserId;
    const ua = req.headers["user-agent"] || "";
    const resolvedAnon = resolveSignedAnonymousSession(anonHeader, clientIp, ua, false);
    if (!resolvedAnon.ok) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(401).json({
        error: resolvedAnon.error || "Valid signed anonymous session required.",
      });
    }

    let room = getOrLoadRoom(code);
    if (!room) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(404).json({ error: "Room not found" });
    }
    if (room.isEnded || checkRoomExpiration(room)) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(410).json({ error: "Room session has ended. Cannot upload files.", isEnded: true });
    }
    if (room.isPaused && !isRequestVerifiedHost(room, req)) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(403).json({ error: "Uploads are paused by the room host.", isPaused: true });
    }
    if (!hasRoomUploadAccess(room, req)) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(403).json({ error: "Unauthorized: you do not have upload permission in this room." });
    }

    // Validate filename, extension AND magic bytes on every uploaded file (never trust client MIME!)
    const validatedList: Array<{ file: Express.Multer.File; safeName: string; serverMime: string }> = [];
    for (const f of uploadedFiles) {
      let headerBuf: Buffer | null = null;
      try {
        const fd = fs.openSync(f.path, "r");
        const buf = Buffer.alloc(512);
        const bytesRead = fs.readSync(fd, buf, 0, 512, 0);
        fs.closeSync(fd);
        headerBuf = buf.subarray(0, bytesRead);
      } catch {}

      const validation = validateUploadedFile(f.originalname, f.mimetype, headerBuf);
      if (!validation.valid) {
        cleanupUploadedDisk(uploadedFiles);
        return res.status(400).json({ error: validation.reason || "Executable or hazardous files are not permitted." });
      }
      validatedList.push({ file: f, safeName: validation.safeName, serverMime: validation.serverMime });
    }

    const totalIncomingBytes = uploadedFiles.reduce((acc, f) => acc + f.size, 0);
    const quotaCheck = checkAnonymousQuota(resolvedAnon.canonicalId, totalIncomingBytes, clientIp);
    if (!quotaCheck.allowed) {
      cleanupUploadedDisk(uploadedFiles);
      return res.status(403).json({ error: quotaCheck.message || "Storage quota exceeded" });
    }

    const clientFileId =
      typeof req.body.fileId === 'string' && isValidFileId(req.body.fileId) ? req.body.fileId.trim() : null;
    const uploaderId = typeof req.body.uploaderId === 'string' ? req.body.uploaderId.slice(0, 80) : resolvedAnon.canonicalId;
    const uploaderName = typeof req.body.uploaderName === 'string' ? req.body.uploaderName.slice(0, 60) : '';
    const uploaderColor = typeof req.body.uploaderColor === 'string' ? req.body.uploaderColor.slice(0, 30) : '';
    const folderName =
      typeof req.body.folderName === 'string' && req.body.folderName.trim()
        ? sanitizeFilename(req.body.folderName).slice(0, 80)
        : undefined;
    const thumbnailUrl =
      typeof req.body.thumbnailUrl === 'string' &&
      req.body.thumbnailUrl.startsWith('data:image/') &&
      req.body.thumbnailUrl.length <= 200_000
        ? req.body.thumbnailUrl
        : '';

    const newFileItems: ServerFileInfo[] = validatedList.map(({ file, safeName, serverMime }, idx) => {
      const fileId =
        clientFileId && (validatedList.length === 1 || idx === 0)
          ? clientFileId
          : `file_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
      const downloadUrl = `/api/rooms/${code}/files/${fileId}/download`;
      const category = getServerFileCategory(safeName, serverMime);
      const uploadedAt = Date.now();

      const fileItem: ServerFileInfo = {
        id: fileId,
        name: safeName,
        folderName,
        size: file.size,
        type: serverMime,
        category,
        uploadedAt,
        downloadUrl,
        storagePath: file.path,
        thumbnailUrl,
        uploaderId,
        uploaderName,
        uploaderColor,
      };

      const storageCfg = getStorageConfig();
      if (storageCfg.provider === 'cloudflare_r2' && isR2Configured()) {
        const safeSeg = sanitizeStorageSegment(safeName);
        const r2Key = `rooms/${code}/${fileId}/${crypto.randomBytes(4).toString("hex")}_${safeSeg}`;
        (fileItem as any).r2Key = r2Key;
        uploadToCloudflareR2(file.path, r2Key, serverMime)
          .then((uploadedKey) => {
            if (uploadedKey) {
              fileItem.storagePath = `r2:${uploadedKey}`;
              saveRoomsToDisk();
            }
          })
          .catch(() => {});
      }

      return fileItem;
    });

    room.files = deduplicateServerFiles(room.files, newFileItems);
    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    for (const file of uploadedFiles) {
      recordAnonymousUpload(resolvedAnon.canonicalId, file.size);
    }

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
    broadcastToRoom(code, "files_updated", {
      files: clientFiles,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: clientFiles,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      files: attachSignedDownloadTokensIfProtected(room, newFileItems),
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: clientFiles
      }
    });
  });

  // GET /api/rooms/:code/events - Real-Time Server-Sent Events (SSE) stream for multi-device instant sync
  app.get("/api/rooms/:code/events", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const origin = req.headers.origin;
    const sseCorsHeaders: Record<string, string> =
      origin && isAllowedOrigin(origin)
        ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" }
        : {};

    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }

    let room = getOrLoadRoom(code);

    if (!room) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "close",
        ...sseCorsHeaders,
      });
      res.write(`event: room_not_found\ndata: ${JSON.stringify({ code, error: "Room not found" })}\n\n`);
      res.end();
      return;
    }

    // Protect password-protected rooms from unauthorized SSE eavesdropping
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Room password or access token required.", requiresPassword: true });
    }

    if (room.isEnded) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "close",
        ...sseCorsHeaders,
      });
      res.write(`event: room_ended\ndata: ${JSON.stringify({ code, isEnded: true, message: "Room session expired" })}\n\n`);
      res.end();
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      ...sseCorsHeaders,
    });

    if (!roomClients.has(code)) {
      roomClients.set(code, new Set());
    }
    const clients = roomClients.get(code)!;
    clients.add(res);

    // Refresh last host activity timestamp on connection and clear disconnect timer
    room.lastHostActivityTimestamp = Date.now();
    room.hostDisconnectedAt = undefined;

    // Send immediate initial sync state to client upon connection
    pruneStaleMembers(room);
    ensureHostInRoom(room);
    const syncedFiles = attachSignedDownloadTokensIfProtected(
      room,
      getMergedRoomFiles(room.code, room.files || [])
    );
    const initialSyncData = {
      code: room.code,
      roomName: room.roomName || `Room #${room.code}`,
      isPaused: room.isPaused,
      isEnded: room.isEnded,
      allowMemberUploads: room.allowMemberUploads === true,
      hostId: room.hostId,
      hostName: room.hostName,
      members: room.members || [],
      files: syncedFiles,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt
    };
    res.write(`event: sync\ndata: ${JSON.stringify(initialSyncData)}\n\n`);

    // Keepalive ping comment every 15s to keep cellular/proxy connections open
    const pingInterval = setInterval(() => {
      try {
        res.write(": keepalive\n\n");
      } catch {
        clearInterval(pingInterval);
        clients.delete(res);
      }
    }, 15000);

    req.on("close", () => {
      clearInterval(pingInterval);
      clients.delete(res);
      const remainingClients = clients.size;
      if (remainingClients === 0) {
        roomClients.delete(code);
      }
      const r = rooms.get(code);
      if (r) {
        r.lastHostActivityTimestamp = Date.now();
        const fileCount = Array.isArray(r.files) ? r.files.length : 0;
        if (fileCount === 0 && remainingClients === 0) {
          if (!r.hostDisconnectedAt) {
            r.hostDisconnectedAt = Date.now();
            console.log(`[SSE Close: Empty Room] Host/client disconnected from #${code}. 5-minute return countdown started.`);
          }
        }
      }
    });
  });

  // GET /api/user/rooms - Fetch all active rooms belonging to a user by userId or email
  app.get("/api/user/rooms", (req, res) => {
    loadRoomsFromDisk();
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';

    if (!userId && !email) {
      return res.status(400).json({ error: "userId or email is required", rooms: [] });
    }

    const matchedRooms: any[] = [];
    for (const room of rooms.values()) {
      if (!room || room.isEnded) continue;
      if (checkRoomExpiration(room)) continue;

      const matchesUser = (userId && room.hostUserId === userId) || (email && room.hostEmail && room.hostEmail.toLowerCase() === email);
      if (matchesUser) {
        ensureHostInRoom(room);
        if (room.deletedFileIds && room.deletedFileIds.length > 0) {
          const deletedSet = new Set(room.deletedFileIds);
          room.files = (room.files || []).filter((f) => !deletedSet.has(f.id));
        }
        room.files = cleanFileDuplicates(room.files || []);
        matchedRooms.push({
          code: room.code,
          roomName: room.roomName || `Room #${room.code}`,
          isPaused: room.isPaused,
          isEnded: room.isEnded,
          allowMemberUploads: room.allowMemberUploads === true,
          sessionDurationDays: room.sessionDurationDays || 1,
          hostId: room.hostId,
          hostName: room.hostName,
          hostUserId: room.hostUserId,
          hostEmail: room.hostEmail,
          members: room.members || [],
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          files: room.files,
          fileCount: room.files.length,
          totalBytes: room.files.reduce((sum, f) => sum + (f.size || 0), 0),
          memberCount: (room.members || []).length || 1,
        });
      }
    }

    // Sort by latest updatedAt descending
    matchedRooms.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.json({
      success: true,
      rooms: matchedRooms,
    });
  });

  const roomLookupLimiter = createRateLimiter({
    name: "room_code_lookup",
    windowMs: 5 * 60 * 1000,
    maxRequests: 180,
    message: "Too many room lookups. Please wait a moment.",
  });

  const roomPasswordJoinLimiter = createRateLimiter({
    name: "room_password_join",
    windowMs: 10 * 60 * 1000,
    maxRequests: 30,
    message: "Too many room join attempts. Please wait a few minutes.",
  });

  // GET /api/rooms/:code - Fetch room details & files (Never exposes password or hostSecret; enforces password lock!)
  app.get("/api/rooms/:code", roomLookupLimiter, (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }

    if (expiredEmptyRooms.has(code)) {
      return res.status(410).json({
        error: "This room was automatically closed because no files were uploaded and the host did not return within 5 minutes.",
        isEnded: true,
        code
      });
    }

    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found", code });
    }

    if (room.isEnded || checkRoomExpiration(room)) {
      return res.status(410).json({
        error: "This room session has expired or ended.",
        isEnded: true,
        code
      });
    }

    const isProtected = Boolean(room.isPasswordProtected && (room.roomPasswordHash || room.roomPassword));
    const authorized = hasRoomReadAccess(room, req);

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");

    // If password-protected and caller lacks valid roomToken/hostToken, return ONLY locked shell (zero files/members/password leaked!)
    if (isProtected && !authorized) {
      return res.status(200).json({
        code: room.code,
        roomName: room.roomName || `Room #${room.code}`,
        isPaused: room.isPaused,
        isEnded: false,
        isPasswordProtected: true,
        requiresPassword: true,
        allowMemberUploads: false,
        members: [],
        files: [],
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
      });
    }

    room.lastHostActivityTimestamp = Date.now();
    room.hostDisconnectedAt = undefined;
    saveRoomsToDisk();

    pruneStaleMembers(room);
    ensureHostInRoom(room);
    if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = room.files.filter((f) => !deletedSet.has(f.id));
    }
    room.files = cleanFileDuplicates(room.files);

    const mergedFiles = attachSignedDownloadTokensIfProtected(room, getMergedRoomFiles(code, room.files));

    return res.json({
      code: room.code,
      roomName: room.roomName || `Room #${room.code}`,
      isPaused: room.isPaused,
      isEnded: false,
      allowMemberUploads: room.allowMemberUploads === true,
      isPasswordProtected: isProtected,
      customBranding: (room as any).customBranding,
      hostId: room.hostId,
      hostName: room.hostName,
      hostUserId: room.hostUserId,
      members: sanitizeMembers(room.members),
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      files: mergedFiles,
    });
  });

  // POST /api/rooms - Create, update (host-verified), or join room (password-verified)
  app.post("/api/rooms", roomPasswordJoinLimiter, (req, res) => {
    const isJoin = req.body.isJoin === true;
    const rawCode = req.body.code ? String(req.body.code).trim().toUpperCase() : "";
    const allowMemberUploads = req.body.allowMemberUploads === true;
    const hostUserId = typeof req.body.hostUserId === 'string' && req.body.hostUserId.trim() ? req.body.hostUserId.trim().slice(0, 80) : undefined;
    const hostEmail = typeof req.body.hostEmail === 'string' && req.body.hostEmail.trim() ? req.body.hostEmail.trim().toLowerCase().slice(0, 120) : undefined;

    // 1. Receiver joining an existing room
    if (isJoin) {
      if (!isValidRoomCode(rawCode)) {
        return res.status(400).json({ error: "Valid room code is required to join" });
      }

      const room = getOrLoadRoom(rawCode);
      if (!room) {
        return res.status(404).json({
          error: "Room not found. Please verify the 6-digit code or ask the host.",
          code: rawCode
        });
      }

      if (room.isEnded || checkRoomExpiration(room)) {
        return res.status(410).json({
          error: "This room session has expired or ended.",
          isEnded: true,
          code: rawCode
        });
      }

      const isPassProtected = Boolean(room.isPasswordProtected && (room.roomPasswordHash || room.roomPassword));
      const storedPass = room.roomPasswordHash || room.roomPassword || "";
      const providedPassword = String(req.body.password || req.body.roomPassword || "").trim();

      if (isPassProtected && storedPass) {
        if (!providedPassword || !verifyPasswordSecret(providedPassword, storedPass)) {
          return res.status(401).json({
            error: "Password required to enter this room",
            isPasswordProtected: true,
            requiresPassword: true,
            code: rawCode
          });
        }
      }

      room.lastHostActivityTimestamp = Date.now();
      room.hostDisconnectedAt = undefined;
      expiredEmptyRooms.delete(rawCode);

      ensureHostInRoom(room);
      room.files = cleanFileDuplicates(room.files);

      const roomToken = createRoomAccessToken(room.code, getRoomPasswordVersion(room));
      const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);

      return res.json({
        success: true,
        isNew: false,
        roomToken,
        room: {
          code: room.code,
          roomName: room.roomName || `Room #${room.code}`,
          isPaused: room.isPaused,
          isEnded: false,
          allowMemberUploads: room.allowMemberUploads === true,
          isPasswordProtected: isPassProtected,
          customBranding: (room as any).customBranding,
          sessionDurationDays: room.sessionDurationDays || 1,
          hostId: room.hostId,
          hostName: room.hostName,
          hostUserId: room.hostUserId,
          members: sanitizeMembers(room.members),
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          files: clientFiles
        }
      });
    }

    // 2. Host creating a new room or syncing an existing room
    const code = rawCode ? rawCode : generateRoomCode();
    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }
    expiredEmptyRooms.delete(code);
    const incomingFiles: ServerFileInfo[] = Array.isArray(req.body.files) ? req.body.files : [];
    const sessionDurationDays = typeof req.body.sessionDurationDays === 'number' && req.body.sessionDurationDays > 0 && req.body.sessionDurationDays <= 30 ? req.body.sessionDurationDays : 1;
    const customRoomName = typeof req.body.roomName === 'string' && req.body.roomName.trim() ? req.body.roomName.trim().slice(0, 60) : `Room #${code}`;

    let room = getOrLoadRoom(code);

    if (room && (room.isEnded || checkRoomExpiration(room))) {
      return res.status(410).json({
        error: "This room session has expired or ended.",
        isEnded: true,
        code
      });
    }

    if (room) {
      // Existing room mutation requires verified host token! (Prevents room hijacking!)
      if (room.hostSecret && !isRequestVerifiedHost(room, req)) {
        return res.status(403).json({
          error: "Forbidden: valid host authorization is required to modify an existing room.",
        });
      }
      if (!room.hostSecret) {
        room.hostSecret = generateRoomHostSecret();
      }

      room.lastHostActivityTimestamp = Date.now();
      room.hostDisconnectedAt = undefined;
      expiredEmptyRooms.delete(code);

      if (req.body.isPasswordProtected !== undefined) {
        room.isPasswordProtected = Boolean(req.body.isPasswordProtected);
      }
      if (req.body.roomPassword !== undefined) {
        const plain = String(req.body.roomPassword || "").trim();
        room.roomPasswordHash = plain ? hashPasswordSecret(plain) : undefined;
        room.roomPassword = undefined;
      }
      if (req.body.customBranding !== undefined) {
        (room as any).customBranding = req.body.customBranding;
      }
      if (req.body.roomName && req.body.roomName.trim()) {
        room.roomName = customRoomName;
      }
      if (req.body.allowMemberUploads !== undefined) {
        room.allowMemberUploads = allowMemberUploads;
      }
      if (req.body.sessionDurationDays !== undefined) {
        room.sessionDurationDays = sessionDurationDays;
      }
      if (hostUserId) room.hostUserId = hostUserId;
      if (hostEmail) room.hostEmail = hostEmail;

      if (req.body.deletedFileIds && Array.isArray(req.body.deletedFileIds)) {
        if (!room.deletedFileIds) room.deletedFileIds = [];
        req.body.deletedFileIds.forEach((id: string) => {
          if (typeof id === "string" && !room!.deletedFileIds!.includes(id)) room!.deletedFileIds!.push(id);
        });
      }

      if (room.deletedFileIds && room.deletedFileIds.length > 0) {
        const deletedSet = new Set(room.deletedFileIds);
        room.files = room.files.filter((f) => !deletedSet.has(f.id));
      }

      if (req.body.replaceFiles === true) {
        const deletedSet = new Set(room.deletedFileIds || []);
        const existingMap = new Map<string, ServerFileInfo>();
        for (const ef of room.files) {
          if (ef && ef.id) existingMap.set(ef.id, ef);
        }
        room.files = incomingFiles
          .filter((f) => f && f.id && !deletedSet.has(f.id))
          .map((f) => {
            const ex = existingMap.get(f.id);
            if (!ex) return f;
            return {
              ...ex,
              ...f,
              downloadUrl: ex.downloadUrl || f.downloadUrl,
              storagePath: ex.storagePath || f.storagePath,
              dataUrl: f.dataUrl || ex.dataUrl,
              isChunkedInFirestore: Boolean(f.isChunkedInFirestore || ex.isChunkedInFirestore),
              chunkCount: Number(f.chunkCount || ex.chunkCount || 0),
            };
          });
      } else if (incomingFiles.length > 0) {
        const deletedSet = new Set(room.deletedFileIds || []);
        const filteredIncoming = incomingFiles.filter((f) => f && f.id && !deletedSet.has(f.id));
        room.files = deduplicateServerFiles(room.files, filteredIncoming);
      }

      ensureHostInRoom(room, req.body.hostId, req.body.hostName, req.body.hostColor);
      room.files = cleanFileDuplicates(room.files);
      room.updatedAt = Date.now();
      saveRoomsToDisk();

      const hostToken = createHostToken(room.code, room.hostSecret);
      const roomToken = createRoomAccessToken(room.code, getRoomPasswordVersion(room));
      const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);

      return res.json({
        success: true,
        isNew: false,
        hostToken,
        roomToken,
        room: {
          code: room.code,
          roomName: room.roomName || `Room #${room.code}`,
          isPaused: room.isPaused,
          isEnded: room.isEnded,
          allowMemberUploads: room.allowMemberUploads === true,
          isPasswordProtected: Boolean(room.isPasswordProtected && room.roomPasswordHash),
          customBranding: (room as any).customBranding,
          sessionDurationDays: room.sessionDurationDays || 1,
          hostId: room.hostId,
          hostName: room.hostName,
          hostUserId: room.hostUserId,
          members: sanitizeMembers(room.members),
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          files: clientFiles
        }
      });
    }

    // Create brand new room with cryptographic hostSecret & hashed password
    const hostSecret = generateRoomHostSecret();
    const initialPlainPassword = String(req.body.roomPassword || "").trim();
    const isProtected = Boolean(req.body.isPasswordProtected && initialPlainPassword);

    room = {
      code,
      roomName: customRoomName,
      isPaused: false,
      isEnded: false,
      allowMemberUploads,
      sessionDurationDays,
      isPasswordProtected: isProtected,
      roomPasswordHash: isProtected ? hashPasswordSecret(initialPlainPassword) : undefined,
      hostSecret,
      customBranding: req.body.customBranding,
      hostUserId,
      hostEmail,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastHostActivityTimestamp: Date.now(),
      files: cleanFileDuplicates(incomingFiles),
      members: []
    };

    ensureHostInRoom(room, req.body.hostId, req.body.hostName, req.body.hostColor);
    rooms.set(code, room);
    saveRoomsToDisk();

    const hostToken = createHostToken(room.code, hostSecret);
    const roomToken = createRoomAccessToken(room.code, getRoomPasswordVersion(room));
    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);

    return res.status(201).json({
      success: true,
      isNew: true,
      hostToken,
      roomToken,
      room: {
        code: room.code,
        roomName: room.roomName || `Room #${room.code}`,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        isPasswordProtected: isProtected,
        customBranding: (room as any).customBranding,
        sessionDurationDays: room.sessionDurationDays || 1,
        hostId: room.hostId,
        hostName: room.hostName,
        hostUserId: room.hostUserId,
        members: sanitizeMembers(room.members),
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: clientFiles
      }
    });
  });

  // POST /api/rooms/claim - Claim multiple rooms for a signed-in user (migrating anonymous session to user account)
  app.post("/api/rooms/claim", (req, res) => {
    loadRoomsFromDisk();
    const hostUserId = typeof req.body.hostUserId === 'string' ? req.body.hostUserId.trim() : '';
    const hostEmail = typeof req.body.hostEmail === 'string' ? req.body.hostEmail.trim().toLowerCase() : undefined;
    const roomCodes: string[] = Array.isArray(req.body.roomCodes) ? req.body.roomCodes : [];

    if (!hostUserId) {
      return res.status(400).json({ error: "hostUserId is required to claim rooms" });
    }

    const claimed: string[] = [];
    for (const rawCode of roomCodes) {
      if (!rawCode || typeof rawCode !== 'string') continue;
      const code = rawCode.trim().toUpperCase();
      const room = getOrLoadRoom(code);
      if (room && !room.isEnded) {
        room.hostUserId = hostUserId;
        if (hostEmail) room.hostEmail = hostEmail;
        room.updatedAt = Date.now();
        claimed.push(code);
      }
    }

    if (claimed.length > 0) {
      saveRoomsToDisk();
    }

    res.json({
      success: true,
      claimedCount: claimed.length,
      claimedCodes: claimed,
    });
  });

  // POST /api/rooms/:code/claim - Claim a single room for a signed-in user
  app.post("/api/rooms/:code/claim", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const hostUserId = typeof req.body.hostUserId === 'string' ? req.body.hostUserId.trim() : '';
    const hostEmail = typeof req.body.hostEmail === 'string' ? req.body.hostEmail.trim().toLowerCase() : undefined;

    if (!hostUserId) {
      return res.status(400).json({ error: "hostUserId is required to claim room" });
    }

    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found", code });
    }

    room.hostUserId = hostUserId;
    if (hostEmail) room.hostEmail = hostEmail;
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    res.json({
      success: true,
      room: {
        code: room.code,
        roomName: room.roomName || `Room #${room.code}`,
        hostUserId: room.hostUserId,
        hostEmail: room.hostEmail,
        filesCount: room.files.length,
        sessionDurationDays: room.sessionDurationDays || 1,
        createdAt: room.createdAt,
      },
    });
  });

  // PATCH /api/rooms/:code/name - Rename room (Host-only)
  app.patch("/api/rooms/:code/name", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can rename this room." });
    }
    const newName = typeof req.body.roomName === 'string' && req.body.roomName.trim() ? req.body.roomName.trim().slice(0, 60) : `Room #${code}`;
    room.roomName = newName;
    room.updatedAt = Date.now();
    saveRoomsToDisk();
    res.json({ success: true, roomName: room.roomName });
  });

  // POST /api/rooms/:code/files - Register file metadata (Strictly verifies room upload permission & filename)
  app.post("/api/rooms/:code/files", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }
    let incomingFiles: ServerFileInfo[] = [];

    if (Array.isArray(req.body.files)) {
      incomingFiles = req.body.files;
    } else if (req.body.file) {
      incomingFiles = [req.body.file];
    }

    if (incomingFiles.length === 0) {
      return res.status(400).json({ error: "No files provided in request body" });
    }

    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    if (room.isEnded || checkRoomExpiration(room)) {
      return res.status(410).json({ error: "Room session ended by host", isEnded: true });
    }
    if (room.isPaused && !isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Room is paused by host", isPaused: true });
    }
    if (!hasRoomUploadAccess(room, req)) {
      return res.status(403).json({ error: "Forbidden: you do not have upload permission in this room." });
    }

    if (req.body.allowMemberUploads !== undefined && isRequestVerifiedHost(room, req)) {
      room.allowMemberUploads = req.body.allowMemberUploads === true || req.body.allowMemberUploads === 'true';
    }

    // Validate and sanitize file metadata strictly (prevents XSS/metadata injection)
    const sanitizedIncoming: ServerFileInfo[] = [];
    for (const f of incomingFiles.slice(0, 100)) {
      const check = validateUploadedFile(String(f?.name || "file"), String(f?.type || ""));
      if (!check.valid) {
        return res.status(400).json({ error: check.reason || "Blocked file type in metadata" });
      }
      const fid = isValidFileId(f?.id) ? String(f.id) : `file_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const isReady = Boolean(f?.downloadUrl || f?.dataUrl || f?.isChunkedInFirestore || Number((f as any)?.uploadProgress) >= 100);
      sanitizedIncoming.push({
        ...f,
        id: fid,
        name: check.safeName,
        type: check.serverMime,
        size: Math.max(0, Number(f?.size) || 0),
        folderName: f?.folderName ? sanitizeFilename(String(f.folderName)).slice(0, 80) : undefined,
        uploaderId: String(f?.uploaderId || "").slice(0, 80),
        uploaderName: String(f?.uploaderName || "").slice(0, 60),
        uploaderColor: String(f?.uploaderColor || "").slice(0, 30),
        isUploading: isReady ? false : Boolean((f as any)?.isUploading),
        uploadProgress: isReady ? 100 : Number((f as any)?.uploadProgress ?? 0),
      } as ServerFileInfo);
    }

    room.files = deduplicateServerFiles(room.files, sanitizedIncoming);
    room.files = cleanFileDuplicates(room.files);
    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
    broadcastToRoom(code, "files_updated", {
      files: clientFiles,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: clientFiles,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: clientFiles
      },
      files: clientFiles
    });
  });

  // PATCH /api/rooms/:code/allow-uploads - Toggle or set member uploads permission (Host-only!)
  app.patch("/api/rooms/:code/allow-uploads", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can modify upload permissions." });
    }

    if (typeof req.body.allowMemberUploads === "boolean") {
      room.allowMemberUploads = req.body.allowMemberUploads;
    } else {
      room.allowMemberUploads = !Boolean(room.allowMemberUploads);
    }

    if (!room.deletedFileIds) room.deletedFileIds = [];
    if (Array.isArray(req.body.deletedFileIds)) {
      for (const dId of req.body.deletedFileIds) {
        if (typeof dId === "string" && !room.deletedFileIds.includes(dId)) {
          room.deletedFileIds.push(dId);
        }
      }
    }

    if (Array.isArray(req.body.files)) {
      const deletedSet = new Set(room.deletedFileIds || []);
      room.files = req.body.files.filter((f: any) => f && f.id && !deletedSet.has(f.id));
    } else if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = (room.files || []).filter((f) => f && f.id && !deletedSet.has(f.id));
    }

    if (room.allowMemberUploads === false) {
      const isHostServerFile = (f: any) => {
        if (f.uploaderId && f.uploaderId !== 'host' && f.uploaderId !== 'host_default' && (!room.hostId || f.uploaderId !== room.hostId)) {
          return false;
        }
        if (f.uploaderName && f.uploaderName !== 'Host' && f.uploaderName !== 'Admin' && (!room.hostName || f.uploaderName !== room.hostName)) {
          return false;
        }
        return (
          !f.uploaderId ||
          f.uploaderId === "host" ||
          f.uploaderId === "host_default" ||
          f.uploaderName === "Host" ||
          f.uploaderName === "Admin" ||
          (room.hostId && f.uploaderId === room.hostId) ||
          (room.hostName && f.uploaderName === room.hostName)
        );
      };

      const memberFilesToDelete = (room.files || []).filter((f) => !isHostServerFile(f));
      for (const f of memberFilesToDelete) {
        if (f.id && !room.deletedFileIds.includes(f.id)) room.deletedFileIds.push(f.id);
        await cleanupRoomFileObject(f);
      }

      room.files = (room.files || []).filter((f) => isHostServerFile(f));
      room.members = (room.members || []).filter((m: any) => m.isHost || m.id === "host" || (room.hostId && m.id === room.hostId));
    }

    if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = (room.files || []).filter((f) => f && f.id && !deletedSet.has(f.id));
    }

    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
    const syncPayload = {
      code: room.code,
      isPaused: room.isPaused,
      isEnded: room.isEnded,
      allowMemberUploads: room.allowMemberUploads === true,
      isExplicitToggle: true,
      hostId: room.hostId,
      hostName: room.hostName,
      members: room.members || [],
      files: clientFiles,
      updatedAt: room.updatedAt
    };
    broadcastToRoom(code, "room_update", {
      allowMemberUploads: room.allowMemberUploads === true,
      isExplicitToggle: true,
      room: syncPayload
    });
    broadcastToRoom(code, "sync", syncPayload);
    broadcastToRoom(code, "files_updated", { files: clientFiles, room: { code: room.code, files: clientFiles } });

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.json({
      success: true,
      allowMemberUploads: room.allowMemberUploads === true,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        sessionDurationDays: room.sessionDurationDays,
        storageLimitGb: room.storageLimitGb,
        files: clientFiles
      }
    });
  });

  // PATCH /api/rooms/:code/settings - Update room settings (Host-only!)
  app.patch("/api/rooms/:code/settings", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can change room settings." });
    }

    const { sessionDurationDays, storageLimitGb, isPasswordProtected, roomPassword, customBranding } = req.body || {};
    if (sessionDurationDays !== undefined) {
      const days = Number(sessionDurationDays);
      if (Number.isFinite(days) && days > 0 && days <= 30) room.sessionDurationDays = days;
    }
    if (storageLimitGb !== undefined) {
      const gb = Number(storageLimitGb);
      if (Number.isFinite(gb) && gb > 0 && gb <= 10) room.storageLimitGb = gb;
    }
    if (isPasswordProtected !== undefined) room.isPasswordProtected = Boolean(isPasswordProtected);
    if (roomPassword !== undefined) {
      const plain = String(roomPassword || "").trim();
      room.roomPasswordHash = plain ? hashPasswordSecret(plain) : undefined;
      room.roomPassword = undefined;
      if (!plain) room.isPasswordProtected = false;
    }
    if (customBranding !== undefined) (room as any).customBranding = customBranding;

    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    const newRoomToken = createRoomAccessToken(room.code, getRoomPasswordVersion(room));
    broadcastToRoom(code, "room_updated", {
      isPasswordProtected: Boolean(room.isPasswordProtected && room.roomPasswordHash),
      allowMemberUploads: room.allowMemberUploads === true,
      customBranding: (room as any).customBranding,
    });

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
    res.json({
      success: true,
      roomToken: newRoomToken,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: sanitizeMembers(room.members),
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        sessionDurationDays: room.sessionDurationDays,
        storageLimitGb: room.storageLimitGb,
        isPasswordProtected: Boolean(room.isPasswordProtected && room.roomPasswordHash),
        customBranding: (room as any).customBranding,
        files: clientFiles
      }
    });
  });

  // PATCH /api/rooms/:code/pause - Toggle or set pause state (Host-only!)
  app.patch("/api/rooms/:code/pause", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can pause or resume transfers." });
    }

    if (typeof req.body.isPaused === "boolean") {
      room.isPaused = req.body.isPaused;
    } else {
      room.isPaused = !room.isPaused;
    }

    room.updatedAt = Date.now();
    saveRoomsToDisk();

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);
    broadcastToRoom(code, "room_update", {
      isPaused: room.isPaused,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: clientFiles,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      isPaused: room.isPaused,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: clientFiles
      }
    });
  });

  // DELETE /api/rooms/:code/files/:fileId - Delete a single file (verified host or folder owner only)
  app.delete("/api/rooms/:code/files/:fileId", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const fileId = req.params.fileId;
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Forbidden: room access required." });
    }

    const isVerifiedHost = isRequestVerifiedHost(room, req);
    const anonHeader = req.headers["x-anonymous-user-id"] as string | undefined;
    const verifiedAnon = anonHeader ? verifySignedAnonymousId(anonHeader) : null;
    const requesterId = verifiedAnon?.canonicalId || String((req.headers["x-uploader-id"] as string) || (req.query.uploaderId as string) || req.body?.uploaderId || "").trim();

    const targetFile = room.files.find(f => f.id === fileId);
    if (!targetFile) {
      return res.json({ success: true, fileId, files: attachSignedDownloadTokensIfProtected(room, room.files) });
    }

    const isTargetHostFile =
      !targetFile.uploaderId ||
      targetFile.uploaderId === "host" ||
      targetFile.uploaderId === "host_default" ||
      targetFile.uploaderName === "Host" ||
      targetFile.uploaderName === "Admin" ||
      (room.hostId && targetFile.uploaderId === room.hostId) ||
      (room.hostName && targetFile.uploaderName === room.hostName);

    // Strict ownership enforcement using server-verified host token or matching uploader ID
    if (isVerifiedHost && !isTargetHostFile) {
      return res.status(403).json({
        error: "Permission denied: Only the folder owner can delete their files. Host cannot delete member files.",
        protected: true
      });
    }

    if (!isVerifiedHost) {
      if (isTargetHostFile) {
        return res.status(403).json({
          error: "Permission denied: Only the verified room host can delete host files.",
          protected: true
        });
      }
      if (!requesterId || !targetFile.uploaderId || targetFile.uploaderId !== requesterId) {
        return res.status(403).json({
          error: "Permission denied: You can only delete files from your own personal folder.",
          protected: true
        });
      }
    }

    const sessionKey = `${code}_${fileId}`;
    const chunkSession = activeChunkSessions.get(sessionKey);
    if (chunkSession) {
      activeChunkSessions.delete(sessionKey);
      if (fs.existsSync(chunkSession.inProgressFilePath)) {
        try { fs.unlinkSync(chunkSession.inProgressFilePath); } catch {}
      }
    }

    // Delete both local disk file and Cloudflare R2 object
    await cleanupRoomFileObject(targetFile);

    if (!room.deletedFileIds) room.deletedFileIds = [];
    if (!room.deletedFileIds.includes(fileId)) {
      room.deletedFileIds.push(fileId);
    }
    const targetDownloadUrl = targetFile?.downloadUrl;
    const targetStoragePath = targetFile?.storagePath;
    if (targetDownloadUrl && !room.deletedFileIds.includes(targetDownloadUrl)) {
      room.deletedFileIds.push(targetDownloadUrl);
    }
    if (targetStoragePath && !room.deletedFileIds.includes(targetStoragePath)) {
      room.deletedFileIds.push(targetStoragePath);
    }

    room.files = room.files.filter(f => {
      if (f.id === fileId) return false;
      if (targetDownloadUrl && f.downloadUrl === targetDownloadUrl) return false;
      if (targetStoragePath && f.storagePath === targetStoragePath) return false;
      return true;
    });
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);

    // 1. Explicit file_deleted event for instant cross-device removal
    broadcastToRoom(code, "file_deleted", {
      fileId,
      deletedFileId: fileId,
      files: clientFiles
    });

    // 2. Updated full room sync event
    broadcastToRoom(code, "files_updated", {
      files: clientFiles,
      deletedFileId: fileId,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: clientFiles,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      fileId,
      files: clientFiles
    });
  });

  // DELETE /api/rooms/:code/files - Delete all files or bulk list of files (strictly filtered to verified host/owner)
  app.delete("/api/rooms/:code/files", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Forbidden: room access required." });
    }

    const isVerifiedHost = isRequestVerifiedHost(room, req);
    const anonHeader = req.headers["x-anonymous-user-id"] as string | undefined;
    const verifiedAnon = anonHeader ? verifySignedAnonymousId(anonHeader) : null;
    const requesterId = verifiedAnon?.canonicalId || String((req.headers["x-uploader-id"] as string) || (req.query.uploaderId as string) || req.body?.uploaderId || "").trim();

    if (!isVerifiedHost && !requesterId) {
      return res.status(403).json({ error: "Forbidden: host verification or owner ID is required to delete files." });
    }

    const { fileIds } = req.body || {};
    const idsToDelete = Array.isArray(fileIds) && fileIds.length > 0 ? new Set(fileIds) : null;

    // Filter candidate files
    const candidateFiles = idsToDelete
      ? room.files.filter((f) => idsToDelete.has(f.id))
      : [...room.files];

    // Ownership filter: Verified host can ONLY delete host files. Member can ONLY delete their own files.
    const filesToRemove = candidateFiles.filter((f) => {
      const isHostFile =
        !f.uploaderId ||
        f.uploaderId === "host" ||
        f.uploaderId === "host_default" ||
        f.uploaderName === "Host" ||
        f.uploaderName === "Admin" ||
        (room.hostId && f.uploaderId === room.hostId) ||
        (room.hostName && f.uploaderName === room.hostName);

      if (isVerifiedHost) {
        return isHostFile;
      } else if (requesterId) {
        return !isHostFile && f.uploaderId === requesterId;
      }
      return false;
    });

    for (const targetFile of filesToRemove) {
      await cleanupRoomFileObject(targetFile);
    }

    if (!room.deletedFileIds) room.deletedFileIds = [];
    filesToRemove.forEach((f) => {
      if (!room.deletedFileIds!.includes(f.id)) {
        room.deletedFileIds!.push(f.id);
      }
      if (f.downloadUrl && !room.deletedFileIds!.includes(f.downloadUrl)) {
        room.deletedFileIds!.push(f.downloadUrl);
      }
      if (f.storagePath && !room.deletedFileIds!.includes(f.storagePath)) {
        room.deletedFileIds!.push(f.storagePath);
      }
    });

    const removedIds = new Set(filesToRemove.map((f) => f.id));
    room.files = room.files.filter((f) => !removedIds.has(f.id));

    room.updatedAt = Date.now();
    saveRoomsToDisk();

    const clientFiles = attachSignedDownloadTokensIfProtected(room, room.files);

    broadcastToRoom(code, "files_updated", {
      files: clientFiles,
      deletedFileIds: Array.from(removedIds),
      allFilesDeleted: false,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: clientFiles,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      deletedCount: filesToRemove.length,
      files: clientFiles
    });
  });

  // POST /api/rooms/:code/members - Join or update member profile in server room (with room access & host-privilege protection)
  app.post("/api/rooms/:code/members", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const { id, name, color } = req.body || {};

    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }
    if (!id || typeof id !== "string" || !name || typeof name !== "string") {
      return res.status(400).json({ error: "Member ID and name required" });
    }

    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (room.isEnded || checkRoomExpiration(room)) {
      return res.status(410).json({ error: "Room session has ended", isEnded: true });
    }
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Room password or access token required.", requiresPassword: true });
    }

    const verifiedHost = isRequestVerifiedHost(room, req);
    const safeMemberId = id.trim().slice(0, 80);
    const safeName = name.trim().slice(0, 60) || "Guest";
    const safeColor = typeof color === "string" ? color.trim().slice(0, 30) : "purple";

    if (!room.members) room.members = [];

    const existingIndex = room.members.findIndex(m => m.id === safeMemberId);
    if (existingIndex < 0 && room.members.length >= 10) {
      return res.status(400).json({ error: "Room is full (maximum 10 members allowed)" });
    }
    if (existingIndex >= 0) {
      const existing = room.members[existingIndex];
      const finalName = safeName && (safeName !== "Guest" || !existing.name || existing.name === "Guest") ? safeName : existing.name;
      room.members[existingIndex] = {
        ...existing,
        name: finalName || safeName || "Guest",
        color: safeColor || existing.color,
        isHost: existing.isHost || verifiedHost,
        lastSeen: Date.now()
      };
    } else {
      room.members.push({
        id: safeMemberId,
        name: safeName,
        color: safeColor,
        isHost: verifiedHost,
        joinedAt: Date.now(),
        canUpload: room.allowMemberUploads === true || verifiedHost,
        lastSeen: Date.now()
      });
    }

    ensureHostInRoom(room);
    pruneStaleMembers(room);
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "members_updated", {
      members: room.members,
      count: room.members.length
    });

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");

    res.json({
      success: true,
      members: room.members,
      count: room.members.length
    });
  });

  // POST /api/rooms/:code/heartbeat - Member presence ping (keeps count strictly dynamic)
  app.post("/api/rooms/:code/heartbeat", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const { id, name, color, isHost } = req.body;
    const room = rooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!room.members) room.members = [];

    const now = Date.now();
    let memberChanged = false;
    if (isHost) {
      room.lastHostActivityTimestamp = now;
      room.hostDisconnectedAt = undefined; // Host is actively in the room
      if (!room.hostId || room.hostId === "host" || room.hostId === id) {
        ensureHostInRoom(room, id, name, color);
      }
    } else if (id) {
      const existingIndex = room.members.findIndex((m) => m.id === id);
      if (existingIndex >= 0) {
        room.members[existingIndex].lastSeen = now;
        const existing = room.members[existingIndex];
        if (name && (name !== "Guest" || !existing.name || existing.name === "Guest")) {
          if (existing.name !== name) {
            existing.name = name;
            memberChanged = true;
          }
        }
        // Never overwrite a member's chosen vibrant color with default fallback "sky"
        if (color && (color !== "sky" || !existing.color || existing.color === "sky")) {
          if (existing.color !== color) {
            existing.color = color;
            memberChanged = true;
          }
        }
      } else if (name) {
        room.members.push({
          id,
          name: name || "Member",
          color: color && color !== "sky" ? color : "purple",
          isHost: false,
          joinedAt: now,
          canUpload: true,
          lastSeen: now
        });
        memberChanged = true;
      }
      ensureHostInRoom(room);
    }

    const prunedChanged = pruneStaleMembers(room);

    // If members changed or pruned, broadcast so all tabs update member count immediately
    if (memberChanged || prunedChanged) {
      saveRoomsToDisk();
      broadcastToRoom(code, "members_updated", {
        members: room.members,
        count: room.members.length
      });
    }

    res.json({
      success: true,
      members: room.members,
      count: room.members.length
    });
  });

  // POST /api/rooms/:code/leave - Member explicitly leaves room (decreases count immediately)
  app.post("/api/rooms/:code/leave", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let memberId = req.body?.id || req.query?.id;
    if (!memberId && typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        memberId = parsed.id;
      } catch {}
    }
    const room = rooms.get(code);
    if (!room) {
      return res.json({ success: true, count: 1 });
    }

    if (req.body?.isHost) {
      room.lastHostActivityTimestamp = Date.now();
      const fileCount = Array.isArray(room.files) ? room.files.length : 0;
      if (fileCount === 0 && !room.hostDisconnectedAt) {
        room.hostDisconnectedAt = Date.now();
        console.log(`[Host Left Empty Room] Room #${code} will expire in 5 minutes if host does not return.`);
      }
      saveRoomsToDisk();
    }
    if (room.members && memberId) {
      // Remove this member from room presence (Host cannot be removed by leave)
      room.members = room.members.filter((m) => m.id !== memberId || m.isHost);
      ensureHostInRoom(room);
      room.updatedAt = Date.now();
      saveRoomsToDisk();

      broadcastToRoom(code, "members_updated", {
        members: room.members,
        count: room.members.length
      });
    }
    res.json({
      success: true,
      members: room.members,
      count: room.members.length
    });
  });

  // PATCH /api/rooms/:code/members/:memberId - Toggle member upload permission (Host-only!)
  app.patch("/api/rooms/:code/members/:memberId", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const memberId = req.params.memberId;
    const { canUpload } = req.body || {};

    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can manage member permissions." });
    }

    if (room.members) {
      room.members = room.members.map(m => {
        if (m.id === memberId) {
          return { ...m, canUpload: Boolean(canUpload) };
        }
        return m;
      });
    }

    ensureHostInRoom(room);
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "members_updated", {
      members: room.members,
      memberId,
      canUpload: Boolean(canUpload)
    });

    res.json({
      success: true,
      members: sanitizeMembers(room.members)
    });
  });

  // DELETE /api/rooms/:code/members/:memberId - Remove member & their files (Host-only!)
  app.delete("/api/rooms/:code/members/:memberId", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const memberId = req.params.memberId;

    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can remove members." });
    }

    if (memberId === room.hostId || memberId === "host") {
      return res.status(400).json({ error: "Host folder cannot be deleted" });
    }

    const filesToDelete = room.files.filter(f => f.uploaderId === memberId);
    for (const f of filesToDelete) {
      await cleanupRoomFileObject(f);
    }

    room.files = room.files.filter(f => f.uploaderId !== memberId);
    if (room.members) {
      room.members = room.members.filter(m => m.id !== memberId || m.isHost);
    }
    ensureHostInRoom(room);
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "member_deleted", {
      memberId,
      members: room.members,
      files: room.files
    });

    res.json({
      success: true,
      files: room.files,
      members: room.members
    });
  });

  // In-memory WebRTC signals map: roomCode -> signalData (Rate-limited & size-bounded)
  const roomSignals = new Map<string, {
    offer?: any;
    answer?: any;
    senderCandidates: any[];
    receiverCandidates: any[];
    updatedAt: number;
  }>();

  const signalLimiter = createRateLimiter({
    name: "webrtc_signal",
    windowMs: 60 * 1000,
    maxRequests: 120,
    message: "WebRTC signaling rate limit exceeded.",
  });

  // POST /api/rooms/:code/signal - Post WebRTC signal (requires room access & prevents flooding)
  app.post("/api/rooms/:code/signal", signalLimiter, (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }
    const room = getOrLoadRoom(code);
    if (!room || room.isEnded) {
      return res.status(404).json({ error: "Active room not found" });
    }
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Unauthorized: room access required for signaling." });
    }

    const { offer, answer, senderCandidate, receiverCandidate, reset } = req.body || {};

    if (reset) {
      roomSignals.delete(code);
      return res.json({ success: true, reset: true });
    }

    // Cap SDP payload sizes to prevent memory exhaustion
    if (offer && JSON.stringify(offer).length > 65536) {
      return res.status(413).json({ error: "Offer payload too large" });
    }
    if (answer && JSON.stringify(answer).length > 65536) {
      return res.status(413).json({ error: "Answer payload too large" });
    }

    let signal = roomSignals.get(code);
    if (!signal) {
      signal = {
        senderCandidates: [],
        receiverCandidates: [],
        updatedAt: Date.now()
      };
      roomSignals.set(code, signal);
    }

    if (offer) signal.offer = offer;
    if (answer) signal.answer = answer;
    if (senderCandidate && signal.senderCandidates.length < 100) {
      signal.senderCandidates.push(senderCandidate);
    }
    if (receiverCandidate && signal.receiverCandidates.length < 100) {
      signal.receiverCandidates.push(receiverCandidate);
    }
    signal.updatedAt = Date.now();

    broadcastToRoom(code, "webrtc_signal", { signal });

    return res.json({
      success: true,
      signal
    });
  });

  // GET /api/rooms/:code/signal - Get current WebRTC signal state (requires room access)
  app.get("/api/rooms/:code/signal", signalLimiter, (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }
    const room = getOrLoadRoom(code);
    if (!room || room.isEnded) {
      return res.status(404).json({ error: "Active room not found" });
    }
    if (!hasRoomReadAccess(room, req)) {
      return res.status(403).json({ error: "Unauthorized: room access required for signaling." });
    }
    const signal = roomSignals.get(code) || {
      senderCandidates: [],
      receiverCandidates: [],
      updatedAt: Date.now()
    };
    return res.json(signal);
  });

  // POST /api/rooms/:code/regenerate - Regenerate room code (Host-only!)
  app.post("/api/rooms/:code/regenerate", (req, res) => {
    const oldCode = req.params.code.trim().toUpperCase();
    const oldRoom = getOrLoadRoom(oldCode);

    if (!oldRoom) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(oldRoom, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can regenerate the room code." });
    }

    const newCode = generateRoomCode();
    const files: ServerFileInfo[] = [...oldRoom.files];
    const isPaused = oldRoom.isPaused;

    oldRoom.isEnded = true;
    oldRoom.updatedAt = Date.now();

    for (const [key, session] of activeChunkSessions.entries()) {
      if (key.startsWith(oldCode + '_')) {
        activeChunkSessions.delete(key);
        try {
          if (fs.existsSync(session.inProgressFilePath)) {
            fs.unlinkSync(session.inProgressFilePath);
          }
        } catch {}
      }
    }

    const newHostSecret = generateRoomHostSecret();
    const newRoom: ServerRoom = {
      code: newCode,
      roomName: oldRoom.roomName,
      isPaused,
      isEnded: false,
      allowMemberUploads: oldRoom.allowMemberUploads,
      isPasswordProtected: oldRoom.isPasswordProtected,
      roomPasswordHash: oldRoom.roomPasswordHash,
      hostSecret: newHostSecret,
      hostId: oldRoom.hostId,
      hostName: oldRoom.hostName,
      hostUserId: oldRoom.hostUserId,
      hostEmail: oldRoom.hostEmail,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      files: files.map((f) => ({ ...f, downloadUrl: `/api/rooms/${newCode}/files/${f.id}/download` })),
    };

    rooms.set(newCode, newRoom);
    saveRoomsToDisk();

    broadcastToRoom(oldCode, "room_regenerated", { oldCode, newCode });

    const hostToken = createHostToken(newCode, newHostSecret);
    const roomToken = createRoomAccessToken(newCode, getRoomPasswordVersion(newRoom));

    return res.json({
      success: true,
      oldCode,
      hostToken,
      roomToken,
      room: {
        code: newRoom.code,
        isPaused: newRoom.isPaused,
        isEnded: newRoom.isEnded,
        createdAt: newRoom.createdAt,
        updatedAt: newRoom.updatedAt,
        files: attachSignedDownloadTokensIfProtected(newRoom, newRoom.files)
      }
    });
  });

  // POST /api/rooms/:code/end - End session (Host-only!)
  app.post("/api/rooms/:code/end", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can end this room." });
    }
    for (const file of room.files || []) {
      await cleanupRoomFileObject(file);
    }
    room.isEnded = true;
    room.files = [];
    room.members = [];
    room.updatedAt = Date.now();
    saveRoomsToDisk();
    broadcastToRoom(code, "room_ended", { code, isEnded: true, message: "Room session ended by host" });
    return res.json({ success: true, message: "Room session ended", code });
  });

  // DELETE /api/rooms/:code - Permanently end room and clean up R2 + disk files (Host-only!)
  app.delete("/api/rooms/:code", async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (!isRequestVerifiedHost(room, req)) {
      return res.status(403).json({ error: "Forbidden: only the room host can delete this room." });
    }

    if (Array.isArray(room.files)) {
      for (const file of room.files) {
        await cleanupRoomFileObject(file);
      }
    }

    room.isEnded = true;
    room.files = [];
    room.members = [];
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "room_ended", {
      code,
      isEnded: true,
      message: "Room session ended by host"
    });
    broadcastToRoom(code, "sync", {
      code,
      isEnded: true,
      isPaused: false,
      files: [],
      members: []
    });

    return res.json({
      success: true,
      message: "Room session ended and all files deleted",
      code
    });
  });

  // POST /api/rooms/end-all - End all active rooms (STRICTLY Super Admin only!)
  app.post("/api/rooms/end-all", requireAdmin, requireSuperAdmin, async (_req, res) => {
    for (const [code, room] of rooms.entries()) {
      for (const file of room.files || []) {
        await cleanupRoomFileObject(file);
      }
      room.isEnded = true;
      room.files = [];
      room.members = [];
      room.updatedAt = Date.now();

      broadcastToRoom(code, "room_ended", {
        code,
        isEnded: true,
        message: "All rooms ended by system administrator"
      });
      broadcastToRoom(code, "sync", {
        code,
        isEnded: true,
        isPaused: false,
        files: [],
        members: []
      });
    }
    rooms.clear();
    saveRoomsToDisk();

    return res.json({
      success: true,
      message: "All active rooms have been ended."
    });
  });

  // Save persistent deployment logo (Requires Admin Authorization)
  app.post("/api/save-logo", requireAdmin, express.json({ limit: "50mb" }), (req, res) => {
    try {
      const { logoDataUrl } = req.body;
      if (!logoDataUrl || typeof logoDataUrl !== "string") {
        return res.status(400).json({ error: "Invalid logo data URL" });
      }

      const matches = logoDataUrl.match(/^data:image\/([a-zA-Z0-9+\/.-]+);base64,(.+)$/) || logoDataUrl.match(/^data:(.+);base64,(.+)$/);
      const base64Data = matches ? matches[2] : logoDataUrl.replace(/^data:.*;base64,/, "");
      const buffer = Buffer.from(base64Data, 'base64');

      const publicDir = path.join(process.cwd(), "public");
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }

      const logoPath = path.join(publicDir, "logo.png");
      fs.writeFileSync(logoPath, buffer);

      res.json({ success: true, message: "Logo saved successfully for deployment" });
    } catch (err: any) {
      console.error("Error saving logo:", err);
      res.status(500).json({ error: err.message || "Failed to save logo" });
    }
  });

  app.get("/api/logo", (_req, res) => {
    try {
      const publicDir = path.join(process.cwd(), "public");
      const logoPath = path.join(publicDir, "logo.png");
      if (fs.existsSync(logoPath)) {
        const bitmap = fs.readFileSync(logoPath);
        const base64 = Buffer.from(bitmap).toString('base64');
        return res.json({ logoDataUrl: `data:image/png;base64,${base64}` });
      }
      res.json({ logoDataUrl: null });
    } catch (err) {
      res.json({ logoDataUrl: null });
    }
  });

  app.delete("/api/logo", requireAdmin, (_req, res) => {
    try {
      const publicDir = path.join(process.cwd(), "public");
      const logoPath = path.join(publicDir, "logo.png");
      if (fs.existsSync(logoPath)) {
        fs.unlinkSync(logoPath);
      }
      res.json({ success: true, message: "Logo reset to default" });
    } catch (err: any) {
      console.error("Error resetting logo:", err);
      res.status(500).json({ error: err.message || "Failed to reset logo" });
    }
  });

  app.get(["/api/download-s-logo", "/api/download-s"], (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo_s.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.download(logoPath, "ShareInAir-S-Logo-512x512.png");
    }
    res.status(404).send("S-Logo not found");
  });

  app.get("/api/download-logo", (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.download(logoPath, "ShareInAir-App-Icon-512x512.png");
    }
    res.status(404).send("Logo not found");
  });

  app.get("/api/download-full-logo", (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo_full.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.download(logoPath, "ShareInAir-Full-Brand-Logo.png");
    }
    res.status(404).send("Logo not found");
  });

  app.get("/favicon.ico", (_req, res) => {
    const filePath = path.join(process.cwd(), "public", "favicon.ico");
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Type", "image/x-icon");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(filePath);
    }
    res.status(404).send("Not found");
  });

  app.get("/favicon.svg", (_req, res) => {
    const filePath = path.join(process.cwd(), "public", "favicon.svg");
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(filePath);
    }
    res.status(404).send("Not found");
  });

  app.get(["/favicon.png", "/favicon-32x32.png", "/favicon-16x16.png", "/apple-touch-icon.png", "/safari-pinned-tab.svg"], (req, res) => {
    const filename = path.basename(req.path);
    const filePath = path.join(process.cwd(), "public", filename);
    if (fs.existsSync(filePath)) {
      if (filename.endsWith(".svg")) {
        res.setHeader("Content-Type", "image/svg+xml");
      } else {
        res.setHeader("Content-Type", "image/png");
      }
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(filePath);
    }
    res.status(404).send("Not found");
  });

  app.get("/logo-s.png", (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo_s.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(logoPath);
    }
    res.status(404).send("Logo not found");
  });

  app.get("/logo.png", (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(logoPath);
    }
    res.status(404).send("Logo not found");
  });

  app.get("/logo-full.png", (_req, res) => {
    const publicDir = path.join(process.cwd(), "public");
    const logoPath = path.join(publicDir, "logo_full.png");
    if (fs.existsSync(logoPath)) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(logoPath);
    }
    res.status(404).send("Logo not found");
  });

  // In-memory store for OTPs and failed attempts
  const otpStore = new Map<string, { code: string; expiresAt: number; attempts: number }>();

  // Mail Config Endpoints (Protected by Admin Authorization)
  app.get("/api/mail-config", requireAdmin, (_req, res) => {
    try {
      const config = getMailConfig();
      res.json({
        service: config.service,
        user: config.user,
        senderName: config.senderName,
        isConfigured: Boolean(config.user && config.pass),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/mail-config", requireAdmin, express.json(), (req, res) => {
    try {
      const { user, pass, senderName, service } = req.body || {};
      const updated = saveMailConfig({ user, pass, senderName, service });
      res.json({
        success: true,
        message: "Mail configuration saved successfully!",
        config: {
          service: updated.service,
          user: updated.user,
          senderName: updated.senderName,
          isConfigured: Boolean(updated.user && updated.pass),
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Send OTP endpoint with Rate Limiting & Real Gmail SMTP Dispatch
  app.post("/api/send-otp", express.json(), async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const { email, title } = req.body || {};
      if (!email || typeof email !== "string" || !email.includes("@")) {
        return res.status(400).json({ error: "Valid email address is required" });
      }

      const cleanEmail = email.trim().toLowerCase();

      // Rate limit: Max 5 OTP sends per 10 minutes per IP and email
      if (!checkRateLimitGuard('otp_send_ip_' + clientIp, 5, 10 * 60 * 1000) ||
          !checkRateLimitGuard('otp_send_em_' + cleanEmail, 5, 10 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many OTP requests. Please wait a few minutes before trying again." });
      }

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes expiry

      otpStore.set(cleanEmail, { code, expiresAt, attempts: 0 });

      // Attempt to dispatch real email via Gmail SMTP (without logging plaintext secret)
      const mailResult = await sendRealOtpEmail(cleanEmail, code, title || "Your Password Reset / Verification OTP");

      return res.json({
        success: true,
        message: mailResult.success
          ? `Verification OTP sent to ${cleanEmail}. Please check your inbox & spam folder.`
          : `OTP generated and dispatched.`,
        expiresInSeconds: 600,
      });
    } catch (err: any) {
      console.error("Error sending OTP:", err);
      res.status(500).json({ error: err.message || "Failed to generate OTP" });
    }
  });

  // Verify OTP endpoint with Brute-Force Lockout Protection
  app.post("/api/verify-otp", express.json(), (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const { email, otp } = req.body || {};
      if (!email || !otp) {
        return res.status(400).json({ error: "Email and OTP code are required" });
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanOtp = String(otp).trim();

      // IP level rate limit
      if (!checkRateLimitGuard('otp_ver_ip_' + clientIp, 10, 5 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many verification attempts. Please wait 5 minutes." });
      }

      const record = otpStore.get(cleanEmail);

      if (!record) {
        return res.status(400).json({ error: "No active OTP found for this email. Please request a new code." });
      }

      if (Date.now() > record.expiresAt) {
        otpStore.delete(cleanEmail);
        return res.status(400).json({ error: "OTP code has expired. Please request a new code." });
      }

      if (record.attempts >= 5) {
        otpStore.delete(cleanEmail);
        return res.status(429).json({ error: "Too many incorrect attempts. This OTP has been invalidated. Please request a new code." });
      }

      if (record.code !== cleanOtp) {
        record.attempts += 1;
        return res.status(400).json({ error: `Incorrect OTP code. ${5 - record.attempts} attempts remaining.` });
      }

      // Valid OTP
      otpStore.delete(cleanEmail);
      return res.json({
        success: true,
        valid: true,
        message: "Email verified successfully!",
      });
    } catch (err: any) {
      console.error("Error verifying OTP:", err);
      res.status(500).json({ error: err.message || "Failed to verify OTP" });
    }
  });

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: Date.now() });
  });

  // Explicit robots.txt endpoint for Googlebot, Bingbot & Search Engine Crawlers
  app.get("/robots.txt", (_req, res) => {
    const robotsPath = path.join(process.cwd(), "public", "robots.txt");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(robotsPath)) {
      res.sendFile(robotsPath);
    } else {
      res.send("User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nUser-agent: Googlebot\nAllow: /\nDisallow: /api/\n\nUser-agent: Googlebot-Image\nAllow: /\n\nSitemap: https://www.shareinair.com/sitemap.xml\n");
    }
  });

  // Explicit sitemap.xml endpoint
  app.get("/sitemap.xml", (_req, res) => {
    const sitemapPath = path.join(process.cwd(), "public", "sitemap.xml");
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(sitemapPath)) {
      res.sendFile(sitemapPath);
    } else {
      res.status(404).send("Sitemap not found");
    }
  });

  // Explicit site.webmanifest / manifest.json endpoints
  app.get(["/site.webmanifest", "/manifest.json"], (_req, res) => {
    const manifestPath = path.join(process.cwd(), "public", "site.webmanifest");
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(manifestPath)) {
      res.sendFile(manifestPath);
    } else {
      res.json({
        name: "ShareInAir",
        short_name: "ShareInAir",
        icons: [{ src: "/logo.png", sizes: "512x512", type: "image/png" }],
        theme_color: "#0284c7",
        background_color: "#090d16",
        display: "standalone",
        start_url: "/"
      });
    }
  });

  // Initialize campaign visual store
  initCampaignStore();

  // ==================== USER REGISTRATION & SYNC API ====================
  // Strips privileged fields so clients CANNOT self-upgrade subscription/plan/quota/role!
  app.post("/api/users/sync", (req, res) => {
    try {
      const user = req.body || {};
      if (!user || typeof user.uid !== "string" || !user.uid.trim()) {
        return res.status(400).json({ error: "Missing required uid" });
      }
      const clientIp = getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";
      const synced = syncRegisteredUser({
        uid: user.uid.trim().slice(0, 128),
        email: typeof user.email === "string" ? user.email.trim().toLowerCase().slice(0, 160) : "",
        displayName: typeof user.displayName === "string" ? user.displayName.trim().slice(0, 100) : "",
        photoURL: typeof user.photoURL === "string" && user.photoURL.startsWith("https://") ? user.photoURL.slice(0, 500) : "",
        ipAddress: clientIp,
        userAgent: String(userAgent).slice(0, 300),
      });
      return res.json({ success: true, user: synced });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to sync user profile") });
    }
  });

  // Protected: User directory contains PII — Admin only!
  app.get("/api/users/registered", requireAdmin, (_req, res) => {
    try {
      const users = getRegisteredUsersList();
      return res.json({ success: true, total: users.length, users });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to retrieve registered users") });
    }
  });

  // ==================== ADVERTISER & WALLPAPER CAMPAIGNS API ====================
  app.get("/api/campaigns", (_req, res) => {
    try {
      const campaigns = getAllCampaigns();
      res.setHeader("Cache-Control", "no-cache");
      return res.json({ success: true, campaigns });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to fetch campaigns") });
    }
  });

  // Public campaign submissions are forced to 'pending_approval'; only verified admins can publish directly
  app.post("/api/campaigns", (req, res) => {
    try {
      const campaign = req.body;
      if (!campaign || !campaign.id || !campaign.title) {
        return res.status(400).json({ error: "Missing required campaign fields (id, title)" });
      }
      const isAdmin = isRequestVerifiedAdmin(req);
      const safeCampaign = {
        ...campaign,
        status: isAdmin ? (campaign.status || "active") : "pending_approval",
      };
      const updatedList = saveCampaign(safeCampaign);
      return res.json({ success: true, campaigns: updatedList, campaign: safeCampaign });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to save campaign") });
    }
  });

  // Toggle campaign status — Admin only!
  app.patch("/api/campaigns/:id/status", requireAdmin, (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const updated = updateCampaignStatus(id, status);
      if (!updated) {
        return res.status(404).json({ error: "Campaign not found" });
      }
      return res.json({ success: true, campaign: updated });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to update campaign status") });
    }
  });

  // Delete a campaign — Super Admin only!
  app.delete("/api/campaigns/:id", requireAdmin, requireSuperAdmin, (req, res) => {
    try {
      const { id } = req.params;
      const remaining = deleteCampaign(id);
      return res.json({ success: true, campaigns: remaining });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to delete campaign") });
    }
  });

  app.post("/api/campaigns/:id/impression", (req, res) => {
    try {
      recordImpression(req.params.id);
      return res.json({ success: true });
    } catch {
      return res.json({ success: false });
    }
  });

  app.post("/api/campaigns/:id/click", (req, res) => {
    try {
      recordClick(req.params.id);
      return res.json({ success: true });
    } catch {
      return res.json({ success: false });
    }
  });

  // Upload artwork visual for ad wallpaper (scoped 10MB body limit, validates image magic bytes)
  app.post("/api/campaigns/upload", express.json({ limit: "10mb" }), upload.single("image"), async (req, res) => {
    try {
      if (req.file) {
        const fileBuffer = fs.readFileSync(req.file.path);
        const check = validateUploadedFile(req.file.originalname, req.file.mimetype, fileBuffer.subarray(0, 512));
        try { fs.unlinkSync(req.file.path); } catch {}
        if (!check.valid || !check.serverMime.startsWith("image/")) {
          return res.status(400).json({ error: "Only valid static image files (JPEG, PNG, WebP, GIF) are allowed." });
        }
        const imageUrl = await saveUploadedVisual(fileBuffer, check.safeName, check.serverMime);
        return res.json({ success: true, imageUrl });
      }

      const { imageBase64, filename } = req.body || {};
      if (imageBase64 && typeof imageBase64 === "string") {
        if (!/^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,/i.test(imageBase64)) {
          return res.status(400).json({ error: "Only valid static image data URLs are allowed." });
        }
        const imageUrl = await saveUploadedVisualBase64(imageBase64, sanitizeFilename(filename || "campaign.jpg"));
        return res.json({ success: true, imageUrl });
      }

      return res.status(400).json({ error: "No image file or imageBase64 data provided" });
    } catch (err: any) {
      return res.status(500).json({ error: sanitizePublicError(err, "Failed to process image upload") });
    }
  });

  // API 404 catch-all (prevents unmatched API routes from returning HTML)
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });

  // Global error handler — NEVER exposes stack traces or internal server details
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = typeof err?.status === "number" && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request payload exceeds allowed size limit." });
    }
    return res.status(status).json({
      error: sanitizePublicError(err, "Internal server error."),
    });
  });

  // Explicitly serve static public assets (including uploaded logo.png) with correct MIME types
  const publicDir = path.join(process.cwd(), "public");
  app.use(express.static(publicDir));

  // Vite middleware for development vs Static file serving in production
  const hasDist = fs.existsSync(path.join(process.cwd(), "dist", "index.html"));
  const isProduction = process.env.NODE_ENV === "production" || (process.env.NODE_ENV !== "development" && hasDist);

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(process.cwd(), "dist"))
      ? path.join(process.cwd(), "dist")
      : path.resolve(__dirname);

    app.use(express.static(distPath, { index: false }));
    app.get("*", (_req, res) => {
      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.sendFile(indexPath);
      } else {
        res.status(404).send("App bundle not found. Please run build.");
      }
    });
  }

  if (process.env.AIRSHARE_NO_AUTO_LISTEN === "true") {
    return app;
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AirShare Server running on http://0.0.0.0:${PORT}`);
  });
  return app;
}

export { startServer };

if (process.env.AIRSHARE_NO_AUTO_LISTEN !== "true") {
  startServer();
}
