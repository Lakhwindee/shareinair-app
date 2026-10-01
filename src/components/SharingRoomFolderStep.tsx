import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Folder,
  ArrowRight,
  Plus,
  LogOut,
  X,
  Layers,
  Check,
} from 'lucide-react';
import { Room, HostedRoomSummary } from '../types';
import { formatFileSize } from '../utils/fileUtils';

interface SharingRoomFolderStepProps {
  onOpenFolder: () => void;
  activeRoom?: Room | null;
  userRole?: 'sender' | 'receiver';
  onResumeRoom?: (code?: string) => void;
  onEndSession?: (code?: string) => void;
  onEndAllSessions?: () => void;
  isPro?: boolean;
  onOpenPricing?: () => void;
  onCreateNewRoom?: () => void;
  hostedRooms?: HostedRoomSummary[];
}

export const SharingRoomFolderStep: React.FC<SharingRoomFolderStepProps> = ({
  onOpenFolder,
  activeRoom,
  userRole = 'sender',
  onResumeRoom,
  onEndSession,
  onEndAllSessions,
  isPro = false,
  onOpenPricing,
  onCreateNewRoom,
  hostedRooms = [],
}) => {
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const hasActiveRoom = Boolean(activeRoom && !activeRoom.isEnded);

  const handleCreateNewRoomClick = () => {
    if (!isPro && hasActiveRoom) {
      if (onOpenPricing) {
        onOpenPricing();
      } else {
        setShowUpgradeModal(true);
      }
    } else {
      if (onCreateNewRoom) {
        onCreateNewRoom();
      } else {
        onOpenFolder();
      }
    }
  };

  return (
    <div
      id="sharing-room-folder-container"
      className="w-full max-w-xl mx-auto px-3 sm:px-4 pt-1 sm:pt-2 pb-4 flex flex-col items-center justify-start"
    >
      {hasActiveRoom && activeRoom ? (
        <div className="w-full max-w-[320px] sm:max-w-[340px] flex flex-col items-center">
          {/* Unified Active Room Glass Window */}
          <div className="w-full bg-white/[0.05] border border-white/25 shadow-2xl shadow-black/20 rounded-2xl p-5 flex flex-col items-center text-white backdrop-blur-sm transition-all duration-200">
            {/* Connection Badge */}
            <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 shadow-sm text-[11px] font-bold backdrop-blur-xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>Connected: {activeRoom.code}</span>
            </div>

            {/* Folder Icon */}
            <div
              onClick={() => onResumeRoom?.(activeRoom.code)}
              className="w-14 h-14 rounded-2xl border border-white/25 bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300 flex items-center justify-center shadow-xs mb-2.5 backdrop-blur-xs cursor-pointer transition-all group"
              title="Click to re-enter room"
            >
              <Folder className="w-7 h-7 text-emerald-300 group-hover:scale-110 transition-transform drop-shadow" />
            </div>

            <h2 className="text-base font-bold text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              Active Room
            </h2>

            {/* Primary Action Button: Re-enter Room (Transparent Glass) */}
            <motion.button
              id="btn-sharing-room-folder-active"
              onClick={() => onResumeRoom?.(activeRoom.code)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 350, damping: 25 }}
              className="w-full mt-3.5 py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] active:bg-white/[0.22] border border-white/25 hover:border-emerald-400/50 text-white hover:text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer backdrop-blur-md"
            >
              <span>Re-enter Room</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-300" />
            </motion.button>

            {(!activeRoom.files || activeRoom.files.length === 0) && (
              <p className="mt-2 text-[10px] text-amber-300/90 font-medium text-center">
                Empty room · Re-enter within 5 mins to keep active
              </p>
            )}

            {/* If host has multiple rooms created, show list of other hosted rooms */}
            {hostedRooms && hostedRooms.length > 1 && (
              <div className="w-full mt-3 p-2.5 rounded-xl bg-black/25 border border-white/10 backdrop-blur-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-1 pb-1 border-b border-white/10">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3 h-3 text-sky-400" />
                    <span className="text-[11px] font-bold text-white">Your Hosted Rooms</span>
                  </div>
                  <span className="text-[9px] text-sky-300 font-bold bg-sky-500/20 px-1.5 py-0.2 rounded-full border border-sky-400/30">
                    {hostedRooms.length}
                  </span>
                </div>

                <div className="max-h-36 overflow-y-auto flex flex-col gap-1 pt-0.5 pr-1 custom-scrollbar">
                  {hostedRooms.map((r) => {
                    const isCurrent = r.code === activeRoom.code;
                    const displayName = r.roomName || `Room #${r.code}`;
                    return (
                      <button
                        key={r.code}
                        onClick={() => onResumeRoom?.(r.code)}
                        className={`w-full flex items-center justify-between p-1.5 rounded-lg text-left transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-white'
                            : 'bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Folder className="w-3 h-3 text-emerald-300 shrink-0" />
                          <div className="flex flex-col min-w-0">
                            <span className="text-[11px] font-bold text-white truncate">
                              {displayName}
                            </span>
                            <span className="font-mono text-[9px] text-sky-300 tracking-wider">
                              Code: {r.code}
                            </span>
                          </div>
                          {isCurrent && (
                            <span className="text-[8px] font-black uppercase tracking-wider bg-emerald-500/30 text-emerald-200 px-1 rounded ml-1">
                              Active
                            </span>
                          )}
                        </div>
                        {isCurrent ? (
                          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                        ) : (
                          <span className="text-[10px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-0.5 shrink-0">
                            Open <ArrowRight className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subtle Divider */}
            <div className="w-full h-px bg-white/10 my-3" />

            {/* Secondary Actions: Clean Glass Buttons Side-by-Side */}
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                id="btn-create-new-room"
                onClick={handleCreateNewRoomClick}
                className="w-full py-2.5 px-2 rounded-xl border border-white/20 bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer backdrop-blur-xs shadow-sm active:scale-[0.98]"
                title="Create a new room"
              >
                <Plus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span className="truncate">New Room</span>
              </button>

              <button
                id="btn-end-session-sharing-step"
                onClick={() => {
                  if (userRole === 'receiver') {
                    onEndSession?.(activeRoom.code);
                  } else if (onEndAllSessions) {
                    onEndAllSessions();
                  } else {
                    onEndSession?.(activeRoom.code);
                  }
                }}
                className="w-full py-2.5 px-2 rounded-xl border border-rose-500/30 bg-rose-500/15 hover:bg-rose-500/25 text-white hover:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer backdrop-blur-xs shadow-sm active:scale-[0.98] group"
                title={
                  userRole === 'receiver'
                    ? 'Leave current room'
                    : hostedRooms.length > 1
                    ? 'End all active room sessions & disconnect everyone'
                    : 'End session & disconnect everyone'
                }
              >
                <LogOut className="w-3.5 h-3.5 text-white group-hover:text-rose-400 transition-colors shrink-0" />
                <span className="truncate transition-colors">
                  {userRole === 'receiver'
                    ? 'Leave'
                    : hostedRooms.length > 1
                    ? 'End All'
                    : 'End Session'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : hostedRooms && hostedRooms.length > 0 ? (
        <div className="w-full max-w-[320px] sm:max-w-[340px] flex flex-col items-center">
          {/* Active Sessions List Window */}
          <div className="w-full bg-white/[0.05] border border-white/25 shadow-2xl shadow-black/20 rounded-2xl p-5 flex flex-col items-center text-white backdrop-blur-sm transition-all duration-200">
            {/* Status Badge */}
            <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-300 shadow-sm text-[11px] font-bold backdrop-blur-xs">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span>{hostedRooms.length} Active {hostedRooms.length === 1 ? 'Session' : 'Sessions'}</span>
            </div>

            {/* Folder Icon */}
            <div
              onClick={() => onResumeRoom?.(hostedRooms[0]?.code)}
              className="w-14 h-14 rounded-2xl border border-white/25 bg-white/[0.06] hover:bg-white/[0.12] text-sky-300 flex items-center justify-center shadow-xs mb-2.5 backdrop-blur-xs cursor-pointer transition-all group"
              title="Click to resume session"
            >
              <Folder className="w-7 h-7 text-sky-300 group-hover:scale-110 transition-transform drop-shadow" />
            </div>

            <h2 className="text-base font-bold text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              Your Active Rooms
            </h2>

            {/* List of active hosted rooms */}
            <div className="w-full mt-3 p-2.5 rounded-xl bg-black/25 border border-white/10 backdrop-blur-xs flex flex-col gap-1.5">
              <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 pt-0.5 pr-1 custom-scrollbar">
                {hostedRooms.map((r) => {
                  const displayName = r.roomName || `Room #${r.code}`;
                  return (
                    <button
                      key={r.code}
                      onClick={() => onResumeRoom?.(r.code)}
                      className="w-full flex items-center justify-between p-2 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 border border-white/10 text-white text-left transition-all cursor-pointer group/item"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                          <Folder className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {displayName}
                          </span>
                          <span className="text-[10px] text-slate-300 truncate">
                            Code: <span className="font-mono text-sky-300 font-bold">{r.code}</span> · {r.fileCount || 0} files · {formatFileSize(r.totalBytes || 0)}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-sky-400 group-hover/item:text-sky-300 flex items-center gap-1 shrink-0 bg-sky-500/20 px-2 py-1 rounded-lg border border-sky-400/30">
                        Open <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtle Divider */}
            <div className="w-full h-px bg-white/10 my-3" />

            {/* Actions: Create New Room & End Session */}
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                id="btn-create-another-room"
                onClick={handleCreateNewRoomClick}
                className="w-full py-2.5 px-2 rounded-xl border border-white/20 bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer backdrop-blur-xs shadow-sm active:scale-[0.98]"
                title="Create a new room"
              >
                <Plus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span className="truncate">New Room</span>
              </button>

              <button
                id="btn-end-session-active-list"
                onClick={() => {
                  if (onEndAllSessions) {
                    onEndAllSessions();
                  } else {
                    onEndSession?.(hostedRooms[0]?.code);
                  }
                }}
                className="w-full py-2.5 px-2 rounded-xl border border-rose-500/30 bg-rose-500/15 hover:bg-rose-500/25 text-white hover:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer backdrop-blur-xs shadow-sm active:scale-[0.98] group"
                title={
                  hostedRooms.length > 1
                    ? 'End all active room sessions & disconnect everyone'
                    : 'End active session'
                }
              >
                <LogOut className="w-3.5 h-3.5 text-white group-hover:text-rose-400 transition-colors shrink-0" />
                <span className="truncate transition-colors">
                  {hostedRooms.length > 1 ? 'End All' : 'End Session'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-[280px] flex flex-col items-center">
          <motion.button
            id="btn-sharing-room-folder-initial"
            onClick={onOpenFolder}
            whileHover={{ scale: 1.03, y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 350, damping: 25 }}
            className="group relative w-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/30 hover:border-sky-300/60 shadow-lg shadow-black/10 rounded-2xl p-6 transition-all duration-200 flex flex-col items-center justify-center cursor-pointer overflow-hidden text-white backdrop-blur-xs"
          >
            <div className="relative z-10 w-14 h-14 rounded-2xl border border-white/30 bg-white/[0.08] text-sky-300 flex items-center justify-center shadow-xs mb-3 backdrop-blur-xs">
              <Folder className="w-7 h-7 text-sky-300 group-hover:scale-105 transition-transform drop-shadow" />
            </div>
            <h2 className="text-base font-bold text-white tracking-tight group-hover:text-sky-300 transition-colors drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              Sharing Room
            </h2>
            <p className="text-xs text-sky-300 font-semibold mt-1 flex items-center gap-1 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
              <span>Click to create or join</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </p>
          </motion.button>
        </div>
      )}

      {/* Upgrade Required Modal / Popup */}
      <AnimatePresence>
        {showUpgradeModal && (
          <div
            id="upgrade-required-modal-backdrop"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            onClick={() => setShowUpgradeModal(false)}
          >
            <motion.div
              id="upgrade-required-modal"
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-sm bg-slate-900 border border-slate-700/80 shadow-2xl rounded-2xl p-6 text-white"
            >
              {/* Close button */}
              <button
                id="btn-close-upgrade-modal"
                onClick={() => setShowUpgradeModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Tag / Badge */}
              <div className="inline-block mb-3 px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-semibold tracking-wide uppercase">
                Pro Feature
              </div>

              {/* Heading */}
              <h3 className="text-lg font-bold text-white tracking-tight">
                Upgrade to Create Multiple Rooms
              </h3>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                Free plan allows 1 active room at a time. Upgrade to run multiple concurrent active rooms.
              </p>

              {/* Spec Comparison Box */}
              <div className="mt-4 p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-800/80">
                  <span className="text-slate-400">Current Plan (Free)</span>
                  <span className="font-semibold text-slate-300">1 Active Room</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-amber-300 font-medium">Pro / Business</span>
                  <span className="font-bold text-emerald-400">Unlimited Active Rooms</span>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-5 space-y-2">
                <button
                  id="btn-modal-upgrade-pro"
                  onClick={() => {
                    setShowUpgradeModal(false);
                    onOpenPricing?.();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold text-xs tracking-wide transition-colors cursor-pointer shadow-md shadow-sky-500/20"
                >
                  Upgrade Plan
                </button>

                <button
                  id="btn-modal-cancel"
                  onClick={() => setShowUpgradeModal(false)}
                  className="w-full py-1.5 text-center text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
