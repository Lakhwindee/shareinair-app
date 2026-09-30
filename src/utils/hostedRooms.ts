import { HostedRoomSummary, Room, FileItem } from '../types';
import { getRandomRoomName } from './memberUtils';

export const FREE_PLAN_STORAGE_LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB (5,368,709,120 bytes)
const HOSTED_ROOMS_KEY = 'airshare_hosted_rooms';

/**
 * Retrieve all currently active rooms created by this Host
 */
export function getHostedRooms(): HostedRoomSummary[] {
  try {
    const raw = localStorage.getItem(HOSTED_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const now = Date.now();
    // Filter out rooms that have been ended OR empty rooms older than 5 minutes
    const validRooms = parsed.filter((r) => {
      if (!r || !r.code) return false;
      const cleanCode = r.code.trim().toUpperCase();
      const ended = localStorage.getItem('airshare_ended_' + cleanCode);
      if (ended) return false;

      // 5-minute timeout for empty rooms without uploaded files
      const fileCount = typeof r.fileCount === 'number' ? r.fileCount : 0;
      const lastActive = r.updatedAt || r.createdAt || now;
      if (fileCount === 0 && cleanCode !== 'AIR888' && now - lastActive >= 5 * 60 * 1000) {
        try {
          localStorage.removeItem('airshare_cached_room_' + cleanCode);
          localStorage.removeItem('airshare_is_host_' + cleanCode);
          localStorage.setItem('airshare_ended_' + cleanCode, 'true');
        } catch {}
        return false;
      }

      return true;
    });

    if (validRooms.length !== parsed.length) {
      localStorage.setItem(HOSTED_ROOMS_KEY, JSON.stringify(validRooms));
    }

    return validRooms;
  } catch (err) {
    console.warn('Failed to parse hosted rooms from localStorage', err);
    return [];
  }
}

/**
 * Save or update a hosted room in storage
 */
export function saveHostedRoom(room: Room): HostedRoomSummary[] {
  try {
    const current = getHostedRooms();
    const cleanCode = room.code.trim().toUpperCase();

    const totalBytes = (room.files || []).reduce((sum, f) => sum + (f.size || 0), 0);
    const memberCount = (room.members || []).length || 1;

    const summary: HostedRoomSummary = {
      code: cleanCode,
      roomName: room.roomName || getRandomRoomName(),
      createdAt: room.createdAt || Date.now(),
      updatedAt: Date.now(),
      fileCount: (room.files || []).length,
      totalBytes,
      isPaused: Boolean(room.isPaused),
      allowMemberUploads: Boolean(room.allowMemberUploads),
      memberCount,
      hostName: room.hostName || 'Host',
      hostUserId: room.hostUserId,
      hostEmail: room.hostEmail,
    };

    const existingIdx = current.findIndex((r) => r.code === cleanCode);
    let updated: HostedRoomSummary[];
    if (existingIdx >= 0) {
      updated = [...current];
      updated[existingIdx] = { ...updated[existingIdx], ...summary };
    } else {
      updated = [summary, ...current];
    }

    localStorage.setItem(HOSTED_ROOMS_KEY, JSON.stringify(updated));
    localStorage.setItem('airshare_is_host_' + cleanCode, 'true');
    sessionStorage.setItem('airshare_is_host_' + cleanCode, 'true');
    return updated;
  } catch (err) {
    console.warn('Failed to save hosted room', err);
    return getHostedRooms();
  }
}

/**
 * Merges server/Firestore fetched rooms into local hosted rooms storage
 */
export function mergeHostedRooms(newRooms: HostedRoomSummary[]): HostedRoomSummary[] {
  try {
    const current = getHostedRooms();
    const map = new Map<string, HostedRoomSummary>();
    
    // Add existing
    current.forEach((r) => {
      if (r && r.code) map.set(r.code.trim().toUpperCase(), r);
    });

    // Merge incoming
    newRooms.forEach((r) => {
      if (!r || !r.code) return;
      const code = r.code.trim().toUpperCase();
      const existing = map.get(code);
      if (existing) {
        map.set(code, {
          ...existing,
          ...r,
          fileCount: r.fileCount !== undefined ? r.fileCount : existing.fileCount,
          totalBytes: r.totalBytes !== undefined ? r.totalBytes : existing.totalBytes,
          updatedAt: Math.max(existing.updatedAt || 0, r.updatedAt || 0),
        });
      } else {
        map.set(code, r);
      }
      localStorage.setItem('airshare_is_host_' + code, 'true');
      sessionStorage.setItem('airshare_is_host_' + code, 'true');
    });

    const merged = Array.from(map.values()).sort(
      (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
    );

    localStorage.setItem(HOSTED_ROOMS_KEY, JSON.stringify(merged));
    return merged;
  } catch (err) {
    console.warn('Failed to merge hosted rooms', err);
    return getHostedRooms();
  }
}

/**
 * Claims all currently locally-hosted rooms for a logged-in user, assigning hostUserId and hostEmail.
 */
export function claimHostedRooms(userId: string, email?: string): HostedRoomSummary[] {
  try {
    if (!userId) return getHostedRooms();
    const current = getHostedRooms();
    const updated = current.map((r) => ({
      ...r,
      hostUserId: userId,
      hostEmail: email || r.hostEmail,
      updatedAt: Date.now(),
    }));
    localStorage.setItem(HOSTED_ROOMS_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.warn('Failed to claim hosted rooms', err);
    return getHostedRooms();
  }
}

/**
 * Remove a hosted room from active host list (e.g. when ended)
 */
export function removeHostedRoom(code: string): HostedRoomSummary[] {
  try {
    const cleanCode = code.trim().toUpperCase();
    const current = getHostedRooms();
    const filtered = current.filter((r) => r.code !== cleanCode);
    localStorage.setItem(HOSTED_ROOMS_KEY, JSON.stringify(filtered));
    localStorage.removeItem('airshare_is_host_' + cleanCode);
    sessionStorage.removeItem('airshare_is_host_' + cleanCode);
    return filtered;
  } catch (err) {
    console.warn('Failed to remove hosted room', err);
    return [];
  }
}

/**
 * Remove and clear ALL hosted rooms from active host list
 */
export function clearAllHostedRooms(): void {
  try {
    const current = getHostedRooms();
    current.forEach((r) => {
      if (r?.code) {
        localStorage.removeItem('airshare_is_host_' + r.code);
        sessionStorage.removeItem('airshare_is_host_' + r.code);
        localStorage.setItem('airshare_ended_' + r.code, Date.now().toString());
      }
    });
    localStorage.removeItem(HOSTED_ROOMS_KEY);
  } catch (err) {
    console.warn('Failed to clear all hosted rooms', err);
  }
}

/**
 * Calculate total storage used across ALL hosted rooms
 */
export function calculateTotalStorageUsed(hostedRooms: HostedRoomSummary[]): number {
  return hostedRooms.reduce((sum, r) => sum + (r.totalBytes || 0), 0);
}

/**
 * Storage quota calculation & verification across all rooms
 */
export function evaluateStorageQuota(
  newUploadBytes: number,
  hostedRooms: HostedRoomSummary[],
  activeRoomCode?: string,
  activeRoomFiles?: FileItem[],
  maxLimitBytes: number = FREE_PLAN_STORAGE_LIMIT_BYTES
): {
  exceeded: boolean;
  totalUsedBytes: number;
  projectedBytes: number;
  availableBytes: number;
  maxBytes: number;
  percentageUsed: number;
} {
  // If activeRoomFiles is provided, make sure activeRoom's current size is accurate
  let currentTotal = 0;
  if (activeRoomCode && activeRoomFiles) {
    const activeBytes = activeRoomFiles.reduce((s, f) => s + (f.size || 0), 0);
    const otherRoomsBytes = hostedRooms
      .filter((r) => r.code !== activeRoomCode)
      .reduce((s, r) => s + (r.totalBytes || 0), 0);
    currentTotal = activeBytes + otherRoomsBytes;
  } else {
    currentTotal = calculateTotalStorageUsed(hostedRooms);
  }

  const projectedBytes = currentTotal + newUploadBytes;
  const availableBytes = Math.max(0, maxLimitBytes - currentTotal);
  const exceeded = projectedBytes > maxLimitBytes;
  const percentageUsed = Math.min(100, Math.round((projectedBytes / maxLimitBytes) * 100));

  return {
    exceeded,
    totalUsedBytes: currentTotal,
    projectedBytes,
    availableBytes,
    maxBytes: maxLimitBytes,
    percentageUsed,
  };
}
