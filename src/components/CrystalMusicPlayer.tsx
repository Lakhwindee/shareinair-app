import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Volume2,
  Volume1,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  Music,
  Download,
  X,
  Minimize2,
  Maximize2,
  ListMusic,
  Disc3,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { FileItem } from '../types';
import { formatFileSize, downloadFile } from '../utils/fileUtils';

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
  isPaused = false,
  roomCode,
  allFiles = [],
  onSelectFile,
  onShowToast,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // Player state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [showPlaylist, setShowPlaylist] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);

  // Audio files in the room
  const playlist = (allFiles || []).filter(
    (f) =>
      f.category === 'audio' ||
      f.type.startsWith('audio/') ||
      /\.(mp3|wav|ogg|m4a|aac|flac|weba)$/i.test(f.name)
  );

  const currentIndex = playlist.findIndex((p) => p.id === file.id);

  // Resolve audio streaming URL
  const audioUrl =
    file.blobUrl ||
    file.dataUrl ||
    file.downloadUrl ||
    (roomCode && file.id ? `/api/rooms/${roomCode}/files/${file.id}/view` : null);

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Reset audio when file changes
  useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    setIsLoading(true);
    setHasError(false);
    setCurrentTime(0);
    setDuration(0);

    if (audioRef.current) {
      audioRef.current.src = audioUrl || '';
      audioRef.current.load();
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          // Autoplay policy might require user gesture
          setIsPlaying(false);
        })
        .finally(() => setIsLoading(false));
    }
  }, [file.id, audioUrl, isOpen]);

  // Handle Play/Pause
  const togglePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.warn('Playback error:', err);
          setIsPlaying(false);
        });
    }
  };

  // Handle Seekbar click / scrub
  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !audioRef.current || duration === 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const ratio = clickX / rect.width;
    const newTime = ratio * duration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Handle Volume change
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

  const toggleMute = () => {
    if (!audioRef.current) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioRef.current.muted = nextMuted;
  };

  // Cycle playback speed
  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 2, 0.75];
    const nextIndex = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIndex];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  // Cycle repeat mode
  const cycleRepeatMode = () => {
    if (repeatMode === 'off') setRepeatMode('all');
    else if (repeatMode === 'all') setRepeatMode('one');
    else setRepeatMode('off');
  };

  // Skip -10s / +10s
  const skipSeconds = (seconds: number) => {
    if (!audioRef.current) return;
    const newTime = Math.max(0, Math.min(duration, audioRef.current.currentTime + seconds));
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Next / Previous Track
  const handleNextTrack = useCallback(() => {
    if (playlist.length <= 1) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      }
      return;
    }

    let nextIdx: number;
    if (isShuffle) {
      let randIdx = Math.floor(Math.random() * playlist.length);
      if (randIdx === currentIndex && playlist.length > 1) {
        randIdx = (randIdx + 1) % playlist.length;
      }
      nextIdx = randIdx;
    } else {
      nextIdx = (currentIndex + 1) % playlist.length;
    }

    const nextFile = playlist[nextIdx];
    if (nextFile && onSelectFile) {
      onSelectFile(nextFile);
    }
  }, [playlist, currentIndex, isShuffle, onSelectFile]);

  const handlePrevTrack = useCallback(() => {
    if (playlist.length <= 1) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      }
      return;
    }

    // If played more than 3 seconds, replay current song first
    if (currentTime > 3 && audioRef.current) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const prevIdx = (currentIndex - 1 + playlist.length) % playlist.length;
    const prevFile = playlist[prevIdx];
    if (prevFile && onSelectFile) {
      onSelectFile(prevFile);
    }
  }, [playlist, currentIndex, currentTime, onSelectFile]);

  // Audio element event listeners
  const onTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
      setIsLoading(false);
    }
  };

  const onEnded = () => {
    if (repeatMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      }
    } else if (repeatMode === 'all' || playlist.length > 1) {
      handleNextTrack();
    } else {
      setIsPlaying(false);
    }
  };

  const onAudioError = () => {
    setHasError(true);
    setIsLoading(false);
    setIsPlaying(false);
  };

  // Download action
  const handleDownload = async () => {
    if (isPaused) {
      onShowToast?.(
        'Session Paused',
        'File downloads are temporarily paused by the room host.',
        'warning'
      );
      return;
    }
    try {
      setIsDownloading(true);
      onShowToast?.('Downloading', `Downloading ${file.name}...`, 'info');
      await downloadFile(file, roomCode);
      onShowToast?.('Downloaded', `Saved ${file.name}`, 'success');
    } catch (err: any) {
      console.warn('Download fallback:', err);
      const fallbackUrl =
        file.downloadUrl ||
        (roomCode && file.id ? `/api/rooms/${roomCode}/files/${file.id}/download` : '');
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

  if (!isOpen) return null;

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <>
      {/* Hidden Native Audio Element */}
      <audio
        ref={audioRef}
        src={audioUrl || undefined}
        preload="metadata"
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onEnded}
        onError={onAudioError}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="hidden"
      />

      <AnimatePresence>
        {isMinimized ? (
          /* =========================================================================
             FLOATING DOCKED MINI-PLAYER (Glass Crystal Pill)
             ========================================================================= */
          <motion.div
            key="minimized-crystal-player"
            id="crystal-player-minimized"
            initial={{ opacity: 0, scale: 0.8, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 30 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-3.5 py-2.5 rounded-full bg-slate-950/45 hover:bg-slate-950/65 backdrop-blur-2xl border border-white/20 shadow-[0_12px_40px_rgba(0,0,0,0.5)] transition-all select-none"
          >
            {/* Spinning mini vinyl record */}
            <div className="relative w-9 h-9 rounded-full bg-gradient-to-tr from-slate-800 to-slate-900 border border-white/25 flex items-center justify-center shrink-0 shadow-inner overflow-hidden">
              <div
                className={`w-full h-full flex items-center justify-center ${
                  isPlaying ? 'animate-[spin_4s_linear_infinite]' : ''
                }`}
                style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
              >
                <div className="w-4 h-4 rounded-full bg-gradient-to-tr from-cyan-500 to-pink-500 flex items-center justify-center p-0.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
                </div>
              </div>
              {/* Subtle glass reflection */}
              <div className="absolute inset-0 bg-gradient-to-tr from-white/20 via-transparent to-transparent pointer-events-none rounded-full" />
            </div>

            {/* Song title and mini wave */}
            <div
              className="flex flex-col min-w-0 max-w-[130px] sm:max-w-[170px] cursor-pointer"
              onClick={() => setIsMinimized(false)}
              title="Click to expand player"
            >
              <span className="text-xs font-semibold text-white truncate drop-shadow-sm">
                {file.name}
              </span>
              <div className="flex items-center gap-1.5 text-[10px] text-cyan-300 font-mono mt-0.5">
                <span>{formatTime(currentTime)}</span>
                <span className="text-slate-500">/</span>
                <span className="text-slate-400">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Mini controls */}
            <div className="flex items-center gap-1 shrink-0 ml-1">
              <button
                type="button"
                id="btn-crystal-mini-play"
                onClick={togglePlayPause}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
              </button>

              <button
                type="button"
                id="btn-crystal-mini-expand"
                onClick={() => setIsMinimized(false)}
                className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                title="Expand Crystal Player"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                id="btn-crystal-mini-close"
                onClick={() => {
                  if (audioRef.current) audioRef.current.pause();
                  setIsPlaying(false);
                  onClose();
                }}
                className="p-1.5 text-slate-400 hover:text-rose-400 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                title="Close Player"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          /* =========================================================================
             CRYSTAL CLEAR BEZEL-LESS MUSIC PLAYER (Main Pop-up View)
             ========================================================================= */
          <div
            id="crystal-player-backdrop"
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                onClose();
              }
            }}
          >
            {/* Ambient dynamic colorful aura glow behind the player */}
            <div className="relative flex items-center justify-center">
              <div
                className={`absolute w-72 h-72 sm:w-84 sm:h-84 rounded-full blur-[80px] pointer-events-none transition-opacity duration-1000 ${
                  isPlaying
                    ? 'opacity-70 bg-gradient-to-tr from-cyan-500/30 via-fuchsia-500/25 to-pink-500/35 animate-pulse'
                    : 'opacity-30 bg-cyan-600/15'
                }`}
              />

              {/* The Crystal Glass Player Card */}
              <motion.div
                id="crystal-player-card"
                initial={{ opacity: 0, scale: 0.9, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-[92vw] max-w-[340px] sm:max-w-[350px] rounded-[32px] overflow-hidden bg-slate-950/35 sm:bg-slate-900/35 backdrop-blur-3xl border border-white/20 shadow-[0_24px_60px_-10px_rgba(0,0,0,0.65)] p-5 flex flex-col select-none text-white transition-all"
              >
                {/* Specular Crystal Glass Highlight (Top light reflection) */}
                <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/20 via-white/[0.03] to-transparent pointer-events-none rounded-t-[32px]" />

                {/* Top Nav: Crystal Badge, Minimize, Download, Close */}
                <div className="relative z-10 flex items-center justify-between mb-4">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
                    <span className="relative flex h-2 w-2">
                      {isPlaying && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      )}
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          isPlaying ? 'bg-emerald-400' : 'bg-slate-400'
                        }`}
                      />
                    </span>
                    <span className="text-[10px] tracking-wider uppercase font-semibold text-slate-200">
                      Crystal Player
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {playlist.length > 1 && (
                      <button
                        type="button"
                        id="btn-crystal-playlist-toggle"
                        onClick={() => setShowPlaylist((prev) => !prev)}
                        className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                          showPlaylist
                            ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/30'
                            : 'text-slate-300 hover:text-white hover:bg-white/10'
                        }`}
                        title="Toggle Playlist"
                      >
                        <ListMusic className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      id="btn-crystal-download"
                      disabled={isDownloading}
                      onClick={handleDownload}
                      className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                      title={isPaused ? 'Downloads paused by host' : 'Download audio file'}
                    >
                      {isDownloading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      id="btn-crystal-minimize"
                      onClick={() => setIsMinimized(true)}
                      className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                      title="Float mini player"
                    >
                      <Minimize2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      id="btn-crystal-close"
                      onClick={() => {
                        if (audioRef.current) audioRef.current.pause();
                        setIsPlaying(false);
                        onClose();
                      }}
                      className="p-1.5 text-slate-300 hover:text-rose-300 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                      title="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Playlist Drawer (if toggled) */}
                <AnimatePresence>
                  {showPlaylist && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="relative z-20 mb-3 overflow-hidden rounded-2xl bg-black/40 backdrop-blur-xl border border-white/15 max-h-44 overflow-y-auto divide-y divide-white/5 scrollbar-thin"
                    >
                      <div className="p-2 text-[11px] font-semibold text-slate-300 uppercase tracking-wider px-3">
                        Folder Audio Tracks ({playlist.length})
                      </div>
                      {playlist.map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => {
                            if (onSelectFile) onSelectFile(track);
                            setShowPlaylist(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            track.id === file.id
                              ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate pr-2">{track.name}</span>
                          <span className="text-[10px] text-slate-400 font-mono shrink-0">
                            {formatFileSize(track.size)}
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Center Visual: Bezel-less Rotating Crystal Vinyl & Waveform */}
                <div className="relative z-10 flex flex-col items-center justify-center my-3">
                  {/* Vinyl Record */}
                  <div className="relative w-36 h-36 rounded-full flex items-center justify-center">
                    {/* Glowing aura around disc */}
                    <div
                      className={`absolute inset-0 rounded-full blur-xl transition-all duration-700 ${
                        isPlaying
                          ? 'bg-gradient-to-tr from-cyan-500/40 via-purple-500/30 to-pink-500/40 scale-105'
                          : 'bg-transparent'
                      }`}
                    />

                    {/* Rotating Vinyl Disc */}
                    <div
                      className={`w-full h-full rounded-full bg-gradient-to-tr from-slate-900 via-slate-950 to-slate-900 border border-white/20 p-2 shadow-2xl flex items-center justify-center ${
                        isPlaying ? 'animate-[spin_8s_linear_infinite]' : ''
                      }`}
                      style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
                    >
                      {/* Concentric groove rings */}
                      <div className="w-full h-full rounded-full border border-white/10 flex items-center justify-center p-2.5">
                        <div className="w-full h-full rounded-full border border-white/10 flex items-center justify-center p-2.5">
                          {/* Inner Label / Artwork */}
                          <div className="w-full h-full rounded-full bg-gradient-to-tr from-cyan-500 via-indigo-500 to-pink-500 p-0.5 shadow-lg flex items-center justify-center">
                            <div className="w-full h-full rounded-full bg-slate-950/80 backdrop-blur-sm flex items-center justify-center">
                              <Music className="w-5 h-5 text-white/90 drop-shadow-md" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Specular sheen over the vinyl */}
                    <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-white/20 via-transparent to-transparent pointer-events-none border border-white/15" />
                  </div>

                  {/* Dynamic Equalizer Bars */}
                  <div className="flex items-center justify-center gap-1 mt-4 h-6 px-4">
                    {[12, 18, 24, 14, 20, 26, 16, 22, 10, 25, 15, 20, 14, 18].map((h, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full bg-gradient-to-t from-cyan-400 to-pink-400 transition-all ${
                          isPlaying
                            ? 'animate-pulse'
                            : 'h-1.5 opacity-30'
                        }`}
                        style={{
                          height: isPlaying ? `${Math.max(4, (h * ((i % 3) + 1)) % 22 + 4)}px` : '4px',
                          animationDuration: `${0.4 + (i % 5) * 0.15}s`,
                          animationDelay: `${(i % 4) * 0.1}s`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Track Title & Metadata */}
                <div className="relative z-10 text-center mb-3">
                  <h3
                    className="text-sm font-bold text-white tracking-wide truncate max-w-[280px] mx-auto drop-shadow-sm"
                    title={file.name}
                  >
                    {file.name}
                  </h3>
                  <div className="flex items-center justify-center gap-2 mt-1 text-[11px] text-slate-300">
                    <span className="font-mono text-cyan-300/90">{formatFileSize(file.size)}</span>
                    <span className="text-white/30">&bull;</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[9px] uppercase font-bold tracking-wider text-slate-200">
                      Crystal Audio
                    </span>
                  </div>
                </div>

                {/* Error Banner (if audio format not supported) */}
                {hasError && (
                  <div className="relative z-10 mb-3 p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>Browser cannot stream this codec directly. Use Download to listen.</span>
                  </div>
                )}

                {/* Bezel-less Crystal Scrubber / Seekbar */}
                <div className="relative z-10 mb-3 px-1">
                  <div
                    ref={progressBarRef}
                    onClick={handleSeek}
                    className="group relative h-2 w-full rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md cursor-pointer transition-all overflow-visible flex items-center"
                    title="Seek position"
                  >
                    {/* Filled bar */}
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-pink-400 relative transition-all"
                      style={{ width: `${progressPercent}%` }}
                    >
                      {/* Crystal glowing thumb */}
                      <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)] opacity-90 group-hover:scale-125 transition-transform" />
                    </div>
                  </div>

                  {/* Time Stamps */}
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mt-1.5 px-0.5">
                    <span className="text-cyan-300">{formatTime(currentTime)}</span>
                    <span className="text-slate-400">{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Main Playback Controls: Shuffle, Prev, -10s, PLAY, +10s, Next, Repeat */}
                <div className="relative z-10 flex items-center justify-between px-1 mb-4">
                  {/* Shuffle toggle */}
                  <button
                    type="button"
                    id="btn-crystal-shuffle"
                    onClick={() => setIsShuffle((prev) => !prev)}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                      isShuffle ? 'text-cyan-400 bg-cyan-500/20' : 'text-slate-400 hover:text-white'
                    }`}
                    title={isShuffle ? 'Shuffle: ON' : 'Shuffle: OFF'}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>

                  {/* Previous Track */}
                  <button
                    type="button"
                    id="btn-crystal-prev"
                    onClick={handlePrevTrack}
                    className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                    title="Previous Track"
                  >
                    <SkipBack className="w-4 h-4 fill-current" />
                  </button>

                  {/* Skip -10s */}
                  <button
                    type="button"
                    id="btn-crystal-rewind-10"
                    onClick={() => skipSeconds(-10)}
                    className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer relative"
                    title="Rewind 10 seconds"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-slate-400">10</span>
                  </button>

                  {/* Center PLAY / PAUSE Orb Button */}
                  <button
                    type="button"
                    id="btn-crystal-play-pause"
                    onClick={togglePlayPause}
                    disabled={isLoading && !audioUrl}
                    className="relative w-12 h-12 rounded-full p-[1.5px] bg-gradient-to-tr from-cyan-400 via-fuchsia-400 to-pink-500 shadow-[0_0_24px_rgba(56,189,248,0.45)] hover:shadow-[0_0_32px_rgba(236,72,153,0.6)] transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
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

                  {/* Skip +10s */}
                  <button
                    type="button"
                    id="btn-crystal-forward-10"
                    onClick={() => skipSeconds(10)}
                    className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer relative"
                    title="Forward 10 seconds"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-slate-400">10</span>
                  </button>

                  {/* Next Track */}
                  <button
                    type="button"
                    id="btn-crystal-next"
                    onClick={handleNextTrack}
                    className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                    title="Next Track"
                  >
                    <SkipForward className="w-4 h-4 fill-current" />
                  </button>

                  {/* Repeat Mode Toggle */}
                  <button
                    type="button"
                    id="btn-crystal-repeat"
                    onClick={cycleRepeatMode}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                      repeatMode !== 'off'
                        ? 'text-pink-400 bg-pink-500/20'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title={
                      repeatMode === 'one'
                        ? 'Repeat: Current Track'
                        : repeatMode === 'all'
                        ? 'Repeat: All Tracks'
                        : 'Repeat: OFF'
                    }
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-3.5 h-3.5" />
                    ) : (
                      <Repeat className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Bottom Accessories: Volume Slider & Playback Rate */}
                <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-white/10 px-1">
                  {/* Volume Control */}
                  <div className="flex items-center gap-2">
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
                      className="w-16 sm:w-20 h-1 bg-white/15 rounded-full appearance-none accent-cyan-400 cursor-pointer"
                      title="Adjust Volume"
                    />
                  </div>

                  {/* Playback Speed Pill */}
                  <button
                    type="button"
                    id="btn-crystal-speed"
                    onClick={cyclePlaybackRate}
                    className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-mono font-semibold text-slate-200 transition-colors cursor-pointer border border-white/10"
                    title="Change Playback Speed"
                  >
                    {playbackRate}x
                  </button>
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
