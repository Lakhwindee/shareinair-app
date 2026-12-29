import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  initAdminStore,
  requireAdmin,
  requireSuperAdmin,
  requireModeratorOrHigher,
  createAdminSession,
  revokeAdminSession,
  verifyAdminToken,
  verifyAdminMasterSecret,
  getAdminAuthStatus,
  bootstrapFirstRunAdminSecret,
  checkAdminBruteForce,
  recordFailedAdminLogin,
  clearFailedAdminLogins,
  getAdminUsers,
  addAdminUser,
  removeAdminUser,
  getAuditLogs,
  clearAuditLogs,
  logAuditEvent,
  getAppSettings,
  updateAppSettings,
  getReports,
  addReport,
  updateReportStatus,
  getAnnouncements,
  addAnnouncement,
  deleteAnnouncement,
  getMetrics,
  isAuthorizedAdminEmail,
  trackFileDownload,
  getAnonymousUsersList,
  updateAnonymousUserStatus,
  reconcileAnonymousStorage,
  getRegisteredUsersList,
  updateRegisteredUser,
  deleteRegisteredUser,
} from './adminManager.ts';
import {
  getAllCampaigns,
  getUserCampaigns,
  getHouseCampaigns,
  saveCampaign,
  deleteCampaign,
  updateCampaignStatus,
} from './campaignManager.ts';
import type { AdminSession } from './adminManager.ts';
import { createRateLimiter, getClientIp } from './securityUtils.ts';

export function createAdminRouter(
  rooms: Map<string, any>,
  saveRoomsToDisk: () => void,
  broadcastToRoom: (code: string, eventType: string, payload: any) => void,
  uploadsDir: string
) {
  const router = express.Router();
  router.use(express.json({ limit: '2mb' }));
  initAdminStore();

  const adminLoginRateLimiter = createRateLimiter({
    name: 'admin_login_rate_limit',
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    message: 'Too many admin authentication attempts. Please try again later.',
  });

  // Helper to calculate directory size and file count
  function getDirectoryDiskStats(dirPath: string): { totalBytes: number; fileCount: number } {
    let totalBytes = 0;
    let fileCount = 0;
    try {
      if (fs.existsSync(dirPath)) {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isFile()) {
            fileCount++;
            try {
              const stat = fs.statSync(path.join(dirPath, entry.name));
              totalBytes += stat.size;
            } catch {}
          }
        }
      }
    } catch {
      console.warn('Error reading directory stats');
    }
    return { totalBytes, fileCount };
  }

  // -------------------------------------------------------------
  // PUBLIC / AUTH ENDPOINTS
  // -------------------------------------------------------------

  // GET /api/admin/auth/status - Reports whether ADMIN_SECRET_KEY or first-run setup is active (never exposes secrets)
  router.get('/auth/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      ...getAdminAuthStatus(),
    });
  });

  // POST /api/admin/auth/bootstrap - One-time first-run password claim ONLY if ADMIN_SECRET_KEY is not configured
  router.post('/auth/bootstrap', adminLoginRateLimiter, (req: Request, res: Response) => {
    const { email, password } = req.body || {};
    const ip = getClientIp(req);
    const result = bootstrapFirstRunAdminSecret(String(email || ''), String(password || ''));
    if (!result.success) {
      res.status(400).json({ error: result.error || 'Admin bootstrap failed.' });
      return;
    }

    logAuditEvent({
      actor: String(email || 'Primary Owner'),
      action: 'ADMIN_BOOTSTRAP_COMPLETED',
      targetType: 'system',
      details: `First-run admin password initialized from IP: ${ip}`,
      ipAddress: ip,
      severity: 'critical',
    });

    res.json({
      success: true,
      message: 'Admin password initialized securely. You may now sign in.',
    });
  });

  // POST /api/admin/auth/login - Strict env/scrypt verification + brute-force lockout (ZERO hardcoded passwords!)
  router.post('/auth/login', adminLoginRateLimiter, (req: Request, res: Response) => {
    const { email, passkey, password } = req.body || {};
    const inputKey = (passkey || password || '').toString().trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';

    // 1. Check brute-force lockout first
    const lockState = checkAdminBruteForce(ip);
    if (lockState.locked) {
      res.setHeader('Retry-After', String(lockState.retryAfterSeconds || 900));
      res.status(429).json({
        error: `Too many failed login attempts. Account locked for ${Math.ceil((lockState.retryAfterSeconds || 900) / 60)} minutes.`,
        code: 'ADMIN_BRUTE_FORCE_LOCKED',
        retryAfterSeconds: lockState.retryAfterSeconds,
      });
      return;
    }

    // 2. Check if admin secret is configured (env or first-run bootstrap)
    const authStatus = getAdminAuthStatus();
    if (authStatus.needsInitialSetup) {
      res.status(503).json({
        error: 'Admin password is not initialized yet. Set ADMIN_SECRET_KEY in environment or complete initial setup.',
        code: 'ADMIN_SETUP_REQUIRED',
      });
      return;
    }

    // 3. Verify secret strictly with constant-time comparison (NO default/fallback passwords!)
    const isValidSecret = verifyAdminMasterSecret(inputKey);
    if (!isValidSecret) {
      const attempt = recordFailedAdminLogin(ip);
      logAuditEvent({
        actor: cleanEmail || 'Unknown',
        action: 'LOGIN_REJECTED',
        targetType: 'user',
        details: `Failed admin login attempt from IP: ${ip} (${attempt.attemptsRemaining} attempts remaining before lockout)`,
        ipAddress: ip,
        severity: attempt.locked ? 'critical' : 'warning',
      });

      if (attempt.locked) {
        res.status(429).json({
          error: 'Too many failed admin login attempts. Login temporarily locked for 15 minutes.',
          code: 'ADMIN_BRUTE_FORCE_LOCKED',
        });
        return;
      }

      res.status(401).json({
        error: 'Access denied: Invalid admin credentials.',
        code: 'INVALID_ADMIN_PASSWORD',
      });
      return;
    }

    // 4. Resolve authorized admin account strictly (must be registered in admin list!)
    const admins = getAdminUsers();
    let admin = cleanEmail ? isAuthorizedAdminEmail(cleanEmail) : null;
    if (cleanEmail && !admin) {
      const attempt = recordFailedAdminLogin(ip);
      logAuditEvent({
        actor: cleanEmail,
        action: 'LOGIN_REJECTED',
        targetType: 'user',
        details: `Unauthorized email attempted admin login from IP: ${ip}`,
        ipAddress: ip,
        severity: 'warning',
      });
      res.status(attempt.locked ? 429 : 403).json({
        error: 'Access denied: Email is not an authorized administrator.',
        code: 'UNAUTHORIZED_ADMIN',
      });
      return;
    }
    if (!admin) {
      admin = admins.find(a => a.isPrimary) || admins[0] || null;
    }

    if (!admin) {
      res.status(403).json({
        error: 'Access denied: No active administrator account found.',
        code: 'UNAUTHORIZED_ADMIN',
      });
      return;
    }

    clearFailedAdminLogins(ip);
    const session = createAdminSession(admin, ip, userAgent);
    logAuditEvent({
      actor: admin.email,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'user',
      details: `Admin ${admin.name} (${admin.role}) authenticated successfully.`,
      ipAddress: ip,
      severity: 'info',
    });

    res.json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        isPrimary: admin.isPrimary,
      },
    });
  });

  // GET /api/admin/auth/me
  router.get('/auth/me', requireAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const admins = getAdminUsers();
    const admin = admins.find(a => a.id === session.adminId || a.email.toLowerCase() === session.email.toLowerCase());

    if (!admin) {
      res.status(404).json({ error: 'Admin account not found' });
      return;
    }

    res.json({
      authenticated: true,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        isPrimary: admin.isPrimary,
        lastLoginAt: admin.lastLoginAt,
      },
    });
  });

  // POST /api/admin/auth/logout
  router.post('/auth/logout', requireAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    revokeAdminSession(session.token);
    res.json({ success: true, message: 'Logged out successfully' });
  });

  // Public Report submission endpoint (for users reporting room or file)
  router.post('/public/report', (req: Request, res: Response) => {
    const { roomCode, fileId, fileName, reason, description, reportedBy } = req.body;
    if (!description || !reason) {
      res.status(400).json({ error: 'Missing required report fields' });
      return;
    }

    const newReport = addReport({
      roomCode: roomCode ? String(roomCode).toUpperCase() : undefined,
      fileId,
      fileName,
      reason,
      description,
      reportedBy: reportedBy || 'Guest User',
    });

    logAuditEvent({
      actor: reportedBy || 'Guest User',
      action: 'USER_REPORT_FILED',
      targetType: roomCode ? 'room' : 'file',
      targetId: roomCode || fileId,
      details: `Abuse report submitted: ${reason} - ${description.substring(0, 100)}`,
      severity: 'warning',
    });

    res.json({ success: true, report: newReport });
  });

  // -------------------------------------------------------------
  // DASHBOARD & REAL METRICS
  // -------------------------------------------------------------

  // GET /api/admin/dashboard
  router.get('/dashboard', requireAdmin, (req: Request, res: Response) => {
    const allRooms = Array.from(rooms.values());
    const activeRooms = allRooms.filter(r => !r.isEnded);
    const endedRooms = allRooms.filter(r => r.isEnded);

    let totalFiles = 0;
    let totalStorageBytes = 0;
    let activeMembers = 0;
    let totalMembers = 0;

    const categoryMap: Record<string, { count: number; bytes: number }> = {
      image: { count: 0, bytes: 0 },
      video: { count: 0, bytes: 0 },
      audio: { count: 0, bytes: 0 },
      document: { count: 0, bytes: 0 },
      code: { count: 0, bytes: 0 },
      archive: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    };

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    let roomsLast24h = 0;
    let filesLast24h = 0;

    for (const r of allRooms) {
      if (r.createdAt && r.createdAt > oneDayAgo) roomsLast24h++;
      const rMembers = r.members || [];
      totalMembers += rMembers.length;
      if (!r.isEnded) {
        activeMembers += rMembers.length;
      }

      const files = r.files || [];
      totalFiles += files.length;
      for (const f of files) {
        const size = Number(f.size) || 0;
        totalStorageBytes += size;
        if (f.uploadedAt && f.uploadedAt > oneDayAgo) filesLast24h++;

        const cat = f.category || 'other';
        if (!categoryMap[cat]) {
          categoryMap[cat] = { count: 0, bytes: 0 };
        }
        categoryMap[cat].count++;
        categoryMap[cat].bytes += size;
      }
    }

    const storageByCategory = Object.entries(categoryMap).map(([category, data]) => ({
      category,
      count: data.count,
      bytes: data.bytes,
      percentage: totalStorageBytes > 0 ? Math.round((data.bytes / totalStorageBytes) * 100) : 0,
    }));

    const metricsData = getMetrics();
    const diskStats = getDirectoryDiskStats(uploadsDir);
    const memUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const settings = getAppSettings();

    const stats = {
      overview: {
        activeRooms: activeRooms.length,
        endedRooms: endedRooms.length,
        totalRooms: allRooms.length,
        totalFiles,
        totalStorageBytes,
        activeMembers,
        totalMembers,
        totalDownloads: metricsData.totalDownloads,
        totalBandwidthBytes: metricsData.totalBandwidthBytes,
      },
      storageByCategory,
      recentActivity: {
        roomsLast24h,
        filesLast24h,
        downloadsLast24h: Object.values(metricsData.hourlyDownloads).reduce((a, b) => a + b, 0),
        bandwidthLast24h: metricsData.totalBandwidthBytes,
      },
      systemHealth: {
        status: (memUsage.heapUsed / memUsage.heapTotal > 0.9 ? 'warning' : 'healthy') as 'healthy' | 'warning' | 'critical',
        uptimeSeconds: Math.round(process.uptime()),
        memoryUsedMb: Math.round(memUsage.heapUsed / (1024 * 1024)),
        memoryTotalMb: Math.round(memUsage.heapTotal / (1024 * 1024)),
        memoryPercentage: Math.round((memUsage.heapUsed / memUsage.heapTotal) * 100),
        activeConnections: activeMembers,
        uploadsDiskUsageBytes: diskStats.totalBytes,
        firestoreStatus: 'connected' as const,
        maintenanceMode: settings.maintenanceMode,
      },
    };

    res.json(stats);
  });

  // -------------------------------------------------------------
  // ROOM MANAGEMENT
  // -------------------------------------------------------------

  // GET /api/admin/rooms
  router.get('/rooms', requireAdmin, (req: Request, res: Response) => {
    const { status, q, sortBy, sortDir = 'desc' } = req.query;
    let list = Array.from(rooms.values());

    // Status filter
    if (status === 'active') {
      list = list.filter(r => !r.isEnded && !r.isPaused);
    } else if (status === 'paused') {
      list = list.filter(r => r.isPaused && !r.isEnded);
    } else if (status === 'ended') {
      list = list.filter(r => r.isEnded);
    }

    // Search query
    if (q && typeof q === 'string' && q.trim()) {
      const search = q.trim().toLowerCase();
      list = list.filter(r =>
        r.code.toLowerCase().includes(search) ||
        (r.hostName && r.hostName.toLowerCase().includes(search)) ||
        (r.hostId && r.hostId.toLowerCase().includes(search))
      );
    }

    // Map to admin room item representation with calculated sums
    const mapped = list.map(r => {
      const files = r.files || [];
      const totalSizeBytes = files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
      const members = r.members || [];
      return {
        code: r.code,
        isPaused: Boolean(r.isPaused),
        isEnded: Boolean(r.isEnded),
        allowMemberUploads: Boolean(r.allowMemberUploads),
        hostId: r.hostId,
        hostName: r.hostName,
        memberCount: members.length,
        fileCount: files.length,
        totalSizeBytes,
        createdAt: r.createdAt || Date.now(),
        updatedAt: r.updatedAt || Date.now(),
        sessionDurationDays: r.sessionDurationDays || 7,
        members: members.map(m => ({
          id: m.id,
          name: m.name,
          color: m.color,
          isHost: Boolean(m.isHost),
          joinedAt: m.joinedAt,
          canUpload: m.canUpload !== false,
          lastSeen: m.lastSeen,
        })),
        files: files.map(f => ({
          id: f.id,
          name: f.name,
          size: f.size,
          type: f.type,
          category: f.category,
          folderName: f.folderName,
          uploadedAt: f.uploadedAt,
          downloadUrl: f.downloadUrl,
          storagePath: f.storagePath,
          uploaderName: f.uploaderName,
          downloadCount: getMetrics().fileDownloadCounts[f.id] || 0,
        })),
      };
    });

    // Sorting
    mapped.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'files') cmp = a.fileCount - b.fileCount;
      else if (sortBy === 'size') cmp = a.totalSizeBytes - b.totalSizeBytes;
      else if (sortBy === 'members') cmp = a.memberCount - b.memberCount;
      else if (sortBy === 'code') cmp = a.code.localeCompare(b.code);
      else cmp = a.createdAt - b.createdAt; // default 'date'
      return sortDir === 'asc' ? cmp : -cmp;
    });

    res.json({ total: mapped.length, rooms: mapped });
  });

  // GET /api/admin/rooms/:code
  router.get('/rooms/:code', requireAdmin, (req: Request, res: Response) => {
    const code = req.params.code.trim().toUpperCase();
    const r = rooms.get(code);
    if (!r) {
      res.status(404).json({ error: `Room ${code} not found` });
      return;
    }

    const files = r.files || [];
    const totalSizeBytes = files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    const metricsData = getMetrics();

    res.json({
      room: {
        code: r.code,
        isPaused: Boolean(r.isPaused),
        isEnded: Boolean(r.isEnded),
        allowMemberUploads: Boolean(r.allowMemberUploads),
        hostId: r.hostId,
        hostName: r.hostName,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        sessionDurationDays: r.sessionDurationDays || 7,
        totalSizeBytes,
        members: r.members || [],
        files: files.map(f => ({
          ...f,
          downloadCount: metricsData.fileDownloadCounts[f.id] || 0,
        })),
      },
    });
  });

  // PATCH /api/admin/rooms/:code - Admin room actions (pause, resume, toggle uploads, extend)
  router.patch('/rooms/:code', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      res.status(404).json({ error: `Room ${code} not found` });
      return;
    }

    const { isPaused, allowMemberUploads, isEnded, sessionDurationDays } = req.body;
    let modified = false;

    if (typeof isPaused === 'boolean') {
      room.isPaused = isPaused;
      modified = true;
      logAuditEvent({
        actor: session.email,
        action: isPaused ? 'PAUSE_ROOM' : 'RESUME_ROOM',
        targetType: 'room',
        targetId: code,
        details: `Administrator ${session.email} set room ${code} pause state to: ${isPaused}`,
        severity: 'info',
      });
    }

    if (typeof allowMemberUploads === 'boolean') {
      room.allowMemberUploads = allowMemberUploads;
      modified = true;
      logAuditEvent({
        actor: session.email,
        action: 'TOGGLE_MEMBER_UPLOADS',
        targetType: 'room',
        targetId: code,
        details: `Administrator ${session.email} toggled member uploads for room ${code}: ${allowMemberUploads}`,
        severity: 'info',
      });
    }

    if (typeof sessionDurationDays === 'number' && sessionDurationDays > 0) {
      room.sessionDurationDays = sessionDurationDays;
      modified = true;
      logAuditEvent({
        actor: session.email,
        action: 'EXTEND_ROOM_DURATION',
        targetType: 'room',
        targetId: code,
        details: `Room ${code} validity extended to ${sessionDurationDays} days`,
        severity: 'info',
      });
    }

    if (typeof isEnded === 'boolean' && isEnded) {
      room.isEnded = true;
      modified = true;
      broadcastToRoom(code, 'room_ended', { reason: 'Room terminated by system administrator' });
      logAuditEvent({
        actor: session.email,
        action: 'TERMINATE_ROOM',
        targetType: 'room',
        targetId: code,
        details: `Administrator terminated room ${code}`,
        severity: 'warning',
      });
    }

    if (modified) {
      room.updatedAt = Date.now();
      saveRoomsToDisk();
      broadcastToRoom(code, 'room_update', { room });
    }

    res.json({ success: true, room });
  });

  // DELETE /api/admin/rooms/:code - Terminate & Delete room entirely (Super Admin only)
  router.delete('/rooms/:code', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      res.status(404).json({ error: `Room ${code} not found` });
      return;
    }

    // 1. Broadcast termination to active clients
    broadcastToRoom(code, 'room_ended', {
      reason: 'Room has been permanently closed by an administrator.',
    });

    // 2. Remove room
    rooms.delete(code);
    saveRoomsToDisk();

    logAuditEvent({
      actor: session.email,
      action: 'DELETE_ROOM',
      targetType: 'room',
      targetId: code,
      details: `Administrator ${session.email} permanently removed room ${code}`,
      severity: 'warning',
    });

    res.json({ success: true, message: `Room ${code} deleted successfully.` });
  });

  // DELETE /api/admin/rooms/:code/files - Purge all files in a room (Super Admin only)
  router.delete('/rooms/:code/files', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const code = req.params.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      res.status(404).json({ error: `Room ${code} not found` });
      return;
    }

    const filesCount = room.files.length;
    room.files = [];
    room.updatedAt = Date.now();
    saveRoomsToDisk();

    broadcastToRoom(code, 'files_updated', { files: [] });

    logAuditEvent({
      actor: session.email,
      action: 'PURGE_ROOM_FILES',
      targetType: 'room',
      targetId: code,
      details: `Administrator purged all ${filesCount} files from room ${code}`,
      severity: 'warning',
    });

    res.json({ success: true, message: `All files in room ${code} purged successfully.` });
  });

  // -------------------------------------------------------------
  // FILE & FOLDER MANAGEMENT
  // -------------------------------------------------------------

  // GET /api/admin/files
  router.get('/files', requireAdmin, (req: Request, res: Response) => {
    const { q, category, roomCode, sortBy, sortDir = 'desc' } = req.query;
    const allFiles: any[] = [];
    const metricsData = getMetrics();

    for (const [code, r] of rooms.entries()) {
      if (roomCode && String(roomCode).toUpperCase() !== code) continue;
      for (const f of r.files || []) {
        allFiles.push({
          id: f.id,
          roomCode: code,
          name: f.name,
          size: f.size,
          type: f.type,
          category: f.category,
          folderName: f.folderName || '',
          uploadedAt: f.uploadedAt,
          downloadUrl: f.downloadUrl,
          storagePath: f.storagePath,
          uploaderId: f.uploaderId,
          uploaderName: f.uploaderName || 'Host',
          downloadCount: metricsData.fileDownloadCounts[f.id] || 0,
        });
      }
    }

    let filtered = allFiles;

    // Filter by category
    if (category && category !== 'all') {
      filtered = filtered.filter(f => f.category === category);
    }

    // Filter by query (name, uploader, roomCode, folderName)
    if (q && typeof q === 'string' && q.trim()) {
      const query = q.trim().toLowerCase();
      filtered = filtered.filter(f =>
        f.name.toLowerCase().includes(query) ||
        f.roomCode.toLowerCase().includes(query) ||
        (f.folderName && f.folderName.toLowerCase().includes(query)) ||
        (f.uploaderName && f.uploaderName.toLowerCase().includes(query))
      );
    }

    // Sort
    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'size') cmp = a.size - b.size;
      else if (sortBy === 'downloads') cmp = a.downloadCount - b.downloadCount;
      else cmp = a.uploadedAt - b.uploadedAt; // default 'date'
      return sortDir === 'asc' ? cmp : -cmp;
    });

    res.json({ total: filtered.length, files: filtered });
  });

  // DELETE /api/admin/files/:fileId - Quarantine or delete file
  router.delete('/files/:fileId', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { fileId } = req.params;
    let found = false;
    let deletedFileName = '';
    let targetRoomCode = '';

    for (const [code, r] of rooms.entries()) {
      const idx = (r.files || []).findIndex(f => f.id === fileId);
      if (idx >= 0) {
        deletedFileName = r.files[idx].name;
        targetRoomCode = code;
        const storagePath = r.files[idx].storagePath;

        // Delete from disk if present
        if (storagePath && fs.existsSync(storagePath)) {
          try { fs.unlinkSync(storagePath); } catch {}
        }

        r.files.splice(idx, 1);
        r.updatedAt = Date.now();
        found = true;
        broadcastToRoom(code, 'files_updated', { files: r.files });
        break;
      }
    }

    saveRoomsToDisk();

    if (!found) {
      res.status(404).json({ error: `File with ID ${fileId} not found` });
      return;
    }

    logAuditEvent({
      actor: session.email,
      action: 'DELETE_FILE',
      targetType: 'file',
      targetId: fileId,
      details: `Administrator deleted file "${deletedFileName}" from room ${targetRoomCode}`,
      severity: 'warning',
    });

    res.json({ success: true, message: `File "${deletedFileName}" deleted successfully.` });
  });

  // POST /api/admin/files/cleanup-orphaned - Cleans temp or orphaned files (Super Admin only)
  router.post('/files/cleanup-orphaned', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    let deletedCount = 0;
    let reclaimedBytes = 0;

    // Collect all referenced file paths from active rooms
    const activePaths = new Set<string>();
    for (const r of rooms.values()) {
      for (const f of r.files || []) {
        if (f.storagePath) activePaths.add(path.resolve(f.storagePath));
      }
    }

    try {
      if (fs.existsSync(uploadsDir)) {
        const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
        for (const entry of entries) {
          // Clean temp chunk files older than 2 hours
          if (entry.isFile() && entry.name.startsWith('temp_') && entry.name.endsWith('.tmp')) {
            const fullPath = path.join(uploadsDir, entry.name);
            try {
              const stat = fs.statSync(fullPath);
              if (Date.now() - stat.mtimeMs > 2 * 60 * 60 * 1000) {
                reclaimedBytes += stat.size;
                fs.unlinkSync(fullPath);
                deletedCount++;
              }
            } catch {}
          }
        }
      }
    } catch (e) {
      console.warn('Error during orphaned file cleanup:', e);
    }

    logAuditEvent({
      actor: session.email,
      action: 'CLEANUP_ORPHANED_FILES',
      targetType: 'system',
      details: `Cleaned up ${deletedCount} orphaned/temp files (${Math.round(reclaimedBytes / (1024 * 1024))} MB reclaimed)`,
      severity: 'info',
    });

    res.json({
      success: true,
      deletedCount,
      reclaimedBytes,
      message: `Cleaned ${deletedCount} files, reclaimed ${(reclaimedBytes / (1024 * 1024)).toFixed(2)} MB`,
    });
  });

  // -------------------------------------------------------------
  // MEMBER MANAGEMENT
  // -------------------------------------------------------------

  // GET /api/admin/members
  router.get('/members', requireAdmin, (req: Request, res: Response) => {
    const allMembers: any[] = [];
    for (const [code, r] of rooms.entries()) {
      for (const m of r.members || []) {
        allMembers.push({
          ...m,
          roomCode: code,
          roomActive: !r.isEnded,
          canUpload: m.canUpload !== false,
        });
      }
    }
    res.json({ total: allMembers.length, members: allMembers });
  });

  // PATCH /api/admin/members/:roomCode/:memberId
  router.patch('/members/:roomCode/:memberId', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { roomCode, memberId } = req.params;
    const { canUpload, kick } = req.body;

    const room = rooms.get(roomCode.trim().toUpperCase());
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }

    let modified = false;

    if (kick) {
      const initialLen = (room.members || []).length;
      room.members = (room.members || []).filter(m => m.id !== memberId);
      if (room.members.length !== initialLen) {
        modified = true;
        logAuditEvent({
          actor: session.email,
          action: 'KICK_MEMBER',
          targetType: 'member',
          targetId: memberId,
          details: `Kicked member ${memberId} from room ${roomCode}`,
          severity: 'warning',
        });
      }
    } else if (typeof canUpload === 'boolean') {
      const member = (room.members || []).find(m => m.id === memberId);
      if (member) {
        member.canUpload = canUpload;
        modified = true;
        logAuditEvent({
          actor: session.email,
          action: 'CHANGE_MEMBER_PERMISSION',
          targetType: 'member',
          targetId: memberId,
          details: `Set canUpload=${canUpload} for member ${member.name} in room ${roomCode}`,
          severity: 'info',
        });
      }
    }

    if (modified) {
      room.updatedAt = Date.now();
      saveRoomsToDisk();
      broadcastToRoom(roomCode, 'room_update', { room });
    }

    res.json({ success: true, room });
  });

  // -------------------------------------------------------------
  // AUDIT LOGS
  // -------------------------------------------------------------

  // GET /api/admin/audit-logs
  router.get('/audit-logs', requireAdmin, (req: Request, res: Response) => {
    const { q, severity, action } = req.query;
    let logs = getAuditLogs();

    if (severity && severity !== 'all') {
      logs = logs.filter(l => l.severity === severity);
    }
    if (action && action !== 'all') {
      logs = logs.filter(l => l.action.toLowerCase() === String(action).toLowerCase());
    }
    if (q && typeof q === 'string' && q.trim()) {
      const query = q.trim().toLowerCase();
      logs = logs.filter(l =>
        l.actor.toLowerCase().includes(query) ||
        l.details.toLowerCase().includes(query) ||
        l.action.toLowerCase().includes(query) ||
        (l.targetId && l.targetId.toLowerCase().includes(query))
      );
    }

    res.json({ total: logs.length, logs });
  });

  // DELETE /api/admin/audit-logs (Super Admin only)
  router.delete('/audit-logs', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    if (session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Administrators can clear audit logs.' });
      return;
    }
    clearAuditLogs();
    logAuditEvent({
      actor: session.email,
      action: 'CLEAR_AUDIT_LOGS',
      targetType: 'system',
      details: 'Super administrator wiped audit logs history.',
      severity: 'critical',
    });
    res.json({ success: true, message: 'Audit logs cleared' });
  });

  // -------------------------------------------------------------
  // ABUSE & REPORTS
  // -------------------------------------------------------------

  // GET /api/admin/reports
  router.get('/reports', requireAdmin, (_req: Request, res: Response) => {
    res.json({ reports: getReports() });
  });

  // PATCH /api/admin/reports/:id
  router.patch('/reports/:id', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { status, actionTaken } = req.body;
    const updated = updateReportStatus(req.params.id, status, actionTaken);
    if (!updated) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    logAuditEvent({
      actor: session.email,
      action: 'UPDATE_REPORT_STATUS',
      targetType: 'system',
      targetId: req.params.id,
      details: `Report status updated to "${status}". Action: ${actionTaken || 'none'}`,
      severity: 'info',
    });
    res.json({ success: true, report: updated });
  });

  // -------------------------------------------------------------
  // ANNOUNCEMENTS
  // -------------------------------------------------------------

  // GET /api/admin/announcements
  router.get('/announcements', (_req: Request, res: Response) => {
    // Publicly accessible for banners, or admin
    res.json({ announcements: getAnnouncements().filter(a => a.isActive) });
  });

  // POST /api/admin/announcements
  router.post('/announcements', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { title, message, type = 'info', targetRooms } = req.body;

    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required' });
      return;
    }

    const ann = addAnnouncement({
      title,
      message,
      type,
      isActive: true,
      targetRooms: Array.isArray(targetRooms) ? targetRooms : undefined,
    });

    // Broadcast to all active rooms so live users get a banner immediately
    for (const [code, room] of rooms.entries()) {
      if (!room.isEnded) {
        broadcastToRoom(code, 'system_announcement', { announcement: ann });
      }
    }

    logAuditEvent({
      actor: session.email,
      action: 'CREATE_ANNOUNCEMENT',
      targetType: 'system',
      targetId: ann.id,
      details: `Broadcasted announcement: "${title}" (${type})`,
      severity: 'info',
    });

    res.json({ success: true, announcement: ann });
  });

  // DELETE /api/admin/announcements/:id
  router.delete('/announcements/:id', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const success = deleteAnnouncement(req.params.id);
    if (success) {
      logAuditEvent({
        actor: session.email,
        action: 'DELETE_ANNOUNCEMENT',
        targetType: 'system',
        targetId: req.params.id,
        details: `Deleted announcement ${req.params.id}`,
        severity: 'info',
      });
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Announcement not found' });
    }
  });

  // -------------------------------------------------------------
  // APPLICATION & SECURITY SETTINGS
  // -------------------------------------------------------------

  // GET /api/admin/settings
  router.get('/settings', requireAdmin, (_req: Request, res: Response) => {
    res.json({ settings: getAppSettings() });
  });

  // PUT /api/admin/settings
  router.put('/settings', requireAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    if (session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Administrators can modify global application settings.' });
      return;
    }

    const updated = updateAppSettings(req.body);
    logAuditEvent({
      actor: session.email,
      action: 'UPDATE_SETTINGS',
      targetType: 'settings',
      details: `Administrator updated application settings (Maintenance Mode: ${updated.maintenanceMode}, Max File Size: ${updated.maxFileSizeMb}MB)`,
      severity: 'critical',
    });

    res.json({ success: true, settings: updated });
  });

  // -------------------------------------------------------------
  // ADMIN ACCOUNT MANAGEMENT
  // -------------------------------------------------------------

  // GET /api/admin/admins
  router.get('/admins', requireAdmin, (_req: Request, res: Response) => {
    res.json({ admins: getAdminUsers() });
  });

  // POST /api/admin/admins
  router.post('/admins', requireAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    if (session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Administrators can invite or grant admin roles.' });
      return;
    }

    const { email, name, role } = req.body;
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email required' });
      return;
    }

    try {
      const newAdmin = addAdminUser(email, name, role);
      logAuditEvent({
        actor: session.email,
        action: 'ADD_ADMIN',
        targetType: 'user',
        targetId: newAdmin.id,
        details: `Granted ${role} role to ${email}`,
        severity: 'critical',
      });
      res.json({ success: true, admin: newAdmin });
    } catch (e: any) {
      res.status(400).json({ error: e.message || 'Could not add administrator' });
    }
  });

  // DELETE /api/admin/admins/:id
  router.delete('/admins/:id', requireAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    if (session.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Administrators can revoke admin privileges.' });
      return;
    }

    try {
      const success = removeAdminUser(req.params.id);
      if (success) {
        logAuditEvent({
          actor: session.email,
          action: 'REVOKE_ADMIN',
          targetType: 'user',
          targetId: req.params.id,
          details: `Revoked administrator privileges for ID: ${req.params.id}`,
          severity: 'critical',
        });
        res.json({ success: true });
      } else {
        res.status(404).json({ error: 'Admin user not found' });
      }
    } catch (e: any) {
      res.status(400).json({ error: e.message || 'Could not remove administrator' });
    }
  });

  // -------------------------------------------------------------
  // SYSTEM HEALTH & DIAGNOSTICS
  // -------------------------------------------------------------

  // GET /api/admin/system/health
  router.get('/system/health', requireAdmin, (_req: Request, res: Response) => {
    const diskStats = getDirectoryDiskStats(uploadsDir);
    const mem = process.memoryUsage();
    res.json({
      timestamp: Date.now(),
      uptimeSeconds: process.uptime(),
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      cpuCount: os.cpus().length,
      memory: {
        rssBytes: mem.rss,
        heapTotalBytes: mem.heapTotal,
        heapUsedBytes: mem.heapUsed,
        externalBytes: mem.external,
        systemTotalBytes: os.totalmem(),
        systemFreeBytes: os.freemem(),
      },
      uploadsStorage: {
        path: uploadsDir,
        fileCount: diskStats.fileCount,
        totalBytes: diskStats.totalBytes,
      },
      roomsActive: Array.from(rooms.values()).filter(r => !r.isEnded).length,
      roomsTotal: rooms.size,
    });
  });

  // POST /api/admin/system/flush-cache (Super Admin only)
  router.post('/system/flush-cache', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    let flushedCount = 0;
    try {
      if (fs.existsSync(uploadsDir)) {
        const files = fs.readdirSync(uploadsDir);
        for (const file of files) {
          if (file.startsWith('temp_') && file.endsWith('.tmp')) {
            try {
              fs.unlinkSync(path.join(uploadsDir, file));
              flushedCount++;
            } catch {}
          }
        }
      }
    } catch {}

    logAuditEvent({
      actor: session.email,
      action: 'FLUSH_CACHE',
      targetType: 'system',
      details: `Flushed temporary buffer files (${flushedCount} files removed)`,
      severity: 'info',
    });

    res.json({ success: true, flushedCount, message: `Flushed ${flushedCount} temporary files.` });
  });

  // GET /api/admin/anonymous-users
  router.get('/anonymous-users', requireAdmin, (req: Request, res: Response) => {
    const users = getAnonymousUsersList();
    res.json({ success: true, users });
  });

  // PATCH /api/admin/anonymous-users/:id
  router.patch('/anonymous-users/:id', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { id } = req.params;
    const { status, reason } = req.body;
    const updated = updateAnonymousUserStatus(id, status || 'active', reason || 'Admin action');
    if (!updated) {
      res.status(404).json({ error: 'Anonymous user not found' });
      return;
    }
    logAuditEvent({
      actor: session.email,
      action: 'UPDATE_ANONYMOUS_USER',
      targetType: 'user',
      targetId: id,
      details: `Updated anonymous user ${id} status to ${status}`,
      severity: 'warning',
    });
    res.json({ success: true, user: updated });
  });

  // GET /api/admin/registered-users
  router.get('/registered-users', requireAdmin, (_req: Request, res: Response) => {
    const users = getRegisteredUsersList();
    res.json({ success: true, total: users.length, users });
  });

  // PATCH /api/admin/registered-users/:uid (Super Admin only)
  router.patch('/registered-users/:uid', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { uid } = req.params;
    const updates = req.body;
    const updated = updateRegisteredUser(uid, updates);
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    logAuditEvent({
      actor: session.email,
      action: 'UPDATE_REGISTERED_USER',
      targetType: 'user',
      targetId: uid,
      details: `Updated registered user ${uid} (${updated.email}): ${JSON.stringify(updates)}`,
      severity: 'warning',
    });
    res.json({ success: true, user: updated });
  });

  // DELETE /api/admin/registered-users/:uid (Super Admin only)
  router.delete('/registered-users/:uid', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { uid } = req.params;
    const ok = deleteRegisteredUser(uid);
    if (!ok) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    logAuditEvent({
      actor: session.email,
      action: 'DELETE_REGISTERED_USER',
      targetType: 'user',
      targetId: uid,
      details: `Deleted user record ${uid}`,
      severity: 'critical',
    });
    res.json({ success: true, message: 'User deleted successfully' });
  });

  // GET /api/admin/campaigns
  router.get('/campaigns', requireAdmin, (_req: Request, res: Response) => {
    const all = getAllCampaigns();
    const userCampaigns = getUserCampaigns();
    const houseCampaigns = getHouseCampaigns();
    res.json({ success: true, total: all.length, campaigns: all, userCampaigns, houseCampaigns });
  });

  // POST /api/admin/campaigns
  router.post('/campaigns', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const campaign = req.body;
    if (!campaign || !campaign.id || !campaign.title) {
      res.status(400).json({ error: 'Invalid campaign payload' });
      return;
    }
    const updated = saveCampaign(campaign);
    logAuditEvent({
      actor: session.email,
      action: 'SAVE_CAMPAIGN',
      targetType: 'system',
      targetId: campaign.id,
      details: `Saved campaign "${campaign.title}"`,
      severity: 'info',
    });
    res.json({ success: true, campaigns: updated });
  });

  // PATCH /api/admin/campaigns/:id/status
  router.patch('/campaigns/:id/status', requireAdmin, requireModeratorOrHigher, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { id } = req.params;
    const { status } = req.body;
    const updated = updateCampaignStatus(id, status);
    if (!updated) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
    logAuditEvent({
      actor: session.email,
      action: 'UPDATE_CAMPAIGN_STATUS',
      targetType: 'system',
      targetId: id,
      details: `Changed campaign "${updated.title}" status to ${updated.status}`,
      severity: 'info',
    });
    res.json({ success: true, campaign: updated });
  });

  // DELETE /api/admin/campaigns/:id (Super Admin only)
  router.delete('/campaigns/:id', requireAdmin, requireSuperAdmin, (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { id } = req.params;
    const updated = deleteCampaign(id);
    logAuditEvent({
      actor: session.email,
      action: 'DELETE_CAMPAIGN',
      targetType: 'system',
      targetId: id,
      details: `Deleted campaign ${id}`,
      severity: 'warning',
    });
    res.json({ success: true, campaigns: updated });
  });

  // GET /api/admin/storage/reconciliation
  router.get('/storage/reconciliation', requireAdmin, (req: Request, res: Response) => {
    const discrepancies = reconcileAnonymousStorage(rooms);
    res.json({ success: true, discrepancies });
  });

  // GET /api/admin/analytics/overview
  router.get('/analytics/overview', requireAdmin, (req: Request, res: Response) => {
    const anonUsers = getAnonymousUsersList();
    const diskStats = getDirectoryDiskStats(uploadsDir);
    const settings = getAppSettings();
    
    let totalStorageUsed = 0;
    let totalFiles = 0;
    let totalUploads = 0;
    let totalDownloads = 0;
    let totalShares = 0;
    let activeToday = 0;
    let blockedCount = 0;
    
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;

    for (const u of anonUsers) {
      totalStorageUsed += u.storageUsedBytes || 0;
      totalFiles += u.fileCount || 0;
      totalUploads += u.uploadCount || 0;
      totalDownloads += u.downloadCount || 0;
      totalShares += u.shareCount || 0;
      if (now - (u.lastActiveAt || 0) < oneDay) activeToday++;
      if (u.status === 'blocked') blockedCount++;
    }

    const totalCapacity = (settings.freeStorageQuotaGb || 5) * 1024 * 1024 * 1024 * Math.max(1, anonUsers.length);
    const usagePercent = totalCapacity > 0 ? (totalStorageUsed / totalCapacity) * 100 : 0;

    res.json({
      success: true,
      stats: {
        totalAnonymousUsers: anonUsers.length,
        activeUsersToday: activeToday,
        totalFiles,
        totalFolders: 0,
        totalStorageUsedBytes: totalStorageUsed,
        totalStorageCapacityBytes: totalCapacity,
        storageUsagePercentage: Number(usagePercent.toFixed(2)),
        totalDownloads,
        totalUploads,
        totalShares,
        blockedUsers: blockedCount,
        diskFilesCount: diskStats.fileCount,
        diskTotalBytes: diskStats.totalBytes,
      }
    });
  });

  // -------------------------------------------------------------
  // CLOUDFLARE R2 & HYBRID STORAGE ENGINE SETTINGS
  // -------------------------------------------------------------

  // GET /api/admin/storage/config
  router.get('/storage/config', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const { getStorageConfig } = await import('./storageManager.ts');
      const config = getStorageConfig();
      // Mask secret key for UI display
      const safeConfig = {
        ...config,
        secretAccessKey: config.secretAccessKey ? '••••••••••••••••' : '',
      };
      res.json({ success: true, config: safeConfig });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to read storage configuration' });
    }
  });

  // POST /api/admin/storage/config
  router.post('/storage/config', requireAdmin, async (req: Request, res: Response) => {
    try {
      const session = (req as any).adminSession as AdminSession;
      if (session.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Administrators can configure storage providers.' });
        return;
      }
      const { getStorageConfig, updateStorageConfig } = await import('./storageManager.ts');
      const current = getStorageConfig();
      const updates = req.body;

      // Keep existing secret if mask was sent back
      if (updates.secretAccessKey && updates.secretAccessKey.includes('•••')) {
        delete updates.secretAccessKey;
      }

      const updated = updateStorageConfig(updates);
      logAuditEvent({
        actor: session.email,
        action: 'UPDATE_STORAGE_ENGINE',
        targetType: 'settings',
        details: `Updated storage provider to ${updated.provider} (Auto-delete: ${updated.autoDeleteDays} days, P2P: ${updated.p2pEnabled})`,
        severity: 'critical',
      });

      res.json({
        success: true,
        message: 'Storage configuration saved successfully',
        config: {
          ...updated,
          secretAccessKey: updated.secretAccessKey ? '••••••••••••••••' : '',
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to update storage configuration' });
    }
  });

  // POST /api/admin/storage/test-connection (Super Admin only)
  router.post('/storage/test-connection', requireAdmin, requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { testR2Connection, getStorageConfig } = await import('./storageManager.ts');
      const bodyConfig = req.body;
      const current = getStorageConfig();
      const testConfig = {
        ...current,
        ...bodyConfig,
        secretAccessKey: (bodyConfig.secretAccessKey && !bodyConfig.secretAccessKey.includes('•••'))
          ? bodyConfig.secretAccessKey
          : current.secretAccessKey,
      };

      const result = await testR2Connection(testConfig);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Connection test failed' });
    }
  });

  return router;
}
