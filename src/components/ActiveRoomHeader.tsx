import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Copy,
  Check,
  Pause,
  Play,
  Trash2,
  PowerOff,
  LogOut,
  RefreshCw,
  Users,
  UploadCloud,
  Loader2,
  Lock,
  WifiOff,
  ChevronDown,
  FileText,
  Folder,
  Clock,
  Crown,
  Edit2,
  Tag,
  X,
  Share2,
} from 'lucide-react';
import { RoomMember, HostedRoomSummary, UserProfile } from '../types';
import { getColorById } from '../utils/memberUtils';
import { formatFileSize } from '../utils/fileUtils';
import { Layers, Plus, User } from 'lucide-react';
import { ShareInAirLogo } from './ShareInAirLogo';
import { ShiningPartitionLine } from './ShiningPartitionLine';

interface ActiveRoomHeaderProps {
  roomCode: string;
  roomName?: string;
  isPaused: boolean;
  fileCount: number;
  isReceiver?: boolean;
  allowMemberUploads?: boolean;
  members?: RoomMember[];
  currentMember?: { id: string; name: string; color: string } | null;
  isOnline?: boolean;
  canUpload?: boolean;
  hostedRooms?: HostedRoomSummary[];
  onSwitchRoom?: (code: string) => void;
  onCreateNewRoom?: () => void;
  totalStorageUsed?: number;
  maxStorageLimit?: number;
  onUploadClick?: () => void;
  onUploadFilesClick?: () => void;
  onUploadFolderClick?: () => void;
  onBack: () => void;
  onTogglePause: () => void;
  onToggleMemberUploads?: () => void;
  onConfirmDeleteAll: () => void;
  onConfirmEndSession: (code?: string) => void;
  onOpenQrModal: () => void;
  onCustomizeFolder?: () => void;
  onRenameRoom?: (newName: string) => void;
  sessionDurationDays?: number;
  isPasswordProtected?: boolean;
  onOpenSettings?: () => void;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  currentUser?: any | null;
  userProfile?: UserProfile | null;
  onOpenDashboard?: () => void;
  onOpenAuth?: () => void;
  aiHeaderTheme?: {
    bgRgba: string;
    borderColor: string;
    textColor: string;
    accentColor: string;
    glassGlow: string;
  } | null;
}

export const ActiveRoomHeader: React.FC<ActiveRoomHeaderProps> = ({
  roomCode,
  roomName,
  isPaused,
  fileCount,
  isReceiver = false,
  allowMemberUploads = false,
  members = [],
  currentMember,
  isOnline = true,
  canUpload = true,
  hostedRooms = [],
  onSwitchRoom,
  onCreateNewRoom,
  totalStorageUsed = 0,
  maxStorageLimit = 10 * 1024 * 1024 * 1024,
  onUploadClick,
  onUploadFilesClick,
  onUploadFolderClick,
  onBack,
  onTogglePause,
  onToggleMemberUploads,
  onConfirmDeleteAll,
  onConfirmEndSession,
  onOpenQrModal,
  onCustomizeFolder,
  onRenameRoom,
  sessionDurationDays = 1,
  isPasswordProtected = false,
  onOpenSettings,
  onShowToast,
  currentUser,
  userProfile,
  onOpenDashboard,
  onOpenAuth,
  aiHeaderTheme,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [showMembersPopover, setShowMembersPopover] = useState(false);
  const [showUploadMenu, setShowUploadMenu] = useState(false);
  const [showRoomsDropdown, setShowRoomsDropdown] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(roomName || `Room #${roomCode}`);
  const uploadMenuRef = useRef<HTMLDivElement>(null);
  const roomsDropdownRef = useRef<HTMLDivElement>(null);
  const membersPopoverRef = useRef<HTMLDivElement>(null);
  const mobileRoomsDropdownRef = useRef<HTMLDivElement>(null);
  const mobileUploadMenuRef = useRef<HTMLDivElement>(null);
  const mobileMembersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditedName(roomName || `Room #${roomCode}`);
  }, [roomName, roomCode]);

  const handleSaveName = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsEditingName(false);
    const clean = editedName.trim();
    if (clean && clean !== roomName && onRenameRoom) {
      onRenameRoom(clean);
    } else {
      setEditedName(roomName || `Room #${roomCode}`);
    }
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const isInsideUpload =
        (uploadMenuRef.current && uploadMenuRef.current.contains(target)) ||
        (mobileUploadMenuRef.current && mobileUploadMenuRef.current.contains(target));
      if (!isInsideUpload) {
        setShowUploadMenu(false);
      }

      const isInsideRooms =
        (roomsDropdownRef.current && roomsDropdownRef.current.contains(target)) ||
        (mobileRoomsDropdownRef.current && mobileRoomsDropdownRef.current.contains(target));
      if (!isInsideRooms) {
        setShowRoomsDropdown(false);
      }

      const isInsideMembers =
        (membersPopoverRef.current && membersPopoverRef.current.contains(target)) ||
        (mobileMembersRef.current && mobileMembersRef.current.contains(target));
      if (!isInsideMembers) {
        setShowMembersPopover(false);
      }
    };
    if (showUploadMenu || showRoomsDropdown || showMembersPopover) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showUploadMenu, showRoomsDropdown, showMembersPopover]);

  // Guarantee current room is always in the rooms list even if hostedRooms is loading or empty
  const effectiveRooms = useMemo(() => {
    if (!hostedRooms || hostedRooms.length === 0) {
      return [{ code: roomCode, roomName: roomName || `Room #${roomCode}`, fileCount, totalBytes: totalStorageUsed }];
    }
    const hasCurrent = hostedRooms.some((r) => r.code === roomCode);
    if (!hasCurrent) {
      return [{ code: roomCode, roomName: roomName || `Room #${roomCode}`, fileCount, totalBytes: totalStorageUsed }, ...hostedRooms];
    }
    return hostedRooms;
  }, [hostedRooms, roomCode, roomName, fileCount, totalStorageUsed]);

  // Ensure Host is always exactly 1, and each active room member is counted strictly once
  const displayMembers = useMemo(() => {
    const rawList = members || [];

    // 1. Identify or fallback to exactly ONE Host
    const hostFromList = rawList.find((m) => m.isHost || m.id === 'host');
    const singleHost: RoomMember = {
      id: hostFromList?.id || 'host',
      name: hostFromList?.name || 'Host',
      color: hostFromList?.color || 'sky',
      isHost: true,
      joinedAt: hostFromList?.joinedAt || 0,
      canUpload: true,
    };

    // 2. Collect unique active non-host members
    const nonHostMap = new Map<string, RoomMember>();
    for (const m of rawList) {
      if (m.isHost || m.id === 'host' || m.id === singleHost.id) continue;
      if (m.id && !nonHostMap.has(m.id)) {
        nonHostMap.set(m.id, m);
      }
    }

    const uniqueReceivers = Array.from(nonHostMap.values());
    // Single host + unique active receivers (total is 1 when alone, 2 when one joins, etc.)
    return [singleHost, ...uniqueReceivers];
  }, [members]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    if (onShowToast) {
      onShowToast('Code Copied', `Room code ${roomCode} copied to clipboard`, 'success');
    }
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const myColorMeta = getColorById(currentMember?.color);

  return (
    <header
      id="active-room-header"
      className="shrink-0 sticky top-0 z-40 backdrop-blur-xl pt-2 pb-0 px-2 sm:px-4 w-full max-w-full box-border relative transition-colors duration-700"
      style={{
        backgroundColor: aiHeaderTheme?.bgRgba || 'rgba(15, 23, 42, 0.25)',
        borderBottom: `1px solid ${aiHeaderTheme?.borderColor || 'rgba(255, 255, 255, 0.12)'}`,
        boxShadow: aiHeaderTheme?.glassGlow || '0 8px 32px rgba(0, 0, 0, 0.2)'
      }}
    >
      {/* DESKTOP HEADER (md & up) - Clean flex layout preventing overlap */}
      <div className="hidden md:flex items-center justify-between gap-2 max-w-7xl mx-auto w-full pb-2">
        {/* LEFT / CENTER: All controls in a responsive flex container with no-wrap overflow protection */}
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto no-scrollbar py-1 pr-1">
          {/* Back button */}
          <button
            id="btn-back-home"
            onClick={onBack}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-slate-200 hover:text-white bg-slate-900/80 hover:bg-slate-900 border border-white/20 rounded-full transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            title="Dashboard"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* ShareInAir brand logo */}
          <div
            onClick={onBack}
            className="hidden lg:flex items-center px-1 cursor-pointer group select-none shrink-0"
            title="ShareInAir Home"
          >
            <ShareInAirLogo size="sm" allowUpload={false} />
          </div>

          {/* Room Name & Code Badge Pill */}
          <div className="relative shrink-0" ref={roomsDropdownRef}>
            <div className="bg-slate-900/80 border border-white/20 px-3 py-1.5 rounded-full shadow-md backdrop-blur-md flex items-center gap-1.5">
              {isEditingName ? (
                <form onSubmit={handleSaveName} className="inline-flex items-center gap-1">
                  <input
                    id="input-inline-room-name"
                    type="text"
                    maxLength={50}
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    autoFocus
                    onBlur={() => handleSaveName()}
                    className="px-2 py-0.5 bg-black/50 border border-sky-400 rounded-lg text-xs font-bold text-white placeholder-slate-400 focus:outline-none w-24 sm:w-36"
                  />
                  <button
                    type="submit"
                    className="p-1 rounded bg-sky-500 hover:bg-sky-400 text-white cursor-pointer"
                    title="Save"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditedName(roomName || `Room #${roomCode}`);
                      setIsEditingName(false);
                    }}
                    className="p-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 cursor-pointer"
                    title="Cancel"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    id="btn-header-room-dropdown-toggle"
                    type="button"
                    onClick={() => setShowRoomsDropdown((prev) => !prev)}
                    className="flex items-center gap-1.5 px-1 py-0.5 rounded-lg hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group min-w-0"
                    title="Click to view all active rooms or switch"
                  >
                    <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[90px] sm:max-w-[120px] lg:max-w-[180px] group-hover:text-sky-200">
                      {roomName || `Room #${roomCode}`}
                    </span>
                    <span className="font-mono text-[11px] sm:text-xs font-black text-sky-400 tracking-wider shrink-0 bg-sky-500/20 px-2 py-0.5 rounded-full border border-sky-400/30">
                      {roomCode}
                    </span>
                    {isPasswordProtected && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-500/30 text-amber-300 border border-amber-400/80 shadow-[0_0_12px_rgba(245,158,11,0.7)] backdrop-blur-md animate-pulse shrink-0"
                        title="This Room is Password Protected"
                      >
                        <Lock className="w-3 h-3 text-amber-400 fill-amber-400/40 drop-shadow-[0_0_8px_rgba(251,191,36,1)]" />
                        <span className="hidden xs:inline">Protected</span>
                      </span>
                    )}
                    {hostedRooms && hostedRooms.length > 1 && (
                      <span className="px-1.5 py-0.2 text-[10px] font-black rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/40">
                        {hostedRooms.length}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-sky-300 transition-transform duration-200 ${
                        showRoomsDropdown ? 'rotate-180 text-sky-200' : 'group-hover:text-white'
                      }`}
                    />
                  </button>

                  {!isReceiver && onRenameRoom && (
                    <button
                      id="btn-edit-room-name"
                      type="button"
                      onClick={() => setIsEditingName(true)}
                      className="p-1 text-slate-400 hover:text-sky-300 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      title="Rename Room"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    id="btn-header-copy-code"
                    onClick={handleCopyCode}
                    className="p-1 text-slate-400 hover:text-sky-300 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    title="Copy Room Code"
                  >
                    {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              )}

              {/* Rooms Switcher Dropdown Menu */}
              <AnimatePresence>
                {showRoomsDropdown && (
                  <motion.div
                    id="header-rooms-dropdown-menu"
                    initial={{ opacity: 0, y: -6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-0 mt-2 w-72 sm:w-80 p-2.5 rounded-2xl bg-slate-900/95 border border-white/20 shadow-2xl backdrop-blur-2xl z-50 flex flex-col gap-1 text-left"
                  >
                    <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10 mb-1">
                      <div className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-sky-400" />
                        <span className="text-xs font-bold text-white">Your Active Rooms</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-sky-400 font-bold bg-sky-500/20 px-2 py-0.5 rounded-full border border-sky-400/30">
                          {effectiveRooms.length} {effectiveRooms.length === 1 ? 'room' : 'rooms'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowRoomsDropdown(false)}
                          className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                          title="Close"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto flex flex-col gap-1 pr-1 custom-scrollbar">
                      {effectiveRooms.map((r) => {
                        const isCurrent = r.code === roomCode;
                        const displayName = r.roomName || `Room #${r.code}`;
                        return (
                          <button
                            key={r.code}
                            type="button"
                            onClick={() => {
                              setShowRoomsDropdown(false);
                              if (!isCurrent && onSwitchRoom) {
                                onSwitchRoom(r.code);
                              }
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-sky-500/20 border border-sky-400/50 text-white'
                                : 'hover:bg-white/10 active:bg-white/15 border border-transparent text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                  isCurrent
                                    ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                                    : 'bg-white/5 border-white/10 text-slate-400'
                                }`}
                              >
                                <Folder className="w-4 h-4" />
                              </div>
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px]">
                                    {displayName}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1 rounded">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-slate-400 truncate">
                                  Code: <span className="font-mono text-sky-300 font-bold">{r.code}</span> · {r.fileCount || 0} files · {formatFileSize(r.totalBytes || 0)}
                                </span>
                              </div>
                            </div>
                            {isCurrent ? (
                              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <span className="text-[10px] font-semibold text-sky-400 hover:underline shrink-0">
                                Switch
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {!isReceiver && onCreateNewRoom && (
                      <div className="pt-1 mt-1 border-t border-white/10 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowRoomsDropdown(false);
                            onCreateNewRoom();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-sky-500/30 hover:bg-sky-500/40 border border-sky-400/40 text-sky-200 text-xs font-bold transition-all cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Another Room</span>
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Refresh button */}
          <button
            id="btn-header-refresh-page"
            onClick={() => window.location.reload()}
            className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-sky-300 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            title="Refresh Page"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
          </button>

          {/* Live Sync Status */}
          {!isOnline ? (
            <div
              id="room-status-badge"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[10px] sm:text-xs font-bold shrink-0 bg-rose-950/80 border-rose-500/50 text-rose-300 shadow-md backdrop-blur-md"
            >
              <Loader2 className="w-3 h-3 animate-spin text-rose-400 shrink-0" />
              <span>Connecting...</span>
            </div>
          ) : (
            <div
              id="room-status-badge"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[10px] sm:text-xs font-semibold shrink-0 bg-slate-900/80 border-white/20 text-emerald-300 shadow-md backdrop-blur-md"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-emerald-400" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>Live Sync</span>
            </div>
          )}

          {/* Upload Button */}
          {canUpload && (onUploadFilesClick || onUploadClick) && (
            <div ref={uploadMenuRef} className="relative shrink-0 inline-flex items-center rounded-xl bg-sky-500 hover:bg-sky-400 text-white shadow-md transition-all">
              <button
                id="btn-header-upload-direct"
                type="button"
                onClick={() => {
                  setShowUploadMenu(false);
                  if (onUploadFilesClick) onUploadFilesClick();
                  else if (onUploadClick) onUploadClick();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer hover:bg-white/10 rounded-l-xl"
                title="Click to select & upload files"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
              <button
                id="btn-header-upload-dropdown-toggle"
                type="button"
                onClick={() => {
                  setShowRoomsDropdown(false);
                  setShowMembersPopover(false);
                  setShowUploadMenu((prev) => !prev);
                }}
                className="p-1.5 border-l border-white/20 hover:bg-white/10 rounded-r-xl cursor-pointer"
                title="Upload Folder or More Options"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showUploadMenu ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {showUploadMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-56 sm:w-60 p-1.5 rounded-2xl bg-slate-950/70 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.6),0_0_20px_rgba(255,255,255,0.08)] backdrop-blur-3xl z-[100] flex flex-col gap-1 text-left"
                  >
                    <button
                      id="btn-upload-choice-files"
                      type="button"
                      onClick={() => {
                        setShowUploadMenu(false);
                        if (onUploadFilesClick) onUploadFilesClick();
                        else if (onUploadClick) onUploadClick();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shrink-0 shadow-xs">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white group-hover:text-sky-200">Upload Files</span>
                        <span className="text-[10px] text-slate-300">Select single or multiple files</span>
                      </div>
                    </button>

                    <div className="h-px bg-white/10 my-0.5 mx-2" />

                    <button
                      id="btn-upload-choice-folder"
                      type="button"
                      onClick={() => {
                        setShowUploadMenu(false);
                        if (onUploadFolderClick) onUploadFolderClick();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0 shadow-xs">
                        <Folder className="w-4 h-4" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white group-hover:text-amber-200">Upload Folder</span>
                        <span className="text-[10px] text-slate-300">Select an entire folder</span>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Group Members Button (if active) */}
          {Boolean(allowMemberUploads) && displayMembers.length > 0 && (
            <div ref={membersPopoverRef} className="relative shrink-0">
              <button
                id="desktop-room-members-btn"
                type="button"
                onClick={() => {
                  setShowRoomsDropdown(false);
                  setShowUploadMenu(false);
                  setShowMembersPopover(!showMembersPopover);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 text-slate-300 text-xs font-bold transition-colors cursor-pointer shadow-md backdrop-blur-md"
                title="View members"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>{displayMembers.length}</span>
              </button>

              {showMembersPopover && (
                <div className="absolute left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 mt-2 w-56 bg-slate-900/90 border border-white/20 rounded-2xl p-3 shadow-2xl backdrop-blur-2xl z-50 text-white">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      Group Members ({displayMembers.length})
                    </span>
                    <button onClick={() => setShowMembersPopover(false)} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
                      ✕
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {displayMembers.map((m) => {
                      const col = getColorById(m.color);
                      const isMe = currentMember?.id === m.id;
                      return (
                        <div key={m.id} className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs ${col.badgeBg} ${col.border}`}>
                          <div className="flex items-center gap-2 truncate">
                            <div className={`w-5 h-5 rounded-md bg-gradient-to-tr ${col.gradient} flex items-center justify-center text-[10px] font-bold text-white shrink-0`}>
                              {m.name[0]?.toUpperCase() || 'M'}
                            </div>
                            <span className={`font-semibold truncate ${col.badgeText}`}>
                              {m.name} {isMe ? '(You)' : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Host Toggle Group Uploads ON/OFF */}
          {!isReceiver && onToggleMemberUploads && (
            <button
              id="btn-header-toggle-uploads-desktop"
              onClick={onToggleMemberUploads}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 text-slate-200 transition-all cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            >
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>Group:</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${allowMemberUploads ? 'bg-emerald-500/30 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>
                {allowMemberUploads ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          {/* Password Protection Button for Host */}
          {!isReceiver && onOpenSettings && (
            <button
              id="btn-header-room-settings"
              type="button"
              onClick={onOpenSettings}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 shadow-md backdrop-blur-md ${
                isPasswordProtected
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/80 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.6)]'
                  : 'bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-slate-200 hover:text-white hover:border-amber-400/50'
              }`}
              title={isPasswordProtected ? 'Room Password Active (Click to edit)' : 'Set Room Password Protection'}
            >
              <Lock className={`w-3.5 h-3.5 ${isPasswordProtected ? 'text-amber-400 fill-amber-400/30 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]' : 'text-amber-400'}`} />
              <span className="hidden xl:inline">{isPasswordProtected ? 'Password Active' : 'Password'}</span>
            </button>
          )}

          {/* Receiver Clear All Files Button */}
          {isReceiver && allowMemberUploads && fileCount > 0 && (
            <button
              id="btn-header-clear-all"
              onClick={onConfirmDeleteAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/40 text-rose-300 text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
              title="Delete all files"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* RIGHT: User Account (if signed in) & End Session / Leave Room Circular Button */}
        <div className="flex items-center gap-2 shrink-0">
          {currentUser && (
            <button
              id="btn-header-user-account"
              type="button"
              onClick={onOpenDashboard}
              className="text-[11px] font-bold text-white hover:text-sky-300 transition-all flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 shadow-md backdrop-blur-md cursor-pointer group"
              title="Open Account & Storage Dashboard"
            >
              {userProfile?.photoURL || currentUser.photoURL ? (
                <img
                  src={userProfile?.photoURL || currentUser.photoURL || ''}
                  alt="User"
                  className="w-5 h-5 rounded-full object-cover border border-sky-400/50 shrink-0"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-sky-500 text-slate-950 flex items-center justify-center text-[10px] font-black shrink-0">
                  {((userProfile?.displayName || currentUser.displayName || currentUser.email || 'U')[0]).toUpperCase()}
                </div>
              )}
              <span className="max-w-[70px] sm:max-w-[100px] md:max-w-[120px] truncate">
                {userProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0]}
              </span>
              {userProfile?.plan && userProfile.plan !== 'free' && (
                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
            </button>
          )}

          <button
            id="btn-header-end-session"
            onClick={() => onConfirmEndSession(roomCode)}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-all cursor-pointer shadow-md shrink-0 group text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/30 backdrop-blur-md"
            title={isReceiver ? 'Leave room' : 'End session & disconnect everyone'}
          >
            {isReceiver ? (
              <LogOut className="w-4 h-4 group-hover:scale-110 transition-transform" />
            ) : (
              <PowerOff className="w-4 h-4 group-hover:scale-110 transition-transform" />
            )}
          </button>
        </div>
      </div>

      {/* ===================== MOBILE HEADER (< md) ===================== */}
      <div className="flex md:hidden flex-col gap-1.5 w-full max-w-full pb-2">
        {/* ROW 1: Back | Room Capsule (Centered) | End Session (Pinned inside right edge) */}
        <div className="w-full flex items-center justify-between gap-1.5 sm:gap-2 px-0.5">
          {/* Back button */}
          <button
            id="btn-back-home-mobile"
            onClick={onBack}
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white bg-slate-900/80 hover:bg-slate-900 border border-white/20 rounded-full transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            title="Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Room Name & Code Badge Pill */}
          <div className="relative flex-1 min-w-0 flex justify-center max-w-[220px] xs:max-w-[280px] sm:max-w-[380px] md:max-w-[500px]" ref={mobileRoomsDropdownRef}>
            <div className="bg-slate-900/80 border border-white/20 px-2.5 py-1 rounded-full shadow-md backdrop-blur-md flex items-center gap-1.5 max-w-full">
              {isEditingName ? (
                <form onSubmit={handleSaveName} className="inline-flex items-center gap-1 min-w-0">
                  <input
                    id="input-inline-room-name-mobile"
                    type="text"
                    maxLength={50}
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    autoFocus
                    onBlur={() => handleSaveName()}
                    className="px-2 py-0.5 bg-black/50 border border-sky-400 rounded-lg text-xs font-bold text-white placeholder-slate-400 focus:outline-none w-24"
                  />
                  <button
                    type="submit"
                    className="p-1 rounded bg-sky-500 hover:bg-sky-400 text-white cursor-pointer shrink-0"
                    title="Save"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditedName(roomName || `Room #${roomCode}`);
                      setIsEditingName(false);
                    }}
                    className="p-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-300 cursor-pointer shrink-0"
                    title="Cancel"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    id="btn-header-room-dropdown-toggle-mobile"
                    type="button"
                    onClick={() => {
                      setShowUploadMenu(false);
                      setShowMembersPopover(false);
                      setShowRoomsDropdown((prev) => !prev);
                    }}
                    className="flex items-center gap-1 px-1 py-0.5 rounded-lg hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group min-w-0"
                    title="Click to view all active rooms or switch"
                  >
                    <span className="text-xs font-bold text-white truncate max-w-[80px] xs:max-w-[110px] sm:max-w-[160px] md:max-w-[220px]">
                      {roomName || `Room #${roomCode}`}
                    </span>
                    <span className="font-mono text-[10px] font-black text-sky-400 tracking-wider shrink-0 bg-sky-500/20 px-1.5 py-0.5 rounded-full border border-sky-400/30">
                      {roomCode}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 text-sky-300 transition-transform duration-200 shrink-0 ${
                        showRoomsDropdown ? 'rotate-180 text-sky-200' : 'group-hover:text-white'
                      }`}
                    />
                  </button>

                  {!isReceiver && onRenameRoom && (
                    <button
                      id="btn-edit-room-name-mobile"
                      type="button"
                      onClick={() => setIsEditingName(true)}
                      className="p-1 text-slate-400 hover:text-sky-300 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      title="Rename Room"
                    >
                      <Edit2 className="w-2.5 h-2.5" />
                    </button>
                  )}

                  <button
                    id="btn-header-copy-code-mobile"
                    onClick={handleCopyCode}
                    className="p-1 text-slate-400 hover:text-sky-300 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    title="Copy Room Code"
                  >
                    {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Rooms Switcher Dropdown Menu */}
            <AnimatePresence>
              {showRoomsDropdown && (
                <motion.div
                  id="mobile-rooms-dropdown-menu"
                  initial={{ opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="fixed top-14 left-3 right-3 max-w-sm mx-auto p-2.5 rounded-2xl bg-slate-900/95 border border-white/20 shadow-2xl backdrop-blur-2xl z-50 flex flex-col gap-1 text-left"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10 mb-1">
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-sky-400" />
                      <span className="text-xs font-bold text-white">Your Active Rooms</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-sky-400 font-bold bg-sky-500/20 px-2 py-0.5 rounded-full border border-sky-400/30">
                        {effectiveRooms.length} {effectiveRooms.length === 1 ? 'room' : 'rooms'}
                      </span>
                      <button
                        onClick={() => setShowRoomsDropdown(false)}
                        className="text-slate-400 hover:text-white p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto flex flex-col gap-1 pr-1 custom-scrollbar">
                    {effectiveRooms.map((r) => {
                      const isCurrent = r.code === roomCode;
                      const displayName = r.roomName || `Room #${r.code}`;
                      return (
                        <button
                          key={`mobile-${r.code}`}
                          type="button"
                          onClick={() => {
                            setShowRoomsDropdown(false);
                            if (!isCurrent && onSwitchRoom) {
                              onSwitchRoom(r.code);
                            }
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-sky-500/20 border border-sky-400/50 text-white'
                              : 'hover:bg-white/10 active:bg-white/15 border border-transparent text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                                isCurrent
                                  ? 'bg-sky-500/30 border-sky-400 text-sky-200'
                                  : 'bg-white/5 border-white/10 text-slate-400'
                              }`}
                            >
                              <Folder className="w-3.5 h-3.5" />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-bold text-white truncate max-w-[130px]">
                                {displayName}
                              </span>
                              <span className="text-[10px] text-slate-400 truncate">
                                Code: <span className="font-mono text-sky-300 font-bold">{r.code}</span> · {r.fileCount || 0} files
                              </span>
                            </div>
                          </div>
                          {isCurrent ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-semibold text-sky-400 hover:underline shrink-0">
                              Switch
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {!isReceiver && onCreateNewRoom && (
                    <div className="pt-1 mt-1 border-t border-white/10 flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRoomsDropdown(false);
                          onCreateNewRoom();
                        }}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-sky-500/30 hover:bg-sky-500/40 border border-sky-400/40 text-sky-200 text-xs font-bold transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create Another Room</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* End session / leave button + User Account if signed in */}
          <div className="flex items-center gap-1.5 shrink-0">
            {currentUser && (
              <button
                id="btn-header-user-account-mobile"
                type="button"
                onClick={onOpenDashboard}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 shadow-md backdrop-blur-md cursor-pointer text-white shrink-0 group"
                title="Account Dashboard"
              >
                {userProfile?.photoURL || currentUser.photoURL ? (
                  <img
                    src={userProfile?.photoURL || currentUser.photoURL || ''}
                    alt="User"
                    className="w-5 h-5 rounded-full object-cover border border-sky-400/50"
                  />
                ) : (
                  <div className="w-5 h-5 rounded-full bg-sky-500 text-slate-950 flex items-center justify-center text-[10px] font-black">
                    {((userProfile?.displayName || currentUser.displayName || currentUser.email || 'U')[0]).toUpperCase()}
                  </div>
                )}
              </button>
            )}

            <button
              id="btn-header-end-session-mobile"
              onClick={() => onConfirmEndSession(roomCode)}
              className="w-9 h-9 flex items-center justify-center rounded-full transition-all cursor-pointer shadow-md shrink-0 text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/30 backdrop-blur-md"
              title={isReceiver ? 'Leave room' : 'End session & disconnect everyone'}
            >
              {isReceiver ? <LogOut className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* ROW 2: Refresh | Live Sync | Upload | Group | Clear (Single Line, No Wrap, Zero Overlap) */}
        <div className="w-full flex items-center justify-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar py-0.5 px-0.5">
          {/* Refresh button */}
          <button
            id="btn-header-refresh-page-mobile"
            onClick={() => window.location.reload()}
            className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-sky-300 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            title="Refresh Page"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
          </button>

          {/* Live Sync Status */}
          {!isOnline ? (
            <div
              id="room-status-badge-mobile"
              className="flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold shrink-0 bg-rose-950/80 border-rose-500/50 text-rose-300 shadow-md backdrop-blur-md"
            >
              <Loader2 className="w-2.5 h-2.5 animate-spin text-rose-400 shrink-0" />
              <span>Connecting</span>
            </div>
          ) : (
            <div
              id="room-status-badge-mobile"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-semibold shrink-0 bg-slate-900/80 border-white/20 text-emerald-300 shadow-md backdrop-blur-md"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-emerald-400" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>Live Sync</span>
            </div>
          )}

          {/* Upload Button */}
          {canUpload && (onUploadFilesClick || onUploadClick) && (
            <div ref={mobileUploadMenuRef} className="relative shrink-0 inline-flex items-center rounded-xl bg-sky-500 hover:bg-sky-400 text-white shadow-md transition-all">
              <button
                id="btn-header-upload-direct-mobile"
                type="button"
                onClick={() => {
                  setShowUploadMenu(false);
                  if (onUploadFilesClick) onUploadFilesClick();
                  else if (onUploadClick) onUploadClick();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold transition-all cursor-pointer hover:bg-white/10 rounded-l-xl"
                title="Click to select & upload files"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
              <button
                id="btn-header-upload-dropdown-toggle-mobile"
                type="button"
                onClick={() => {
                  setShowRoomsDropdown(false);
                  setShowMembersPopover(false);
                  setShowUploadMenu((prev) => !prev);
                }}
                className="p-1 border-l border-white/20 hover:bg-white/10 rounded-r-xl cursor-pointer"
                title="Upload Folder or More Options"
              >
                <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${showUploadMenu ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {showUploadMenu && (
                  <motion.div
                    id="mobile-upload-menu-dropdown"
                    initial={{ opacity: 0, y: -6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full right-0 mt-2 w-52 p-1.5 rounded-2xl bg-slate-950/80 border border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.6),0_0_20px_rgba(255,255,255,0.08)] backdrop-blur-3xl z-[100] flex flex-col gap-1 text-left"
                  >
                    <button
                      id="btn-upload-choice-files-mobile"
                      type="button"
                      onClick={() => {
                        setShowUploadMenu(false);
                        if (onUploadFilesClick) onUploadFilesClick();
                        else if (onUploadClick) onUploadClick();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shrink-0 shadow-xs">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white">Upload Files</span>
                        <span className="text-[10px] text-slate-300">Select files</span>
                      </div>
                    </button>

                    <div className="h-px bg-white/10 my-0.5 mx-2" />

                    <button
                      id="btn-upload-choice-folder-mobile"
                      type="button"
                      onClick={() => {
                        setShowUploadMenu(false);
                        if (onUploadFolderClick) onUploadFolderClick();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-white/10 active:bg-white/15 transition-all cursor-pointer group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0 shadow-xs">
                        <Folder className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white">Upload Folder</span>
                        <span className="text-[10px] text-slate-300">Select folder</span>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Group Members Button */}
          {Boolean(allowMemberUploads) && displayMembers.length > 0 && (
            <div ref={mobileMembersRef} className="relative shrink-0">
              <button
                id="mobile-room-members-btn"
                type="button"
                onClick={() => {
                  setShowRoomsDropdown(false);
                  setShowUploadMenu(false);
                  setShowMembersPopover(!showMembersPopover);
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 text-slate-300 text-[10px] font-bold transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
                title="View members"
              >
                <Users className="w-3 h-3 text-sky-400" />
                <span>{displayMembers.length}</span>
              </button>

              {showMembersPopover && (
                <div
                  id="mobile-members-popover"
                  className="fixed top-24 left-4 right-4 max-w-xs mx-auto bg-slate-900/95 border border-white/20 rounded-2xl p-3 shadow-2xl backdrop-blur-2xl z-50 text-white"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      Group Members ({displayMembers.length})
                    </span>
                    <button onClick={() => setShowMembersPopover(false)} className="text-[11px] text-slate-400 hover:text-white cursor-pointer p-0.5">
                      ✕
                    </button>
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                    {displayMembers.map((m) => {
                      const col = getColorById(m.color);
                      const isMe = currentMember?.id === m.id;
                      return (
                        <div key={`mobile-mem-${m.id}`} className={`flex items-center justify-between px-2 py-1.5 rounded-lg border text-xs ${col.badgeBg} ${col.border}`}>
                          <div className="flex items-center gap-2 truncate">
                            <div className={`w-5 h-5 rounded-md bg-gradient-to-tr ${col.gradient} flex items-center justify-center text-[10px] font-bold text-white shrink-0`}>
                              {m.name[0]?.toUpperCase() || 'M'}
                            </div>
                            <span className={`font-semibold truncate ${col.badgeText}`}>
                              {m.name} {isMe ? '(You)' : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Host Toggle Group Uploads ON/OFF */}
          {!isReceiver && onToggleMemberUploads && (
            <button
              id="btn-header-toggle-uploads-mobile"
              onClick={onToggleMemberUploads}
              className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-full bg-slate-900/80 hover:bg-slate-900 border border-white/20 text-slate-200 transition-all cursor-pointer shrink-0 shadow-md backdrop-blur-md"
            >
              <Users className="w-3 h-3 text-slate-400" />
              <span>Group:</span>
              <span className={`px-1 py-0.2 rounded text-[9px] font-black uppercase ${allowMemberUploads ? 'bg-emerald-500/30 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>
                {allowMemberUploads ? 'ON' : 'OFF'}
              </span>
            </button>
          )}

          {/* Password Lock Button on Mobile */}
          {!isReceiver && onOpenSettings && (
            <button
              id="btn-header-room-settings-mobile"
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-slate-200 hover:text-white transition-all cursor-pointer shrink-0 shadow-md backdrop-blur-md"
              title="Set Room Password Protection"
            >
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Password</span>
            </button>
          )}

          {/* Receiver Clear All Files Button */}
          {isReceiver && allowMemberUploads && fileCount > 0 && (
            <button
              id="btn-header-clear-all-mobile"
              onClick={onConfirmDeleteAll}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/40 text-rose-300 text-[10px] font-semibold transition-colors cursor-pointer shrink-0 shadow-md backdrop-blur-md"
              title="Delete all files"
            >
              <Trash2 className="w-3 h-3 text-rose-400" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>
      {/* 4D Motion VFX Shining Partition Line - Main Header Bottom Boundary */}
      <ShiningPartitionLine className="w-full absolute bottom-0 left-0 right-0 z-20 pointer-events-none" />
    </header>
  );
};
