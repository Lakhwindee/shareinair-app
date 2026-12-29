import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Download,
  FileText,
  Image as ImageIcon,
  Video,
  Music,
  Code,
  Archive,
  File,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { FileItem } from '../types';
import { formatFileSize, formatRelativeTime, downloadFile, resolvePlayableFileUrl, buildAuthorizedMediaUrl } from '../utils/fileUtils';
import { apiFetch } from '../services/sessionSecurity';
import { CrystalMusicPlayer } from './CrystalMusicPlayer';
import { CrystalVideoPlayer } from './CrystalVideoPlayer';

interface FilePreviewModalProps {
  file: FileItem | null;
  isOpen: boolean;
  onClose: () => void;
  isPaused?: boolean;
  roomCode?: string;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  allFiles?: FileItem[];
  onSelectFile?: (file: FileItem) => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  file,
  isOpen,
  onClose,
  isPaused = false,
  roomCode,
  onShowToast,
  allFiles,
  onSelectFile,
}) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const [mediaError, setMediaError] = useState(false);

  const fileId = file?.id || '';
  useEffect(() => {
    let cancelled = false;
    setZoom(1);
    setRotation(0);
    setTextContent(null);
    setPreviewUrl(null);
    setMediaError(false);

    if (!file || !isOpen) return;

    const initialUrl =
      file.blobUrl ||
      file.dataUrl ||
      file.thumbnailUrl ||
      buildAuthorizedMediaUrl(file, roomCode, true) ||
      file.downloadUrl ||
      null;

    if (initialUrl) {
      setPreviewUrl(initialUrl);
    }

    const isTextOrCode =
      file.category === 'code' ||
      file.type.startsWith('text/') ||
      /\.(txt|json|md|js|jsx|ts|tsx|css|html|xml|csv|yml|yaml|py|java|c|cpp|go|rs|sql)$/i.test(file.name);

    // Resolve full playable/previewable Blob URL (from Server/R2, DataURL, or Firestore chunks)
    (async () => {
      try {
        if (isTextOrCode) setLoadingText(true);
        const resolved = await resolvePlayableFileUrl(file, roomCode);
        if (!cancelled && resolved) {
          setPreviewUrl(resolved);
          setMediaError(false);
          if (isTextOrCode) {
            const res = resolved.startsWith('blob:') || resolved.startsWith('data:')
              ? await fetch(resolved)
              : await apiFetch(resolved);
            const txt = await res.text();
            if (!cancelled) setTextContent(txt);
          }
        }
      } catch {
        if (!cancelled && isTextOrCode && file.dataUrl) {
          try {
            const res = await fetch(file.dataUrl);
            const txt = await res.text();
            if (!cancelled) setTextContent(txt);
          } catch {
            if (!cancelled) setTextContent('Preview unavailable.');
          }
        }
      } finally {
        if (!cancelled && isTextOrCode) setLoadingText(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fileId, isOpen, roomCode]);

  if (!isOpen || !file) return null;

  // Use crystal-clear, bezel-less, compact transparent music player for audio files
  if (file.category === 'audio' || file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|weba)$/i.test(file.name)) {
    return (
      <CrystalMusicPlayer
        file={file}
        isOpen={isOpen}
        onClose={onClose}
        isPaused={isPaused}
        roomCode={roomCode}
        allFiles={allFiles}
        onSelectFile={onSelectFile}
        onShowToast={onShowToast}
      />
    );
  }

  // Use bezel-less, edge-to-edge transparent player for video files
  if (file.category === 'video' || file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|3gp|m4v|flv|ogv)$/i.test(file.name)) {
    return (
      <CrystalVideoPlayer
        file={file}
        isOpen={isOpen}
        onClose={onClose}
        isPaused={isPaused}
        roomCode={roomCode}
        onShowToast={onShowToast}
      />
    );
  }

  const url =
    previewUrl ||
    file.blobUrl ||
    file.dataUrl ||
    file.downloadUrl ||
    file.thumbnailUrl ||
    (roomCode && file.id ? `/api/rooms/${roomCode}/files/${file.id}/view` : null);

  const handleCopyText = () => {
    if (textContent) {
      navigator.clipboard.writeText(textContent);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleDownloadAction = async () => {
    if (isPaused) {
      onShowToast?.(
        'Session Paused',
        'Session is paused by the sender. File downloads are currently disabled.',
        'warning'
      );
      return;
    }
    try {
      setIsDownloading(true);
      onShowToast?.('Downloading', `Starting download for ${file.name}...`, 'info');
      await downloadFile(file, roomCode);
      onShowToast?.('Download Complete', `Saved ${file.name}`, 'success');
    } catch (err: any) {
      console.error('Download error:', err);
      onShowToast?.('Download Issue', err?.message || 'Download encountered an issue, trying direct fallback...', 'warning');
      const fallbackUrl = file.downloadUrl || (roomCode && file.id ? `/api/rooms/${roomCode}/files/${file.id}/download` : '');
      if (fallbackUrl) {
        const link = document.createElement('a');
        link.href = fallbackUrl.includes('?') ? `${fallbackUrl}&download=1` : `${fallbackUrl}?download=1`;
        link.download = file.name;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          try {
            if (link.parentNode) link.parentNode.removeChild(link);
          } catch {}
        }, 3000);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const renderContent = () => {
    if (!url) {
      return (
        <div className="flex flex-col items-center justify-center p-12 text-slate-400">
          <File className="w-16 h-16 mb-3 opacity-50" />
          <p className="text-sm font-medium">No preview data available for this file.</p>
        </div>
      );
    }

    if (mediaError) {
      return (
        <div className="flex flex-col items-center justify-center p-10 text-slate-300">
          <File className="w-14 h-14 mb-3 text-amber-400 opacity-80" />
          <p className="text-sm font-semibold mb-1 text-white">Direct preview unavailable for this media format</p>
          <p className="text-xs text-slate-400 mb-4 max-w-sm text-center">
            Your browser could not stream this media codec directly. You can download the file to view it with your system player.
          </p>
          <button
            onClick={handleDownloadAction}
            className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white font-medium text-xs rounded-xl shadow cursor-pointer transition-all"
          >
            <Download className="w-4 h-4" />
            Download Original File
          </button>
        </div>
      );
    }

    if (file.category === 'image') {
      return (
        <div className="relative flex flex-col items-center justify-center min-h-[300px] max-h-[65vh] w-full overflow-hidden p-4 select-none bg-slate-950/60 rounded-2xl">
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/80 shadow-lg">
            <button
              id="btn-preview-zoom-in"
              onClick={() => setZoom((prev) => Math.min(prev + 0.25, 3))}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              id="btn-preview-zoom-out"
              onClick={() => setZoom((prev) => Math.max(prev - 0.25, 0.5))}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              id="btn-preview-rotate"
              onClick={() => setRotation((prev) => (prev + 90) % 360)}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Rotate 90°"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-auto max-h-[60vh] max-w-full flex items-center justify-center p-2">
            <img
              src={url}
              alt={file.name}
              onError={async () => {
                if (file.thumbnailUrl && url !== file.thumbnailUrl) {
                  setPreviewUrl(file.thumbnailUrl);
                  return;
                }
                try {
                  const cloudUrl = await resolvePlayableFileUrl(file, roomCode);
                  if (cloudUrl && cloudUrl !== url) {
                    setPreviewUrl(cloudUrl);
                    return;
                  }
                } catch {}
                setMediaError(true);
              }}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.15s ease-out',
              }}
              className="max-h-[55vh] max-w-full object-contain rounded-lg shadow-xl"
            />
          </div>
        </div>
      );
    }

    if (file.category === 'video') {
      return (
        <div className="flex flex-col items-center justify-center max-h-[65vh] w-full bg-slate-950 rounded-2xl overflow-hidden p-2 relative">
          <video
            controls
            autoPlay
            playsInline
            onError={() => setMediaError(true)}
            className="max-h-[58vh] max-w-full rounded-xl outline-none"
            src={url}
          >
            Your browser does not support video playback.
          </video>
        </div>
      );
    }

    if (file.category === 'code' || textContent !== null) {
      return (
        <div className="w-full flex flex-col max-h-[60vh] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs text-slate-400 font-mono">
            <span>{file.name}</span>
            {textContent && (
              <button
                id="btn-copy-code-preview"
                onClick={handleCopyText}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="p-4 overflow-auto font-mono text-xs text-emerald-400 leading-relaxed max-h-[50vh] whitespace-pre-wrap selection:bg-emerald-950 selection:text-white">
            {loadingText ? (
              <div className="flex items-center gap-2 text-slate-400">
                <div className="w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                Loading source code...
              </div>
            ) : (
              textContent || 'Empty file or content cannot be rendered as text.'
            )}
          </div>
        </div>
      );
    }

    if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
      return (
        <div className="flex flex-col items-center justify-center p-8 bg-slate-950/70 border border-slate-800 rounded-2xl w-full">
          <div className="p-5 bg-rose-500/10 border border-rose-500/30 rounded-3xl mb-4">
            <FileText className="w-12 h-12 text-rose-400" />
          </div>
          <h4 className="text-base font-bold text-white text-center max-w-md truncate mb-2">
            {file.name}
          </h4>
          <p className="text-xs text-slate-400 mb-5">PDF Document ({formatFileSize(file.size)})</p>
          <div className="flex gap-3">
            <button
              id="btn-pdf-download"
              disabled={isDownloading}
              onClick={handleDownloadAction}
              className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-rose-950/40 cursor-pointer disabled:opacity-60"
            >
              {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {isDownloading ? 'Downloading...' : 'Download & View PDF'}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center p-8 bg-slate-950/70 border border-slate-800 rounded-2xl w-full">
        <div className="p-5 bg-cyan-500/10 border border-cyan-500/30 rounded-3xl mb-4">
          <File className="w-12 h-12 text-cyan-400" />
        </div>
        <h4 className="text-base font-bold text-white text-center max-w-md truncate mb-1">
          {file.name}
        </h4>
        <p className="text-xs text-slate-400 mb-5">
          {file.type || 'Binary file'} &bull; {formatFileSize(file.size)}
        </p>
        <button
          id="btn-general-download"
          disabled={isDownloading}
          onClick={handleDownloadAction}
          className="flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-cyan-950/40 cursor-pointer disabled:opacity-60"
        >
          {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          {isDownloading ? 'Downloading...' : 'Download File'}
        </button>
      </div>
    );
  };

  return (
    <AnimatePresence>
      <div
        id="preview-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        <motion.div
          id="preview-modal-card"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-3xl bg-slate-900/65 sm:bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-slate-900/40 backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0 pr-4">
              <div className="p-2 bg-slate-800/80 rounded-xl shrink-0">
                {file.category === 'image' && <ImageIcon className="w-4 h-4 text-purple-400" />}
                {(file.category as string) === 'video' && <Video className="w-4 h-4 text-rose-400" />}
                {file.category === 'code' && <Code className="w-4 h-4 text-emerald-400" />}
                {file.category === 'document' && <FileText className="w-4 h-4 text-blue-400" />}
                {file.category === 'archive' && <Archive className="w-4 h-4 text-amber-400" />}
                {file.category === 'other' && <File className="w-4 h-4 text-slate-400" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate max-w-md sm:max-w-lg">
                  {file.name}
                </h3>
                <p className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                  <span>{formatFileSize(file.size)}</span>
                  <span>&bull;</span>
                  <span>Uploaded {formatRelativeTime(file.uploadedAt)}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                id="btn-preview-modal-download"
                disabled={isDownloading}
                onClick={handleDownloadAction}
                title={isPaused ? "Session is paused by sender. Downloads disabled." : "Download file"}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-950/30 ${
                  isDownloading ? 'opacity-70 cursor-wait' : ''
                }`}
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isDownloading ? 'Downloading...' : 'Download'}
                </span>
              </button>
              <button
                id="btn-preview-modal-close"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-5 flex items-center justify-center bg-slate-950/35">
            {renderContent()}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
