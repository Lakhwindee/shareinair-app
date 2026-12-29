import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Download,
  X,
  RotateCcw,
  RotateCw,
  Loader2,
  Video as VideoIcon,
  Tv,
} from 'lucide-react';
import { FileItem } from '../types';
import { formatFileSize, formatRelativeTime, downloadFile, resolvePlayableFileUrl, getCachedFileBlobUrl, buildAuthorizedMediaUrl } from '../utils/fileUtils';

interface CrystalVideoPlayerProps {
  file: FileItem;
  isOpen: boolean;
  onClose: () => void;
  isPaused?: boolean;
  roomCode?: string;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const CrystalVideoPlayer: React.FC<CrystalVideoPlayerProps> = ({
  file,
  isOpen,
  onClose,
  isPaused = false,
  roomCode,
  onShowToast,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const controlsTimeoutRef = useRef<any>(null);

  // States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [bufferedPct, setBufferedPct] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mediaError, setMediaError] = useState<boolean>(false);
  const [urlIndex, setUrlIndex] = useState<number>(0);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [resolvedBlobUrl, setResolvedBlobUrl] = useState<string>('');
  const triedCloudResolveRef = useRef<boolean>(false);

  // Candidate URLs in priority order for playback (native streaming auth tokens included!)
  const candidateUrls = useCallback((): string[] => {
    const urls: string[] = [];
    const cachedBlob = file.id ? getCachedFileBlobUrl(file.id) : undefined;
    if (resolvedBlobUrl) urls.push(resolvedBlobUrl);
    if (cachedBlob) urls.push(cachedBlob);
    if (file.blobUrl && file.blobUrl.startsWith('blob:')) {
      urls.push(file.blobUrl);
    }
    if (file.dataUrl && file.dataUrl.startsWith('data:')) {
      urls.push(file.dataUrl);
    }
    const authViewUrl = buildAuthorizedMediaUrl(file, roomCode, true);
    const authDlUrl = buildAuthorizedMediaUrl(file, roomCode, false);
    if (authViewUrl) urls.push(authViewUrl);
    if (authDlUrl) urls.push(authDlUrl);
    if (file.downloadUrl && !file.downloadUrl.startsWith('/uploads/') && !file.downloadUrl.startsWith('/api/download/')) {
      urls.push(file.downloadUrl);
    }
    return Array.from(new Set(urls.filter(Boolean)));
  }, [file, roomCode, resolvedBlobUrl]);

  const candidates = candidateUrls();
  const activeUrl = resolvedBlobUrl || candidates[urlIndex] || candidates[0] || '';

  // Format time mm:ss or hh:mm:ss
  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '00:00';
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Reset & load video on open / file change
  useEffect(() => {
    let cancelled = false;
    if (!isOpen) {
      if (videoRef.current) {
        videoRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    setUrlIndex(0);
    setResolvedBlobUrl('');
    triedCloudResolveRef.current = false;
    setIsLoading(true);
    setMediaError(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedPct(0);

    const startVideo = async () => {
      const initialCandidates = candidateUrls();
      const firstDirect = initialCandidates[0] || '';
      const isLargeStream = (file.size || 0) > 25 * 1024 * 1024;

      // For local blob/dataUrl or large streams, start playing immediately with zero RAM buffering delay
      if (firstDirect && (firstDirect.startsWith('blob:') || firstDirect.startsWith('data:') || isLargeStream)) {
        if (!cancelled && videoRef.current) {
          videoRef.current.src = firstDirect;
          videoRef.current.load();
          videoRef.current.play().then(() => { if (!cancelled) setIsPlaying(true); }).catch(() => {});
          return;
        }
      }

      // For small/chunked files, try authorized streaming URL first; fallback resolves blob/Firestore chunks
      if (firstDirect && videoRef.current) {
        videoRef.current.src = firstDirect;
        videoRef.current.load();
        videoRef.current.play().then(() => { if (!cancelled) setIsPlaying(true); }).catch(() => {});
        return;
      }

      // No direct URL available: reconstruct from server/Firestore chunks
      triedCloudResolveRef.current = true;
      try {
        const url = await resolvePlayableFileUrl(file, roomCode);
        if (!cancelled && url && videoRef.current) {
          setResolvedBlobUrl(url);
          videoRef.current.src = url;
          videoRef.current.load();
          videoRef.current.play().then(() => { if (!cancelled) setIsPlaying(true); }).catch(() => {});
        }
      } catch {}
    };

    startVideo();
    return () => {
      cancelled = true;
    };
  }, [file.id, isOpen, roomCode]);

  // Handle URL fallback on video error
  const handleVideoError = async (e: any) => {
    console.warn('Video error on source:', activeUrl, videoRef.current?.error, e);
    if (urlIndex + 1 < candidates.length) {
      const nextIdx = urlIndex + 1;
      setUrlIndex(nextIdx);
      if (videoRef.current && candidates[nextIdx]) {
        videoRef.current.src = candidates[nextIdx];
        videoRef.current.load();
        videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        return;
      }
    }
    if (!triedCloudResolveRef.current) {
      triedCloudResolveRef.current = true;
      try {
        setIsLoading(true);
        const cloudUrl = await resolvePlayableFileUrl(file, roomCode);
        if (cloudUrl && videoRef.current) {
          setResolvedBlobUrl(cloudUrl);
          setMediaError(false);
          videoRef.current.src = cloudUrl;
          videoRef.current.load();
          videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
          return;
        }
      } catch {}
    }
    setIsLoading(false);
    setMediaError(true);
  };

  // Auto-hide controls during playback
  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3500);
    }
  }, [isPlaying]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    resetControlsTimer();
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !videoRef.current || !duration) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = pos * duration;
    setCurrentTime(pos * duration);
    resetControlsTimer();
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    if (isMuted) {
      videoRef.current.muted = false;
      videoRef.current.volume = volume || 0.8;
      setIsMuted(false);
    } else {
      videoRef.current.muted = true;
      setIsMuted(true);
    }
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 2, 0.5];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
  };

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP not available:', e);
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleSkip = (seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, Math.min(duration, videoRef.current.currentTime + seconds));
    resetControlsTimer();
  };

  const handleDownload = async () => {
    if (isPaused) {
      onShowToast?.('Session Paused', 'Downloads are temporarily paused by the host.', 'warning');
      return;
    }
    try {
      setIsDownloading(true);
      onShowToast?.('Downloading', `Starting download for ${file.name}...`, 'info');
      await downloadFile(file, roomCode);
      onShowToast?.('Download Complete', `Saved ${file.name}`, 'success');
    } catch (err: any) {
      console.error('Download error:', err);
      onShowToast?.('Download Issue', 'Triggering direct fallback...', 'warning');
      const fallbackUrl =
        file.downloadUrl || (roomCode && file.id ? `/api/rooms/${roomCode}/files/${file.id}/download` : '');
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

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((document.activeElement?.tagName || '').toLowerCase())) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSkip(5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSkip(-5);
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, duration, isPlaying, volume, isMuted]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="crystal-video-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/85 backdrop-blur-2xl transition-all"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        <motion.div
          ref={containerRef}
          id="crystal-video-container"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onMouseMove={resetControlsTimer}
          onTouchStart={resetControlsTimer}
          className="relative w-full max-w-5xl rounded-3xl overflow-hidden bg-black/20 backdrop-blur-3xl border border-white/10 shadow-[0_30px_90px_rgba(0,0,0,0.9)] flex flex-col justify-center items-center select-none group"
        >
          {/* Video Stream Element */}
          <div
            className="relative w-full flex items-center justify-center overflow-hidden cursor-pointer bg-black/40"
            onClick={togglePlay}
          >
            {!mediaError && (
              <video
                ref={videoRef}
                src={activeUrl}
                playsInline
                autoPlay
                preload="auto"
                crossOrigin="anonymous"
                onTimeUpdate={() => {
                  if (videoRef.current) {
                    setCurrentTime(videoRef.current.currentTime);
                    if (videoRef.current.buffered.length > 0 && duration > 0) {
                      const bufferedEnd = videoRef.current.buffered.end(videoRef.current.buffered.length - 1);
                      setBufferedPct(Math.min(100, (bufferedEnd / duration) * 100));
                    }
                  }
                }}
                onLoadedMetadata={() => {
                  if (videoRef.current) {
                    setDuration(videoRef.current.duration);
                    setIsLoading(false);
                    videoRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
                  }
                }}
                onWaiting={() => setIsLoading(true)}
                onPlaying={() => {
                  setIsLoading(false);
                  setIsPlaying(true);
                }}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  setIsPlaying(false);
                  setShowControls(true);
                }}
                onError={handleVideoError}
                className="w-full max-h-[80vh] object-contain transition-all"
              />
            )}

            {/* Spinner Overlay */}
            {isLoading && !mediaError && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-xs pointer-events-none">
                <div className="flex flex-col items-center gap-2.5 p-5 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 shadow-2xl">
                  <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                  <span className="text-xs font-semibold text-white/90">Streaming crystal video online...</span>
                </div>
              </div>
            )}

            {/* Fallback Screen if unsupported */}
            {mediaError && (
              <div className="w-full min-h-[420px] flex flex-col items-center justify-center p-8 sm:p-14 text-center bg-black/90 rounded-3xl border border-white/10">
                <div className="p-4 bg-amber-500/10 rounded-2xl border border-amber-500/20 mb-3">
                  <VideoIcon className="w-10 h-10 text-amber-400" />
                </div>
                <h4 className="text-base font-bold text-white mb-1">Direct stream codec unsupported</h4>
                <p className="text-xs text-slate-400 mb-6 max-w-md leading-relaxed">
                  This video format uses a codec that your current browser cannot decode inline. You can download the pristine file instantly to view it.
                </p>
                <button
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="flex items-center gap-2 px-6 py-3 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-semibold text-xs rounded-xl shadow-xl shadow-sky-950/50 transition-all cursor-pointer"
                >
                  {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Download Original ({formatFileSize(file.size)})
                </button>
              </div>
            )}

            {/* Big Centered Play/Pause Ripple Button on Tap */}
            <AnimatePresence>
              {!isPlaying && !isLoading && !mediaError && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                  <div className="w-20 h-20 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-2xl text-white">
                    <Play className="w-9 h-9 ml-1 fill-white text-white" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Floating Transparent Top Bar (Bezel-less Overlay) */}
          <motion.div
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: showControls ? 1 : 0, y: showControls ? 0 : -20 }}
            transition={{ duration: 0.2 }}
            className="absolute top-0 inset-x-0 p-3 sm:p-4 flex items-center justify-between pointer-events-auto bg-gradient-to-b from-black/90 via-black/40 to-transparent backdrop-blur-xs"
          >
            {/* File Info */}
            <div className="flex items-center gap-2.5 min-w-0 pr-3">
              <div className="p-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 shrink-0">
                <VideoIcon className="w-4 h-4 text-rose-400" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-semibold text-white truncate max-w-xs sm:max-w-md md:max-w-lg drop-shadow">
                  {file.name}
                </h3>
                <p className="text-[11px] text-white/60 font-mono flex items-center gap-2">
                  <span>{formatFileSize(file.size)}</span>
                  <span>&bull;</span>
                  <span>{formatRelativeTime(file.uploadedAt)}</span>
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="btn-video-top-download"
                onClick={handleDownload}
                disabled={isDownloading}
                title="Download video"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 backdrop-blur-md border border-white/15 text-white text-xs font-medium transition-all cursor-pointer shadow-lg"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span className="hidden sm:inline">{isDownloading ? 'Downloading...' : 'Download'}</span>
              </button>

              <button
                id="btn-video-top-close"
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 sm:p-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 backdrop-blur-md border border-white/15 text-white/80 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </motion.div>

          {/* Floating Transparent Bottom Controls HUD (Bezel-less Overlay) */}
          <motion.div
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: showControls ? 1 : 0, y: showControls ? 0 : 20 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-0 inset-x-0 p-3 sm:p-4 flex flex-col gap-2.5 pointer-events-auto bg-gradient-to-t from-black/90 via-black/50 to-transparent backdrop-blur-xs"
          >
            {/* Scrubber Progress Bar */}
            <div
              ref={progressBarRef}
              onClick={handleSeek}
              className="relative h-2 w-full bg-white/20 hover:h-3 rounded-full cursor-pointer transition-all flex items-center group/bar"
            >
              {/* Buffered Progress */}
              <div
                className="absolute left-0 top-0 bottom-0 bg-white/30 rounded-full transition-all"
                style={{ width: `${bufferedPct}%` }}
              />

              {/* Played Progress */}
              <div
                className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-sky-400 via-cyan-400 to-indigo-400 rounded-full shadow-[0_0_12px_rgba(56,189,248,0.7)]"
                style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
              />

              {/* Thumb Scrubber Dot */}
              <div
                className="absolute w-3.5 h-3.5 bg-white rounded-full shadow-lg border border-sky-400 opacity-0 group-hover/bar:opacity-100 transition-opacity -ml-1.5 pointer-events-none"
                style={{ left: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
              />
            </div>

            {/* Bottom Controls Row */}
            <div className="flex items-center justify-between gap-2 text-white">
              {/* Left: Play/Pause, Skip, Time */}
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  id="btn-video-play-toggle"
                  onClick={togglePlay}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 backdrop-blur-md border border-white/15 text-white transition-all cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                </button>

                <button
                  onClick={() => handleSkip(-5)}
                  className="hidden sm:flex p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-all cursor-pointer"
                  title="Rewind 5s"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleSkip(5)}
                  className="hidden sm:flex p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-all cursor-pointer"
                  title="Forward 5s"
                >
                  <RotateCw className="w-4 h-4" />
                </button>

                {/* Time Display */}
                <div className="text-[11px] sm:text-xs font-mono font-medium text-white/90 drop-shadow">
                  <span>{formatTime(currentTime)}</span>
                  <span className="text-white/40 mx-1">/</span>
                  <span className="text-white/60">{formatTime(duration)}</span>
                </div>
              </div>

              {/* Right: Volume, Speed, PiP, Fullscreen */}
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                {/* Volume slider & mute */}
                <div className="flex items-center gap-1.5 group/vol">
                  <button
                    onClick={toggleMute}
                    className="p-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : volume < 0.5 ? (
                      <Volume1 className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    className="w-14 sm:w-20 h-1 accent-sky-400 bg-white/20 rounded-full cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
                  />
                </div>

                {/* Playback speed */}
                <button
                  onClick={cyclePlaybackRate}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-semibold text-white/90 backdrop-blur-md border border-white/10 transition-all cursor-pointer"
                  title="Playback Speed"
                >
                  {playbackRate}x
                </button>

                {/* PiP */}
                <button
                  onClick={togglePiP}
                  className="hidden sm:flex p-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                  title="Picture in Picture"
                >
                  <Tv className="w-4 h-4" />
                </button>

                {/* Fullscreen */}
                <button
                  onClick={toggleFullscreen}
                  className="p-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
