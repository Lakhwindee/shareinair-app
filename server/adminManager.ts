import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  hashPasswordSecret,
  issueSignedAnonymousId,
  timingSafeEqualStr,
  verifyPasswordSecret,
  verifySignedAnonymousId,
} from './securityUtils.ts';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const ADMIN_DATA_DIR = path.join(UPLOADS_DIR, 'admin_meta');

if (!fs.existsSync(ADMIN_DATA_DIR)) {
  fs.mkdirSync(ADMIN_DATA_DIR, { recursive: true });
}

const ADMINS_FILE = path.join(ADMIN_DATA_DIR, 'admins.json');
const AUDIT_LOGS_FILE = path.join(ADMIN_DATA_DIR, 'audit_logs.json');
const SETTINGS_FILE = path.join(ADMIN_DATA_DIR, 'settings.json');
const REPORTS_FILE = path.join(ADMIN_DATA_DIR, 'reports.json');
const ANNOUNCEMENTS_FILE = path.join(ADMIN_DATA_DIR, 'announcements.json');
const SESSIONS_FILE = path.join(ADMIN_DATA_DIR, 'sessions.json');
const METRICS_FILE = path.join(ADMIN_DATA_DIR, 'metrics.json');
const ANONYMOUS_USERS_FILE = path.join(ADMIN_DATA_DIR, 'anonymous_users.json');
const REGISTERED_USERS_FILE = path.join(ADMIN_DATA_DIR, 'registered_users.json');

export interface RegisteredUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  plan: 'free' | 'pro' | 'business' | 'agency' | 'enterprise' | string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  totalTransfersCount?: number;
  roomsCreatedCount?: number;
  createdAt: number;
  lastLoginAt: number;
  status: 'active' | 'suspended' | 'blocked';
  role?: string;
  phone?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AnonymousUser {
  anonymousUserId: string;
  createdAt: number;
  lastActiveAt: number;
  storageUsedBytes: number;
  storageQuotaBytes: number; // default 5 GB = 5 * 1024 * 1024 * 1024
  fileCount: number;
  folderCount: number;
  uploadCount: number;
  downloadCount: number;
  shareCount: number;
  status: 'active' | 'rate_limited' | 'blocked';
  riskScore: number;
  abuseFlags: string[];
  lastRiskEvent?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'super_admin' | 'moderator' | 'auditor';
  createdAt: number;
  lastLoginAt: number;
  isPrimary?: boolean;
}

export interface AdminSession {
  token: string;
  adminId: string;
  email: string;
  role: string;
  createdAt: number;
  expiresAt: number;
  ipAddress?: string;
  userAgent?: string;
}

export interface AdminAuditLog {
  id: string;
  timestamp: number;
  actor: string;
  action: string;
  targetType: 'room' | 'file' | 'member' | 'settings' | 'user' | 'system';
  targetId?: string;
  details: string;
  ipAddress?: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface AdminAppSettings {
  maxFileSizeMb: number;
  defaultRoomDurationDays: number;
  maxMembersPerRoom: number;
  allowGuestUploadsDefault: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  rateLimitPerMinute: number;
  autoCleanupDays: number;
  enablePublicP2P: boolean;
  allowedFileExtensions?: string[];
  blockedFileExtensions?: string[];
  freeStorageQuotaGb: number;
  uploadRateLimitPerMinute: number;
  apiRateLimitPerMinute: number;
  maxConcurrentUploads: number;
  freeFileRetentionDays: number;
  abuseThresholdRiskScore: number;
  blockDurationHours: number;
  anonymousSessionExpiryDays: number;
  freePlanPrice: string;
  proPlanPrice: string;
  businessPlanPrice?: string;
  agencyPlanPrice?: string;
  enterprisePlanPrice: string;
  proStorageQuotaGb: number;
  businessStorageQuotaGb?: number;
  agencyStorageQuotaGb?: number;
  enterpriseStorageQuotaGb: number;
  freeMaxRoomDurationDays?: number;
  proMaxRoomDurationDays?: number;
  businessMaxRoomDurationDays?: number;
  agencyMaxRoomDurationDays?: number;
  enterpriseMaxRoomDurationDays?: number;
}

export interface AdminReportItem {
  id: string;
  roomCode?: string;
  fileId?: string;
  fileName?: string;
  reportedBy?: string;
  reason: 'spam' | 'copyright' | 'malware' | 'abuse' | 'other';
  description: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  createdAt: number;
  updatedAt: number;
  actionTaken?: string;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'maintenance' | 'success';
  isActive: boolean;
  targetRooms?: string[];
  createdAt: number;
  expiresAt?: number;
}

export interface TransferMetrics {
  totalDownloads: number;
  totalBandwidthBytes: number;
  fileDownloadCounts: Record<string, number>;
  hourlyDownloads: Record<string, number>;
}

// In-Memory state backed by JSON persistence
const PRIMARY_SUPER_ADMIN_EMAIL = 'manindersinghjudge@gmail.com';

let adminUsers: AdminUser[] = [];
let activeSessions: Map<string, AdminSession> = new Map();
let auditLogs: AdminAuditLog[] = [];
let anonymousUsersMap: Map<string, AnonymousUser> = new Map();
let registeredUsersMap: Map<string, RegisteredUser> = new Map();
let rateLimitHits: Map<string, { count: number; resetAt: number }> = new Map();

let appSettings: AdminAppSettings = {
  maxFileSizeMb: 2048, // 2GB
  defaultRoomDurationDays: 7,
  maxMembersPerRoom: 10,
  allowGuestUploadsDefault: true,
  maintenanceMode: false,
  maintenanceMessage: 'AirShare is undergoing scheduled maintenance. Please check back shortly.',
  rateLimitPerMinute: 120,
  autoCleanupDays: 14,
  enablePublicP2P: true,
  allowedFileExtensions: [],
  blockedFileExtensions: ['.exe', '.bat', '.cmd', '.scr', '.vbs'],
  freeStorageQuotaGb: 10,
  uploadRateLimitPerMinute: 60,
  apiRateLimitPerMinute: 240,
  maxConcurrentUploads: 10,
  freeFileRetentionDays: 3,
  abuseThresholdRiskScore: 70,
  blockDurationHours: 24,
  anonymousSessionExpiryDays: 30,
  freePlanPrice: '0',
  proPlanPrice: '9.99',
  businessPlanPrice: '29.99',
  agencyPlanPrice: '79.99',
  enterprisePlanPrice: '199.99',
  proStorageQuotaGb: 2000,
  businessStorageQuotaGb: 10000,
  agencyStorageQuotaGb: 50000,
  enterpriseStorageQuotaGb: 200000,
  freeMaxRoomDurationDays: 3,
  proMaxRoomDurationDays: 14,
  businessMaxRoomDurationDays: 30,
  agencyMaxRoomDurationDays: 60,
  enterpriseMaxRoomDurationDays: 90,
};
let reports: AdminReportItem[] = [];
let announcements: AdminAnnouncement[] = [];
let metrics: TransferMetrics = {
  totalDownloads: 0,
  totalBandwidthBytes: 0,
  fileDownloadCounts: {},
  hourlyDownloads: {},
};

// Safe file load/save helpers
function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data) as T;
    }
  } catch (e) {
    console.warn(`Could not read ${filePath}:`, e);
  }
  return fallback;
}

function safeWriteJson<T>(filePath: string, data: T): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.warn(`Could not write ${filePath}:`, e);
  }
}

// Initialize Admin Data
export function initAdminStore(): void {
  // Load admins
  adminUsers = safeReadJson<AdminUser[]>(ADMINS_FILE, []);
  
  // Environment specified admins
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);

  // Guarantee Primary Super Admin is registered
  const defaultAdmins = Array.from(new Set([PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase(), ...envAdmins]));

  for (const email of defaultAdmins) {
    const existing = adminUsers.find(u => u.email.toLowerCase() === email);
    if (!existing) {
      adminUsers.push({
        id: crypto.randomUUID(),
        email: email,
        name: email === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase() ? 'Super Admin (Owner)' : 'Administrator',
        role: 'super_admin',
        createdAt: Date.now(),
        lastLoginAt: 0,
        isPrimary: email === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase(),
      });
    } else if (email === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()) {
      existing.role = 'super_admin';
      existing.isPrimary = true;
    }
  }
  safeWriteJson(ADMINS_FILE, adminUsers);

  // Load audit logs
  auditLogs = safeReadJson<AdminAuditLog[]>(AUDIT_LOGS_FILE, []);
  
  // Load settings
  const loadedSettings = safeReadJson<Partial<AdminAppSettings>>(SETTINGS_FILE, {});
  appSettings = { ...appSettings, ...loadedSettings };

  // Load reports
  reports = safeReadJson<AdminReportItem[]>(REPORTS_FILE, []);

  // Load announcements
  announcements = safeReadJson<AdminAnnouncement[]>(ANNOUNCEMENTS_FILE, []);

  // Load metrics
  metrics = safeReadJson<TransferMetrics>(METRICS_FILE, {
    totalDownloads: 0,
    totalBandwidthBytes: 0,
    fileDownloadCounts: {},
    hourlyDownloads: {},
  });

  // Load active sessions
  const loadedSessions = safeReadJson<AdminSession[]>(SESSIONS_FILE, []);
  const now = Date.now();
  for (const s of loadedSessions) {
    if (s.expiresAt > now) {
      activeSessions.set(s.token, s);
    }
  }

  // Initial boot audit log if empty
  if (auditLogs.length === 0) {
    logAuditEvent({
      actor: 'System',
      action: 'SERVER_BOOTSTRAP',
      targetType: 'system',
      details: 'AirShare Secure Admin Subsystem initialized with production hardening.',
      severity: 'info',
    });
  }

  // Load anonymous users
  const loadedAnon = safeReadJson<AnonymousUser[]>(ANONYMOUS_USERS_FILE, []);
  anonymousUsersMap.clear();
  for (const u of loadedAnon) {
    anonymousUsersMap.set(u.anonymousUserId, u);
  }

  // Load registered users
  const loadedReg = safeReadJson<RegisteredUser[]>(REGISTERED_USERS_FILE, []);
  registeredUsersMap.clear();
  for (const u of loadedReg) {
    if (u && u.uid) {
      registeredUsersMap.set(u.uid, u);
    }
  }
}

// Audit Logger
export function logAuditEvent(entry: Omit<AdminAuditLog, 'id' | 'timestamp'>): void {
  const log: AdminAuditLog = {
    id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    timestamp: Date.now(),
    ...entry,
  };
  auditLogs.unshift(log);
  if (auditLogs.length > 2000) {
    auditLogs = auditLogs.slice(0, 2000);
  }
  safeWriteJson(AUDIT_LOGS_FILE, auditLogs);
}

// Metric Tracker for Downloads
export function trackFileDownload(fileId: string, fileSize: number): void {
  metrics.totalDownloads += 1;
  metrics.totalBandwidthBytes += (fileSize || 0);
  metrics.fileDownloadCounts[fileId] = (metrics.fileDownloadCounts[fileId] || 0) + 1;
  
  const hourKey = new Date().toISOString().substring(0, 13); // e.g. 2026-09-17T02
  metrics.hourlyDownloads[hourKey] = (metrics.hourlyDownloads[hourKey] || 0) + 1;

  safeWriteJson(METRICS_FILE, metrics);
}

// Session Creation & Verification
export function createAdminSession(admin: AdminUser, ip?: string, userAgent?: string): AdminSession {
  const token = 'ash_adm_' + crypto.randomBytes(32).toString('hex');
  const session: AdminSession = {
    token,
    adminId: admin.id,
    email: admin.email,
    role: admin.role,
    createdAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours validity
    ipAddress: ip,
    userAgent: userAgent,
  };

  activeSessions.set(token, session);
  safeWriteJson(SESSIONS_FILE, Array.from(activeSessions.values()));

  admin.lastLoginAt = Date.now();
  safeWriteJson(ADMINS_FILE, adminUsers);

  logAuditEvent({
    actor: admin.email,
    action: 'ADMIN_LOGIN',
    targetType: 'user',
    targetId: admin.id,
    details: `Admin logged in successfully (${admin.role}) from IP: ${ip || 'unknown'}`,
    ipAddress: ip,
    severity: 'info',
  });

  return session;
}

export function revokeAdminSession(token: string): boolean {
  const session = activeSessions.get(token);
  if (session) {
    activeSessions.delete(token);
    safeWriteJson(SESSIONS_FILE, Array.from(activeSessions.values()));
    logAuditEvent({
      actor: session.email,
      action: 'ADMIN_LOGOUT',
      targetType: 'user',
      targetId: session.adminId,
      details: `Admin session terminated cleanly.`,
      severity: 'info',
    });
    return true;
  }
  return false;
}

export function verifyAdminToken(token: string): AdminSession | null {
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;

  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    safeWriteJson(SESSIONS_FILE, Array.from(activeSessions.values()));
    return null;
  }
  return session;
}

// Middleware: Strict Server-Side Admin Authorization
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const customHeader = req.headers['x-admin-token'] as string;
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (customHeader) {
    token = customHeader.trim();
  }

  if (!token) {
    res.status(401).json({
      error: 'Unauthorized: Admin authentication token required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const session = verifyAdminToken(token);
  if (!session) {
    logAuditEvent({
      actor: 'Anonymous',
      action: 'FAILED_ADMIN_AUTH',
      targetType: 'system',
      details: `Unauthorized attempt to access ${req.originalUrl} from IP: ${req.ip}`,
      ipAddress: req.ip,
      severity: 'warning',
    });

    res.status(401).json({
      error: 'Invalid or expired admin session token.',
      code: 'ADMIN_TOKEN_INVALID',
    });
    return;
  }

  // Bind session to request object
  (req as any).adminSession = session;
  next();
}

// Middleware: Strictly require Super Admin role (blocks moderators and auditors)
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = (req as any).adminSession as AdminSession | undefined;
  if (!session) {
    res.status(401).json({ error: 'Unauthorized: Admin authentication required.', code: 'ADMIN_AUTH_REQUIRED' });
    return;
  }
  if (session.role !== 'super_admin') {
    logAuditEvent({
      actor: session.email,
      action: 'PRIVILEGE_ESCALATION_BLOCKED',
      targetType: 'system',
      details: `Role "${session.role}" denied access to super-admin endpoint ${req.method} ${req.originalUrl}`,
      ipAddress: req.ip,
      severity: 'warning',
    });
    res.status(403).json({
      error: 'Forbidden: This operation requires Super Administrator privileges.',
      code: 'SUPER_ADMIN_REQUIRED',
    });
    return;
  }
  next();
}

// Middleware: Require Moderator or Super Admin (blocks read-only auditors from mutating state)
export function requireModeratorOrHigher(req: Request, res: Response, next: NextFunction): void {
  const session = (req as any).adminSession as AdminSession | undefined;
  if (!session) {
    res.status(401).json({ error: 'Unauthorized: Admin authentication required.', code: 'ADMIN_AUTH_REQUIRED' });
    return;
  }
  if (session.role !== 'super_admin' && session.role !== 'moderator') {
    res.status(403).json({
      error: 'Forbidden: Auditor accounts have read-only access.',
      code: 'MODERATOR_OR_HIGHER_REQUIRED',
    });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Hardened Admin Credential Verification & Brute-Force Protection
// Zero hardcoded passwords! Uses process.env.ADMIN_SECRET_KEY (preferred) or
// a one-time first-run scrypt password claimed via /api/admin/auth/bootstrap.
// ---------------------------------------------------------------------------
const ADMIN_AUTH_FILE = path.join(process.cwd(), 'uploads', 'admin_auth.json');

interface AdminAuthRecord {
  passwordHash: string;
  claimedByEmail: string;
  claimedAt: number;
}

interface LoginAttemptState {
  failedCount: number;
  firstFailedAt: number;
  lockedUntil: number;
}

const adminLoginAttempts = new Map<string, LoginAttemptState>();
const MAX_FAILED_ADMIN_ATTEMPTS = 5;
const ADMIN_LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function loadBootstrapAdminAuth(): AdminAuthRecord | null {
  try {
    if (fs.existsSync(ADMIN_AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8'));
      if (parsed && typeof parsed.passwordHash === 'string' && parsed.passwordHash.startsWith('scrypt:')) {
        return parsed as AdminAuthRecord;
      }
    }
  } catch {}
  return null;
}

export function getAdminAuthStatus(): {
  envSecretConfigured: boolean;
  bootstrapClaimed: boolean;
  needsInitialSetup: boolean;
} {
  const envKey = (process.env.ADMIN_SECRET_KEY || '').trim();
  const envSecretConfigured = envKey.length >= 12;
  const bootstrap = loadBootstrapAdminAuth();
  const bootstrapClaimed = Boolean(bootstrap);
  return {
    envSecretConfigured,
    bootstrapClaimed,
    needsInitialSetup: !envSecretConfigured && !bootstrapClaimed,
  };
}

export function bootstrapFirstRunAdminSecret(email: string, password: string): { success: boolean; error?: string } {
  const status = getAdminAuthStatus();
  if (status.envSecretConfigured) {
    return { success: false, error: 'ADMIN_SECRET_KEY is configured via environment; bootstrap is disabled.' };
  }
  if (status.bootstrapClaimed) {
    return { success: false, error: 'Admin password has already been initialized.' };
  }
  const cleanPass = (password || '').trim();
  if (cleanPass.length < 12) {
    return { success: false, error: 'Admin password must be at least 12 characters long.' };
  }
  const forbiddenWeak = ['admin123', 'admin1234567', 'password1234', 'airshare-admin-secret-2026', 'airshare-admin-2026'];
  if (forbiddenWeak.includes(cleanPass.toLowerCase())) {
    return { success: false, error: 'Please choose a strong, unique admin password.' };
  }

  const record: AdminAuthRecord = {
    passwordHash: hashPasswordSecret(cleanPass),
    claimedByEmail: (email || PRIMARY_SUPER_ADMIN_EMAIL).trim().toLowerCase(),
    claimedAt: Date.now(),
  };
  safeWriteJson(ADMIN_AUTH_FILE, record);
  return { success: true };
}

export function verifyAdminMasterSecret(inputKey: string): boolean {
  const candidate = (inputKey || '').trim();
  if (!candidate) return false;

  const envKey = (process.env.ADMIN_SECRET_KEY || '').trim();
  if (envKey) {
    // Environment secret ALWAYS takes strict precedence when configured
    return timingSafeEqualStr(candidate, envKey);
  }

  // Fallback ONLY to first-run scrypt hash if initialized (NEVER hardcoded strings!)
  const bootstrap = loadBootstrapAdminAuth();
  if (bootstrap?.passwordHash) {
    return verifyPasswordSecret(candidate, bootstrap.passwordHash);
  }
  return false;
}

export function checkAdminBruteForce(ip: string): { locked: boolean; retryAfterSeconds?: number } {
  const key = ip || 'unknown';
  const state = adminLoginAttempts.get(key);
  if (!state) return { locked: false };
  const now = Date.now();
  if (state.lockedUntil > now) {
    return { locked: true, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000) };
  }
  if (now - state.firstFailedAt > ADMIN_LOCKOUT_WINDOW_MS) {
    adminLoginAttempts.delete(key);
    return { locked: false };
  }
  return { locked: false };
}

export function recordFailedAdminLogin(ip: string): { locked: boolean; attemptsRemaining: number } {
  const key = ip || 'unknown';
  const now = Date.now();
  let state = adminLoginAttempts.get(key);
  if (!state || now - state.firstFailedAt > ADMIN_LOCKOUT_WINDOW_MS) {
    state = { failedCount: 1, firstFailedAt: now, lockedUntil: 0 };
  } else {
    state.failedCount += 1;
  }
  if (state.failedCount >= MAX_FAILED_ADMIN_ATTEMPTS) {
    state.lockedUntil = now + ADMIN_LOCKOUT_WINDOW_MS;
  }
  adminLoginAttempts.set(key, state);
  return {
    locked: state.lockedUntil > now,
    attemptsRemaining: Math.max(0, MAX_FAILED_ADMIN_ATTEMPTS - state.failedCount),
  };
}

export function clearFailedAdminLogins(ip: string): void {
  adminLoginAttempts.delete(ip || 'unknown');
}

// Getters & Mutators for Admin Data
export function getAdminUsers(): AdminUser[] {
  return adminUsers;
}

export function addAdminUser(email: string, name: string, role: 'super_admin' | 'moderator' | 'auditor'): AdminUser {
  const normalized = email.trim().toLowerCase();
  const existing = adminUsers.find(u => u.email.toLowerCase() === normalized);
  if (existing) {
    throw new Error(`Administrator with email ${email} already exists.`);
  }

  const newAdmin: AdminUser = {
    id: crypto.randomUUID(),
    email: normalized,
    name: name || normalized.split('@')[0],
    role: role || 'moderator',
    createdAt: Date.now(),
    lastLoginAt: 0,
    isPrimary: false,
  };

  adminUsers.push(newAdmin);
  safeWriteJson(ADMINS_FILE, adminUsers);
  return newAdmin;
}

export function removeAdminUser(adminId: string): boolean {
  const target = adminUsers.find(u => u.id === adminId || u.email.toLowerCase() === adminId.toLowerCase());
  if (!target) return false;
  if (target.isPrimary || target.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Cannot remove Primary Super Administrator.');
  }

  adminUsers = adminUsers.filter(u => u.id !== target.id);
  safeWriteJson(ADMINS_FILE, adminUsers);

  // Invalidate any active sessions for this admin
  for (const [token, session] of activeSessions.entries()) {
    if (session.adminId === target.id) {
      activeSessions.delete(token);
    }
  }
  safeWriteJson(SESSIONS_FILE, Array.from(activeSessions.values()));
  return true;
}

export function getAuditLogs(): AdminAuditLog[] {
  return auditLogs;
}

export function clearAuditLogs(): void {
  auditLogs = [];
  safeWriteJson(AUDIT_LOGS_FILE, auditLogs);
}

export function getAppSettings(): AdminAppSettings {
  return appSettings;
}

export function updateAppSettings(newSettings: Partial<AdminAppSettings>): AdminAppSettings {
  appSettings = { ...appSettings, ...newSettings };
  safeWriteJson(SETTINGS_FILE, appSettings);
  return appSettings;
}

export function getReports(): AdminReportItem[] {
  return reports;
}

export function addReport(report: Omit<AdminReportItem, 'id' | 'createdAt' | 'updatedAt' | 'status'>): AdminReportItem {
  const newReport: AdminReportItem = {
    id: 'rep_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    status: 'pending',
    ...report,
  };
  reports.unshift(newReport);
  safeWriteJson(REPORTS_FILE, reports);
  return newReport;
}

export function updateReportStatus(reportId: string, status: AdminReportItem['status'], actionTaken?: string): AdminReportItem | null {
  const item = reports.find(r => r.id === reportId);
  if (!item) return null;
  item.status = status;
  item.updatedAt = Date.now();
  if (actionTaken) item.actionTaken = actionTaken;
  safeWriteJson(REPORTS_FILE, reports);
  return item;
}

export function getAnnouncements(): AdminAnnouncement[] {
  return announcements;
}

export function addAnnouncement(ann: Omit<AdminAnnouncement, 'id' | 'createdAt'>): AdminAnnouncement {
  const newAnn: AdminAnnouncement = {
    id: 'ann_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    createdAt: Date.now(),
    ...ann,
  };
  announcements.unshift(newAnn);
  safeWriteJson(ANNOUNCEMENTS_FILE, announcements);
  return newAnn;
}

export function deleteAnnouncement(annId: string): boolean {
  const prevLen = announcements.length;
  announcements = announcements.filter(a => a.id !== annId);
  if (announcements.length !== prevLen) {
    safeWriteJson(ANNOUNCEMENTS_FILE, announcements);
    return true;
  }
  return false;
}

export function getMetrics(): TransferMetrics {
  return metrics;
}

export function isAuthorizedAdminEmail(email: string): AdminUser | null {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return null;
  const match = adminUsers.find(u => u.email.toLowerCase() === normalized);
  return match || null;
}

// Track anonymous account creation per IP (prevents unlimited anonymous account creation)
const ipAnonCreationTracker = new Map<string, { count: number; resetAt: number }>();
const MAX_ANON_ACCOUNTS_PER_IP_PER_DAY = 5;

/**
 * Resolve & verify an anonymous session.
 * - Accepts ONLY server-signed HMAC tokens (`anon_<hex>.<sig>`).
 * - Rejects client-forged / unsigned `x-anonymous-user-id` values to prevent quota spoofing.
 * - Caps new anonymous session issuance per IP per 24h.
 */
export function resolveSignedAnonymousSession(
  rawToken: string | undefined,
  ip?: string,
  userAgent?: string,
  allowCreate = true
): {
  ok: boolean;
  signedToken: string;
  canonicalId: string;
  user?: AnonymousUser;
  forgedAttempt?: boolean;
  rateLimited?: boolean;
  error?: string;
} {
  const cleanIp = (ip || 'unknown').trim();
  const hasProvidedToken = Boolean(rawToken && rawToken.trim().length > 0);

  if (hasProvidedToken) {
    const verified = verifySignedAnonymousId(rawToken);
    if (verified.valid && verified.canonicalId) {
      const user = getOrCreateAnonymousUser(verified.canonicalId, cleanIp, userAgent);
      return {
        ok: true,
        signedToken: rawToken!.trim(),
        canonicalId: verified.canonicalId,
        user,
      };
    }

    // Client sent an unsigned or tampered anonymous ID!
    if (!allowCreate) {
      return {
        ok: false,
        signedToken: '',
        canonicalId: '',
        forgedAttempt: true,
        error: 'Invalid or forged anonymous session token. Request a valid session from /api/anonymous/session.',
      };
    }
  }

  if (!allowCreate) {
    return {
      ok: false,
      signedToken: '',
      canonicalId: '',
      error: 'Missing signed anonymous session token.',
    };
  }

  // Enforce per-IP cap on creating brand-new anonymous sessions
  const now = Date.now();
  let ipWindow = ipAnonCreationTracker.get(cleanIp);
  if (!ipWindow || now > ipWindow.resetAt) {
    ipWindow = { count: 0, resetAt: now + 24 * 60 * 60 * 1000 };
    ipAnonCreationTracker.set(cleanIp, ipWindow);
  }

  if (ipWindow.count >= MAX_ANON_ACCOUNTS_PER_IP_PER_DAY) {
    // Reuse the most recent existing anonymous account from this IP instead of minting unlimited fresh quotas
    const existingForIp = Array.from(anonymousUsersMap.values())
      .filter((u) => u.ipAddress === cleanIp)
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];

    if (existingForIp) {
      // Re-sign is not possible for legacy IDs without deterministic sig, so issue fresh only if none exists;
      // otherwise deny new creation cleanly.
      return {
        ok: false,
        signedToken: '',
        canonicalId: existingForIp.anonymousUserId,
        rateLimited: true,
        error: 'Maximum anonymous session creations reached for this network today.',
      };
    }
  }

  ipWindow.count += 1;
  const newSignedToken = issueSignedAnonymousId();
  const { canonicalId } = verifySignedAnonymousId(newSignedToken);
  const user = getOrCreateAnonymousUser(canonicalId!, cleanIp, userAgent);

  return {
    ok: true,
    signedToken: newSignedToken,
    canonicalId: canonicalId!,
    user,
  };
}

export function getOrCreateAnonymousUser(anonymousUserId?: string, ip?: string, userAgent?: string): AnonymousUser {
  let id = anonymousUserId && anonymousUserId.startsWith('anon_') ? anonymousUserId.split('.')[0] : '';
  if (!id) {
    id = 'anon_' + crypto.randomUUID().replace(/-/g, '').substring(0, 16);
  }

  let user = anonymousUsersMap.get(id);
  const now = Date.now();
  const quotaBytes = (appSettings.freeStorageQuotaGb || 10) * 1024 * 1024 * 1024;

  if (!user) {
    user = {
      anonymousUserId: id,
      createdAt: now,
      lastActiveAt: now,
      storageUsedBytes: 0,
      storageQuotaBytes: quotaBytes,
      fileCount: 0,
      folderCount: 0,
      uploadCount: 0,
      downloadCount: 0,
      shareCount: 0,
      status: 'active',
      riskScore: 0,
      abuseFlags: [],
      ipAddress: ip,
      userAgent: userAgent,
    };
    anonymousUsersMap.set(id, user);
    saveAnonymousUsers();
  } else {
    user.lastActiveAt = now;
    user.storageQuotaBytes = quotaBytes;
    if (ip && ip !== 'unknown') user.ipAddress = ip;
    if (userAgent) user.userAgent = userAgent;
  }
  return user;
}

export function saveAnonymousUsers(): void {
  const arr = Array.from(anonymousUsersMap.values());
  safeWriteJson(ANONYMOUS_USERS_FILE, arr);
}

export function getAnonymousUsersList(): AnonymousUser[] {
  return Array.from(anonymousUsersMap.values());
}

/**
 * Compute aggregate storage used across all anonymous sessions sharing the same IP
 * (prevents quota bypass by clearing cookies / opening incognito tabs).
 */
export function getAggregateIpStorageBytes(ip?: string): number {
  if (!ip || ip === 'unknown') return 0;
  let total = 0;
  for (const u of anonymousUsersMap.values()) {
    if (u.ipAddress === ip) {
      total += Math.max(0, Number(u.storageUsedBytes) || 0);
    }
  }
  return total;
}

export function checkAnonymousQuota(
  anonymousUserId: string,
  incomingBytes: number,
  ip?: string
): { allowed: boolean; currentBytes: number; quotaBytes: number; message?: string } {
  const safeIncoming = Number(incomingBytes);
  if (!Number.isFinite(safeIncoming) || safeIncoming < 0) {
    return {
      allowed: false,
      currentBytes: 0,
      quotaBytes: 0,
      message: 'Invalid upload size specified.',
    };
  }

  const user = getOrCreateAnonymousUser(anonymousUserId, ip);
  if (user.status === 'blocked') {
    return {
      allowed: false,
      currentBytes: user.storageUsedBytes,
      quotaBytes: user.storageQuotaBytes,
      message: 'This anonymous session has been temporarily restricted by the administrator.',
    };
  }

  const quota = user.storageQuotaBytes || (appSettings.freeStorageQuotaGb || 10) * 1024 * 1024 * 1024;
  // Single account quota check
  if (user.storageUsedBytes + safeIncoming > quota) {
    const usedGb = (user.storageUsedBytes / (1024 * 1024 * 1024)).toFixed(2);
    const quotaGb = (quota / (1024 * 1024 * 1024)).toFixed(0);
    return {
      allowed: false,
      currentBytes: user.storageUsedBytes,
      quotaBytes: quota,
      message: `You've reached your ${quotaGb} GB free storage limit (${usedGb} GB used).`,
    };
  }

  // IP-aggregate quota check (allows up to 2x single-session quota per shared NAT/Wi-Fi IP, blocking infinite bypass)
  const ipToUse = ip && ip !== 'unknown' ? ip : user.ipAddress;
  if (ipToUse && ipToUse !== 'unknown') {
    const ipUsed = getAggregateIpStorageBytes(ipToUse);
    const ipCap = quota * 2;
    if (ipUsed + safeIncoming > ipCap) {
      return {
        allowed: false,
        currentBytes: ipUsed,
        quotaBytes: ipCap,
        message: 'Network anonymous storage limit reached. Sign in to continue uploading.',
      };
    }
  }

  return { allowed: true, currentBytes: user.storageUsedBytes, quotaBytes: quota };
}

export function recordAnonymousUpload(anonymousUserId: string, fileSize: number): void {
  const user = getOrCreateAnonymousUser(anonymousUserId);
  user.storageUsedBytes += Math.max(0, fileSize);
  user.fileCount += 1;
  user.uploadCount += 1;
  user.lastActiveAt = Date.now();
  saveAnonymousUsers();
}

export function releaseAnonymousUpload(anonymousUserId: string, fileSize: number): void {
  const user = getOrCreateAnonymousUser(anonymousUserId);
  user.storageUsedBytes = Math.max(0, user.storageUsedBytes - Math.max(0, fileSize));
  user.fileCount = Math.max(0, user.fileCount - 1);
  user.uploadCount = Math.max(0, user.uploadCount - 1);
  saveAnonymousUsers();
}

export function recordAnonymousDeletion(anonymousUserId: string, fileSize: number): void {
  const user = getOrCreateAnonymousUser(anonymousUserId);
  user.storageUsedBytes = Math.max(0, user.storageUsedBytes - Math.max(0, fileSize));
  user.fileCount = Math.max(0, user.fileCount - 1);
  saveAnonymousUsers();
}

export function recordAnonymousDownload(anonymousUserId: string): void {
  if (!anonymousUserId) return;
  const user = getOrCreateAnonymousUser(anonymousUserId);
  user.downloadCount += 1;
  user.lastActiveAt = Date.now();
  saveAnonymousUsers();
}

export function recordAnonymousShare(anonymousUserId: string): void {
  if (!anonymousUserId) return;
  const user = getOrCreateAnonymousUser(anonymousUserId);
  user.shareCount += 1;
  user.lastActiveAt = Date.now();
  saveAnonymousUsers();
}

export function checkRateLimit(key: string, limitPerMin: number): boolean {
  const now = Date.now();
  let hit = rateLimitHits.get(key);
  if (!hit || now > hit.resetAt) {
    hit = { count: 1, resetAt: now + 60 * 1000 };
    rateLimitHits.set(key, hit);
    return true;
  }
  hit.count += 1;
  if (hit.count > limitPerMin) {
    return false;
  }
  return true;
}

export function updateAnonymousUserStatus(anonymousUserId: string, status: 'active' | 'rate_limited' | 'blocked', reason?: string): AnonymousUser | null {
  const user = anonymousUsersMap.get(anonymousUserId);
  if (!user) return null;
  user.status = status;
  if (reason) {
    user.abuseFlags.push(reason);
    user.lastRiskEvent = reason;
  }
  saveAnonymousUsers();
  return user;
}

export function reconcileAnonymousStorage(rooms: Map<string, any>): Array<{ anonymousUserId: string; recordedBytes: number; actualBytes: number; diffBytes: number }> {
  const usageMap = new Map<string, number>();
  for (const room of rooms.values()) {
    if (room.files) {
      for (const f of room.files) {
        if (f.uploaderId) {
          const current = usageMap.get(f.uploaderId) || 0;
          usageMap.set(f.uploaderId, current + (f.size || 0));
        }
      }
    }
  }

  const discrepancies: Array<{ anonymousUserId: string; recordedBytes: number; actualBytes: number; diffBytes: number }> = [];
  for (const [userId, user] of anonymousUsersMap.entries()) {
    const actual = usageMap.get(userId) || 0;
    if (user.storageUsedBytes !== actual) {
      discrepancies.push({
        anonymousUserId: userId,
        recordedBytes: user.storageUsedBytes,
        actualBytes: actual,
        diffBytes: actual - user.storageUsedBytes,
      });
    }
  }
  return discrepancies;
}

// -------------------------------------------------------------
// REGISTERED SIGNED-UP USERS MANAGEMENT
// -------------------------------------------------------------
export function syncRegisteredUser(user: Partial<RegisteredUser> & { uid: string }): RegisteredUser {
  const existing = registeredUsersMap.get(user.uid);
  const now = Date.now();
  const quotaBytes = user.storageLimitBytes || (user.plan === 'pro' ? 2000 * 1024 * 1024 * 1024 : 10 * 1024 * 1024 * 1024);
  
  const isSuperAdminEmail = (user.email || '').trim().toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase();

  const updated: RegisteredUser = {
    uid: user.uid,
    email: user.email || existing?.email || '',
    displayName: user.displayName || existing?.displayName || (user.email ? user.email.split('@')[0] : 'User'),
    photoURL: user.photoURL !== undefined ? user.photoURL : (existing?.photoURL || null),
    plan: (user.plan as any) || existing?.plan || 'free',
    storageUsedBytes: user.storageUsedBytes !== undefined ? user.storageUsedBytes : (existing?.storageUsedBytes || 0),
    storageLimitBytes: quotaBytes,
    totalTransfersCount: user.totalTransfersCount !== undefined ? user.totalTransfersCount : (existing?.totalTransfersCount || 0),
    roomsCreatedCount: user.roomsCreatedCount !== undefined ? user.roomsCreatedCount : (existing?.roomsCreatedCount || 0),
    createdAt: existing?.createdAt || user.createdAt || now,
    lastLoginAt: now,
    status: existing?.status || 'active',
    role: existing?.role || (isSuperAdminEmail ? 'admin' : 'member'),
    phone: user.phone || existing?.phone,
    ipAddress: user.ipAddress || existing?.ipAddress,
    userAgent: user.userAgent || existing?.userAgent,
  };
  
  registeredUsersMap.set(user.uid, updated);
  safeWriteJson(REGISTERED_USERS_FILE, Array.from(registeredUsersMap.values()));
  return updated;
}

export function getRegisteredUsersList(): RegisteredUser[] {
  return Array.from(registeredUsersMap.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function updateRegisteredUser(uid: string, updates: Partial<RegisteredUser>): RegisteredUser | null {
  const user = registeredUsersMap.get(uid);
  if (!user) return null;
  const updated = { ...user, ...updates };
  registeredUsersMap.set(uid, updated);
  safeWriteJson(REGISTERED_USERS_FILE, Array.from(registeredUsersMap.values()));
  return updated;
}

export function deleteRegisteredUser(uid: string): boolean {
  if (registeredUsersMap.has(uid)) {
    registeredUsersMap.delete(uid);
    safeWriteJson(REGISTERED_USERS_FILE, Array.from(registeredUsersMap.values()));
    return true;
  }
  return false;
}

