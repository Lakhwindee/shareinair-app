import { FileCategory, FileItem } from '../types';
import { fetchFileFromFirestoreChunks } from '../services/firebase';
import { apiFetch, getRoomAccessToken, getRoomHostToken } from '../services/sessionSecurity';

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const formatted = parseFloat((bytes / Math.pow(k, i)).toFixed(1));
  return `${formatted} ${sizes[i]}`;
}

export function getFileCategory(name: string, mimeType: string): FileCategory {
  const ext = name.split('.').pop()?.toLowerCase() || '';

  if (
    mimeType.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'bmp', 'ico', 'heic', 'avif'].includes(ext)
  ) {
    return 'image';
  }

  if (
    mimeType.startsWith('video/') ||
    ['mp4', 'webm', 'mov', 'avi', 'mkv', 'flv', 'wmv', 'm4v'].includes(ext)
  ) {
    return 'video';
  }

  if (
    mimeType.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a', 'wma'].includes(ext)
  ) {
    return 'audio';
  }

  if (
    mimeType === 'application/pdf' ||
    mimeType.includes('word') ||
    mimeType.includes('document') ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('presentation') ||
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'md'].includes(ext)
  ) {
    return 'document';
  }

  if (
    mimeType.includes('javascript') ||
    mimeType.includes('json') ||
    mimeType.includes('typescript') ||
    mimeType.includes('html') ||
    mimeType.includes('xml') ||
    [
      'js', 'jsx', 'ts', 'tsx', 'json', 'html', 'css', 'scss', 'py', 'java', 'c', 'cpp',
      'cs', 'go', 'rs', 'php', 'rb', 'sql', 'sh', 'yaml', 'yml', 'env'
    ].includes(ext)
  ) {
    return 'code';
  }

  if (
    mimeType.includes('zip') ||
    mimeType.includes('tar') ||
    mimeType.includes('compressed') ||
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso'].includes(ext)
  ) {
    return 'archive';
  }

  return 'other';
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

function triggerBlobDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'download';
  link.target = '_self';
  link.rel = 'noopener noreferrer';
  link.style.position = 'fixed';
  link.style.top = '-9999px';
  link.style.left = '-9999px';
  link.style.opacity = '0';
  document.body.appendChild(link);
  
  try {
    link.click();
  } catch (err) {
    console.warn('Direct link click error:', err);
  }

  // Defer DOM node removal so Safari/WebKit doesn't abort the download lifecycle
  setTimeout(() => {
    try {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
    } catch {}
  }, 3000);
}

const resolvedBlobUrlCache = new Map<string, string>();

export function getCachedFileBlobUrl(fileId: string): string | undefined {
  return resolvedBlobUrlCache.get(fileId);
}

function normalizeSameOriginUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/')) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return parsed.pathname + parsed.search;
    }
    if (parsed.pathname.startsWith('/api/rooms/')) {
      return parsed.pathname + parsed.search;
    }
  } catch {}
  return rawUrl;
}

function appendRoomAuthQuery(url: string, roomCode: string): string {
  if (!url || !roomCode) return url;
  if (!url.startsWith('/api/rooms/')) return url;
  if (url.includes('dlToken=') || url.includes('roomToken=') || url.includes('hostToken=')) return url;
  const hostToken = getRoomHostToken(roomCode);
  const roomToken = getRoomAccessToken(roomCode);
  const sep = url.includes('?') ? '&' : '?';
  if (hostToken) return `${url}${sep}hostToken=${encodeURIComponent(hostToken)}`;
  if (roomToken) return `${url}${sep}roomToken=${encodeURIComponent(roomToken)}`;
  return url;
}

/**
 * Returns an authorized streaming URL suitable for native <video> / <audio> elements
 * (which cannot attach custom x-room-token / x-host-token headers).
 */
export function buildAuthorizedMediaUrl(file: FileItem, roomCode?: string, preferView = true): string {
  const cleanCode = (roomCode || '').trim().toUpperCase();
  if (file.blobUrl && file.blobUrl.startsWith('blob:')) return file.blobUrl;
  if (file.dataUrl && file.dataUrl.startsWith('data:')) return file.dataUrl;

  if (file.downloadUrl && file.downloadUrl.includes('dlToken=')) {
    const norm = normalizeSameOriginUrl(file.downloadUrl);
    if (preferView && norm.includes('/download')) {
      return norm.replace('/download', '/view');
    }
    return norm;
  }

  if (cleanCode && file.id) {
    const base = `/api/rooms/${cleanCode}/files/${encodeURIComponent(file.id)}/${preferView ? 'view' : 'download'}`;
    return appendRoomAuthQuery(base, cleanCode);
  }

  if (file.downloadUrl) {
    return appendRoomAuthQuery(normalizeSameOriginUrl(file.downloadUrl), cleanCode);
  }
  return '';
}

function buildCandidateFileUrls(file: FileItem, roomCode: string, preferDownload = false): string[] {
  const urls: string[] = [];
  const cleanCode = (roomCode || '').trim().toUpperCase();

  if (file.downloadUrl && !file.downloadUrl.startsWith('/uploads/') && !file.downloadUrl.startsWith('/api/download/')) {
    const norm = normalizeSameOriginUrl(file.downloadUrl);
    if (!preferDownload && norm.includes('/download') && norm.startsWith('/api/rooms/')) {
      urls.push(appendRoomAuthQuery(norm.replace('/download', '/view'), cleanCode));
    }
    urls.push(appendRoomAuthQuery(norm, cleanCode));
  }

  if (cleanCode && file.id) {
    const viewUrl = appendRoomAuthQuery(`/api/rooms/${cleanCode}/files/${encodeURIComponent(file.id)}/view`, cleanCode);
    const dlUrl = appendRoomAuthQuery(`/api/rooms/${cleanCode}/files/${encodeURIComponent(file.id)}/download`, cleanCode);
    if (preferDownload) {
      urls.push(dlUrl, viewUrl);
    } else {
      urls.push(viewUrl, dlUrl);
    }
  }

  return Array.from(new Set(urls.filter(Boolean)));
}

/**
 * Resolves a guaranteed playable/previewable URL (preferring an in-memory Blob URL)
 * across local memory, inline DataURL, Firestore binary chunks, and authorized Server/R2 endpoints.
 */
export async function resolvePlayableFileUrl(
  file: FileItem,
  roomCode?: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const cleanCode = (roomCode || '').trim().toUpperCase();

  // 1. Check local in-memory Blob URL cache or existing valid blobUrl
  if (file.id && resolvedBlobUrlCache.has(file.id)) {
    return resolvedBlobUrlCache.get(file.id)!;
  }
  if (file.blobUrl && file.blobUrl.startsWith('blob:')) {
    if (file.id) resolvedBlobUrlCache.set(file.id, file.blobUrl);
    return file.blobUrl;
  }

  // 2. Check inline Base64 DataURL
  if (file.dataUrl && file.dataUrl.startsWith('data:')) {
    try {
      const res = await fetch(file.dataUrl);
      const blob = await res.blob();
      if (blob.size > 0) {
        const objUrl = URL.createObjectURL(blob);
        if (file.id) resolvedBlobUrlCache.set(file.id, objUrl);
        return objUrl;
      }
    } catch {}
    return file.dataUrl;
  }

  // 3. Build authorized HTTP URLs (prioritizing tokenized downloadUrl over bare paths)
  const candidateUrls = buildCandidateFileUrls(file, cleanCode, false);

  const tryFirestoreChunks = async (): Promise<string | null> => {
    if (!cleanCode || !file.id) return null;
    const chunkCountsToTry = Array.from(
      new Set(
        [
          file.chunkCount,
          Math.ceil((file.size || 1) / (384 * 1024)),
          Math.ceil((file.size || 1) / (512 * 1024)),
          1,
        ].filter((n): n is number => typeof n === 'number' && n > 0)
      )
    );

    for (const count of chunkCountsToTry) {
      try {
        const blob = await fetchFileFromFirestoreChunks(
          cleanCode,
          file.id,
          count,
          file.type || 'application/octet-stream',
          onProgress
        );
        if (blob && blob.size > 0) {
          const objUrl = URL.createObjectURL(blob);
          resolvedBlobUrlCache.set(file.id, objUrl);
          return objUrl;
        }
      } catch {}
    }
    return null;
  };

  // 4. Try fast authorized server/R2 fetch FIRST via apiFetch (works on readonly window.fetch too!)
  for (const rawUrl of candidateUrls) {
    if (!rawUrl) continue;
    try {
      const response = await apiFetch(rawUrl);
      if (response.ok) {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/html') && !contentType.includes('application/json')) {
          const blob = await response.blob();
          if (blob.size > 0 && (blob.size > 512 || (file.size || 0) <= 512)) {
            const finalBlob =
              file.type && (!blob.type || blob.type === 'application/octet-stream')
                ? new Blob([blob], { type: file.type })
                : blob;
            const objUrl = URL.createObjectURL(finalBlob);
            if (file.id) resolvedBlobUrlCache.set(file.id, objUrl);
            return objUrl;
          }
        }
      }
    } catch {}
  }

  // 5. Fallback: reconstruct binary Blob from Firestore chunks (cross-domain / Worker / static fallback)
  const chunkBlobUrl = await tryFirestoreChunks();
  if (chunkBlobUrl) return chunkBlobUrl;

  return candidateUrls[0] || file.downloadUrl || '';
}

export async function downloadFile(
  file: FileItem,
  roomCode?: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  const cleanCode = (roomCode || '').trim().toUpperCase();

  // 1. Check cached / local blob or inline dataUrl first
  if (file.id && resolvedBlobUrlCache.has(file.id)) {
    triggerBlobDownload(resolvedBlobUrlCache.get(file.id)!, file.name);
    return;
  }
  if (file.blobUrl && file.blobUrl.startsWith('blob:')) {
    if (file.id) resolvedBlobUrlCache.set(file.id, file.blobUrl);
    triggerBlobDownload(file.blobUrl, file.name);
    return;
  }
  if (file.dataUrl && file.dataUrl.startsWith('data:')) {
    try {
      const res = await fetch(file.dataUrl);
      const blob = await res.blob();
      if (blob.size > 0) {
        const objUrl = URL.createObjectURL(blob);
        if (file.id) resolvedBlobUrlCache.set(file.id, objUrl);
        triggerBlobDownload(objUrl, file.name);
        return;
      }
    } catch {}
    triggerBlobDownload(file.dataUrl, file.name);
    return;
  }

  // 2. For large files (> 25MB), trigger native direct authorized download to avoid exhausting RAM
  const candidateUrls = buildCandidateFileUrls(file, cleanCode, true);
  if ((file.size || 0) > 25 * 1024 * 1024 && candidateUrls.length > 0) {
    triggerBlobDownload(candidateUrls[0], file.name);
    return;
  }

  // 3. Fetch authorized binary blob via apiFetch (handles tokens cleanly across Safari/iOS/iframes)
  for (const rawUrl of candidateUrls) {
    if (!rawUrl) continue;
    try {
      const response = await apiFetch(rawUrl);
      if (response.ok) {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/html') && !contentType.includes('application/json')) {
          const blob = await response.blob();
          if (blob.size > 0 && (blob.size > 512 || (file.size || 0) <= 512)) {
            const objUrl = URL.createObjectURL(blob);
            if (file.id) resolvedBlobUrlCache.set(file.id, objUrl);
            triggerBlobDownload(objUrl, file.name);
            return;
          }
        }
      }
    } catch (fetchErr) {
      console.warn(`Fetch blob attempt failed for ${rawUrl}:`, fetchErr);
    }
  }

  // 4. Fallback: reconstruct from Firestore chunks
  try {
    const resolvedUrl = await resolvePlayableFileUrl(file, cleanCode, onProgress);
    if (resolvedUrl && (resolvedUrl.startsWith('blob:') || resolvedUrl.startsWith('data:'))) {
      triggerBlobDownload(resolvedUrl, file.name);
      return;
    }
  } catch (err) {
    console.warn('Firestore chunk fallback notice during download:', err);
  }

  // 5. Last resort: let browser attempt direct authorized link download (handles cross-origin R2 redirects with CORS)
  if (candidateUrls.length > 0) {
    triggerBlobDownload(candidateUrls[0], file.name);
    return;
  }

  throw new Error('File download unavailable. Please wait a moment for cloud sync to complete and try again.');
}

export function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diffMs = Math.max(0, now - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays}d ago`;
}

export function generateFileId(): string {
  return `file_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

import JSZip from 'jszip';

export async function getAllFileEntries(
  dataTransferItemList: DataTransferItemList | null
): Promise<File[]> {
  if (!dataTransferItemList) return [];
  const files: File[] = [];

  async function traverseEntry(entry: FileSystemEntry, path = '') {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => {
        (entry as FileSystemFileEntry).file(resolve, reject);
      });
      if (path) {
        Object.defineProperty(file, 'webkitRelativePath', {
          value: path + file.name,
          writable: false,
          configurable: true,
        });
      }
      files.push(file);
    } else if (entry.isDirectory) {
      const dirReader = (entry as FileSystemDirectoryEntry).createReader();
      const readEntries = async (): Promise<FileSystemEntry[]> => {
        return new Promise((resolve, reject) => {
          dirReader.readEntries(resolve, reject);
        });
      };

      try {
        let entries = await readEntries();
        while (entries.length > 0) {
          for (const childEntry of entries) {
            await traverseEntry(childEntry, path + entry.name + '/');
          }
          entries = await readEntries();
        }
      } catch (err) {
        console.warn('Error reading directory entries:', err);
      }
    }
  }

  const items = Array.from(dataTransferItemList);
  for (const item of items) {
    const entry = item.webkitGetAsEntry?.();
    if (entry) {
      await traverseEntry(entry);
    } else {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }

  return files;
}

export async function processUploadedFiles(files: File[]): Promise<File[]> {
  const processed: File[] = [];
  const folderMap = new Map<string, { file: File; relPath: string }[]>();
  const standalone: File[] = [];

  for (const file of files) {
    const relPath = (file as any).webkitRelativePath;
    if (relPath && relPath.includes('/')) {
      const parts = relPath.split('/');
      const rootFolder = parts[0];
      if (!folderMap.has(rootFolder)) {
        folderMap.set(rootFolder, []);
      }
      folderMap.get(rootFolder)!.push({
        file,
        relPath: parts.slice(1).join('/'),
      });
    } else {
      standalone.push(file);
    }
  }

  for (const [folderName, items] of folderMap.entries()) {
    try {
      const zip = new JSZip();
      for (const item of items) {
        zip.file(item.relPath || item.file.name, item.file);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipFile = new File([zipBlob], `${folderName}.zip`, { type: 'application/zip' });
      processed.push(zipFile);
    } catch (err) {
      console.error('Error zipping folder:', folderName, err);
      for (const item of items) {
        processed.push(item.file);
      }
    }
  }

  for (const file of standalone) {
    processed.push(file);
  }

  return processed;
}

