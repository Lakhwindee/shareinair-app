import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  User,
  Crown,
  HardDrive,
  Folder,
  FileText,
  Clock,
  ArrowRight,
  LogOut,
  Layers,
  Download,
  Share2,
  Trash2,
  CheckCircle2,
  ExternalLink,
  Shield,
  Zap,
  RefreshCw,
  Mail,
  Calendar,
  Building2,
  Edit3,
  Save,
  KeyRound,
  Copy,
  Check,
  Search,
  Lock,
  Smartphone,
  Globe,
  Plus,
  Play,
  Pause,
  QrCode,
  SlidersHorizontal,
} from 'lucide-react';
import { UserProfile, Room, HostedRoomSummary, FileItem } from '../types';
import { logoutUser, getPlanStorageLimitBytes, updateUserProfileDoc, resetUserPassword } from '../services/firebase';
import { formatFileSize, getFileCategory } from '../utils/fileUtils';
import { ConfirmModal } from './ConfirmModal';

interface UserAccountDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any; // Firebase User
  userProfile: UserProfile | null;
  hostedRooms: HostedRoomSummary[];
  activeRoom: Room | null;
  onResumeRoom: (code: string) => void;
  onEndRoom: (code: string) => void;
  onOpenPricing: () => void;
  onCreateNewRoom: () => void;
  onShowToast: (title: string, message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const UserAccountDashboardModal: React.FC<UserAccountDashboardModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  userProfile,
  hostedRooms,
  activeRoom,
  onResumeRoom,
  onEndRoom,
  onOpenPricing,
  onCreateNewRoom,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'rooms' | 'files' | 'plans' | 'settings'>('overview');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [fileSearchQuery, setFileSearchQuery] = useState('');

  // Profile Edit State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editBio, setEditBio] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  if (!currentUser) return null;

  const displayName = userProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Member';
  const email = userProfile?.email || currentUser.email || 'No email provided';
  const plan = userProfile?.plan || 'free';
  const photoURL = userProfile?.photoURL || currentUser.photoURL;
  const company = userProfile?.companyOrStudio || '';
  const bio = userProfile?.bio || '';

  const storageLimit = userProfile?.storageLimitBytes || getPlanStorageLimitBytes(plan);
  const storageUsed = userProfile?.storageUsedBytes || 0;
  const storagePercent = Math.min(100, Math.round((storageUsed / (storageLimit || 1)) * 100));

  const planLabel =
    plan === 'enterprise'
      ? 'Enterprise (200 TB)'
      : plan === 'agency'
      ? 'Agency (50 TB)'
      : plan === 'business'
      ? 'Business (10 TB)'
      : plan === 'pro'
      ? 'Pro (2 TB)'
      : 'Starter (10 GB)';

  const planBadgeBg =
    plan === 'enterprise'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : plan === 'agency'
      ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
      : plan === 'business'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : plan === 'pro'
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
      : 'bg-slate-800 text-slate-300 border-slate-700';

  const handleStartEdit = () => {
    setEditName(displayName);
    setEditCompany(company);
    setEditBio(bio);
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async () => {
    try {
      setIsSavingProfile(true);
      await updateUserProfileDoc(currentUser.uid, {
        displayName: editName.trim() || displayName,
        companyOrStudio: editCompany.trim(),
        bio: editBio.trim(),
      });
      setIsEditingProfile(false);
      onShowToast('Profile Updated', 'Your profile details have been saved successfully.', 'success');
    } catch (err: any) {
      onShowToast('Update Failed', err.message || 'Could not update profile', 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!currentUser.email) return;
    try {
      setIsSendingReset(true);
      await resetUserPassword(currentUser.email);
      onShowToast('Reset Email Sent', `Password reset instructions sent to ${currentUser.email}`, 'success');
    } catch (err: any) {
      onShowToast('Reset Failed', err.message || 'Could not send reset email', 'error');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    try {
      setIsLoggingOut(true);
      await logoutUser();
      onShowToast('Signed Out', 'You have been successfully logged out.', 'info');
      onClose();
    } catch (e: any) {
      onShowToast('Sign Out Error', e.message || 'Failed to sign out', 'error');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    onShowToast('Copied', `Room Code #${code} copied to clipboard`, 'success');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  // Unified, deduplicated list of active hosted rooms
  const allRoomsMap = new Map<string, HostedRoomSummary>();
  (hostedRooms || []).forEach((r) => {
    if (r && r.code) {
      allRoomsMap.set(r.code.toUpperCase(), r);
    }
  });

  if (activeRoom && activeRoom.code) {
    const cleanCode = activeRoom.code.toUpperCase();
    const existing = allRoomsMap.get(cleanCode);
    const totalBytes = (activeRoom.files || []).reduce((sum, f) => sum + (f.size || 0), 0);
    allRoomsMap.set(cleanCode, {
      code: cleanCode,
      roomName: activeRoom.roomName || existing?.roomName || `Room #${cleanCode}`,
      createdAt: activeRoom.createdAt || existing?.createdAt || Date.now(),
      updatedAt: activeRoom.updatedAt || existing?.updatedAt || Date.now(),
      fileCount: (activeRoom.files || []).length,
      totalBytes,
      isPaused: Boolean(activeRoom.isPaused),
      allowMemberUploads: Boolean(activeRoom.allowMemberUploads),
      memberCount: activeRoom.members?.length || existing?.memberCount || 1,
      hostName: activeRoom.hostName || existing?.hostName || 'Host',
    });
  }

  const uniqueActiveRooms = Array.from(allRoomsMap.values());
  const activeRoomsCount = uniqueActiveRooms.length;

  // Collect files across all active hosted rooms
  const allCurrentFiles: { file: FileItem; roomCode: string; roomName?: string }[] = [];
  const seenFileIds = new Set<string>();

  if (activeRoom && activeRoom.files) {
    activeRoom.files.forEach((f) => {
      if (f && f.id) {
        seenFileIds.add(f.id);
        allCurrentFiles.push({ file: f, roomCode: activeRoom.code, roomName: activeRoom.roomName });
      }
    });
  }

  // Also read from other cached hosted rooms
  uniqueActiveRooms.forEach((hr) => {
    if (activeRoom && activeRoom.code === hr.code) return;
    try {
      const raw = localStorage.getItem('airshare_cached_room_' + hr.code);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached && Array.isArray(cached.files)) {
          cached.files.forEach((f: FileItem) => {
            if (f && f.id && !seenFileIds.has(f.id)) {
              seenFileIds.add(f.id);
              allCurrentFiles.push({ file: f, roomCode: hr.code, roomName: hr.roomName });
            }
          });
        }
      }
    } catch {}
  });

  const filteredFiles = allCurrentFiles.filter(
    (item) =>
      item.file.name.toLowerCase().includes(fileSearchQuery.toLowerCase()) ||
      item.roomCode.toLowerCase().includes(fileSearchQuery.toLowerCase())
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          data-google-anno-skip="true"
          className="google-anno-skip fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 15 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden text-white flex flex-col relative my-auto max-h-[92vh]"
          >
            {/* ========================================================================= */}
            {/* HERO PROFILE HEADER */}
            {/* ========================================================================= */}
            <div className="relative bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950/70 border-b border-slate-700/80 p-5 sm:p-7">
              {/* Background ambient accents */}
              <div className="absolute top-0 right-0 w-96 h-48 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-1/3 w-64 h-32 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

              {/* Top Row: Brand / Status & Close */}
              <div className="flex items-center justify-between gap-4 mb-4 relative z-10">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-[11px] font-semibold text-slate-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>ShareInAir Cloud Account</span>
                  </div>
                  <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-400">
                    <span>E2E Encrypted</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={onClose}
                    className="p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title="Close Dashboard"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Main Profile Info Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative z-10">
                <div className="flex items-center gap-4">
                  {/* Avatar with Glow Ring */}
                  <div className="relative shrink-0">
                    {photoURL ? (
                      <img
                        src={photoURL}
                        alt={displayName}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-sky-400/60 shadow-xl"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-600 to-slate-900 flex items-center justify-center text-2xl font-black text-white border-2 border-sky-400/50 shadow-xl">
                        {getInitials(displayName)}
                      </div>
                    )}
                    {plan !== 'free' && (
                      <div
                        className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-lg border-2 border-slate-900"
                        title={`${plan.toUpperCase()} Plan Active`}
                      >
                        <Crown className="w-4 h-4 fill-current" />
                      </div>
                    )}
                  </div>

                  {/* Profile Details */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight truncate">
                        {displayName}
                      </h2>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${planBadgeBg} uppercase tracking-wider`}>
                        {plan}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                      <span className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">{email}</span>
                      </span>

                      {company && (
                        <>
                          <span className="text-slate-600">&bull;</span>
                          <span className="flex items-center gap-1 truncate text-slate-300">
                            <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span className="truncate">{company}</span>
                          </span>
                        </>
                      )}
                    </div>

                    {bio && (
                      <p className="text-xs text-slate-400 mt-1.5 line-clamp-1 italic">
                        "{bio}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Quick Actions Right Side */}
                <div className="flex items-center gap-2 sm:self-center shrink-0 flex-wrap">
                  <button
                    onClick={() => {
                      onClose();
                      onCreateNewRoom();
                    }}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-sky-500/20 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Room</span>
                  </button>

                  {plan === 'free' ? (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenPricing();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                    >
                      <Crown className="w-4 h-4" />
                      <span>Upgrade 2TB</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenPricing();
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Manage Plan
                    </button>
                  )}

                  <button
                    onClick={handleStartEdit}
                    className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                    title="Edit Profile"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* STORAGE & STATS METRICS BAR */}
            {/* ========================================================================= */}
            <div className="px-5 sm:px-7 py-3.5 bg-slate-950/70 border-b border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              {/* Storage meter */}
              <div className="flex-1 min-w-[260px]">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-sky-400" />
                    <span className="font-bold text-slate-200">Cloud Storage Vault</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400">
                    <span className="text-white">{formatFileSize(storageUsed)}</span> / {formatFileSize(storageLimit)} ({storagePercent}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-purple-500 transition-all duration-500"
                    style={{ width: `${Math.max(2, storagePercent)}%` }}
                  />
                </div>
              </div>

              {/* Quick stat badges */}
              <div className="flex items-center gap-3 shrink-0 text-xs">
                <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2">
                  <Folder className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-slate-400 font-medium">Rooms:</span>
                  <span className="font-bold text-white">{activeRoomsCount}</span>
                </div>

                <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="text-slate-400 font-medium">Active Files:</span>
                  <span className="font-bold text-white">{allCurrentFiles.length}</span>
                </div>

                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-slate-400 font-medium">Speed:</span>
                  <span className="font-bold text-emerald-400">P2P Turbo</span>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* NAVIGATION TABS */}
            {/* ========================================================================= */}
            <div className="flex items-center gap-1 sm:gap-2 px-5 sm:px-7 border-b border-slate-800 bg-slate-900/95 overflow-x-auto select-none">
              <button
                onClick={() => setActiveTab('overview')}
                className={`py-3.5 px-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === 'overview'
                    ? 'border-sky-400 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Overview</span>
              </button>

              <button
                onClick={() => setActiveTab('rooms')}
                className={`py-3.5 px-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === 'rooms'
                    ? 'border-sky-400 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Folder className="w-4 h-4" />
                <span>My Active Rooms</span>
                <span className="text-[10px] font-extrabold px-1.5 py-0.2 bg-slate-800 text-slate-300 rounded-full">
                  {activeRoomsCount}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('files')}
                className={`py-3.5 px-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === 'files'
                    ? 'border-sky-400 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Files Vault</span>
                <span className="text-[10px] font-extrabold px-1.5 py-0.2 bg-slate-800 text-slate-300 rounded-full">
                  {allCurrentFiles.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('plans')}
                className={`py-3.5 px-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === 'plans'
                    ? 'border-sky-400 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Crown className="w-4 h-4" />
                <span>Plans & Storage</span>
              </button>

              <button
                onClick={() => setActiveTab('settings')}
                className={`py-3.5 px-3.5 text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                  activeTab === 'settings'
                    ? 'border-sky-400 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Settings</span>
              </button>
            </div>

            {/* ========================================================================= */}
            {/* TAB BODY CONTENT */}
            {/* ========================================================================= */}
            <div className="p-5 sm:p-7 overflow-y-auto flex-1 min-h-[300px] max-h-[55vh] custom-scrollbar bg-slate-900/50">
              {/* ------------------------------------------------------------------- */}
              {/* TAB 1: OVERVIEW */}
              {/* ------------------------------------------------------------------- */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* 4 Feature Tiles */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Active Rooms
                        </span>
                        <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400">
                          <Folder className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-3">
                        <span className="text-2xl sm:text-3xl font-black text-white">
                          {activeRoomsCount}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">Live sessions hosted</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Vault Files
                        </span>
                        <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                          <FileText className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-3">
                        <span className="text-2xl sm:text-3xl font-black text-sky-400">
                          {allCurrentFiles.length}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">Files available to share</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Storage Limit
                        </span>
                        <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                          <HardDrive className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-3">
                        <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                          {formatFileSize(storageLimit)}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">{planLabel}</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Account Security
                        </span>
                        <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                          <Shield className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="mt-3">
                        <span className="text-sm font-bold text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Protected</span>
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">Auth & Firestore synced</p>
                      </div>
                    </div>
                  </div>

                  {/* Active Room Spotlight if active */}
                  {activeRoom ? (
                    <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-800 to-slate-800 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                          <Folder className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                              Currently Active Room:
                            </span>
                            <span className="font-mono font-black text-white text-base">
                              #{activeRoom.code}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 font-medium mt-0.5">
                            {activeRoom.roomName || `Room #${activeRoom.code}`} &bull; {activeRoom.files?.length || 0} Files shared
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => handleCopyCode(activeRoom.code)}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
                        >
                          {copiedCode === activeRoom.code ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedCode === activeRoom.code ? 'Copied' : 'Copy Code'}</span>
                        </button>
                        <button
                          onClick={() => {
                            onClose();
                            onResumeRoom(activeRoom.code);
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
                        >
                          <span>Enter Room</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-950/40 via-slate-800 to-slate-800 border border-sky-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <Zap className="w-4 h-4 text-sky-400" />
                          <span>Start an Instant File Transfer Session</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Create a 6-digit room or join another room to transfer files at lightning speed.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          onClose();
                          onCreateNewRoom();
                        }}
                        className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Transfer Room</span>
                      </button>
                    </div>
                  )}

                  {/* Account Overview Cards Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* User Identity Details */}
                    <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-sky-400" />
                        <span>Profile Credentials</span>
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between py-1 border-b border-slate-800">
                          <span className="text-slate-400">Full Name</span>
                          <span className="font-bold text-white">{displayName}</span>
                        </div>
                        <div className="flex items-center justify-between py-1 border-b border-slate-800">
                          <span className="text-slate-400">Email Address</span>
                          <span className="text-slate-300">{email}</span>
                        </div>
                        <div className="flex items-center justify-between py-1">
                          <span className="text-slate-400">Subscription Tier</span>
                          <span className="font-bold text-sky-400 uppercase">{plan}</span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Transfer Settings */}
                    <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>Transfer Capabilities</span>
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between py-1 border-b border-slate-800">
                          <span className="text-slate-400">P2P File Transfer</span>
                          <span className="font-bold text-emerald-400">Direct WebRTC</span>
                        </div>
                        <div className="flex items-center justify-between py-1 border-b border-slate-800">
                          <span className="text-slate-400">Session Max Duration</span>
                          <span className="font-bold text-white">7 Days Multi-Device</span>
                        </div>
                        <div className="flex items-center justify-between py-1">
                          <span className="text-slate-400">Cloud Storage Backup</span>
                          <span className="font-bold text-white">Google Cloud Storage</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------- */}
              {/* TAB 2: MY ACTIVE ROOMS */}
              {/* ------------------------------------------------------------------- */}
              {activeTab === 'rooms' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white">Hosted Transfer Rooms</h3>
                      <p className="text-xs text-slate-400">Manage all rooms created in this browser and account session.</p>
                    </div>
                    <button
                      onClick={() => {
                        onClose();
                        onCreateNewRoom();
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Room</span>
                    </button>
                  </div>

                  {uniqueActiveRooms.length === 0 ? (
                    <div className="text-center py-12 bg-slate-800/30 rounded-2xl border border-slate-800">
                      <Folder className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                      <h4 className="text-base font-bold text-slate-300">No active rooms right now</h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                        You can create a temporary or persistent file-sharing room anytime with 1 click.
                      </p>
                      <button
                        onClick={() => {
                          onClose();
                          onCreateNewRoom();
                        }}
                        className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2 cursor-pointer shadow-md"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Your First Room</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {uniqueActiveRooms.map((r) => {
                        const isCurrentLive = Boolean(
                          activeRoom && activeRoom.code && r.code.toUpperCase() === activeRoom.code.toUpperCase()
                        );
                        return (
                          <div
                            key={r.code}
                            className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                              isCurrentLive
                                ? 'bg-slate-800/90 border border-emerald-500/40 shadow-md'
                                : 'bg-slate-800/40 border border-slate-700/60 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-3.5">
                              <div
                                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                                  isCurrentLive
                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                    : 'bg-sky-500/10 border-sky-400/30 text-sky-300'
                                }`}
                              >
                                <Folder className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-white text-sm">
                                    {r.roomName || `Room #${r.code}`}
                                  </span>
                                  {isCurrentLive ? (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                      Live Room
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/30">
                                      {r.fileCount} {r.fileCount === 1 ? 'file' : 'files'}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                                  <span className="font-mono font-bold text-sky-400">Code: #{r.code}</span>
                                  <span>&bull;</span>
                                  <span>{r.fileCount} Files</span>
                                  <span>&bull;</span>
                                  <span>{formatFileSize(r.totalBytes)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-center">
                              <button
                                onClick={() => handleCopyCode(r.code)}
                                className="p-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-600 transition-colors cursor-pointer"
                                title="Copy Room Code"
                              >
                                {copiedCode === r.code ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => {
                                  onClose();
                                  onResumeRoom(r.code);
                                }}
                                className={`px-3.5 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm ${
                                  isCurrentLive ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-slate-700 hover:bg-slate-600'
                                }`}
                              >
                                <span>{isCurrentLive ? 'Enter' : 'Resume'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onEndRoom(r.code)}
                                className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors cursor-pointer"
                                title="End Session"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ------------------------------------------------------------------- */}
              {/* TAB 3: FILES VAULT */}
              {/* ------------------------------------------------------------------- */}
              {activeTab === 'files' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">Files in Session</h3>
                      <p className="text-xs text-slate-400">Browse and download active files across your rooms.</p>
                    </div>

                    {/* Search Input */}
                    <div className="relative min-w-[200px]">
                      <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search files..."
                        value={fileSearchQuery}
                        onChange={(e) => setFileSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {filteredFiles.length === 0 ? (
                    <div className="text-center py-12 bg-slate-800/30 rounded-2xl border border-slate-800">
                      <FileText className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                      <h4 className="text-base font-bold text-slate-300">No active files found</h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                        Upload files in your active room and they will instantly populate here with one-click download links.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredFiles.map(({ file, roomCode, roomName }) => (
                        <div
                          key={file.id}
                          className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 hover:border-slate-600 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-white truncate">
                                {file.name}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                <span>{formatFileSize(file.size)}</span>
                                <span>&bull;</span>
                                <span className="font-mono text-sky-400">Room #{roomCode}</span>
                                {roomName && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="truncate text-slate-400">{roomName}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {file.downloadUrl && (
                            <a
                              href={file.downloadUrl}
                              download={file.name}
                              className="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ------------------------------------------------------------------- */}
              {/* TAB 4: PLANS & STORAGE UPGRADES */}
              {/* ------------------------------------------------------------------- */}
              {activeTab === 'plans' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-white">Subscription & Cloud Capacity</h3>
                    <p className="text-xs text-slate-400">Choose the tier that fits your file transfer and team storage requirements.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {/* Free Tier */}
                    <div className={`p-4 rounded-2xl border flex flex-col justify-between ${plan === 'free' ? 'bg-sky-950/40 border-sky-500' : 'bg-slate-800/50 border-slate-700'}`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-400 uppercase">Starter</span>
                          {plan === 'free' && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500 text-slate-950">Active</span>}
                        </div>
                        <h4 className="text-lg font-black text-white">5 GB Free</h4>
                        <p className="text-xs text-slate-400 mt-1">High-speed P2P file transfers up to 5GB per room.</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-800">
                        <span className="text-sm font-black text-white">$0</span>
                        <span className="text-xs text-slate-400"> / forever</span>
                      </div>
                    </div>

                    {/* Pro 2TB */}
                    <div className={`p-4 rounded-2xl border flex flex-col justify-between ${plan === 'pro' ? 'bg-sky-950/40 border-sky-500' : 'bg-slate-800/50 border-slate-700'}`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-sky-400 uppercase">Pro</span>
                          {plan === 'pro' && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500 text-slate-950">Active</span>}
                        </div>
                        <h4 className="text-lg font-black text-white">2 TB Cloud Storage</h4>
                        <p className="text-xs text-slate-400 mt-1">14-day retention, password-protected rooms, up to 50 collaborators.</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-800">
                        <span className="text-sm font-black text-sky-400">$9.99</span>
                        <span className="text-xs text-slate-400"> / month</span>
                      </div>
                    </div>

                    {/* Business 10TB */}
                    <div className={`p-4 rounded-2xl border flex flex-col justify-between ${plan === 'business' ? 'bg-emerald-950/40 border-emerald-500' : 'bg-slate-800/50 border-slate-700'}`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-emerald-400 uppercase">Business</span>
                          {plan === 'business' && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950">Active</span>}
                        </div>
                        <h4 className="text-lg font-black text-white">10 TB Shared Storage</h4>
                        <p className="text-xs text-slate-400 mt-1">30-day retention, team folders, up to 250 room participants.</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-800">
                        <span className="text-sm font-black text-emerald-400">$29.99</span>
                        <span className="text-xs text-slate-400"> / month</span>
                      </div>
                    </div>

                    {/* Enterprise 200TB */}
                    <div className={`p-4 rounded-2xl border flex flex-col justify-between ${plan === 'enterprise' ? 'bg-amber-950/40 border-amber-500' : 'bg-slate-800/50 border-slate-700'}`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-amber-400 uppercase">Enterprise</span>
                          {plan === 'enterprise' && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">Active</span>}
                        </div>
                        <h4 className="text-lg font-black text-white">200 TB Cloud Storage</h4>
                        <p className="text-xs text-slate-400 mt-1">90-day retention, custom administration, dedicated onboarding.</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-800">
                        <span className="text-sm font-black text-amber-400">$199.99</span>
                        <span className="text-xs text-slate-400"> / month</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-950/40 to-slate-800 border border-sky-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-white">Upgrade or Change Plan</h4>
                      <p className="text-xs text-slate-400">Activate instantly with zero downtime and unlimited high-speed file transfers.</p>
                    </div>
                    <button
                      onClick={() => {
                        onClose();
                        onOpenPricing();
                      }}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer shrink-0"
                    >
                      <Crown className="w-4 h-4" />
                      <span>Explore Upgrade Plans</span>
                    </button>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------------- */}
              {/* TAB 5: ACCOUNT & PROFILE SETTINGS */}
              {/* ------------------------------------------------------------------- */}
              {activeTab === 'settings' && (
                <div className="space-y-5">
                  {/* Edit Profile Form */}
                  <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <User className="w-4 h-4 text-sky-400" />
                        <span>Profile Information</span>
                      </h4>
                      {!isEditingProfile && (
                        <button
                          onClick={handleStartEdit}
                          className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Details</span>
                        </button>
                      )}
                    </div>

                    {isEditingProfile ? (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                            Display Name
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
                            placeholder="Your full name"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                            Studio / Company / Brand Name (Optional)
                          </label>
                          <input
                            type="text"
                            value={editCompany}
                            onChange={(e) => setEditCompany(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
                            placeholder="e.g. MusicLand StudioS"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                            Bio / Tagline (Optional)
                          </label>
                          <input
                            type="text"
                            value={editBio}
                            onChange={(e) => setEditBio(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
                            placeholder="Creative Production Studio"
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                          <button
                            onClick={handleSaveProfile}
                            disabled={isSavingProfile}
                            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSavingProfile ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                          <button
                            onClick={() => setIsEditingProfile(false)}
                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block mb-1">Account UID</span>
                          <span className="font-mono text-slate-200 bg-slate-900 px-3 py-1.5 rounded-xl block truncate border border-slate-800">
                            {currentUser.uid}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-1">Registered Email</span>
                          <span className="text-slate-200 bg-slate-900 px-3 py-1.5 rounded-xl block truncate border border-slate-800">
                            {email}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Password & Security */}
                  <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-400" />
                        <span>Password & Security</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Send a secure reset link to your registered email address to change your password.
                      </p>
                    </div>
                    <button
                      onClick={handlePasswordReset}
                      disabled={isSendingReset}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{isSendingReset ? 'Sending...' : 'Send Reset Link'}</span>
                    </button>
                  </div>

                  {/* Sign Out Action with Warning Confirmation */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowLogoutConfirm(true)}
                      disabled={isLoggingOut}
                      className="w-full py-3 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 hover:text-rose-200 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{isLoggingOut ? 'Signing out...' : 'Sign Out of Account'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ========================================================================= */}
            {/* FOOTER BAR */}
            {/* ========================================================================= */}
            <div className="px-5 sm:px-7 py-3 bg-slate-950 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
              <span>ShareInAir &bull; CloudDrive Online</span>
              <span className="font-mono">Security: AES-256 + P2P Turbo</span>
            </div>

            {/* Logout Warning Confirmation Modal */}
            <ConfirmModal
              isOpen={showLogoutConfirm}
              title="Sign Out of Account?"
              description="Are you sure you want to sign out? Your active rooms and cloud files will continue running until their scheduled expiry, but you will need to sign in again to access and manage your dashboard."
              confirmText={isLoggingOut ? 'Signing out...' : 'Yes, Sign Out'}
              cancelText="Stay Logged In"
              variant="warning"
              icon="leave"
              onConfirm={async () => {
                setShowLogoutConfirm(false);
                await handleSignOut();
              }}
              onCancel={() => setShowLogoutConfirm(false)}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
