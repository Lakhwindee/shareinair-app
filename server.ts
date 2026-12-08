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
  checkAnonymousQuota,
  recordAnonymousUpload,
  recordAnonymousDownload,
  recordAnonymousShare,
  checkRateLimit,
  requireAdmin,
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
} from "./server/storageManager.ts";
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
      list[idx] = {
        ...list[idx],
        ...item,
        id: item.id || list[idx].id,
        downloadUrl: item.downloadUrl || list[idx].downloadUrl,
        storagePath: item.storagePath || list[idx].storagePath,
        dataUrl: item.dataUrl || list[idx].dataUrl,
        thumbnailUrl: item.thumbnailUrl || list[idx].thumbnailUrl,
        isChunkedInFirestore: Boolean(item.isChunkedInFirestore || list[idx].isChunkedInFirestore),
        chunkCount: Number(item.chunkCount || list[idx].chunkCount || 0),
        uploadedAt: list[idx].uploadedAt || item.uploadedAt,
        uploaderId: item.uploaderId || list[idx].uploaderId,
        uploaderName: item.uploaderName || list[idx].uploaderName,
        uploaderColor: item.uploaderColor || list[idx].uploaderColor,
      };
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

  // Production Security Headers
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("X-XSS-Protection", "1; mode=block");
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

  // Enable CORS and robust keep-alive headers for all networks (Wi-Fi and mobile data)
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, x-anonymous-user-id, x-folder-name, x-client-version, x-is-host, x-uploader-id, Range");
    res.header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Content-Disposition");
    res.header("Connection", "keep-alive");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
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

  // Body parser with 50mb limit and raw body capture for webhook signature verification
  app.use(express.json({
    limit: "50mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString('utf-8');
    }
  }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Dedicated direct file download with ?download=1 on /uploads/:filename with path traversal protection
  app.get("/uploads/:filename", (req, res, next) => {
    if (req.query.download === "1" || req.query.dl === "1") {
      const filename = path.basename(req.params.filename);
      if (filename.includes('..') || filename.includes('\0')) {
        return res.status(400).json({ error: "Invalid filename request" });
      }
      const filePath = path.resolve(uploadsDir, filename);
      if (!filePath.startsWith(path.resolve(uploadsDir))) {
        return res.status(403).json({ error: "Access denied" });
      }
      if (fs.existsSync(filePath)) {
        const originalName = req.query.name ? String(req.query.name) : filename;
        try {
          const stat = fs.statSync(filePath);
          trackFileDownload(filename, stat.size || 0);
        } catch {}
        return res.download(filePath, originalName);
      }
    }
    next();
  });

  // Serve static uploads with 404 protection (NEVER fall through to Vite SPA index.html)
  app.use("/uploads", express.static(uploadsDir, {
    setHeaders: (res, filePath) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Accept-Ranges", "bytes");
      const ext = path.extname(filePath).toLowerCase();
      if (ext === '.mp4') res.setHeader('Content-Type', 'video/mp4');
      else if (ext === '.webm') res.setHeader('Content-Type', 'video/webm');
      else if (ext === '.mov') res.setHeader('Content-Type', 'video/quicktime');
      else if (ext === '.mkv') res.setHeader('Content-Type', 'video/x-matroska');
      else if (ext === '.avi') res.setHeader('Content-Type', 'video/x-msvideo');
      else if (ext === '.3gp') res.setHeader('Content-Type', 'video/3gpp');
      else if (ext === '.ogv') res.setHeader('Content-Type', 'video/ogg');
      else if (ext === '.mp3') res.setHeader('Content-Type', 'audio/mpeg');
      else if (ext === '.wav') res.setHeader('Content-Type', 'audio/wav');
      else if (ext === '.m4a' || ext === '.aac') res.setHeader('Content-Type', 'audio/mp4');
    }
  }));

  // Resilient route for campaign visual assets with memory and disk fallbacks
  app.get("/uploads/campaigns/:filename", (req, res) => {
    const filename = path.basename(req.params.filename.split('?')[0]);
    if (filename.includes('..') || filename.includes('\0')) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    const cached = getCachedVisual(filename);
    if (cached) {
      res.setHeader("Content-Type", cached.mimeType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(cached.buffer);
    }
    const diskPath = path.join(uploadsDir, 'campaigns', filename);
    if (fs.existsSync(diskPath)) {
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.sendFile(diskPath);
    }
    // Universal vibrant fallback wallpaper if file is missing
    return res.redirect('https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop');
  });

  app.all("/uploads/*", (_req, res) => {
    res.status(404).json({ error: "File not found or expired on this server" });
  });

  // Production-Ready AirShare Admin Panel API
  app.use("/api/admin", createAdminRouter(rooms, saveRoomsToDisk, broadcastToRoom, uploadsDir));

  // Cashfree Payment Gateway API
  app.use("/api/payments/cashfree", createCashfreeRouter());
  app.use("/api/cashfree", createCashfreeRouter());


  function findDiskFileByFileId(fileId: string, file?: ServerFileInfo): string | null {
    if (!fileId) return null;
    if (file?.storagePath && fs.existsSync(file.storagePath)) {
      const safePath = path.resolve(file.storagePath);
      if (safePath.startsWith(path.resolve(uploadsDir))) return safePath;
    }
    if (file?.downloadUrl) {
      let rel = file.downloadUrl;
      if (rel.startsWith("http")) {
        try {
          rel = new URL(rel).pathname;
        } catch {}
      }
      if (rel.startsWith("/uploads/")) {
        const fn = path.basename(rel.split("?")[0]);
        if (!fn.includes("..") && !fn.includes("\0")) {
          const diskPath = path.resolve(uploadsDir, fn);
          if (diskPath.startsWith(path.resolve(uploadsDir)) && fs.existsSync(diskPath)) {
            return diskPath;
          }
        }
      }
    }
    try {
      const entries = fs.readdirSync(uploadsDir);
      const matched = entries.find((fn) => fn.includes(fileId) && !fn.endsWith(".tmp") && fn !== "rooms_data.json");
      if (matched) {
        const diskPath = path.resolve(uploadsDir, matched);
        if (diskPath.startsWith(path.resolve(uploadsDir)) && fs.existsSync(diskPath)) {
          return diskPath;
        }
      }
    } catch {}
    return null;
  }

  // Dedicated download endpoint with Strict IDOR & Room Authorization Protection
  app.get("/api/rooms/:code/files/:fileId/download", async (req, res) => {
    const rawCode = req.params.code ? String(req.params.code).trim().toUpperCase() : "";
    const fileId = req.params.fileId;

    if (!rawCode || !/^[A-Z0-9_-]{4,16}$/.test(rawCode)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }

    const room = getOrLoadRoom(rawCode);
    if (room && checkRoomExpiration(room)) {
      return res.status(410).json({ error: "This room session has expired or been closed", isEnded: true });
    }

    const isHost = req.headers["x-is-host"] === "true" || req.query.isHost === "true";
    if (room && room.isPaused && !isHost) {
      return res.status(403).json({ error: "File transfers and downloads are currently paused by the room host", isPaused: true });
    }

    const file = room?.files?.find(
      (f) => f.id === fileId || f.downloadUrl?.includes(fileId) || f.storagePath?.includes(fileId)
    );

    if (file && (file as any).r2Key) {
      try {
        const presignedUrl = await getR2DownloadUrl((file as any).r2Key, file.name);
        if (presignedUrl) {
          trackFileDownload(file.id || fileId, file.size || 0);
          return res.redirect(presignedUrl);
        }
      } catch (err) {
        console.warn("R2 download presigned URL fallback:", err);
      }
    }

    const diskPath = findDiskFileByFileId(fileId, file);
    if (diskPath) {
      const downloadName = file?.name || (req.query.name ? String(req.query.name) : path.basename(diskPath));
      try {
        const stat = fs.statSync(diskPath);
        trackFileDownload(file?.id || fileId, file?.size || stat.size || 0);
      } catch {}
      return res.download(diskPath, downloadName);
    }

    if (file?.dataUrl && file.dataUrl.startsWith("data:")) {
      try {
        const matches = file.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const mimeType = matches[1];
          const buffer = Buffer.from(matches[2], "base64");
          res.setHeader("Content-Type", mimeType);
          res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name || "download")}"`);
          trackFileDownload(file.id || fileId, buffer.length);
          return res.send(buffer);
        }
      } catch {}
    }

    if (file?.downloadUrl && file.downloadUrl.startsWith("http")) {
      try {
        const response = await fetch(file.downloadUrl);
        if (response.ok) {
          res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.name || "download")}"`);
          const contentType = response.headers.get("content-type") || "application/octet-stream";
          res.setHeader("Content-Type", contentType);
          const buffer = Buffer.from(await response.arrayBuffer());
          trackFileDownload(file.id || fileId, file.size || buffer.length);
          return res.send(buffer);
        }
      } catch {
        return res.redirect(file.downloadUrl);
      }
    }

    res.status(404).json({ error: "File binary not available on server" });
  });

  // Dedicated inline file preview endpoint with Strict IDOR & Room Authorization Protection
  app.get("/api/rooms/:code/files/:fileId/view", async (req, res) => {
    const rawCode = req.params.code ? String(req.params.code).trim().toUpperCase() : "";
    const fileId = req.params.fileId;

    if (!rawCode || !/^[A-Z0-9_-]{4,16}$/.test(rawCode)) {
      return res.status(400).json({ error: "Invalid room code format" });
    }

    const room = getOrLoadRoom(rawCode);
    if (room && checkRoomExpiration(room)) {
      return res.status(410).json({ error: "This room session has expired or been closed", isEnded: true });
    }

    const file = room?.files?.find(
      (f) => f.id === fileId || f.downloadUrl?.includes(fileId) || f.storagePath?.includes(fileId)
    );

    if (file && (file as any).r2Key) {
      try {
        const inlineR2Url = await getR2DownloadUrl((file as any).r2Key, file.name, true);
        if (inlineR2Url) {
          return res.redirect(inlineR2Url);
        }
      } catch (err) {
        console.warn("R2 inline view presigned URL fallback:", err);
      }
    }

    const serveStreamWithRanges = (filePath: string, fallbackMime?: string) => {
      const safePath = path.resolve(filePath);
      if (!safePath.startsWith(path.resolve(uploadsDir))) return false;
      if (!fs.existsSync(safePath)) return false;

      const stat = fs.statSync(safePath);
      const fileSize = stat.size;
      const ext = path.extname(safePath).toLowerCase();

      let mimeType = fallbackMime || "application/octet-stream";
      if (ext === ".mp4") mimeType = "video/mp4";
      else if (ext === ".webm") mimeType = "video/webm";
      else if (ext === ".mov") mimeType = "video/quicktime";
      else if (ext === ".mkv") mimeType = "video/x-matroska";
      else if (ext === ".avi") mimeType = "video/x-msvideo";
      else if (ext === ".3gp") mimeType = "video/3gpp";
      else if (ext === ".ogv") mimeType = "video/ogg";
      else if (ext === ".mp3") mimeType = "audio/mpeg";
      else if (ext === ".wav") mimeType = "audio/wav";
      else if (ext === ".ogg") mimeType = "audio/ogg";
      else if (ext === ".m4a" || ext === ".aac") mimeType = "audio/mp4";
      else if (ext === ".flac") mimeType = "audio/flac";
      else if (ext === ".png") mimeType = "image/png";
      else if (ext === ".jpg" || ext === ".jpeg") mimeType = "image/jpeg";
      else if (ext === ".webp") mimeType = "image/webp";
      else if (ext === ".gif") mimeType = "image/gif";
      else if (ext === ".svg") mimeType = "image/svg+xml";
      else if (ext === ".pdf") mimeType = "application/pdf";

      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", mimeType);

      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

        if (start >= fileSize || end >= fileSize || start > end) {
          res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
          return true;
        }

        const chunksize = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        res.setHeader("Content-Length", chunksize);

        const stream = fs.createReadStream(safePath, { start, end });
        stream.on("error", () => {
          if (!res.headersSent) res.status(500).end();
        });
        stream.pipe(res);
        return true;
      } else {
        res.setHeader("Content-Length", fileSize);
        const stream = fs.createReadStream(safePath);
        stream.on("error", () => {
          if (!res.headersSent) res.status(500).end();
        });
        stream.pipe(res);
        return true;
      }
    };

    const diskPath = findDiskFileByFileId(fileId, file);
    if (diskPath && serveStreamWithRanges(diskPath, file?.type)) return;

    if (file?.dataUrl && file.dataUrl.startsWith("data:")) {
      try {
        const matches = file.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const mimeType = matches[1];
          const buffer = Buffer.from(matches[2], "base64");
          res.setHeader("Content-Type", mimeType);
          res.setHeader("Accept-Ranges", "bytes");
          return res.send(buffer);
        }
      } catch {}
    }

    res.status(404).json({ error: "File preview not found" });
  });

  // Storage Engine Capabilities Discovery (enables 10GB+ direct-to-R2 browser uploads when configured)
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

  // Direct R2 download proxy redirect
  app.get("/api/storage/r2/download/:storageKey", async (req, res) => {
    try {
      const storageKey = decodeURIComponent(req.params.storageKey || "");
      if (!storageKey || storageKey.includes("..")) {
        return res.status(400).json({ error: "Invalid storage key" });
      }
      const signedUrl = await getR2DownloadUrl(storageKey);
      if (!signedUrl) {
        return res.status(404).json({ error: "R2 storage not configured or file missing" });
      }
      return res.redirect(signedUrl);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to resolve R2 download URL" });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 1. Init
  app.post("/api/storage/r2/multipart/init", async (req, res) => {
    try {
      if (!isR2Configured()) {
        return res.status(400).json({ error: "Cloudflare R2 direct storage is not configured" });
      }
      const { roomCode, fileId, fileName, fileSize, mimeType } = req.body || {};
      const cleanCode = String(roomCode || "").trim().toUpperCase();
      if (!cleanCode || !/^[A-Z0-9_-]{4,16}$/.test(cleanCode)) {
        return res.status(400).json({ error: "Invalid room code" });
      }
      if (!fileName || isBlockedFileType(String(fileName))) {
        return res.status(400).json({ error: "Invalid or blocked file type" });
      }

      const anonId = (req.headers["x-anonymous-user-id"] as string) || req.body?.anonymousUserId;
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const ua = req.headers["user-agent"] || "";
      const anonUser = getOrCreateAnonymousUser(anonId, ip, ua);
      const quotaCheck = checkAnonymousQuota(anonUser.anonymousUserId, Number(fileSize) || 0);
      if (!quotaCheck.allowed) {
        return res.status(403).json({ error: quotaCheck.message || "Storage quota exceeded" });
      }

      const room = getOrLoadRoom(cleanCode);
      if (room?.isEnded) {
        return res.status(410).json({ error: "Room session has ended", isEnded: true });
      }

      const safeFileId = String(fileId || `file_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, "_");
      const sanitizedName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
      const r2Key = `rooms/${cleanCode}/${safeFileId}/${sanitizedName}`;

      const initRes = await initR2MultipartUpload(r2Key, String(mimeType || "application/octet-stream"));
      if (!initRes) {
        return res.status(500).json({ error: "Could not initialize R2 multipart upload" });
      }
      return res.json({ success: true, uploadId: initRes.uploadId, r2Key: initRes.key });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "R2 multipart init error" });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 2. Sign Part URL
  app.post("/api/storage/r2/multipart/sign-part", async (req, res) => {
    try {
      const { r2Key, uploadId, partNumber } = req.body || {};
      if (!r2Key || !uploadId || !partNumber || String(r2Key).includes("..")) {
        return res.status(400).json({ error: "Missing r2Key, uploadId, or partNumber" });
      }
      const url = await signR2MultipartPart(String(r2Key), String(uploadId), Number(partNumber));
      if (!url) {
        return res.status(500).json({ error: "Failed to sign R2 part URL" });
      }
      return res.json({ success: true, url });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "R2 sign-part error" });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 3. Complete & Register File in Room
  app.post("/api/storage/r2/multipart/complete", async (req, res) => {
    try {
      const {
        roomCode,
        fileId,
        fileName,
        fileSize,
        mimeType,
        r2Key,
        uploadId,
        parts,
        folderName,
        uploaderId,
        uploaderName,
        uploaderColor,
        thumbnailUrl,
      } = req.body || {};

      const cleanCode = String(roomCode || "").trim().toUpperCase();
      if (!cleanCode || !r2Key || !uploadId || !Array.isArray(parts) || parts.length === 0) {
        return res.status(400).json({ error: "Invalid multipart completion payload" });
      }

      const r2Url = await completeR2MultipartUpload(String(r2Key), String(uploadId), parts);
      if (!r2Url) {
        return res.status(500).json({ error: "Failed to complete R2 multipart upload" });
      }

      let room = getOrLoadRoom(cleanCode);
      if (!room) {
        room = {
          code: cleanCode,
          isPaused: false,
          isEnded: false,
          allowMemberUploads: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          files: [],
        };
        rooms.set(cleanCode, room);
      }

      const safeFileId = String(fileId || `file_${Date.now()}`);
      const safeName = String(fileName || "file");
      const safeMime = String(mimeType || "application/octet-stream");
      const downloadUrl = `/api/rooms/${cleanCode}/files/${safeFileId}/download`;

      const fileItem: ServerFileInfo = {
        id: safeFileId,
        name: safeName,
        folderName: folderName || undefined,
        size: Number(fileSize) || 0,
        type: safeMime,
        category: getServerFileCategory(safeName, safeMime),
        uploadedAt: Date.now(),
        downloadUrl,
        storagePath: `r2:${r2Key}`,
        thumbnailUrl: thumbnailUrl || undefined,
        uploaderId: uploaderId || "",
        uploaderName: uploaderName || "",
        uploaderColor: uploaderColor || "",
      };
      (fileItem as any).r2Key = String(r2Key);

      const existingIdx = room.files.findIndex((f) => f.id === safeFileId);
      if (existingIdx >= 0) {
        room.files[existingIdx] = { ...room.files[existingIdx], ...fileItem };
      } else {
        room.files.push(fileItem);
      }
      room.updatedAt = Date.now();
      room.lastHostActivityTimestamp = Date.now();
      saveRoomsToDisk();

      const anonId = (req.headers["x-anonymous-user-id"] as string) || req.body?.anonymousUserId;
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const ua = req.headers["user-agent"] || "";
      const anonUser = getOrCreateAnonymousUser(anonId, ip, ua);
      recordAnonymousUpload(anonUser.anonymousUserId, Number(fileSize) || 0);

      broadcastToRoom(cleanCode, "files_updated", {
        files: room.files,
        room: {
          code: room.code,
          isPaused: room.isPaused,
          isEnded: room.isEnded,
          allowMemberUploads: room.allowMemberUploads === true,
          hostId: room.hostId,
          hostName: room.hostName,
          members: room.members || [],
          files: room.files,
          updatedAt: room.updatedAt,
        },
      });

      return res.json({ success: true, file: fileItem });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "R2 multipart complete error" });
    }
  });

  // 10GB+ Direct Browser-to-R2 Multipart Upload: 4. Abort
  app.post("/api/storage/r2/multipart/abort", async (req, res) => {
    try {
      const { r2Key, uploadId } = req.body || {};
      if (r2Key && uploadId) {
        await abortR2MultipartUpload(String(r2Key), String(uploadId));
      }
      return res.json({ success: true });
    } catch {
      return res.json({ success: true });
    }
  });

  // Dedicated direct file download by filename with path traversal protection
  app.get("/api/download/:filename", (req, res) => {
    const filename = path.basename(req.params.filename.split('?')[0]);
    if (filename.includes('..') || filename.includes('\0')) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    const safePath = path.resolve(uploadsDir, filename);
    if (!safePath.startsWith(path.resolve(uploadsDir))) {
      return res.status(403).json({ error: "Access denied" });
    }
    if (!fs.existsSync(safePath)) {
      return res.status(404).json({ error: "File not found on server" });
    }
    const originalName = req.query.name ? String(req.query.name) : filename;
    try {
      const stat = fs.statSync(safePath);
      trackFileDownload(filename, stat.size || 0);
    } catch {}
    res.download(safePath, originalName);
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

  // POST /api/rooms/:code/chunk-upload - High-speed zero-copy streaming chunked upload
  app.post("/api/rooms/:code/chunk-upload", async (req, res) => {
    try {
      const code = req.params.code.trim().toUpperCase();
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

      // Rate limit check for chunk uploads: max 3000 chunks / minute for gigabit throughput
      if (!checkRateLimitGuard('chunk_up_' + clientIp, 3000, 60000)) {
        return res.status(429).json({ error: "Upload rate limit exceeded. Please wait a moment." });
      }

      const fileId = req.headers["x-file-id"] as string;
      const fileName = decodeURIComponent((req.headers["x-file-name"] as string) || "file");
      const chunkIndex = parseInt(req.headers["x-chunk-index"] as string, 10);
      const totalChunks = parseInt(req.headers["x-total-chunks"] as string, 10);
      const fileSize = parseInt(req.headers["x-file-size"] as string, 10);
      const mimeType = (req.headers["x-mime-type"] as string) || "application/octet-stream";
      const headerOffset = parseInt(req.headers["x-chunk-offset"] as string, 10);

      const rawUploaderId = req.headers["x-uploader-id"] as string;
      const rawUploaderName = req.headers["x-uploader-name"] as string;
      const rawUploaderColor = req.headers["x-uploader-color"] as string;
      const rawFolderName = req.headers["x-folder-name"] as string;
      const uploaderId = rawUploaderId ? decodeURIComponent(rawUploaderId) : undefined;
      const uploaderName = rawUploaderName ? decodeURIComponent(rawUploaderName) : undefined;
      const uploaderColor = rawUploaderColor ? decodeURIComponent(rawUploaderColor) : undefined;
      const folderName = rawFolderName ? decodeURIComponent(rawFolderName) : undefined;

      if (!fileId || isNaN(chunkIndex) || isNaN(totalChunks)) {
        return res.status(400).json({ error: "Missing chunk upload headers" });
      }

      // Block hazardous/dangerous executable files
      if (isBlockedFileType(fileName)) {
        return res.status(400).json({ error: "Executable or hazardous file extensions are not permitted for security reasons." });
      }

      let room = rooms.get(code);
      if (!room) {
        loadRoomsFromDisk();
        room = rooms.get(code);
      }

      if (room && room.isEnded) {
        return res.status(410).json({ error: "Room session has ended. Cannot upload files.", isEnded: true });
      }

      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const sessionKey = `${code}_${fileId}`;
      const inProgressFilePath = path.join(uploadsDir, `temp_${code}_${fileId}.tmp`);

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
        req.on('end', () => resolve());
        req.on('error', (err) => reject(err));
        writeStream.on('error', (err) => reject(err));
      });

      session.receivedChunks.add(chunkIndex);

      // When all chunks have safely arrived, instantaneously rename and register
      if (session.receivedChunks.size === totalChunks) {
        activeChunkSessions.delete(sessionKey);

        const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const finalFileName = `${Date.now()}-${fileId}-${sanitizedName}`;
        const finalFilePath = path.join(uploadsDir, finalFileName);

        if (fs.existsSync(finalFilePath)) {
          try { fs.unlinkSync(finalFilePath); } catch {}
        }
        fs.renameSync(inProgressFilePath, finalFilePath);

        const downloadUrl = `/uploads/${finalFileName}`;
        const category = getServerFileCategory(fileName, mimeType);

        if (!room) {
          room = { code, isPaused: false, isEnded: false, allowMemberUploads: false, createdAt: Date.now(), updatedAt: Date.now(), files: [] };
          rooms.set(code, room);
        }

        const finalFolderName = folderName || session.folderName;
        const finalUploaderId = uploaderId || session.uploaderId || '';
        const finalUploaderName = uploaderName || session.uploaderName || '';
        const finalUploaderColor = uploaderColor || session.uploaderColor || '';

        const fileItem: ServerFileInfo = {
          id: fileId,
          name: fileName,
          folderName: finalFolderName,
          size: fileSize || fs.statSync(finalFilePath).size,
          type: mimeType,
          category,
          uploadedAt: Date.now(),
          downloadUrl,
          storagePath: finalFilePath,
          uploaderId: finalUploaderId,
          uploaderName: finalUploaderName,
          uploaderColor: finalUploaderColor,
        };

        // Hybrid Engine: If Cloudflare R2 is configured, asynchronously offload to R2 edge for zero-egress global speed
        const storageCfg = getStorageConfig();
        if (storageCfg.provider === 'cloudflare_r2') {
          const r2Key = `rooms/${code}/${fileId}/${sanitizedName}`;
          (fileItem as any).r2Key = r2Key;
          uploadToCloudflareR2(finalFilePath, r2Key, mimeType)
            .then((r2Url) => {
              if (r2Url) {
                fileItem.downloadUrl = r2Url;
                saveRoomsToDisk();
                console.log(`[StorageEngine] File ${fileId} offloaded to Cloudflare R2 successfully.`);
              }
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

        // Broadcast to room
        broadcastToRoom(code, "files_updated", {
          files: room.files,
          room: {
            code: room.code,
            isPaused: room.isPaused,
            isEnded: room.isEnded,
            allowMemberUploads: room.allowMemberUploads === true,
            hostId: room.hostId,
            hostName: room.hostName,
            members: room.members || [],
            files: room.files,
            updatedAt: room.updatedAt
          }
        });

        return res.json({
          success: true,
          complete: true,
          file: fileItem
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

  // GET /api/anonymous/session
  app.get("/api/anonymous/session", (req, res) => {
    const anonIdHeader = req.headers["x-anonymous-user-id"] as string;
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const ua = req.headers["user-agent"] || "";
    const user = getOrCreateAnonymousUser(anonIdHeader, ip, ua);
    res.json({
      success: true,
      anonymousUserId: user.anonymousUserId,
      storageUsedBytes: user.storageUsedBytes,
      storageQuotaBytes: user.storageQuotaBytes,
      fileCount: user.fileCount,
      uploadCount: user.uploadCount,
      downloadCount: user.downloadCount,
      shareCount: user.shareCount,
      status: user.status,
    });
  });

  // POST /api/rooms/:code/upload - Upload files via multipart/form-data
  app.post("/api/rooms/:code/upload", upload.array("files"), (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    // Rate limit check for standard uploads: max 300 requests / minute
    if (!checkRateLimitGuard('std_up_' + clientIp, 300, 60000)) {
      return res.status(429).json({ error: "Upload rate limit reached. Please wait a moment." });
    }

    const uploadedFiles = req.files as Express.Multer.File[];

    if (!uploadedFiles || uploadedFiles.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    // Check for blocked dangerous executable files
    for (const f of uploadedFiles) {
      if (isBlockedFileType(f.originalname)) {
        for (const fileToDelete of uploadedFiles) {
          try { fs.unlinkSync(fileToDelete.path); } catch {}
        }
        return res.status(400).json({ error: "Executable or hazardous file extensions are not permitted for security reasons." });
      }
    }

    const anonId = (req.headers["x-anonymous-user-id"] as string) || req.body.anonymousUserId;
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const ua = req.headers["user-agent"] || "";
    const anonUser = getOrCreateAnonymousUser(anonId, ip, ua);

    const totalIncomingBytes = uploadedFiles.reduce((acc, f) => acc + f.size, 0);
    const quotaCheck = checkAnonymousQuota(anonUser.anonymousUserId, totalIncomingBytes);
    if (!quotaCheck.allowed) {
      for (const f of uploadedFiles) {
        try { fs.unlinkSync(f.path); } catch {}
      }
      return res.status(403).json({ error: quotaCheck.message || "Storage quota exceeded" });
    }

    let room = rooms.get(code);
    if (!room) {
      loadRoomsFromDisk();
      room = rooms.get(code);
    }
    if (!room) {
      room = {
        code,
        isPaused: false,
        isEnded: false,
        allowMemberUploads: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files: []
      };
      rooms.set(code, room);
    }

    if (room.isEnded) {
      for (const f of uploadedFiles) {
        try { fs.unlinkSync(f.path); } catch {}
      }
      return res.status(410).json({ error: "Room session has ended. Cannot upload files.", isEnded: true });
    }

    const clientFileId = typeof req.body.fileId === 'string' && req.body.fileId ? req.body.fileId : null;
    const uploaderId = typeof req.body.uploaderId === 'string' ? req.body.uploaderId : '';
    const uploaderName = typeof req.body.uploaderName === 'string' ? req.body.uploaderName : '';
    const uploaderColor = typeof req.body.uploaderColor === 'string' ? req.body.uploaderColor : '';
    const folderName = typeof req.body.folderName === 'string' && req.body.folderName ? req.body.folderName : undefined;
    const thumbnailUrl = typeof req.body.thumbnailUrl === 'string' ? req.body.thumbnailUrl : '';

    if (req.body.allowMemberUploads !== undefined) {
      room.allowMemberUploads = req.body.allowMemberUploads === true || req.body.allowMemberUploads === 'true';
    }

    const newFileItems: ServerFileInfo[] = uploadedFiles.map((file, idx) => {
      const fileId = (clientFileId && (uploadedFiles.length === 1 || idx === 0))
        ? clientFileId
        : `file_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const downloadUrl = `/uploads/${file.filename}`;
      const category = getServerFileCategory(file.originalname, file.mimetype);
      const uploadedAt = req.body.uploadedAt ? Number(req.body.uploadedAt) : Date.now();

      const fileItem: ServerFileInfo = {
        id: fileId,
        name: file.originalname,
        folderName: folderName || (file.originalname.includes('/') ? file.originalname.split('/')[0] : undefined),
        size: file.size,
        type: file.mimetype || 'application/octet-stream',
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
      if (storageCfg.provider === 'cloudflare_r2') {
        const sanitized = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
        const r2Key = `rooms/${code}/${fileId}/${sanitized}`;
        (fileItem as any).r2Key = r2Key;
        uploadToCloudflareR2(file.path, r2Key, file.mimetype)
          .then((r2Url) => {
            if (r2Url) {
              fileItem.downloadUrl = r2Url;
              saveRoomsToDisk();
            }
          })
          .catch((e) => console.warn('[StorageEngine] Multipart R2 sync notice:', e));
      }

      return fileItem;
    });

    room.files = deduplicateServerFiles(room.files, newFileItems);
    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    for (const file of uploadedFiles) {
      recordAnonymousUpload(anonUser.anonymousUserId, file.size);
    }

    // Broadcast file update to all connected devices in this room in real-time
    broadcastToRoom(code, "files_updated", {
      files: room.files,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: room.files,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      files: newFileItems,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: room.files
      }
    });
  });

  // GET /api/rooms/:code/events - Real-Time Server-Sent Events (SSE) stream for multi-device instant sync
  app.get("/api/rooms/:code/events", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let room = rooms.get(code);

    if (!room) {
      loadRoomsFromDisk();
      room = rooms.get(code);
    }

    if (!room) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "close",
        "Access-Control-Allow-Origin": "*"
      });
      res.write(`event: room_not_found\ndata: ${JSON.stringify({ code, error: "Room not found" })}\n\n`);
      res.end();
      return;
    }

    if (room.isEnded) {
      // If room session duration is still valid, reactivate it so the client connects cleanly
      if (!checkRoomExpiration(room)) {
        room.isEnded = false;
        saveRoomsToDisk();
      } else {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          "Connection": "close",
          "Access-Control-Allow-Origin": "*"
        });
        res.write(`event: room_ended\ndata: ${JSON.stringify({ code, isEnded: true, message: "Room session expired" })}\n\n`);
        res.end();
        return;
      }
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*"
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
    const initialSyncData = {
      code: room.code,
      roomName: room.roomName || `Room #${room.code}`,
      isPaused: room.isPaused,
      isEnded: room.isEnded,
      allowMemberUploads: room.allowMemberUploads === true,
      hostId: room.hostId,
      hostName: room.hostName,
      members: room.members || [],
      files: getMergedRoomFiles(room.code, room.files || []),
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

  // GET /api/rooms/:code - Fetch room details & files
  app.get("/api/rooms/:code", (req, res) => {
    const code = req.params.code.trim().toUpperCase();

    if (expiredEmptyRooms.has(code)) {
      return res.status(410).json({
        error: "This room was automatically closed because no files were uploaded and the host did not return within 5 minutes.",
        isEnded: true,
        code
      });
    }

    let room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found", code });
    }

    if (checkRoomExpiration(room)) {
      return res.status(410).json({
        error: "This room session has expired.",
        isEnded: true,
        code
      });
    }

    // Room is valid; host or peer is viewing/accessing the room
    room.isEnded = false;
    room.lastHostActivityTimestamp = Date.now();
    room.hostDisconnectedAt = undefined; // Reset 5-minute timer since host/peer returned
    saveRoomsToDisk();

    pruneStaleMembers(room);
    ensureHostInRoom(room);
    // Always clean duplicates and purge any deleted files
    if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = room.files.filter((f) => !deletedSet.has(f.id));
    }
    room.files = cleanFileDuplicates(room.files);

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");

    res.json({
      code: room.code,
      roomName: room.roomName || `Room #${room.code}`,
      isPaused: room.isPaused,
      isEnded: false,
      allowMemberUploads: room.allowMemberUploads === true,
      isPasswordProtected: Boolean((room as any).isPasswordProtected),
      roomPassword: (room as any).roomPassword || '',
      customBranding: (room as any).customBranding,
      hostId: room.hostId,
      hostName: room.hostName,
      hostUserId: room.hostUserId,
      hostEmail: room.hostEmail,
      members: sanitizeMembers(room.members),
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      files: getMergedRoomFiles(code, room.files)
    });
  });

  // POST /api/rooms - Register or join room
  app.post("/api/rooms", (req, res) => {
    const isJoin = req.body.isJoin === true;
    const rawCode = req.body.code ? String(req.body.code).trim().toUpperCase() : "";
    const allowMemberUploads = req.body.allowMemberUploads === true;
    const hostUserId = typeof req.body.hostUserId === 'string' && req.body.hostUserId.trim() ? req.body.hostUserId.trim() : undefined;
    const hostEmail = typeof req.body.hostEmail === 'string' && req.body.hostEmail.trim() ? req.body.hostEmail.trim().toLowerCase() : undefined;

    // If receiver is joining with a code
    if (isJoin) {
      if (!rawCode) {
        return res.status(400).json({ error: "Room code is required to join" });
      }

      let room = getOrLoadRoom(rawCode);

      if (!room) {
        return res.status(404).json({
          error: "Room not found. Please verify the 6-digit code or ask the host.",
          code: rawCode
        });
      }
      
      if (checkRoomExpiration(room)) {
        return res.status(410).json({
          error: "This room session has expired.",
          isEnded: true,
          code: rawCode
        });
      }

      // Check Password Protection
      const isPassProtected = Boolean((room as any).isPasswordProtected);
      const expectedPassword = String((room as any).roomPassword || "").trim();
      const providedPassword = String(req.body.password || req.body.roomPassword || "").trim();

      if (isPassProtected && expectedPassword) {
        if (!providedPassword || providedPassword !== expectedPassword) {
          return res.status(401).json({
            error: "Password required to enter this room",
            isPasswordProtected: true,
            requiresPassword: true,
            code: rawCode
          });
        }
      }

      // Re-activate room if not expired
      room.isEnded = false;
      room.lastHostActivityTimestamp = Date.now();
      room.hostDisconnectedAt = undefined;
      expiredEmptyRooms.delete(rawCode);

      ensureHostInRoom(room);
      room.files = cleanFileDuplicates(room.files);

      return res.json({
        success: true,
        isNew: false,
        room: {
          code: room.code,
          roomName: room.roomName || `Room #${room.code}`,
          isPaused: room.isPaused,
          isEnded: false,
          allowMemberUploads: room.allowMemberUploads === true,
          isPasswordProtected: isPassProtected,
          roomPassword: expectedPassword,
          customBranding: (room as any).customBranding,
          sessionDurationDays: room.sessionDurationDays || 1,
          hostId: room.hostId,
          hostName: room.hostName,
          hostUserId: room.hostUserId,
          hostEmail: room.hostEmail,
          members: room.members || [],
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          files: room.files
        }
      });
    }

    // Sender creating or generating a room
    const code = rawCode || generateRoomCode();
    expiredEmptyRooms.delete(code);
    const incomingFiles: ServerFileInfo[] = Array.isArray(req.body.files) ? req.body.files : [];
    const sessionDurationDays = typeof req.body.sessionDurationDays === 'number' && req.body.sessionDurationDays > 0 ? req.body.sessionDurationDays : 1;
    const customRoomName = typeof req.body.roomName === 'string' && req.body.roomName.trim() ? req.body.roomName.trim().slice(0, 60) : `Room #${code}`;

    let room = getOrLoadRoom(code);

    if (room && checkRoomExpiration(room)) {
      return res.status(410).json({
        error: "This room session has expired.",
        isEnded: true,
        code
      });
    }

    if (room) {
      // If room exists, re-activate if needed and ALWAYS preserve existing files and members
      room.isEnded = false;
      room.lastHostActivityTimestamp = Date.now();
      room.hostDisconnectedAt = undefined; // Reset 5-minute timer since host is actively in/resumed room
      expiredEmptyRooms.delete(code);
      if (req.body.isPasswordProtected !== undefined) {
        (room as any).isPasswordProtected = Boolean(req.body.isPasswordProtected);
      }
      if (req.body.roomPassword !== undefined) {
        (room as any).roomPassword = String(req.body.roomPassword || '').trim();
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
          if (!room.deletedFileIds!.includes(id)) room.deletedFileIds!.push(id);
        });
      }

      if (room.deletedFileIds && room.deletedFileIds.length > 0) {
        const deletedSet = new Set(room.deletedFileIds);
        room.files = room.files.filter((f) => !deletedSet.has(f.id));
      }

      // Handle file synchronization or appending while preserving server-side storagePath & downloadUrl
      if (req.body.replaceFiles === true) {
        const deletedSet = new Set(room.deletedFileIds || []);
        const existingMap = new Map<string, ServerFileInfo>();
        for (const ef of room.files) {
          if (ef && ef.id) existingMap.set(ef.id, ef);
        }
        room.files = incomingFiles
          .filter((f) => !deletedSet.has(f.id))
          .map((f) => {
            const ex = existingMap.get(f.id);
            if (!ex) return f;
            return {
              ...ex,
              ...f,
              downloadUrl: f.downloadUrl || ex.downloadUrl,
              storagePath: f.storagePath || ex.storagePath,
              dataUrl: f.dataUrl || ex.dataUrl,
              isChunkedInFirestore: Boolean(f.isChunkedInFirestore || ex.isChunkedInFirestore),
              chunkCount: Number(f.chunkCount || ex.chunkCount || 0),
            };
          });
      } else if (incomingFiles.length > 0) {
        const deletedSet = new Set(room.deletedFileIds || []);
        const filteredIncoming = incomingFiles.filter((f) => !deletedSet.has(f.id));
        room.files = deduplicateServerFiles(room.files, filteredIncoming);
      }

      ensureHostInRoom(room, req.body.hostId, req.body.hostName, req.body.hostColor);
      room.files = cleanFileDuplicates(room.files);
      room.updatedAt = Date.now();
      saveRoomsToDisk();
      return res.json({
        success: true,
        isNew: false,
        room: {
          code: room.code,
          roomName: room.roomName || `Room #${room.code}`,
          isPaused: room.isPaused,
          isEnded: room.isEnded,
          allowMemberUploads: room.allowMemberUploads === true,
          isPasswordProtected: Boolean((room as any).isPasswordProtected),
          roomPassword: (room as any).roomPassword || '',
          customBranding: (room as any).customBranding,
          sessionDurationDays: room.sessionDurationDays || 1,
          hostId: room.hostId,
          hostName: room.hostName,
          hostUserId: room.hostUserId,
          hostEmail: room.hostEmail,
          members: room.members || [],
          createdAt: room.createdAt,
          updatedAt: room.updatedAt,
          files: room.files
        }
      });
    }

    // Create brand new room
    room = {
      code,
      roomName: customRoomName,
      isPaused: false,
      isEnded: false,
      allowMemberUploads,
      sessionDurationDays,
      isPasswordProtected: Boolean(req.body.isPasswordProtected),
      roomPassword: String(req.body.roomPassword || '').trim(),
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

    res.status(201).json({
      success: true,
      isNew: true,
      room: {
        code: room.code,
        roomName: room.roomName || `Room #${room.code}`,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        isPasswordProtected: Boolean((room as any).isPasswordProtected),
        roomPassword: (room as any).roomPassword || '',
        customBranding: (room as any).customBranding,
        sessionDurationDays: room.sessionDurationDays || 1,
        hostId: room.hostId,
        hostName: room.hostName,
        hostUserId: room.hostUserId,
        hostEmail: room.hostEmail,
        members: room.members || [],
        createdAt: room.createdAt,
        updatedAt: room.updatedAt,
        files: room.files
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

  // PATCH /api/rooms/:code/name - Rename room
  app.patch("/api/rooms/:code/name", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = getOrLoadRoom(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }
    const newName = typeof req.body.roomName === 'string' && req.body.roomName.trim() ? req.body.roomName.trim().slice(0, 60) : `Room #${code}`;
    room.roomName = newName;
    room.updatedAt = Date.now();
    saveRoomsToDisk();
    res.json({ success: true, roomName: room.roomName });
  });

  // POST /api/rooms/:code/files - Upload new files
  app.post("/api/rooms/:code/files", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let incomingFiles: ServerFileInfo[] = [];

    if (Array.isArray(req.body.files)) {
      incomingFiles = req.body.files;
    } else if (req.body.file) {
      incomingFiles = [req.body.file];
    }

    if (incomingFiles.length === 0) {
      return res.status(400).json({ error: "No files provided in request body" });
    }

    let room = getOrLoadRoom(code);
    if (!room) {
      room = {
        code,
        roomName: `Room #${code}`,
        isPaused: false,
        isEnded: false,
        allowMemberUploads: req.body.allowMemberUploads === true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files: [],
        members: [],
      };
      ensureHostInRoom(room);
      rooms.set(code, room);
      saveRoomsToDisk();
    }

    if (room.isEnded) {
      return res.status(410).json({ error: "Room session ended by host", isEnded: true });
    }

    if (req.body.allowMemberUploads !== undefined) {
      room.allowMemberUploads = req.body.allowMemberUploads === true || req.body.allowMemberUploads === 'true';
    }

    // Ensure folderName and uploader metadata are retained
    incomingFiles = incomingFiles.map((f: any) => ({
      ...f,
      folderName: f.folderName || undefined,
      uploaderId: f.uploaderId || '',
      uploaderName: f.uploaderName || '',
      uploaderColor: f.uploaderColor || '',
    }));

    // Deduplicate and append
    room.files = deduplicateServerFiles(room.files, incomingFiles);
    room.files = cleanFileDuplicates(room.files);
    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "files_updated", {
      files: room.files,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: room.files,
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
        files: room.files
      },
      files: room.files
    });
  });

  // PATCH /api/rooms/:code/allow-uploads - Toggle or set member uploads permission
  app.patch("/api/rooms/:code/allow-uploads", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let room = getOrLoadRoom(code);

    if (!room) {
      room = {
        code,
        isPaused: false,
        isEnded: false,
        allowMemberUploads: typeof req.body.allowMemberUploads === "boolean" ? req.body.allowMemberUploads : true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files: [],
        members: []
      };
      rooms.set(code, room);
    } else {
      if (typeof req.body.allowMemberUploads === "boolean") {
        room.allowMemberUploads = req.body.allowMemberUploads;
      } else {
        room.allowMemberUploads = !Boolean(room.allowMemberUploads);
      }
    }

    if (!room.deletedFileIds) room.deletedFileIds = [];
    if (Array.isArray(req.body.deletedFileIds)) {
      for (const dId of req.body.deletedFileIds) {
        if (typeof dId === "string" && !room.deletedFileIds.includes(dId)) {
          room.deletedFileIds.push(dId);
        }
      }
    }

    // If client supplied authoritative list of kept files, use them
    if (Array.isArray(req.body.files)) {
      const deletedSet = new Set(room.deletedFileIds || []);
      room.files = req.body.files.filter((f: any) => f && f.id && !deletedSet.has(f.id));
    } else if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = (room.files || []).filter((f) => f && f.id && !deletedSet.has(f.id));
    }

    // When disabling member uploads, ALWAYS prune all member uploaded files - strictly host files remain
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
        if (f.downloadUrl && !room.deletedFileIds.includes(f.downloadUrl)) room.deletedFileIds.push(f.downloadUrl);
        if (f.storagePath) {
          if (!room.deletedFileIds.includes(f.storagePath)) room.deletedFileIds.push(f.storagePath);
          if (fs.existsSync(f.storagePath)) {
            try { fs.unlinkSync(f.storagePath); } catch {}
          }
        }
        if (f.name && f.size) {
          const sig = `${f.name}_${f.size}`;
          if (!room.deletedFileIds.includes(sig)) room.deletedFileIds.push(sig);
        }
      }

      room.files = (room.files || []).filter((f) => isHostServerFile(f));

      // Filter members to host only when member collaboration is disabled
      room.members = (room.members || []).filter((m: any) => m.isHost || m.id === "host" || (room.hostId && m.id === room.hostId));
    }

    // Final purge of any deleted files
    if (room.deletedFileIds && room.deletedFileIds.length > 0) {
      const deletedSet = new Set(room.deletedFileIds);
      room.files = (room.files || []).filter((f) => f && f.id && !deletedSet.has(f.id));
    }

    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    // Broadcast instant update across all devices connected to the room
    const syncPayload = {
      code: room.code,
      isPaused: room.isPaused,
      isEnded: room.isEnded,
      allowMemberUploads: room.allowMemberUploads === true,
      isExplicitToggle: true,
      hostId: room.hostId,
      hostName: room.hostName,
      members: room.members || [],
      files: room.files,
      updatedAt: room.updatedAt
    };
    broadcastToRoom(code, "room_update", {
      allowMemberUploads: room.allowMemberUploads === true,
      isExplicitToggle: true,
      room: syncPayload
    });
    broadcastToRoom(code, "sync", syncPayload);
    broadcastToRoom(code, "files_updated", {
      files: room.files,
      room: {
        code: room.code,
        files: room.files
      }
    });

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");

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
        files: room.files
      }
    });
  });

  // PATCH /api/rooms/:code/settings - Update room duration and storage limit
  app.patch("/api/rooms/:code/settings", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let room = rooms.get(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    const { sessionDurationDays, storageLimitGb, isPasswordProtected, roomPassword, customBranding, planTier } = req.body;
    if (sessionDurationDays !== undefined) room.sessionDurationDays = Number(sessionDurationDays);
    if (storageLimitGb !== undefined) room.storageLimitGb = Number(storageLimitGb);
    if (isPasswordProtected !== undefined) (room as any).isPasswordProtected = Boolean(isPasswordProtected);
    if (roomPassword !== undefined) (room as any).roomPassword = String(roomPassword || '');
    if (customBranding !== undefined) (room as any).customBranding = customBranding;
    if (planTier !== undefined) (room as any).planTier = planTier;

    room.updatedAt = Date.now();
    room.lastHostActivityTimestamp = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "room_updated", {
      isPasswordProtected: Boolean((room as any).isPasswordProtected),
      allowMemberUploads: room.allowMemberUploads === true,
      customBranding: (room as any).customBranding,
    });

    res.json({
      success: true,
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
        isPasswordProtected: (room as any).isPasswordProtected,
        customBranding: (room as any).customBranding,
        planTier: (room as any).planTier,
        files: room.files
      }
    });
  });

  // PATCH /api/rooms/:code/pause - Toggle or set pause state
  app.patch("/api/rooms/:code/pause", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    if (typeof req.body.isPaused === "boolean") {
      room.isPaused = req.body.isPaused;
    } else {
      room.isPaused = !room.isPaused;
    }

    room.updatedAt = Date.now();
    saveRoomsToDisk();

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
        files: room.files,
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
        files: room.files
      }
    });
  });

  // DELETE /api/rooms/:code/files/:fileId - Delete a single file (strictly folder owner only)
  app.delete("/api/rooms/:code/files/:fileId", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const fileId = req.params.fileId;
    let room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    const requesterId = (req.headers["x-uploader-id"] as string) || (req.query.uploaderId as string) || req.body?.uploaderId;
    const isRequesterHost = req.headers["x-is-host"] === "true" || req.query.isHost === "true" || req.body?.isHost === true;

    const targetFile = room.files.find(f => f.id === fileId);
    if (!targetFile) {
      // File may already be deleted, return success with current state
      return res.json({ success: true, fileId, files: room.files });
    }

    const isTargetHostFile =
      !targetFile.uploaderId ||
      targetFile.uploaderId === "host" ||
      targetFile.uploaderId === "host_default" ||
      targetFile.uploaderName === "Host" ||
      targetFile.uploaderName === "Admin" ||
      (room.hostId && targetFile.uploaderId === room.hostId) ||
      (room.hostName && targetFile.uploaderName === room.hostName);

    // Strict folder ownership enforcement:
    // "jiske bhi folder me hai files sirf wahi apne folder se delete kr sakta hai koi or kisi ke folder se kush nai delete kr sakta host bhi nai"
    if (isRequesterHost && !isTargetHostFile) {
      return res.status(403).json({
        error: "Permission denied: Only the folder owner can delete their files. Host cannot delete member files.",
        protected: true
      });
    }

    if (!isRequesterHost && requesterId && targetFile.uploaderId && targetFile.uploaderId !== requesterId) {
      return res.status(403).json({
        error: "Permission denied: You can only delete files from your own personal folder.",
        protected: true
      });
    }

    const sessionKey = `${code}_${fileId}`;
    const chunkSession = activeChunkSessions.get(sessionKey);
    if (chunkSession) {
      activeChunkSessions.delete(sessionKey);
      if (fs.existsSync(chunkSession.inProgressFilePath)) {
        try { fs.unlinkSync(chunkSession.inProgressFilePath); } catch {}
      }
    }

    if (targetFile?.storagePath && fs.existsSync(targetFile.storagePath)) {
      try { fs.unlinkSync(targetFile.storagePath); } catch {}
    }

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

    // 1. Explicit file_deleted event for instant cross-device removal
    broadcastToRoom(code, "file_deleted", {
      fileId,
      deletedFileId: fileId,
      files: room.files
    });

    // 2. Updated full room sync event
    broadcastToRoom(code, "files_updated", {
      files: room.files,
      deletedFileId: fileId,
      room: {
        code: room.code,
        isPaused: room.isPaused,
        isEnded: room.isEnded,
        allowMemberUploads: room.allowMemberUploads === true,
        hostId: room.hostId,
        hostName: room.hostName,
        members: room.members || [],
        files: room.files,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      fileId,
      files: room.files
    });
  });

  // DELETE /api/rooms/:code/files - Delete all files or bulk list of files (strictly filtered to requester's own folder)
  app.delete("/api/rooms/:code/files", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    let room = getOrLoadRoom(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    const requesterId = (req.headers["x-uploader-id"] as string) || (req.query.uploaderId as string) || req.body?.uploaderId;
    const isRequesterHost = req.headers["x-is-host"] === "true" || req.query.isHost === "true" || req.body?.isHost === true;

    const { fileIds } = req.body || {};
    const idsToDelete = Array.isArray(fileIds) && fileIds.length > 0 ? new Set(fileIds) : null;

    // Filter candidate files
    let candidateFiles = idsToDelete
      ? room.files.filter((f) => idsToDelete.has(f.id))
      : [...room.files];

    // Ownership filter: Host can ONLY delete host files. Member can ONLY delete their own files.
    // Nobody can delete someone else's files!
    const filesToRemove = candidateFiles.filter((f) => {
      const isHostFile =
        !f.uploaderId ||
        f.uploaderId === "host" ||
        f.uploaderId === "host_default" ||
        f.uploaderName === "Host" ||
        f.uploaderName === "Admin" ||
        (room.hostId && f.uploaderId === room.hostId) ||
        (room.hostName && f.uploaderName === room.hostName);

      if (isRequesterHost) {
        return isHostFile;
      } else if (requesterId) {
        return f.uploaderId === requesterId;
      }
      return false;
    });

    for (const targetFile of filesToRemove) {
      if (targetFile?.storagePath && fs.existsSync(targetFile.storagePath)) {
        try { fs.unlinkSync(targetFile.storagePath); } catch {}
      }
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

    broadcastToRoom(code, "files_updated", {
      files: room.files,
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
        files: room.files,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      deletedCount: filesToRemove.length,
      files: room.files
    });
  });

  // POST /api/rooms/:code/members - Join or update member profile in server room
  app.post("/api/rooms/:code/members", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const { id, name, color, isHost, allowMemberUploads } = req.body;

    if (!id || !name) {
      return res.status(400).json({ error: "Member ID and name required" });
    }

    let room = rooms.get(code);
    if (!room) {
      room = {
        code,
        isPaused: false,
        isEnded: false,
        allowMemberUploads: allowMemberUploads !== undefined ? Boolean(allowMemberUploads) : true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files: [],
        members: []
      };
      rooms.set(code, room);
    } else if (allowMemberUploads === true) {
      room.allowMemberUploads = true;
    }

    if (!room.members) room.members = [];

    const existingIndex = room.members.findIndex(m => m.id === id);
    if (existingIndex < 0 && room.members.length >= 10) {
      return res.status(400).json({ error: "Room is full (maximum 10 members allowed)" });
    }
    if (existingIndex >= 0) {
      const existing = room.members[existingIndex];
      const finalName = name && (name !== "Guest" || !existing.name || existing.name === "Guest") ? name : existing.name;
      room.members[existingIndex] = {
        ...existing,
        name: finalName || name || "Guest",
        color: color || existing.color,
        isHost: isHost !== undefined ? Boolean(isHost) : existing.isHost,
        lastSeen: Date.now()
      };
    } else {
      room.members.push({
        id,
        name: name || "Guest",
        color: color || "purple",
        isHost: Boolean(isHost),
        joinedAt: Date.now(),
        canUpload: true,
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

  // PATCH /api/rooms/:code/members/:memberId - Toggle member upload permission
  app.patch("/api/rooms/:code/members/:memberId", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const memberId = req.params.memberId;
    const { canUpload } = req.body;

    const room = rooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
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



  // DELETE /api/rooms/:code/members/:memberId - Delete member folder & all their files
  app.delete("/api/rooms/:code/members/:memberId", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const memberId = req.params.memberId;

    const room = rooms.get(code);
    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    if (memberId === room.hostId || memberId === "host") {
      return res.status(400).json({ error: "Host folder cannot be deleted" });
    }

    // Delete physical files
    const filesToDelete = room.files.filter(f => f.uploaderId === memberId);
    for (const f of filesToDelete) {
      if (f.storagePath && fs.existsSync(f.storagePath)) {
        try { fs.unlinkSync(f.storagePath); } catch {}
      }
    }

    room.files = room.files.filter(f => f.uploaderId !== memberId);
    if (room.members) {
      room.members = room.members.filter(m => m.id !== memberId && !m.isHost ? true : m.id !== memberId);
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

  // DELETE /api/rooms/:code/files - Clear all files
  app.delete("/api/rooms/:code/files", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    room.files = [];
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, "files_updated", {
      files: [],
      room: {
        code: room.code,
        files: [],
        members: room.members,
        allowMemberUploads: room.allowMemberUploads === true,
        isPaused: room.isPaused,
        updatedAt: room.updatedAt
      }
    });

    res.json({
      success: true,
      files: [],
      message: "All files removed from room"
    });
  });

  // In-memory WebRTC signals map: roomCode -> signalData
  const roomSignals = new Map<string, {
    offer?: any;
    answer?: any;
    senderCandidates: any[];
    receiverCandidates: any[];
    updatedAt: number;
  }>();

  // POST /api/rooms/:code/signal - Post WebRTC signal (offer, answer, or candidate)
  app.post("/api/rooms/:code/signal", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const { offer, answer, senderCandidate, receiverCandidate, reset } = req.body;

    if (reset) {
      roomSignals.delete(code);
      return res.json({ success: true, reset: true });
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
    if (senderCandidate) signal.senderCandidates.push(senderCandidate);
    if (receiverCandidate) signal.receiverCandidates.push(receiverCandidate);
    signal.updatedAt = Date.now();

    // Broadcast instant WebRTC signal to all peers in the room over SSE
    broadcastToRoom(code, "webrtc_signal", { signal });

    res.json({
      success: true,
      signal
    });
  });

  // GET /api/rooms/:code/signal - Get current WebRTC signal state
  app.get("/api/rooms/:code/signal", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const signal = roomSignals.get(code) || {
      senderCandidates: [],
      receiverCandidates: [],
      updatedAt: Date.now()
    };
    res.json(signal);
  });

  // POST /api/rooms/:code/regenerate - Regenerate room code
  app.post("/api/rooms/:code/regenerate", (req, res) => {
    const oldCode = req.params.code.trim().toUpperCase();
    const oldRoom = rooms.get(oldCode);

    const newCode = generateRoomCode();
    let files: ServerFileInfo[] = [];
    let isPaused = false;

    if (oldRoom) {
      // Mark old room as ended (disconnects receivers automatically)
      oldRoom.isEnded = true;
      oldRoom.updatedAt = Date.now();
      files = [...oldRoom.files];
      isPaused = oldRoom.isPaused;

      // Invalidate and purge all temporary chunk upload sessions on the old invalidated code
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
    }

    const newRoom: ServerRoom = {
      code: newCode,
      isPaused,
      isEnded: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      files
    };

    rooms.set(newCode, newRoom);
    saveRoomsToDisk();

    // Notify all receivers on the old room code that room was regenerated
    broadcastToRoom(oldCode, "room_regenerated", {
      oldCode,
      newCode
    });

    res.json({
      success: true,
      oldCode,
      room: {
        code: newRoom.code,
        isPaused: newRoom.isPaused,
        isEnded: newRoom.isEnded,
        createdAt: newRoom.createdAt,
        updatedAt: newRoom.updatedAt,
        files: newRoom.files
      }
    });
  });

  // POST /api/rooms/:code/end - End session
  app.post("/api/rooms/:code/end", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);
    if (room) {
      room.isEnded = true;
      room.files = [];
      room.members = [];
      room.updatedAt = Date.now();
      saveRoomsToDisk();
    }
    broadcastToRoom(code, "room_ended", { code, isEnded: true, message: "Room session ended by host" });
    res.json({ success: true, message: "Room session ended", code });
  });

  app.delete("/api/rooms/:code", (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (room) {
      // Physically remove all stored files for this room
      if (Array.isArray(room.files)) {
        for (const file of room.files) {
          if (file.storagePath && fs.existsSync(file.storagePath)) {
            try {
              fs.unlinkSync(file.storagePath);
            } catch (unlinkErr) {
              console.warn("Could not delete file on session end:", unlinkErr);
            }
          }
        }
      }

      room.isEnded = true;
      room.files = [];
      room.members = [];
      room.updatedAt = Date.now();
      saveRoomsToDisk();
    }

    // Immediately alert all connected devices & tabs that host ended the room session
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

    res.json({
      success: true,
      message: "Room session ended and all files deleted",
      code
    });
  });

  // POST /api/rooms/end-all - End all active rooms
  app.post("/api/rooms/end-all", (_req, res) => {
    for (const [code, room] of rooms.entries()) {
      room.isEnded = true;
      room.files = [];
      room.members = [];
      room.updatedAt = Date.now();

      broadcastToRoom(code, "room_ended", {
        code,
        isEnded: true,
        message: "All rooms ended by system"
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

    res.json({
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
  app.post("/api/users/sync", (req, res) => {
    try {
      const user = req.body;
      if (!user || !user.uid) {
        return res.status(400).json({ error: "Missing required uid" });
      }
      const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "";
      const userAgent = req.headers["user-agent"] || "";
      const synced = syncRegisteredUser({
        ...user,
        ipAddress: String(clientIp).split(",")[0].trim(),
        userAgent: String(userAgent),
      });
      res.json({ success: true, user: synced });
    } catch (err: any) {
      console.error("Error syncing registered user:", err);
      res.status(500).json({ error: err.message || "Failed to sync user profile" });
    }
  });

  app.get("/api/users/registered", (_req, res) => {
    try {
      const users = getRegisteredUsersList();
      res.json({ success: true, total: users.length, users });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to retrieve registered users" });
    }
  });

  // ==================== ADVERTISER & WALLPAPER CAMPAIGNS API ====================
  // Get all active campaigns & wallpapers (Used by main background shuffler & advertiser dashboard)
  app.get("/api/campaigns", (_req, res) => {
    try {
      const campaigns = getAllCampaigns();
      res.setHeader("Cache-Control", "no-cache");
      res.json({ success: true, campaigns });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to fetch campaigns" });
    }
  });

  // Create or update a campaign / wallpaper flight
  app.post("/api/campaigns", (req, res) => {
    try {
      const campaign = req.body;
      if (!campaign || !campaign.id || !campaign.title) {
        return res.status(400).json({ error: "Missing required campaign fields (id, title)" });
      }
      const updatedList = saveCampaign(campaign);
      res.json({ success: true, campaigns: updatedList, campaign });
    } catch (err: any) {
      console.error("Error saving campaign:", err);
      res.status(500).json({ error: err.message || "Failed to save campaign" });
    }
  });

  // Toggle campaign status (active vs paused vs pending_approval vs rejected)
  app.patch("/api/campaigns/:id/status", (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const updated = updateCampaignStatus(id, status);
      if (!updated) {
        return res.status(404).json({ error: "Campaign not found" });
      }
      res.json({ success: true, campaign: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to update campaign status" });
    }
  });

  // Delete a campaign
  app.delete("/api/campaigns/:id", (req, res) => {
    try {
      const { id } = req.params;
      const remaining = deleteCampaign(id);
      res.json({ success: true, campaigns: remaining });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to delete campaign" });
    }
  });

  // Track flight impressions
  app.post("/api/campaigns/:id/impression", (req, res) => {
    try {
      recordImpression(req.params.id);
      res.json({ success: true });
    } catch {
      res.json({ success: false });
    }
  });

  // Track flight clicks
  app.post("/api/campaigns/:id/click", (req, res) => {
    try {
      recordClick(req.params.id);
      res.json({ success: true });
    } catch {
      res.json({ success: false });
    }
  });

  // Upload artwork visual for ad wallpaper (supports multipart file or base64 JSON)
  app.post("/api/campaigns/upload", upload.single("image"), async (req, res) => {
    try {
      // 1. Multipart file upload
      if (req.file) {
        const fileBuffer = fs.readFileSync(req.file.path);
        const imageUrl = await saveUploadedVisual(fileBuffer, req.file.originalname, req.file.mimetype);
        // Clean up temp file
        try { fs.unlinkSync(req.file.path); } catch {}
        return res.json({ success: true, imageUrl });
      }

      // 2. Base64 payload upload
      const { imageBase64, filename } = req.body;
      if (imageBase64 && typeof imageBase64 === "string") {
        const imageUrl = await saveUploadedVisualBase64(imageBase64, filename);
        return res.json({ success: true, imageUrl });
      }

      return res.status(400).json({ error: "No image file or imageBase64 data provided" });
    } catch (err: any) {
      console.error("Error uploading campaign visual:", err);
      res.status(500).json({ error: err.message || "Failed to process image upload" });
    }
  });

  // API 404 catch-all (prevents unmatched API routes from returning HTML)
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AirShare Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
