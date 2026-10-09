import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MoreHorizontal, Ban, Lock, Crown, Settings, Trash2, ShieldCheck, Download, FolderDown } from 'lucide-react';
import { formatFileSize } from '../utils/fileUtils';

interface MacFolderWidgetProps {
  id: string;
  name: string;
  count: number;
  size: number;
  color?: string;
  isHost?: boolean;
  isCurrentMe?: boolean;
  canUpload?: boolean;
  totalLimitBytes?: number; // default 5 GB
  isLocked?: boolean;
  onLockFolder?: () => void;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onManageClick?: () => void;
  onDownloadFolder?: () => void;
}

interface MacFolderColorTheme {
  tabStart: string;
  tabEnd: string;
  bodyClasses: string;
  shadowStyle: string;
  borderTop: string;
  miniFileBorder: string;
  miniFileLines: string;
  progressGrad: string;
  ringColor: string;
  isLight?: boolean;
}

const FOLDER_COLOR_THEMES: Record<string, MacFolderColorTheme> = {
  cream: {
    tabStart: '#fdfbf7',
    tabEnd: '#f4ede1',
    bodyClasses: 'bg-gradient-to-b from-[#fffefc] via-[#f8f3ea] to-[#ebdcc8]',
    shadowStyle: '0 8px 24px rgba(220, 200, 170, 0.45), 0 2px 8px rgba(0, 0, 0, 0.12)',
    borderTop: 'border-[#fffdf9]/95',
    miniFileBorder: 'border-amber-200/90',
    miniFileLines: 'bg-amber-700/50',
    progressGrad: 'from-amber-200 via-amber-300 to-amber-400',
    ringColor: 'ring-amber-200/90',
    isLight: true,
  },
  blue: {
    tabStart: '#4db2fc',
    tabEnd: '#1d8cf2',
    bodyClasses: 'bg-gradient-to-b from-[#58b5fa] via-[#2d99f7] to-[#127de6]',
    shadowStyle: '0 8px 20px rgba(18, 125, 230, 0.42)',
    borderTop: 'border-sky-200/50',
    miniFileBorder: 'border-sky-400/80',
    miniFileLines: 'bg-sky-300/60',
    progressGrad: 'from-sky-400 to-blue-500',
    ringColor: 'ring-sky-400/70',
  },
  sky: {
    tabStart: '#4db2fc',
    tabEnd: '#1d8cf2',
    bodyClasses: 'bg-gradient-to-b from-[#58b5fa] via-[#2d99f7] to-[#127de6]',
    shadowStyle: '0 8px 20px rgba(18, 125, 230, 0.42)',
    borderTop: 'border-sky-200/50',
    miniFileBorder: 'border-sky-400/80',
    miniFileLines: 'bg-sky-300/60',
    progressGrad: 'from-sky-400 to-blue-500',
    ringColor: 'ring-sky-400/70',
  },
  purple: {
    tabStart: '#c084fc',
    tabEnd: '#9333ea',
    bodyClasses: 'bg-gradient-to-b from-[#c084fc] via-[#a855f7] to-[#7e22ce]',
    shadowStyle: '0 8px 20px rgba(147, 51, 234, 0.45)',
    borderTop: 'border-purple-200/50',
    miniFileBorder: 'border-purple-400/80',
    miniFileLines: 'bg-purple-300/60',
    progressGrad: 'from-purple-400 to-indigo-500',
    ringColor: 'ring-purple-400/70',
  },
  emerald: {
    tabStart: '#34d399',
    tabEnd: '#059669',
    bodyClasses: 'bg-gradient-to-b from-[#34d399] via-[#10b981] to-[#047857]',
    shadowStyle: '0 8px 20px rgba(5, 150, 105, 0.45)',
    borderTop: 'border-emerald-200/50',
    miniFileBorder: 'border-emerald-400/80',
    miniFileLines: 'bg-emerald-300/60',
    progressGrad: 'from-emerald-400 to-teal-500',
    ringColor: 'ring-emerald-400/70',
  },
  amber: {
    tabStart: '#fbbf24',
    tabEnd: '#d97706',
    bodyClasses: 'bg-gradient-to-b from-[#fbbf24] via-[#f59e0b] to-[#b45309]',
    shadowStyle: '0 8px 20px rgba(217, 119, 6, 0.45)',
    borderTop: 'border-amber-200/50',
    miniFileBorder: 'border-amber-400/80',
    miniFileLines: 'bg-amber-300/60',
    progressGrad: 'from-amber-400 to-orange-500',
    ringColor: 'ring-amber-400/70',
  },
  rose: {
    tabStart: '#fb7185',
    tabEnd: '#e11d48',
    bodyClasses: 'bg-gradient-to-b from-[#fb7185] via-[#f43f5e] to-[#be123c]',
    shadowStyle: '0 8px 20px rgba(225, 29, 72, 0.45)',
    borderTop: 'border-rose-200/50',
    miniFileBorder: 'border-rose-400/80',
    miniFileLines: 'bg-rose-300/60',
    progressGrad: 'from-rose-400 to-pink-500',
    ringColor: 'ring-rose-400/70',
  },
  cyan: {
    tabStart: '#22d3ee',
    tabEnd: '#0891b2',
    bodyClasses: 'bg-gradient-to-b from-[#22d3ee] via-[#06b6d4] to-[#0e7490]',
    shadowStyle: '0 8px 20px rgba(8, 145, 178, 0.45)',
    borderTop: 'border-cyan-200/50',
    miniFileBorder: 'border-cyan-400/80',
    miniFileLines: 'bg-cyan-300/60',
    progressGrad: 'from-cyan-400 to-teal-500',
    ringColor: 'ring-cyan-400/70',
  },
  fuchsia: {
    tabStart: '#e879f9',
    tabEnd: '#c026d3',
    bodyClasses: 'bg-gradient-to-b from-[#e879f9] via-[#d946ef] to-[#a21caf]',
    shadowStyle: '0 8px 20px rgba(192, 38, 211, 0.45)',
    borderTop: 'border-fuchsia-200/50',
    miniFileBorder: 'border-fuchsia-400/80',
    miniFileLines: 'bg-fuchsia-300/60',
    progressGrad: 'from-fuchsia-400 to-purple-600',
    ringColor: 'ring-fuchsia-400/70',
  },
  lime: {
    tabStart: '#a3e635',
    tabEnd: '#65a30d',
    bodyClasses: 'bg-gradient-to-b from-[#a3e635] via-[#84cc16] to-[#4d7c0f]',
    shadowStyle: '0 8px 20px rgba(101, 163, 13, 0.45)',
    borderTop: 'border-lime-200/50',
    miniFileBorder: 'border-lime-400/80',
    miniFileLines: 'bg-lime-300/60',
    progressGrad: 'from-lime-400 to-emerald-600',
    ringColor: 'ring-lime-400/70',
  },
};

export const MacFolderWidget: React.FC<MacFolderWidgetProps> = ({
  id,
  name,
  count,
  size,
  color,
  isHost,
  isCurrentMe = false,
  canUpload = true,
  totalLimitBytes = 5 * 1024 * 1024 * 1024, // 5 GB
  isLocked = false,
  onLockFolder,
  onClick,
  onDoubleClick,
  onManageClick,
  onDownloadFolder,
}) => {
  const lastTapRef = useRef<number>(0);
  const clickTimeoutRef = useRef<any>(null);
  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const longPressTimerRef = useRef<any>(null);

  const isLongPressedRef = useRef(false);

  const startLongPress = (e: React.MouseEvent | React.TouchEvent) => {
    isLongPressedRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      isLongPressedRef.current = true;
      setShowFolderMenu(true);
      if (typeof window !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(60);
        } catch (err) {}
      }
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Resolved color theme based on member/folder color
  const colorKey = color?.toLowerCase() || (isHost ? 'sky' : 'purple');
  const theme = FOLDER_COLOR_THEMES[colorKey] || FOLDER_COLOR_THEMES.blue;
  const safeGradId = `tabGrad-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  // Storage calculations
  const usedBytes = Math.max(0, size);
  const usedPercentage = Math.min(
    100,
    Math.max(usedBytes > 0 ? 6 : 0, (usedBytes / totalLimitBytes) * 100)
  );
  const freeBytes = Math.max(0, totalLimitBytes - usedBytes);

  // Handle combined Single Tap and Double Tap (touch + mouse)
  const handleInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    if (isLongPressedRef.current) {
      isLongPressedRef.current = false;
      return;
    }
    const now = Date.now();
    const timeSinceLastTap = now - lastTapRef.current;

    if (timeSinceLastTap < 350 && timeSinceLastTap > 0) {
      // Double tap detected!
      if (clickTimeoutRef.current) {
        clearTimeout(clickTimeoutRef.current);
        clickTimeoutRef.current = null;
      }
      lastTapRef.current = 0;
      if (onDoubleClick) {
        onDoubleClick();
        return;
      }
    }

    lastTapRef.current = now;
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
    }
    clickTimeoutRef.current = setTimeout(() => {
      onClick?.();
      clickTimeoutRef.current = null;
    }, 250);
  };

  return (
    <motion.div
      id={`mac-folder-widget-${id}`}
      whileHover={{ scale: 1.03, y: -2 }}
      whileTap={{ scale: 0.97 }}
      onClick={handleInteraction}
      onMouseDown={startLongPress}
      onMouseUp={cancelLongPress}
      onMouseLeave={cancelLongPress}
      onTouchStart={startLongPress}
      onTouchEnd={cancelLongPress}
      onContextMenu={(e) => {
        e.preventDefault();
        setShowFolderMenu(true);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (clickTimeoutRef.current) {
          clearTimeout(clickTimeoutRef.current);
          clickTimeoutRef.current = null;
        }
        onDoubleClick?.();
      }}
      className="group relative w-full cursor-pointer select-none pt-2 sm:pt-2.5 pb-0.5 sm:pb-1 transition-all"
    >
      {/* Long-Press Download Folder Menu Overlay */}
      {showFolderMenu && (
        <div className="absolute inset-0 z-50 bg-slate-950/75 backdrop-blur-xl rounded-2xl flex flex-col items-center justify-center p-3 text-center border border-sky-400/50 shadow-2xl animate-in fade-in duration-150">
          <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center mb-1.5">
            <FolderDown className="w-4 h-4" />
          </div>
          <span className="text-xs font-extrabold text-white mb-2 truncate max-w-full px-1">
            {isHost ? 'Host' : name} ({count} {count === 1 ? 'item' : 'items'})
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowFolderMenu(false);
              onDownloadFolder?.();
            }}
            className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Folder</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowFolderMenu(false);
            }}
            className="mt-1.5 text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}
      {/* 
        ========================================================================
        1. TOP DARK STORAGE INFO CARD (Shifted Up & Fully Visible)
        ========================================================================
      */}
      <div className="relative mx-auto w-[94%] mb-1 sm:mb-1.5 z-20">
        <div className="w-full bg-[#131b26]/75 border border-[#2b394e]/70 rounded-lg sm:rounded-xl px-1.5 sm:px-2 py-0.5 sm:py-1 text-white shadow-md backdrop-blur-xl flex items-center justify-between transition-transform duration-200 group-hover:-translate-y-0.5">
          {/* LEFT: File Outline Icon + Count + Size */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 pr-1">
            <div className={`w-3.5 h-4 sm:w-4 sm:h-5 border-[1px] sm:border-[1.5px] ${theme.miniFileBorder} rounded-[2.5px] relative flex items-center justify-center shrink-0`}>
              <div className={`absolute top-0.5 sm:top-1 left-0.5 right-0.5 h-[1px] ${theme.miniFileLines} rounded-full`} />
              <div className={`absolute top-1.5 sm:top-2 left-0.5 right-0.5 h-[1px] ${theme.miniFileLines} rounded-full`} />
            </div>

            <div className="flex flex-col min-w-0">
              <span className="text-[10px] sm:text-xs font-black text-white leading-tight truncate">
                {count} {count === 1 ? 'item' : 'items'}
              </span>
              <span className="text-[8px] sm:text-[9.5px] text-slate-300 font-mono leading-none truncate">
                {formatFileSize(size)}
              </span>
            </div>
          </div>

          {/* MIDDLE: Vertical Thin Line */}
          <div className="w-[1px] h-3.5 sm:h-4.5 bg-slate-700/80 shrink-0" />

          {/* RIGHT: Total Storage + Mini Progress Bar */}
          <div className="flex flex-col flex-1 pl-1 sm:pl-1.5 min-w-0">
            <div className="flex items-center justify-between text-[7px] sm:text-[8.5px] font-semibold leading-none mb-0.5">
              <span className="text-white font-bold">{formatFileSize(totalLimitBytes)}</span>
              <span className="text-slate-400">tot</span>
            </div>

            {/* Colored Progress Bar */}
            <div className="w-full bg-slate-800 rounded-full h-1 sm:h-1.5 overflow-hidden p-[0.5px] border border-slate-700/60">
              <div
                className={`bg-gradient-to-r ${theme.progressGrad} h-full rounded-full transition-all duration-300`}
                style={{ width: `${Math.max(usedPercentage, 5)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[6.5px] sm:text-[7.5px] text-slate-400 mt-0.5 leading-none">
              <span className="truncate">{formatFileSize(usedBytes)}</span>
              <span className="truncate">{formatFileSize(freeBytes)} free</span>
            </div>
          </div>
        </div>
      </div>

      {/* 
        ========================================================================
        2. macOS FOLDER (Compact Desktop Shape with Member Color)
        ========================================================================
      */}
      <div className="relative w-full z-10 filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.35)]">
        {/* Layer 1: Back Tab Plate */}
        <div className="relative w-full">
          <svg
            viewBox="0 0 176 34"
            className="w-full h-auto block"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id={safeGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={theme.tabStart} />
                <stop offset="100%" stopColor={theme.tabEnd} />
              </linearGradient>
            </defs>
            <path
              d="M 0,22 
                 L 0,11 
                 C 0,5 5,0 11,0 
                 L 66,0 
                 C 74,0 80,9 86,9 
                 L 165,9 
                 C 171,9 176,14 176,21 
                 L 176,34 
                 L 0,34 Z"
              fill={`url(#${safeGradId})`}
            />
          </svg>
        </div>

        {/* Layer 2: Front Folder Body (Color Styled) */}
        <div
          className={`-mt-2.5 sm:-mt-3.5 relative w-full h-20 sm:h-24 md:h-28 rounded-xl sm:rounded-2xl ${theme.bodyClasses} border-t ${theme.borderTop} overflow-hidden flex flex-col justify-between p-1.5 sm:p-2.5 transition-all duration-300 ${
            isLocked
              ? 'ring-2 ring-amber-400/90 shadow-[0_0_22px_rgba(245,158,11,0.55)] border-amber-400/80'
              : isHost
              ? 'ring-1.5 ring-amber-400/50 shadow-[0_8px_20px_rgba(245,158,11,0.25)]'
              : isCurrentMe
              ? `ring-2 ${theme.ringColor}`
              : ''
          }`}
          style={{ boxShadow: isLocked ? '0 0 25px rgba(245, 158, 11, 0.45)' : theme.shadowStyle }}
        >
          {/* Glowing Lock Overlay Watermark for Locked Folders */}
          {isLocked && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 backdrop-blur-[2px] rounded-xl sm:rounded-2xl p-2 pointer-events-none">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/35 border border-amber-400/90 flex items-center justify-center shadow-[0_0_18px_rgba(251,191,36,0.95)] animate-pulse">
                <Lock className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 fill-amber-400/40 drop-shadow-[0_0_10px_rgba(251,191,36,1)]" />
              </div>
              <span className="text-[8px] sm:text-[9.5px] font-black text-amber-200 mt-1 uppercase tracking-wider drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                Locked Folder
              </span>
            </div>
          )}
          {/* Top Row: Mini Badges & Quick Lock Action */}
          <div className="w-full flex items-center justify-between gap-1 min-h-[12px] sm:min-h-[14px]">
            <div>
              {isLocked ? (
                <button
                  type="button"
                  onClick={(e) => {
                    if (onLockFolder) {
                      e.stopPropagation();
                      onLockFolder();
                    }
                  }}
                  className={`inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded-md bg-amber-950/90 border border-amber-400/80 text-amber-300 text-[7px] sm:text-[9px] font-black shadow-xs backdrop-blur-xs ${
                    onLockFolder ? 'cursor-pointer hover:bg-amber-900/90' : ''
                  }`}
                  title={onLockFolder ? 'Manage folder lock settings' : 'Folder is password protected'}
                >
                  <Lock className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-amber-400" />
                  <span>Locked</span>
                </button>
              ) : onLockFolder ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLockFolder();
                  }}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/50 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 border border-amber-400/40 text-[7.5px] sm:text-[8.5px] font-extrabold shadow-xs transition-all cursor-pointer"
                  title="Lock your folder with a password"
                >
                  <Lock className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-amber-400" />
                  <span>Lock</span>
                </button>
              ) : null}
            </div>
            {!isHost && !canUpload && (
              <span className="inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded-md bg-rose-950/80 border border-rose-500/50 text-rose-200 text-[7px] sm:text-[9px] font-extrabold shadow-xs backdrop-blur-xs">
                <Ban className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-rose-400" />
                <span>Upload Off</span>
              </span>
            )}
          </div>

          {/* MIDDLE: Front Middle of the Folder with Crown Print for Host */}
          <div className="flex-1 flex flex-col items-center justify-center text-center px-1 my-auto">
            {isHost && (
              <div
                className={`flex items-center justify-center mb-0.5 sm:mb-1 ${
                  theme.isLight
                    ? 'text-amber-700 drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]'
                    : 'text-slate-300/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
                }`}
                title="Host Folder"
              >
                <Crown
                  className={`w-4 h-4 sm:w-5 sm:h-5 stroke-[2] ${
                    theme.isLight
                      ? 'text-amber-700 fill-amber-500/25'
                      : 'text-amber-300 fill-slate-400/20'
                  }`}
                />
              </div>
            )}
            <div className="flex items-center justify-center gap-1 max-w-full">
              <span
                className={`text-[11px] sm:text-xs md:text-[13px] font-extrabold ${
                  theme.isLight
                    ? 'text-slate-800 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]'
                    : 'text-white group-hover:text-sky-100 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]'
                } transition-colors leading-tight truncate`}
              >
                {isHost ? 'Host' : (name === 'Member' ? 'Folder' : name)}
              </span>
              {isCurrentMe && (
                <span className="shrink-0 px-1 py-0.2 rounded bg-black/40 text-[7.5px] sm:text-[8.5px] font-black text-sky-300 border border-sky-400/30 leading-none">
                  You
                </span>
              )}
            </div>
          </div>

          {/* BOTTOM: Storage Graph Bar inside Folder */}
          <div className="w-full pt-0.5 sm:pt-1">
            <div
              className={`w-full backdrop-blur-xs rounded-full h-1 sm:h-1.5 overflow-hidden p-[0.5px] border ${
                theme.isLight ? 'bg-black/15 border-slate-900/20' : 'bg-black/35 border-white/25'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 shadow-xs bg-gradient-to-r ${
                  theme.isLight
                    ? 'from-amber-400 via-amber-500 to-amber-600'
                    : 'from-white via-sky-200 to-emerald-300'
                }`}
                style={{ width: `${Math.max(usedPercentage, 4)}%` }}
              />
            </div>
            <div
              className={`flex items-center justify-between text-[6.5px] sm:text-[8px] font-bold px-0.5 mt-0.5 ${
                theme.isLight
                  ? 'text-slate-700 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)]'
                  : 'text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]'
              }`}
            >
              <span>{formatFileSize(usedBytes)}</span>
              <span>{usedPercentage.toFixed(0)}%</span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

