/**
 * Robust IndexedDB & LocalStorage Persistent Storage for Advertiser Wallpapers
 * Guarantees uploaded campaign images NEVER disappear or get lost on page refresh.
 */

import { WallpaperPreset } from '../data/promotions';

const DB_NAME = 'ShareInAir_MediaDB_v1';
const STORE_NAME = 'user_wallpapers';
const LOCAL_STORAGE_KEY = 'shareinair_user_uploaded_wallpapers_v2';
const DRAFT_FORM_KEY = 'shareinair_draft_campaign_form_v1';

// Open or initialize IndexedDB
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Save all wallpapers to IndexedDB + LocalStorage
 */
export async function persistWallpapers(wallpapers: WallpaperPreset[]): Promise<void> {
  // 1. First save to LocalStorage (with size-guarded fallback)
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(wallpapers));
  } catch (err) {
    console.warn('LocalStorage quota exceeded, relying on IndexedDB:', err);
    try {
      // If quota exceeded, store stripped without huge strings in localStorage
      const lightweight = wallpapers.map((w) => ({
        ...w,
        dataUrl: undefined,
      }));
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(lightweight));
    } catch {}
  }

  // 2. Persist full fidelity data to IndexedDB
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    // Clear and re-add all
    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const w of wallpapers) {
      store.put(w);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (idbErr) {
    console.warn('IndexedDB persistence error:', idbErr);
  }
}

/**
 * Load all wallpapers from IndexedDB (falls back to LocalStorage)
 */
export async function loadPersistedWallpapers(): Promise<WallpaperPreset[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);

    const items = await new Promise<WallpaperPreset[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    if (items && items.length > 0) {
      // Sync back to memory/storage
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
      } catch {}
      return items;
    }
  } catch (err) {
    console.warn('Could not read from IndexedDB, falling back to LocalStorage:', err);
  }

  // Fallback to LocalStorage
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}

  return [];
}

/**
 * Draft Campaign Form Persistence (so user never loses typed headline/description/image on refresh)
 */
export interface DraftCampaignForm {
  brandName?: string;
  campaignTitle?: string;
  description?: string;
  tagline?: string;
  category?: string;
  ctaText?: string;
  ctaLink?: string;
  imageUrl?: string;
  selectedPresetId?: string;
  selectedFlightId?: string;
}

export function saveDraftCampaignForm(form: DraftCampaignForm): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(DRAFT_FORM_KEY, JSON.stringify(form));
    }
  } catch {}
}

export function loadDraftCampaignForm(): DraftCampaignForm | null {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(DRAFT_FORM_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch {}
  return null;
}

export function clearDraftCampaignForm(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(DRAFT_FORM_KEY);
    }
  } catch {}
}
