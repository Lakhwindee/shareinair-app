import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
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
  Plus,
  QrCode,
  SlidersHorizontal,
  Home,
  LayoutDashboard,
  CreditCard,
  ShieldCheck,
  FolderPlus,
  Send,
  CloudUpload,
  PieChart,
  Activity,
  ChevronRight,
  Menu,
  X,
  FileCode,
  FileArchive,
  Image as ImageIcon,
  Video,
  Music,
} from 'lucide-react';
import { UserProfile, Room, HostedRoomSummary, FileItem } from '../types';
import { logoutUser, getPlanStorageLimitBytes, updateUserProfileDoc, resetUserPassword } from '../services/firebase';
import { formatFileSize, getFileCategory } from '../utils/fileUtils';
import { ShareInAirLogo } from './ShareInAirLogo';
import { CashfreePaymentModal } from './CashfreePaymentModal';
import { ConfirmModal } from './ConfirmModal';

interface UserDashboardPageProps {
  currentUser: any;
  userProfile: UserProfile | null;
  hostedRooms: HostedRoomSummary[];
  activeRoom: Room | null;
  onBackToTransfer: () => void;
  onResumeRoom: (code: string) => void;
  onEndRoom: (code: string) => void;
  onOpenPricing: () => void;
  onCreateNewRoom: () => void;
  onShowToast: (title: string, message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const UserDashboardPage: React.FC<UserDashboardPageProps> = ({
  currentUser,
  userProfile,
  hostedRooms,
  activeRoom,
  onBackToTransfer,
  onResumeRoom,
  onEndRoom,
  onOpenPricing,
  onCreateNewRoom,
  onShowToast,
}) => {
  const [activeNav, setActiveNav] = useState<'overview' | 'rooms' | 'files' | 'plans' | 'settings'>('overview');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [fileSearchQuery, setFileSearchQuery] = useState('');
  const [fileCategoryFilter, setFileCategoryFilter] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Cashfree Payment Modal State
  const [showCashfreeModal, setShowCashfreeModal] = useState(false);
  const [cashfreePlanId, setCashfreePlanId] = useState<string>('pro');

  // Direct Plan Upgrade Handler
  const handleUpgradeDirect = async (newPlanId: 'pro' | 'business' | 'enterprise') => {
    try {
      if (currentUser?.uid) {
        await updateUserProfileDoc(currentUser.uid, { plan: newPlanId });
      }
      try {
        localStorage.setItem('airshare_is_pro', 'true');
        localStorage.setItem('airshare_plan', newPlanId);
      } catch {}
      onShowToast('Upgrade Complete 🎉', `Your account is upgraded to ${newPlanId.toUpperCase()}!`, 'success');
    } catch (err: any) {
      console.error('Upgrade error:', err);
      onShowToast('Upgrade Error', err?.message || 'Failed to update plan', 'error');
    }
  };

  // Profile Edit State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editBio, setEditBio] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full p-8 sm:p-10 rounded-3xl bg-white border border-slate-200/80 text-center shadow-xl">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto mb-4 border border-sky-100">
            <User className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">Sign In Required</h2>
          <p className="text-sm text-slate-500 mt-2 mb-6">
            Please sign in to access your personal dashboard, file vault, and active rooms.
          </p>
          <button
            onClick={onBackToTransfer}
            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-all cursor-pointer shadow-md"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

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
      ? 'Enterprise Ultra (200TB)'
      : plan === 'agency'
      ? 'Agency Studio (50TB)'
      : plan === 'business'
      ? 'Business Pro (10TB)'
      : plan === 'pro'
      ? 'Pro Creator (2TB)'
      : 'Free Starter (5GB)';

  const planBadgeBg =
    plan === 'enterprise'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : plan === 'agency'
      ? 'bg-purple-50 text-purple-800 border-purple-200'
      : plan === 'business'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : plan === 'pro'
      ? 'bg-sky-50 text-sky-800 border-sky-200'
      : 'bg-slate-100 text-slate-700 border-slate-200';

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
      onShowToast('Profile Saved', 'Your account profile has been updated.', 'success');
    } catch (err: any) {
      onShowToast('Error', err.message || 'Could not save profile', 'error');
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
      onShowToast('Error', err.message || 'Could not send reset email', 'error');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    try {
      setIsLoggingOut(true);
      await logoutUser();
      onShowToast('Signed Out', 'You have been logged out.', 'info');
      onBackToTransfer();
    } catch (e: any) {
      onShowToast('Error', e.message || 'Failed to sign out', 'error');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    onShowToast('Copied', `Room Code #${code} copied to clipboard!`, 'success');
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

  // Collect all files from active/hosted rooms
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

  const filteredFiles = allCurrentFiles.filter((item) => {
    const matchesSearch =
      item.file.name.toLowerCase().includes(fileSearchQuery.toLowerCase()) ||
      item.roomCode.toLowerCase().includes(fileSearchQuery.toLowerCase());
    const matchesCategory =
      fileCategoryFilter === 'all' || item.file.category === fileCategoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen w-full bg-[#f8fafc] text-slate-900 flex flex-col selection:bg-sky-100 selection:text-sky-900 font-sans">
      {/* ========================================================================= */}
      {/* TOP APPLICATION BAR (Frosted Blurry Glass Clean Theme) */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 w-full bg-white/80 backdrop-blur-2xl border-b border-slate-200/90 px-4 sm:px-8 py-3.5 shadow-xs transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Left: Brand + Breadcrumb */}
          <div className="flex items-center gap-4">
            <div
              onClick={onBackToTransfer}
              className="flex items-center gap-2 cursor-pointer group select-none shrink-0"
              title="Return to Transfer Home"
            >
              <ShareInAirLogo size="sm" theme="light" allowUpload={false} />
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold">
              <span className="text-slate-300">/</span>
              <span className="text-slate-900 tracking-tight">Cloud Account Dashboard</span>
            </div>
          </div>

          {/* Right: Quick Actions + Return button */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                onBackToTransfer();
                onCreateNewRoom();
              }}
              className="hidden sm:flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Room</span>
            </button>

            <button
              onClick={onBackToTransfer}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 hover:text-slate-950 border border-slate-200 font-bold text-xs transition-colors cursor-pointer"
              title="Return to File Transfer"
            >
              <ArrowLeft className="w-4 h-4 text-slate-700" />
              <span>Back to Transfer</span>
            </button>

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 shadow-lg flex flex-col gap-2">
            <button
              onClick={() => { setActiveNav('overview'); setMobileMenuOpen(false); }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold ${activeNav === 'overview' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
            >
              <span>Overview & Stats</span>
            </button>
            <button
              onClick={() => { setActiveNav('rooms'); setMobileMenuOpen(false); }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold ${activeNav === 'rooms' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
            >
              <span>My Active Rooms ({activeRoomsCount})</span>
            </button>
            <button
              onClick={() => { setActiveNav('files'); setMobileMenuOpen(false); }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold ${activeNav === 'files' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
            >
              <span>Cloud Files Vault ({allCurrentFiles.length})</span>
            </button>
            <button
              onClick={() => { setActiveNav('plans'); setMobileMenuOpen(false); }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold ${activeNav === 'plans' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
            >
              <span>Pricing & Plans</span>
            </button>
            <button
              onClick={() => { setActiveNav('settings'); setMobileMenuOpen(false); }}
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold ${activeNav === 'settings' ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'}`}
            >
              <span>Account Settings</span>
            </button>
            <button
              onClick={() => { onCreateNewRoom(); setMobileMenuOpen(false); }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Room</span>
            </button>
            <div className="h-px bg-slate-100 my-1" />
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowLogoutConfirm(true);
              }}
              className="flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <span>Sign Out</span>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* ========================================================================= */}
      {/* MAIN LAYOUT: SIDEBAR + CONTENT VIEW */}
      {/* ========================================================================= */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 gap-6 min-h-0">
        {/* SIDEBAR NAVIGATION (Desktop - Clean White Card) */}
        <aside className="hidden md:flex flex-col w-64 shrink-0 gap-5">
          {/* User ID Card */}
          <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm relative overflow-hidden">
            <div className="flex items-center gap-3.5">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName}
                  className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-xs"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 flex items-center justify-center text-lg font-black text-white shadow-xs">
                  {getInitials(displayName)}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 truncate">{displayName}</h3>
                <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${planBadgeBg} uppercase tracking-wider mt-0.5`}>
                  {plan}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                <span className="font-medium">Cloud Storage</span>
                <span className="font-bold text-slate-900">{formatFileSize(storageUsed)} / {formatFileSize(storageLimit)}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all duration-500"
                  style={{ width: `${Math.max(2, storagePercent)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Navigation Links (Segmented Menu Style) */}
          <nav className="flex flex-col gap-1 p-2 rounded-3xl bg-white border border-slate-200/90 shadow-sm">
            <button
              onClick={() => setActiveNav('overview')}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                activeNav === 'overview'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <LayoutDashboard className="w-4 h-4" />
                <span>Overview & Stats</span>
              </div>
            </button>

            <button
              onClick={() => setActiveNav('rooms')}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                activeNav === 'rooms'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Folder className="w-4 h-4" />
                <span>My Active Rooms</span>
              </div>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${activeNav === 'rooms' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {activeRoomsCount}
              </span>
            </button>

            <button
              onClick={() => setActiveNav('files')}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                activeNav === 'files'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4" />
                <span>Cloud Files Vault</span>
              </div>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${activeNav === 'files' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {allCurrentFiles.length}
              </span>
            </button>

            <button
              onClick={() => setActiveNav('plans')}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                activeNav === 'plans'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Crown className="w-4 h-4" />
                <span>Plans & Capacity</span>
              </div>
              {plan !== 'free' && (
                <span className="w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>

            <button
              onClick={() => setActiveNav('settings')}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                activeNav === 'settings'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="w-4 h-4" />
                <span>Profile Settings</span>
              </div>
            </button>
          </nav>

          {/* Sign Out Button Bottom */}
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            disabled={isLoggingOut}
            className="mt-auto flex items-center justify-center gap-2 p-3 rounded-2xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200/90 hover:border-rose-200 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <LogOut className="w-4 h-4" />
            <span>{isLoggingOut ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        </aside>

        {/* ===================================================================== */}
        {/* MAIN DASHBOARD CONTENT AREA */}
        {/* ===================================================================== */}
        <main className="flex-1 min-w-0 flex flex-col gap-6">
          {/* MOBILE NAV BAR */}
          <div className="md:hidden flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveNav('overview')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${activeNav === 'overview' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200'}`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveNav('rooms')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${activeNav === 'rooms' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200'}`}
            >
              Rooms ({activeRoomsCount})
            </button>
            <button
              onClick={() => setActiveNav('files')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${activeNav === 'files' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200'}`}
            >
              Files ({allCurrentFiles.length})
            </button>
            <button
              onClick={() => setActiveNav('plans')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${activeNav === 'plans' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200'}`}
            >
              Plans
            </button>
            <button
              onClick={() => setActiveNav('settings')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${activeNav === 'settings' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200'}`}
            >
              Settings
            </button>
          </div>

          {/* ----------------------------------------------------------------- */}
          {/* TAB VIEWS WITH SMOOTH FADE & SLIDE ANIMATIONS */}
          {/* ----------------------------------------------------------------- */}
          <AnimatePresence mode="wait">
            {activeNav === 'overview' && (
              <motion.div
                key="tab-overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                {/* Top Hero Banner - Crisp Light Gradient */}
                <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/90 shadow-sm relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Live Cloud Account</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    Welcome, {displayName}!
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                    Manage your temporary transfer rooms, cloud storage limits, uploaded media, and team collaboration settings.
                  </p>
                </div>

                <div className="flex items-center gap-3 relative z-10 shrink-0">
                  <button
                    onClick={() => {
                      onBackToTransfer();
                      onCreateNewRoom();
                    }}
                    className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Room</span>
                  </button>

                  {plan === 'free' && (
                    <button
                      onClick={onOpenPricing}
                      className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <Crown className="w-4 h-4 text-amber-600" />
                      <span>Upgrade 2TB</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Clean Stat Metric Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Rooms</span>
                    <div className="p-2.5 rounded-2xl bg-sky-50 text-sky-700">
                      <Folder className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-3xl font-black text-slate-900">
                      {activeRoomsCount}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">Live transfer sessions</p>
                  </div>
                </div>

                <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Files in Vault</span>
                    <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-700">
                      <FileText className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-3xl font-black text-slate-900">{allCurrentFiles.length}</div>
                    <p className="text-xs text-slate-500 mt-0.5">Active files in session</p>
                  </div>
                </div>

                <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Storage Tier</span>
                    <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700">
                      <HardDrive className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-2xl font-black text-emerald-700">{formatFileSize(storageLimit)}</div>
                    <p className="text-xs text-slate-500 mt-0.5">{planLabel}</p>
                  </div>
                </div>

                <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Speed Protocol</span>
                    <div className="p-2.5 rounded-2xl bg-purple-50 text-purple-700">
                      <Zap className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-lg font-black text-purple-900">P2P Turbo</div>
                    <p className="text-xs text-slate-500 mt-0.5">Direct WebRTC Streaming</p>
                  </div>
                </div>
              </div>

              {/* Active Room Spotlight */}
              {activeRoom && (
                <div className="p-6 rounded-3xl bg-white border-2 border-emerald-500/50 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
                      <Folder className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                          Current Active Room
                        </span>
                        <span className="font-mono font-black text-slate-900 text-lg">
                          #{activeRoom.code}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {activeRoom.roomName || `Room #${activeRoom.code}`}
                      </p>
                      <p className="text-xs text-slate-500">
                        {activeRoom.files?.length || 0} Files in room &bull; {activeRoom.members?.length || 1} Connected devices
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleCopyCode(activeRoom.code)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {copiedCode === activeRoom.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedCode === activeRoom.code ? 'Copied' : 'Copy Code'}</span>
                    </button>
                    <button
                      onClick={() => {
                        onBackToTransfer();
                        onResumeRoom(activeRoom.code);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-sm cursor-pointer transition-all"
                    >
                      <span>Enter Room</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Storage Detailed Health Bar */}
              <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-3">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-sky-600" />
                    <span className="font-bold text-slate-900">Storage Utilization</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-600">
                    <span className="text-slate-900 font-black">{formatFileSize(storageUsed)}</span> used of {formatFileSize(storageLimit)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-600"
                    style={{ width: `${Math.max(2, storagePercent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>Fast encrypted P2P bandwidth</span>
                  <span>Auto-expiring temporary cloud buffers</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* VIEW 2: MY ACTIVE ROOMS */}
          {/* ----------------------------------------------------------------- */}
          {activeNav === 'rooms' && (
            <motion.div
              key="tab-rooms"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-black text-slate-900">Hosted Transfer Rooms</h2>
                  <p className="text-xs text-slate-500">All rooms currently active in this account and browser.</p>
                </div>
                <button
                  onClick={() => {
                    onBackToTransfer();
                    onCreateNewRoom();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start New Room</span>
                </button>
              </div>

              {uniqueActiveRooms.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
                  <Folder className="w-14 h-14 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-slate-800">No active transfer rooms</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-6">
                    Create a room to share photos, videos, archives, and files with zero compression.
                  </p>
                  <button
                    onClick={() => {
                      onBackToTransfer();
                      onCreateNewRoom();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Transfer Room</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {uniqueActiveRooms.map((r) => {
                    const isCurrentLive = activeRoom && r.code === activeRoom.code;
                    return (
                      <div
                        key={r.code}
                        className={`p-5 rounded-3xl bg-white shadow-sm flex flex-col justify-between gap-4 transition-all ${
                          isCurrentLive ? 'border-2 border-emerald-500/50' : 'border border-slate-200/90 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                              isCurrentLive ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-sky-50 text-sky-700 border-sky-100'
                            }`}>
                              <Folder className="w-6 h-6" />
                            </div>
                            <div>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isCurrentLive ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                              }`}>
                                {isCurrentLive ? 'Live Now' : 'Active Room'}
                              </span>
                              <h4 className="text-base font-extrabold text-slate-900 mt-1">
                                {r.roomName || `Room #${r.code}`}
                              </h4>
                              <span className="text-xs font-mono text-sky-700 font-bold">
                                Code: #{r.code}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500 py-2 border-y border-slate-100">
                          <span>{r.fileCount} Files</span>
                          <span>{formatFileSize(r.totalBytes)}</span>
                          <span>{isCurrentLive ? 'Current Session' : 'Cloud Active'}</span>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => handleCopyCode(r.code)}
                            className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {copiedCode === r.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            <span>{copiedCode === r.code ? 'Copied' : 'Copy Code'}</span>
                          </button>

                          <button
                            onClick={() => {
                              onBackToTransfer();
                              onResumeRoom(r.code);
                            }}
                            className={`flex-1 py-2 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                              isCurrentLive ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800'
                            }`}
                          >
                            <span>{isCurrentLive ? 'Enter' : 'Resume'}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => onEndRoom(r.code)}
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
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
            </motion.div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* VIEW 3: CLOUD FILES VAULT */}
          {/* ----------------------------------------------------------------- */}
          {activeNav === 'files' && (
            <motion.div
              key="tab-files"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900">Files in Active Sessions</h2>
                  <p className="text-xs text-slate-500">Search, preview, and download files from any room.</p>
                </div>

                {/* Search Bar */}
                <div className="relative min-w-[240px]">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search file name or room #..."
                    value={fileSearchQuery}
                    onChange={(e) => setFileSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-slate-900 shadow-xs"
                  />
                </div>
              </div>

              {/* Category Filter Chips */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {['all', 'image', 'video', 'audio', 'document', 'archive'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFileCategoryFilter(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                      fileCategoryFilter === cat
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {filteredFiles.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
                  <FileText className="w-14 h-14 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-slate-800">No files found</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                    Files uploaded to your rooms will appear here with immediate download capabilities.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredFiles.map(({ file, roomCode, roomName }) => (
                    <div
                      key={file.id}
                      className="p-4 rounded-2xl bg-white border border-slate-200/90 hover:border-slate-300 flex items-center justify-between gap-4 transition-all shadow-xs"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 border border-sky-100">
                          {file.category === 'image' ? <ImageIcon className="w-5 h-5" /> : file.category === 'video' ? <Video className="w-5 h-5" /> : file.category === 'audio' ? <Music className="w-5 h-5" /> : file.category === 'archive' ? <FileArchive className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{file.name}</h4>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                            <span>{formatFileSize(file.size)}</span>
                            <span>&bull;</span>
                            <span className="font-mono text-sky-700 font-bold">Room #{roomCode}</span>
                            {roomName && (
                              <>
                                <span>&bull;</span>
                                <span className="truncate text-slate-600">{roomName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {file.downloadUrl && (
                        <a
                          href={file.downloadUrl}
                          download={file.name}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 transition-colors shrink-0 shadow-xs"
                        >
                          <Download className="w-4 h-4" />
                          <span>Download</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* VIEW 4: PLANS & BILLING */}
          {/* ----------------------------------------------------------------- */}
          {activeNav === 'plans' && (
            <motion.div
              key="tab-plans"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-xl font-black text-slate-900">Subscription & Cloud Tiers</h2>
                <p className="text-xs text-slate-500">Upgrade your transfer capacity and multi-device active sessions.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Free */}
                <div className={`p-6 rounded-3xl border flex flex-col justify-between ${plan === 'free' ? 'bg-white border-2 border-slate-900 shadow-md' : 'bg-white border-slate-200 shadow-xs'}`}>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-500 uppercase">Starter</span>
                      {plan === 'free' && <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-900 text-white">Active Plan</span>}
                    </div>
                    <h3 className="text-xl font-black text-slate-900">5 GB Cloud</h3>
                    <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                      Zero compression, peer-to-peer file transfer up to 5GB per room.
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100">
                    <span className="text-2xl font-black text-slate-900">$0</span>
                    <span className="text-xs text-slate-500"> / forever</span>
                  </div>
                </div>

                {/* 2. Pro */}
                <div className={`p-6 rounded-3xl border flex flex-col justify-between ${plan === 'pro' ? 'bg-white border-2 border-sky-600 shadow-md' : 'bg-white border-slate-200 shadow-xs'}`}>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-sky-700 uppercase">Creator</span>
                      {plan === 'pro' && <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-600 text-white">Active Plan</span>}
                    </div>
                    <h3 className="text-xl font-black text-slate-900">2 TB Ultra</h3>
                    <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                      Custom 30-day room persistence, high volume media sharing.
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-2xl font-black text-sky-700">$9</span>
                      <span className="text-xs text-slate-500"> / mo</span>
                    </div>
                    {plan !== 'pro' && (
                      <button
                        onClick={() => {
                          setCashfreePlanId('pro');
                          setShowCashfreeModal(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        Upgrade
                      </button>
                    )}
                  </div>
                </div>

                {/* 3. Business */}
                <div className={`p-6 rounded-3xl border flex flex-col justify-between ${plan === 'business' ? 'bg-white border-2 border-emerald-600 shadow-md' : 'bg-white border-slate-200 shadow-xs'}`}>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-emerald-700 uppercase">Studio</span>
                      {plan === 'business' && <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">Active Plan</span>}
                    </div>
                    <h3 className="text-xl font-black text-slate-900">10 TB Studio</h3>
                    <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                      Multi-creator folder permissions, password protected rooms.
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-2xl font-black text-emerald-700">$29</span>
                      <span className="text-xs text-slate-500"> / mo</span>
                    </div>
                    {plan !== 'business' && (
                      <button
                        onClick={() => {
                          setCashfreePlanId('business');
                          setShowCashfreeModal(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        Upgrade
                      </button>
                    )}
                  </div>
                </div>

                {/* 4. Enterprise */}
                <div className={`p-6 rounded-3xl border flex flex-col justify-between ${plan === 'enterprise' ? 'bg-white border-2 border-amber-600 shadow-md' : 'bg-white border-slate-200 shadow-xs'}`}>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-amber-700 uppercase">Enterprise</span>
                      {plan === 'enterprise' && <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-600 text-white">Active Plan</span>}
                    </div>
                    <h3 className="text-xl font-black text-slate-900">200 TB Max</h3>
                    <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                      Dedicated cloud CDN endpoints, unlimited active rooms.
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-2xl font-black text-amber-700">$99</span>
                      <span className="text-xs text-slate-500"> / mo</span>
                    </div>
                    {plan !== 'enterprise' && (
                      <button
                        onClick={() => {
                          setCashfreePlanId('enterprise');
                          setShowCashfreeModal(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        Upgrade
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Upgrade Subscription Plan</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Activate high-capacity storage tiers with zero downtime.
                  </p>
                </div>
                <button
                  onClick={onOpenPricing}
                  className="px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer shrink-0"
                >
                  <Crown className="w-4 h-4" />
                  <span>View Pricing & Upgrade</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* VIEW 5: PROFILE SETTINGS */}
          {/* ----------------------------------------------------------------- */}
          {activeNav === 'settings' && (
            <motion.div
              key="tab-settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-black text-slate-900">Profile & Account Settings</h2>
                  <p className="text-xs text-slate-500">Manage your profile identity, security, and credentials.</p>
                </div>
                {!isEditingProfile && (
                  <button
                    onClick={handleStartEdit}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Details</span>
                  </button>
                )}
              </div>

              {/* Profile Card */}
              <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <User className="w-4 h-4 text-sky-600" />
                  <span>Personal Details</span>
                </h3>

                {isEditingProfile ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                        Full Name / Display Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 outline-none focus:border-slate-900"
                        placeholder="John Doe"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                        Studio / Company / Brand Name
                      </label>
                      <input
                        type="text"
                        value={editCompany}
                        onChange={(e) => setEditCompany(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 outline-none focus:border-slate-900"
                        placeholder="e.g. MusicLand StudioS"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                        Bio / Note
                      </label>
                      <textarea
                        rows={3}
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 outline-none focus:border-slate-900"
                        placeholder="Brief note about your work..."
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingProfile ? 'Saving...' : 'Save Profile'}</span>
                      </button>
                      <button
                        onClick={() => setIsEditingProfile(false)}
                        className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-slate-500 block text-xs mb-1">Account UID</span>
                      <span className="font-mono text-slate-800 truncate block">{currentUser.uid}</span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="text-slate-500 block text-xs mb-1">Email</span>
                      <span className="text-slate-800 truncate block font-medium">{email}</span>
                    </div>

                    {company && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <span className="text-slate-500 block text-xs mb-1">Studio / Brand</span>
                        <span className="text-slate-800 font-bold">{company}</span>
                      </div>
                    )}

                    {bio && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <span className="text-slate-500 block text-xs mb-1">Bio</span>
                        <span className="text-slate-800 italic">{bio}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Security & Password Reset */}
              <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    <span>Password & Credentials</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Send a password reset email link to your registered address ({email}).
                  </p>
                </div>
                <button
                  onClick={handlePasswordReset}
                  disabled={isSendingReset}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{isSendingReset ? 'Sending...' : 'Send Reset Link'}</span>
                </button>
              </div>

              {/* Danger Zone */}
              <div className="p-6 rounded-3xl bg-rose-50/60 border border-rose-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-rose-900">Sign Out of Account</h3>
                  <p className="text-xs text-rose-700/80 mt-1">
                    End your current session on this device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(true)}
                  disabled={isLoggingOut}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isLoggingOut ? 'Signing out...' : 'Sign Out'}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      </div>

      {/* Cashfree Payment Gateway Modal */}
      <CashfreePaymentModal
        isOpen={showCashfreeModal}
        onClose={() => setShowCashfreeModal(false)}
        selectedPlanId={cashfreePlanId}
        currentUser={currentUser}
        userProfile={userProfile}
        onPaymentSuccess={(planId) => {
          setShowCashfreeModal(false);
          handleUpgradeDirect(planId as any);
        }}
        onShowToast={onShowToast}
      />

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
    </div>
  );
};
