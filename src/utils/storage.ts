import { RecentRoom, Room } from '../types';

const RECENT_ROOMS_KEY = 'airshare_recent_rooms';
const ROOM_CACHE_PREFIX = 'airshare_room_cache_';

export function getRecentRooms(): RecentRoom[] {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to parse recent rooms from localStorage', err);
    return [];
  }
}

export function saveRecentRoom(roomInfo: RecentRoom): void {
  try {
    const recents = getRecentRooms();
    const filtered = recents.filter(r => r.code !== roomInfo.code);
    const updated = [roomInfo, ...filtered].slice(0, 10);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save recent room to localStorage', err);
  }
}

export function removeRecentRoom(code: string): void {
  try {
    const recents = getRecentRooms();
    const updated = recents.filter(r => r.code !== code);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to remove recent room from localStorage', err);
  }
}

export function getCachedRoom(code: string): Room | null {
  try {
    const raw = localStorage.getItem(ROOM_CACHE_PREFIX + code);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to read cached room', err);
    return null;
  }
}

export function cacheRoom(room: Room): void {
  try {
    // Only cache metadata or lightweight files to avoid hitting localStorage 5MB quota
    const lightweightFiles = room.files.map(f => ({
      ...f,
      // If dataUrl is > 1MB, omit from localStorage cache (server / memory has it)
      dataUrl: f.dataUrl && f.dataUrl.length > 500000 ? undefined : f.dataUrl,
      blobUrl: undefined // blob URLs don't persist across page reloads
    }));

    const roomToSave: Room = {
      ...room,
      files: lightweightFiles
    };

    localStorage.setItem(ROOM_CACHE_PREFIX + room.code, JSON.stringify(roomToSave));
  } catch (err) {
    console.warn('LocalStorage quota or serialization issue caching room', err);
  }
}
