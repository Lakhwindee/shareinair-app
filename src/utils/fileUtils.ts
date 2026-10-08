import { FileCategory, FileItem } from '../types';
import { fetchFileFromFirestoreChunks } from '../services/firebase';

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

export async function downloadFile(
  file: FileItem,
  roomCode?: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  const cleanCode = (roomCode || '').trim().toUpperCase();

  // 1. Direct Blob URL (zero-latency, memory-backed)
  if (file.blobUrl) {
    try {
      triggerBlobDownload(file.blobUrl, file.name);
      return;
    } catch (e) {
      console.warn('BlobUrl download notice, trying secondary options:', e);
    }
  }

  // 2. Base64 data URL
  if (file.dataUrl && file.dataUrl.startsWith('data:')) {
    try {
      const res = await fetch(file.dataUrl);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      triggerBlobDownload(objUrl, file.name);
      setTimeout(() => URL.revokeObjectURL(objUrl), 60000);
      return;
    } catch (dataUrlErr) {
      console.warn('DataURL download notice:', dataUrlErr);
    }
  }

  // 3. Firestore chunks (for resilient cross-device sharing)
  if (file.isChunkedInFirestore && file.chunkCount && cleanCode) {
    try {
      const blob = await fetchFileFromFirestoreChunks(
        cleanCode,
        file.id,
        file.chunkCount,
        file.type,
        onProgress
      );
      const objUrl = URL.createObjectURL(blob);
      triggerBlobDownload(objUrl, file.name);
      setTimeout(() => URL.revokeObjectURL(objUrl), 60000);
      return;
    } catch (chunkErr) {
      console.warn('Failed to fetch from Firestore chunks, falling back to downloadUrl:', chunkErr);
    }
  }

  // 4. Download URL / API Endpoints fallback list (prioritize dedicated download API first to guarantee Content-Disposition attachment)
  const candidateUrls: string[] = [];
  if (cleanCode && file.id) {
    candidateUrls.push(`/api/rooms/${cleanCode}/files/${file.id}/download`);
  }
  if (file.downloadUrl) {
    const sep = file.downloadUrl.includes('?') ? '&' : '?';
    candidateUrls.push(`${file.downloadUrl}${sep}download=1&name=${encodeURIComponent(file.name)}`);
  }
  if (file.storagePath) {
    const fn = file.storagePath.split('/').pop()?.split('\\').pop();
    if (fn) {
      candidateUrls.push(`/uploads/${fn}?download=1&name=${encodeURIComponent(file.name)}`);
      candidateUrls.push(`/api/download/${fn}?name=${encodeURIComponent(file.name)}`);
    }
  }

  // Try candidate URLs
  for (const rawUrl of candidateUrls) {
    if (!rawUrl) continue;

    try {
      const response = await fetch(rawUrl);
      if (response.ok) {
        const contentType = response.headers.get('content-type') || '';
        if (
          !contentType.includes('text/html') &&
          !contentType.includes('application/json')
        ) {
          const blob = await response.blob();
          if (blob.size > 1024 || file.size <= 1024) {
            const objUrl = URL.createObjectURL(blob);
            triggerBlobDownload(objUrl, file.name);
            setTimeout(() => URL.revokeObjectURL(objUrl), 60000);
            return;
          }
        }
      }
    } catch (fetchErr) {
      console.warn(`Fetch blob attempt failed for ${rawUrl}:`, fetchErr);
    }
  }

  // 5. Ultimate Fallback: Try Firestore chunks if not already attempted
  if (cleanCode && file.id) {
    try {
      // Estimate chunkCount if omitted based on size (chunk size = 512KB)
      const estimatedChunks = file.chunkCount || Math.ceil(file.size / (512 * 1024)) || 1;
      const blob = await fetchFileFromFirestoreChunks(
        cleanCode,
        file.id,
        estimatedChunks,
        file.type,
        onProgress
      );
      if (blob && blob.size > 0) {
        const objUrl = URL.createObjectURL(blob);
        triggerBlobDownload(objUrl, file.name);
        setTimeout(() => URL.revokeObjectURL(objUrl), 60000);
        return;
      }
    } catch (finalChunkErr) {
      console.warn('Final Firestore chunk download fallback failed:', finalChunkErr);
    }
  }

  throw new Error('File download unavailable. The file may have expired or was removed from server disk.');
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

