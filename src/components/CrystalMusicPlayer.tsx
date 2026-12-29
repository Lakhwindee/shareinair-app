import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Music,
  X,
  Loader2,
} from 'lucide-react';
import { FileItem } from '../types';
import { formatFileSize, resolvePlayableFileUrl, getCachedFileBlobUrl, buildAuthorizedMediaUrl } from '../utils/fileUtils';

interface CrystalMusicPlayerProps {
  file: FileItem;
  isOpen: boolean;
  onClose: () => void;
  isPaused?: boolean;
  roomCode?: string;
  allFiles?: FileItem[];
  onSelectFile?: (file: FileItem) => void;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const CrystalMusicPlayer: React.FC<CrystalMusicPlayerProps> = ({
  file,
  isOpen,
  onClose,
  roomCode,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // Core player states
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [urlIndex, setUrlIndex] = useState<number>(0);
  const [resolvedBlobUrl, setResolvedBlobUrl] = useState<string>('');
  const triedCloudResolveRef = useRef<boolean>(false);

  // Compute candidate URLs in order of streaming reliability (with auth tokens for native <audio>)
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

  // Format time mm:ss
  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Load and play when file or isOpen changes
  useEffect(() => {
    let cancelled = false;
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    setUrlIndex(0);
    setResolvedBlobUrl('');
    triedCloudResolveRef.current = false;
    setIsLoading(true);
    setCurrentTime(0);
    setDuration(0);

    const startPlayback = async () => {
      const initialCandidates = candidateUrls();
      const firstDirect = initialCandidates[0] || '';

      if (firstDirect && audioRef.current) {
        audioRef.current.src = firstDirect;
        audioRef.current.load();
        audioRef.current
          .play()
          .then(() => { if (!cancelled) setIsPlaying(true); })
          .catch(() => { if (!cancelled) setIsPlaying(false); })
          .finally(() => { if (!cancelled) setIsLoading(false); });
        return;
      }

      triedCloudResolveRef.current = true;
      try {
        const url = await resolvePlayableFileUrl(file, roomCode);
        if (!cancelled && url && audioRef.current) {
          setResolvedBlobUrl(url);
          audioRef.current.src = url;
          audioRef.current.load();
          audioRef.current
            .play()
            .then(() => { if (!cancelled) setIsPlaying(true); })
            .catch(() => { if (!cancelled) setIsPlaying(false); })
            .finally(() => { if (!cancelled) setIsLoading(false); });
        }
      } catch {}
    };

    startPlayback();
    return () => {
      cancelled = true;
    };
  }, [file.id, isOpen, roomCode]);

  // Fallback to next candidate URL or Firestore chunk reconstruction if current one fails
  const handleAudioError = async () => {
    if (urlIndex + 1 < candidates.length) {
      const nextIdx = urlIndex + 1;
      setUrlIndex(nextIdx);
      if (audioRef.current && candidates[nextIdx]) {
        audioRef.current.src = candidates[nextIdx];
        audioRef.current.load();
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        return;
      }
    }
    if (!triedCloudResolveRef.current) {
      triedCloudResolveRef.current = true;
      try {
        setIsLoading(true);
        const cloudUrl = await resolvePlayableFileUrl(file, roomCode);
        if (cloudUrl && audioRef.current) {
          setResolvedBlobUrl(cloudUrl);
          audioRef.current.src = cloudUrl;
          audioRef.current.load();
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
          setIsLoading(false);
          return;
        }
      } catch {}
    }
    setIsLoading(false);
    setIsPlaying(false);
  };

  // Play / Pause toggle
  const togglePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  // Seek on scrubber click
  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !audioRef.current || duration === 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const ratio = clickX / rect.width;
    const newTime = ratio * duration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Volume slider handler
  const handleVolumeChange = (newVol: number) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolume(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    if (clamped > 0 && isMuted) {
      setIsMuted(false);
      if (audioRef.current) audioRef.current.muted = false;
    }
  };

  // Toggle mute
  const toggleMute = () => {
    if (!audioRef.current) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioRef.current.muted = nextMuted;
  };

  if (!isOpen) return null;

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <>
      {/* Hidden Native Audio Element */}
      <audio
        ref={audioRef}
        src={activeUrl}
        preload="auto"
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration || 0);
            setIsLoading(false);
          }
        }}
        onEnded={() => setIsPlaying(false)}
        onError={handleAudioError}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="hidden"
      />

      <AnimatePresence>
        <div
          id="crystal-player-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/40 backdrop-blur-md select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              if (audioRef.current) audioRef.current.pause();
              setIsPlaying(false);
              onClose();
            }
          }}
        >
          {/* Subtle ambient light aura */}
          <div className="relative flex items-center justify-center">
            <div
              className={`absolute w-64 h-64 rounded-full blur-[65px] pointer-events-none transition-opacity duration-700 ${
                isPlaying
                  ? 'opacity-60 bg-gradient-to-tr from-cyan-500/25 via-sky-500/20 to-pink-500/25 animate-pulse'
                  : 'opacity-20 bg-cyan-600/10'
              }`}
            />

            {/* Compact, Bezel-less, Crystal Clear Card */}
            <motion.div
              id="crystal-player-card"
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: 'spring', damping: 25, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-[88vw] max-w-[310px] sm:max-w-[330px] rounded-3xl overflow-hidden bg-slate-950/40 backdrop-blur-3xl border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-5 flex flex-col text-white"
            >
              {/* Specular glass reflection on top edge */}
              <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/20 via-white/[0.02] to-transparent pointer-events-none rounded-t-3xl" />

              {/* Header: Track Name & Close button */}
              <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
                <div className="min-w-0 pr-2">
                  <h3
                    className="text-sm font-semibold text-white truncate drop-shadow-sm"
                    title={file.name}
                  >
                    {file.name}
                  </h3>
                  <p className="text-[11px] text-cyan-300/80 font-mono mt-0.5">
                    {formatFileSize(file.size)}
                  </p>
                </div>

                <button
                  type="button"
                  id="btn-crystal-close"
                  onClick={() => {
                    if (audioRef.current) audioRef.current.pause();
                    setIsPlaying(false);
                    onClose();
                  }}
                  className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  title="Close Player"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Center Artwork / Crystal Visual */}
              <div className="relative z-10 flex items-center justify-center my-3">
                <div className="relative w-24 h-24 rounded-full flex items-center justify-center">
                  {/* Subtle disc aura */}
                  <div
                    className={`absolute inset-0 rounded-full blur-md transition-opacity duration-500 ${
                      isPlaying
                        ? 'opacity-70 bg-gradient-to-tr from-cyan-400/30 to-pink-400/30'
                        : 'opacity-0'
                    }`}
                  />

                  {/* Rotating Glass Disc */}
                  <div
                    className={`w-full h-full rounded-full bg-slate-900/80 border border-white/25 p-1.5 shadow-xl flex items-center justify-center ${
                      isPlaying ? 'animate-[spin_6s_linear_infinite]' : ''
                    }`}
                    style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
                  >
                    <div className="w-full h-full rounded-full border border-white/10 flex items-center justify-center p-2">
                      <div className="w-full h-full rounded-full bg-gradient-to-tr from-cyan-500 to-pink-500 p-0.5 flex items-center justify-center">
                        <div className="w-full h-full rounded-full bg-slate-950/80 backdrop-blur-sm flex items-center justify-center">
                          <Music className="w-5 h-5 text-white/90" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Progress Seek Bar */}
              <div className="relative z-10 my-2 px-1">
                <div
                  ref={progressBarRef}
                  onClick={handleSeek}
                  className="group relative h-2 w-full rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md cursor-pointer transition-all flex items-center"
                  title="Click to seek"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-pink-400 relative transition-all"
                    style={{ width: `${progressPercent}%` }}
                  >
                    <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] opacity-90 group-hover:scale-125 transition-transform" />
                  </div>
                </div>

                {/* Time Display */}
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mt-1 px-0.5">
                  <span className="text-cyan-300">{formatTime(currentTime)}</span>
                  <span className="text-slate-400">{formatTime(duration)}</span>
                </div>
              </div>

              {/* Main Controls: Just PLAY / PAUSE and VOLUME */}
              <div className="relative z-10 flex items-center justify-between mt-3 pt-3 border-t border-white/10 px-1">
                {/* PLAY / PAUSE Button */}
                <button
                  type="button"
                  id="btn-crystal-play-pause"
                  onClick={togglePlayPause}
                  className="w-12 h-12 rounded-full p-[1.5px] bg-gradient-to-tr from-cyan-400 to-pink-500 shadow-[0_0_20px_rgba(56,189,248,0.4)] hover:shadow-[0_0_28px_rgba(236,72,153,0.5)] transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  <div className="w-full h-full rounded-full bg-slate-950/70 backdrop-blur-md flex items-center justify-center text-white">
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-cyan-300" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </div>
                </button>

                {/* VOLUME Button and Slider */}
                <div className="flex items-center gap-2 pl-3">
                  <button
                    type="button"
                    id="btn-crystal-volume"
                    onClick={toggleMute}
                    className="text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : volume < 0.5 ? (
                      <Volume1 className="w-4 h-4 text-slate-300" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-cyan-300" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    className="w-20 sm:w-24 h-1 bg-white/20 rounded-full appearance-none accent-cyan-400 cursor-pointer"
                    title="Volume"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </AnimatePresence>
    </>
  );
};
