import React, { useState, KeyboardEvent, DragEvent, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  ArrowRight,
  Shield,
  Zap,
  HardDrive,
  FolderOpen,
  UploadCloud,
  FileUp,
  Clock,
  Trash2,
  ArrowUpRight,
  ClipboardPaste,
  Layers,
  ChevronRight,
  Eye,
} from 'lucide-react';
import { RecentRoom } from '../types';
import { PromotionCampaign } from '../data/promotions';
import { formatRelativeTime, getAllFileEntries } from '../utils/fileUtils';
import { generateRoomCode } from '../utils/codeUtils';

interface HomeHeroProps {
  roomCodeInput: string;
  onRoomCodeChange: (code: string) => void;
  onJoinRoom: (code?: string, files?: FileList | File[]) => void;
  isLoading?: boolean;
  recentRooms: RecentRoom[];
  onSelectRecentRoom: (code: string) => void;
  onRemoveRecentRoom: (code: string) => void;
  currentCampaign: PromotionCampaign;
  onOpenStory: () => void;
  onOpenPromoteInfo: () => void;
  onNextWallpaper: () => void;
}

export const HomeHero: React.FC<HomeHeroProps> = ({
  roomCodeInput,
  onRoomCodeChange,
  onJoinRoom,
  isLoading = false,
  recentRooms,
  onSelectRecentRoom,
  onRemoveRecentRoom,
  currentCampaign,
  onOpenStory,
  onOpenPromoteInfo,
  onNextWallpaper,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'transfer' | 'recent'>('transfer');
  const [isDragOverCard, setIsDragOverCard] = useState(false);
  const quickFileInputRef = useRef<HTMLInputElement>(null);

  const generateRandomCode = () => {
    setIsGenerating(true);
    const code = generateRoomCode();
    onRoomCodeChange(code);
    setTimeout(() => setIsGenerating(false), 200);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    onRoomCodeChange(sanitized);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onJoinRoom();
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const sanitized = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (sanitized) {
        onRoomCodeChange(sanitized);
      }
    } catch (e) {
      console.warn('Could not read clipboard', e);
    }
  };

  // Drag & drop directly onto the card (WeTransfer style)
  const handleCardDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverCard(true);
  };

  const handleCardDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverCard(false);
  };

  const handleCardDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverCard(false);

    const files = await getAllFileEntries(e.dataTransfer.items);
    if (files.length > 0) {
      // If code is empty, generate random one
      let codeToUse = roomCodeInput.trim().toUpperCase();
      if (!codeToUse || codeToUse.length !== 6) {
        codeToUse = generateRoomCode();
        onRoomCodeChange(codeToUse);
      }
      onJoinRoom(codeToUse, files);
    }
  };

  const handleQuickFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      let codeToUse = roomCodeInput.trim().toUpperCase();
      if (!codeToUse || codeToUse.length !== 6) {
        codeToUse = generateRoomCode();
        onRoomCodeChange(codeToUse);
      }
      onJoinRoom(codeToUse, e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div
      id="home-hero-section"
      className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 lg:py-12 flex flex-col lg:flex-row items-center lg:items-start justify-between gap-8 lg:gap-12"
    >
      {/* ==================== LEFT: WETRANSFER FLOATING TRANSFER MODULE ==================== */}
      <motion.div
        initial={{ opacity: 0, y: 15, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.25 }}
        id="wetransfer-main-card"
        onDragOver={handleCardDragOver}
        onDragLeave={handleCardDragLeave}
        onDrop={handleCardDrop}
        className={`w-full max-w-md lg:max-w-[440px] xl:max-w-[460px] shrink-0 bg-slate-900/35 sm:bg-slate-900/40 backdrop-blur-2xl border transition-all duration-300 rounded-3xl p-5 sm:p-7 shadow-2xl relative overflow-hidden ${
          isDragOverCard
            ? 'border-cyan-400 ring-4 ring-cyan-500/30 scale-[1.01] bg-slate-900/80'
            : 'border-white/20 hover:border-white/30 shadow-black/70'
        }`}
      >
        {/* Hidden file input for quick drop */}
        <input
          ref={quickFileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
          className="hidden"
          onChange={handleQuickFileChange}
        />

        {/* Card Header & Tab Switcher */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-xs uppercase font-extrabold tracking-wider text-slate-200">
              AirShare Drop
            </span>
          </div>

          <div className="flex items-center p-1 bg-slate-950/35 backdrop-blur-md border border-white/10 rounded-xl">
            <button
              id="tab-transfer-btn"
              onClick={() => setActiveTab('transfer')}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'transfer'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Transfer
            </button>
            <button
              id="tab-recent-btn"
              onClick={() => setActiveTab('recent')}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'recent'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Recent</span>
              {recentRooms.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 bg-slate-800 text-cyan-300 rounded-full font-mono">
                  {recentRooms.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tab 1: TRANSFER (JOIN OR CREATE ROOM) */}
        {activeTab === 'transfer' ? (
          <div className="mt-5 flex flex-col gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                Send or collect files
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Connect instantly with a 6-digit code. No sign-up, no password, no email.
              </p>
            </div>

            {/* Room Code Entry Box */}
            <div className="bg-slate-950/35 backdrop-blur-xl p-4 rounded-2xl border border-white/15 shadow-inner">
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="input-room-code"
                  className="text-[11px] uppercase font-bold tracking-wider text-slate-300 flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                  <span>6-Digit Room Code</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    id="btn-paste-code"
                    type="button"
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white px-2 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                    title="Paste from clipboard"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>Paste</span>
                  </button>

                  <button
                    id="btn-generate-code"
                    type="button"
                    onClick={generateRandomCode}
                    disabled={isLoading}
                    className="flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/40 px-2 py-0.5 rounded-lg transition-colors cursor-pointer backdrop-blur-sm"
                    title="Generate random 6-character code"
                  >
                    <Sparkles className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} />
                    <span>Generate</span>
                  </button>
                </div>
              </div>

              <input
                id="input-room-code"
                type="text"
                maxLength={6}
                placeholder="e.g. K9X2P1"
                value={roomCodeInput}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                autoFocus
                className="w-full text-center font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.25em] sm:tracking-[0.32em] text-cyan-300 placeholder-slate-500 uppercase bg-slate-900/40 backdrop-blur-md border border-white/20 focus:border-cyan-400 focus:bg-slate-900/60 rounded-xl py-3 px-4 focus:outline-none focus:ring-4 focus:ring-cyan-500/20 transition-all shadow-inner"
              />
            </div>

            {/* Quick Dropzone inside WeTransfer card */}
            <div
              id="card-quick-drop"
              onClick={() => quickFileInputRef.current?.click()}
              className={`p-3.5 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex items-center gap-3 backdrop-blur-md ${
                isDragOverCard
                  ? 'bg-cyan-950/40 border-cyan-400 text-cyan-200'
                  : 'bg-slate-950/25 hover:bg-slate-950/40 border-white/15 hover:border-white/30 text-slate-300 hover:text-white'
              }`}
            >
              <div className="p-2 bg-slate-900/60 border border-white/10 rounded-xl text-cyan-400 shrink-0">
                {isDragOverCard ? (
                  <FileUp className="w-5 h-5 animate-bounce" />
                ) : (
                  <UploadCloud className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-200 block truncate">
                  {isDragOverCard ? 'Release files to drop!' : 'Drop files here or click to browse'}
                </span>
                <span className="text-[11px] text-slate-400 block truncate">
                  Auto-generates a code and starts sharing instantly
                </span>
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              id="btn-open-join-room"
              type="button"
              onClick={() => onJoinRoom()}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-6 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm sm:text-base rounded-2xl shadow-xl shadow-cyan-950/60 hover:shadow-cyan-900/80 transition-all cursor-pointer transform active:scale-[0.99] disabled:opacity-50"
            >
              {isLoading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Connecting Room...</span>
                </div>
              ) : (
                <>
                  <span>Open / Join Shared Folder</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {/* 3 Quick Micro-Pills */}
            <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-white/10">
              <span className="flex items-center gap-1">
                <Zap className="w-3 h-3 text-cyan-400" />
                <span>1-Sec Sync</span>
              </span>
              <span className="flex items-center gap-1">
                <Shield className="w-3 h-3 text-emerald-400" />
                <span>No Login</span>
              </span>
              <span className="flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-purple-400" />
                <span>Zero Install</span>
              </span>
            </div>
          </div>
        ) : (
          /* Tab 2: RECENT ROOMS */
          <div className="mt-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Recent Shared Rooms</h3>
                <p className="text-xs text-slate-400">1-tap access to your previous drop codes</p>
              </div>
              <span className="text-xs text-slate-500 font-mono">{recentRooms.length} saved</span>
            </div>

            {recentRooms.length === 0 ? (
              <div className="py-8 text-center bg-slate-950/35 backdrop-blur-md rounded-2xl border border-white/10 p-4">
                <Clock className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                <p className="text-xs text-slate-400">No rooms visited yet.</p>
                <button
                  onClick={() => setActiveTab('transfer')}
                  className="mt-3 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                >
                  Create Your First Room
                </button>
              </div>
            ) : (
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1 scrollbar-thin">
                {recentRooms.map((room) => (
                  <div
                    key={room.code}
                    id={`recent-room-tab-${room.code}`}
                    onClick={() => onSelectRecentRoom(room.code)}
                    className="group flex items-center justify-between p-3 bg-slate-950/35 hover:bg-slate-900/50 backdrop-blur-md border border-white/10 hover:border-cyan-400/50 rounded-xl transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 bg-slate-900/80 rounded-lg text-cyan-400 font-mono font-bold text-xs border border-white/10">
                        {room.code}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">
                            {room.fileCount} file{room.fileCount !== 1 ? 's' : ''}
                          </span>
                          {room.isPaused && (
                            <span className="text-[9px] uppercase px-1 rounded bg-amber-500/20 text-amber-300">
                              Paused
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 block">
                          {formatRelativeTime(room.lastVisited)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition-colors" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => setActiveTab('transfer')}
              className="mt-2 text-center text-xs text-cyan-400 hover:underline cursor-pointer"
            >
              &larr; Back to Transfer
            </button>
          </div>
        )}
      </motion.div>

      {/* ==================== RIGHT: WETRANSFER EDITORIAL SPOTLIGHT CANVAS (DESKTOP) ==================== */}
      <div className="hidden lg:flex flex-1 flex-col justify-end max-w-xl self-end pb-4 xl:pb-8 text-right">
        <motion.div
          key={currentCampaign.id}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-col items-end gap-3"
        >
          {/* Badge & Sponsor */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/70 border border-white/10 backdrop-blur-md text-xs font-semibold text-white shadow-lg">
            <span
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: currentCampaign.accentColor }}
            />
            <span>{currentCampaign.badge}</span>
            <span className="text-slate-400">&bull;</span>
            <span className="text-cyan-300">{currentCampaign.sponsorOrArtist}</span>
          </div>

          {/* Big Editorial Headline */}
          <h1 className="text-4xl xl:text-5xl font-extrabold text-white tracking-tight leading-tight drop-shadow-lg max-w-lg">
            {currentCampaign.title}
          </h1>

          {/* Subtitle / Quote */}
          <p className="text-base text-slate-200 leading-relaxed font-serif italic max-w-md drop-shadow">
            &ldquo;{currentCampaign.tagline}&rdquo;
          </p>

          {/* Actions & Next wallpaper */}
          <div className="mt-2 flex items-center gap-3">
            <button
              id="btn-desktop-explore-story"
              onClick={onOpenStory}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold backdrop-blur-md border border-white/20 hover:border-white/40 transition-all cursor-pointer shadow-lg"
            >
              <Eye className="w-3.5 h-3.5 text-cyan-300" />
              <span>Explore Campaign Story</span>
            </button>

            <button
              id="btn-desktop-next-wallpaper"
              onClick={onNextWallpaper}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-950/60 hover:bg-slate-900/80 text-slate-300 hover:text-white text-xs font-medium backdrop-blur-md border border-slate-700/60 transition-colors cursor-pointer"
              title="Next Wallpaper"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      </div>

      {/* Mobile Campaign Pill (Only shown on small screens) */}
      <div className="lg:hidden w-full max-w-md">
        <div
          onClick={onOpenStory}
          className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-slate-800 text-xs text-slate-300 cursor-pointer shadow-md"
        >
          <div className="flex items-center gap-2 truncate">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: currentCampaign.accentColor }}
            />
            <span className="font-bold text-white truncate">{currentCampaign.title}</span>
          </div>
          <span className="text-cyan-400 font-bold shrink-0 ml-2">Story &rarr;</span>
        </div>
      </div>
    </div>
  );
};
