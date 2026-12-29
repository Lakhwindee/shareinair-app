/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, type Variants } from 'motion/react';
import { Folder, Loader2, HelpCircle } from 'lucide-react';
import { FileItem, Room, RoomMember, ToastMessage, HostedRoomSummary, CustomBranding } from './types';
import { safeFetchJson, isStaticDeployment } from './utils/apiUtils';
import { apiFetch } from './services/sessionSecurity';
import { generateFileId, getFileCategory, readFileAsDataUrl, processUploadedFiles, formatFileSize } from './utils/fileUtils';
import {
  getHostedRooms,
  saveHostedRoom,
  mergeHostedRooms,
  claimHostedRooms,
  removeHostedRoom,
  clearAllHostedRooms,
  calculateTotalStorageUsed,
  evaluateStorageQuota,
  FREE_PLAN_STORAGE_LIMIT_BYTES,
} from './utils/hostedRooms';
import {
  subscribeToRoom,
  createOrUpdateRoomInFirestore,
  claimRoomsForUser,
  uploadFileUniversally,
  uploadFileToFirebaseStorageAndFirestore,
  deleteFileFromFirebaseRoom,
  deleteAllFilesFromFirebaseRoom,
  endRoomInFirestore,
  toggleRoomPauseInFirestore,
  clearRoomFilesInFirestore,
  deleteRoomFromFirestore,
  getRoomFromFirestore,
  getUserActiveRooms,
  joinMemberInFirestore,
  leaveMemberInFirestore,
  toggleMemberUploadsInFirestore,
  updateMemberUploadPermissionInFirestore,
  deleteMemberFilesFromFirestore,
  renameRoomInFirestore,
  renameRoomOnServer,
  isFirestoreQuotaExhausted,
  cancelUploadFile,
  isUploadCancelled,
  auth,
  db,
  getUserProfile,
  upsertUserProfile,
  updateUserProfileDoc,
  syncCurrentUserToServer,
  getPlanStorageLimitBytes,
} from './services/firebase';
import { P2PTransferManager, P2PStatus } from './services/p2pTransfer';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { TermsStep } from './components/TermsStep';
import { TermsModal } from './components/TermsModal';
import { HowItWorksModal } from './components/HowItWorksModal';
import { ContentPages, ContentTab } from './components/ContentPages';
import { SharingRoomFolderStep } from './components/SharingRoomFolderStep';
import { GenerateCodeStep } from './components/GenerateCodeStep';
import { UploadRoomStep } from './components/UploadRoomStep';
import { ActiveRoomHeader } from './components/ActiveRoomHeader';
import { ShareInAirBackground } from './components/ShareInAirBackground';
import { ConfirmModal } from './components/ConfirmModal';
import { QrCodeModal } from './components/QrCodeModal';
import { ToastContainer } from './components/ToastContainer';
import { AdvertiserDashboardPage } from './components/AdvertiserDashboardPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { ShiningPartitionLine } from './components/ShiningPartitionLine';
import { UserDashboardPage } from './components/UserDashboardPage';
import { AuthModal } from './components/AuthModal';
import { UserAccountDashboardModal } from './components/UserAccountDashboardModal';
import { PricingModal } from './components/MarketingModals';
import { CashfreePaymentModal } from './components/CashfreePaymentModal';
import { MemberFolderSetupModal } from './components/MemberFolderSetupModal';
import { RoomSettingsModal } from './components/RoomSettingsModal';
import { JoinRoomModal } from './components/JoinRoomModal';
import { KnowledgeBaseModal } from './components/KnowledgeBaseModal';
import { ShareInAirLogo } from './components/ShareInAirLogo';
import { getRandomNickname, getStoredMemberProfile, saveStoredMemberProfile } from './utils/memberUtils';
import { generateRoomCode } from './utils/codeUtils';
import { UserProfile } from './types';
import { Crown, Eye, ChevronRight, Megaphone } from 'lucide-react';
import { getAllActiveCampaigns, PromotionCampaign, syncCampaignsFromServer, FALLBACK_CAMPAIGN_WALLPAPER } from './data/promotions';

// Smooth step transition preset
const stepTransitionVariants: Variants = {
  initial: { opacity: 0, scale: 0.98, y: 14 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.32,
      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
    },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: -10,
    transition: {
      duration: 0.22,
      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
    },
  },
};

const areMembersEquivalent = (m1: any[] = [], m2: any[] = []): boolean => {
  if (m1.length !== m2.length) return false;
  return m1.every((a, i) => {
    const b = m2[i];
    return (
      a && b &&
      a.id === b.id &&
      a.name === b.name &&
      a.color === b.color &&
      Boolean(a.isHost) === Boolean(b.isHost) &&
      Boolean(a.canUpload) === Boolean(b.canUpload)
    );
  });
};

export default function App() {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showUserDashboard, setShowUserDashboard] = useState<boolean>(false);
  const [pendingPlan, setPendingPlan] = useState<'pro' | 'business' | 'agency' | 'enterprise' | null>(null);

  // Cashfree Payment Gateway Modal States
  const [showCashfreeModal, setShowCashfreeModal] = useState<boolean>(false);
  const [cashfreePlanId, setCashfreePlanId] = useState<string>('pro');
  const [cashfreeCycle, setCashfreeCycle] = useState<'monthly' | 'yearly'>('monthly');

  // Plan Activation Handler
  const handleActivatePlan = (planId: string, _cycle?: 'monthly' | 'yearly') => {
    setIsPro(planId !== 'free');
    try {
      localStorage.setItem('airshare_is_pro', planId !== 'free' ? 'true' : 'false');
      localStorage.setItem('airshare_plan', planId);
    } catch {}
    if (currentUser?.uid) {
      updateUserProfileDoc(currentUser.uid, { plan: planId as any });
    }
    addToast(
      'Plan Activated! 🎉',
      `Welcome to ${planId.toUpperCase()}! Your high-speed cloud capacity is now active.`,
      'success'
    );
  };

  // Check for Cashfree Return URL redirects
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const paymentStatus = urlParams.get('payment');
      if (paymentStatus === 'success') {
        const plan = urlParams.get('plan') || 'pro';
        const orderId = urlParams.get('order_id') || '';
        handleActivatePlan(plan);
        addToast(
          'Payment Verified! 🎉',
          `Cashfree transaction ${orderId ? `(${orderId})` : ''} confirmed! Your ${plan.toUpperCase()} plan is now active.`,
          'success'
        );
      } else if (paymentStatus === 'failed') {
        const reason = urlParams.get('reason') || 'Payment was declined or failed.';
        const orderId = urlParams.get('order_id') || '';
        addToast('Payment Failed', `Cashfree transaction ${orderId ? `(${orderId})` : ''} was not completed: ${reason}`, 'error');
      } else if (paymentStatus === 'cancelled') {
        const orderId = urlParams.get('order_id') || '';
        addToast('Payment Cancelled', `Checkout for order ${orderId ? `(${orderId})` : ''} was cancelled.`, 'info');
      } else if (paymentStatus === 'pending') {
        const orderId = urlParams.get('order_id') || '';
        addToast('Payment Processing', `Order ${orderId ? `(${orderId})` : ''} is being confirmed with Cashfree.`, 'info');
      }

      if (paymentStatus) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('payment');
        cleanUrl.searchParams.delete('order_id');
        cleanUrl.searchParams.delete('plan');
        cleanUrl.searchParams.delete('reason');
        window.history.replaceState(null, '', cleanUrl.toString());
      }
    } catch {}
  }, []);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthenticated(!!user);

      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (user) {
        syncCurrentUserToServer(user);
        const userDocRef = doc(db, 'users', user.uid);
        unsubProfile = onSnapshot(
          userDocRef,
          (snap) => {
            if (snap.exists()) {
              const prof = snap.data() as UserProfile;
              setUserProfile(prof);
              syncCurrentUserToServer(user, prof);
              const isPaid = Boolean(prof.plan && prof.plan !== 'free');
              setIsPro(isPaid);
              try {
                if (isPaid) {
                  localStorage.setItem('airshare_is_pro', 'true');
                  localStorage.setItem('airshare_plan', prof.plan);
                } else {
                  localStorage.removeItem('airshare_is_pro');
                  localStorage.setItem('airshare_plan', 'free');
                }
              } catch {}
            } else {
              setIsPro(false);
              try {
                localStorage.removeItem('airshare_is_pro');
                localStorage.setItem('airshare_plan', 'free');
              } catch {}
              upsertUserProfile(user).then((p) => setUserProfile(p)).catch(() => {});
            }
          },
          (err) => {
            // Gracefully catch and ignore permission/network errors
            console.warn('Profile snapshot listener:', err?.message || err);
          }
        );

        // 1. Seamlessly claim and migrate any local/anonymous rooms created before signing in
        const localRooms = getHostedRooms();
        const localCodesToClaim = new Set<string>();

        localRooms.forEach((r) => {
          if (r && r.code) localCodesToClaim.add(r.code.trim().toUpperCase());
        });

        if (activeRoomRef.current && !activeRoomRef.current.isEnded && activeRoomRef.current.code) {
          const currentCode = activeRoomRef.current.code.trim().toUpperCase();
          localCodesToClaim.add(currentCode);

          // Update active room in-memory state with signed-in user credentials
          const updatedActive: Room = {
            ...activeRoomRef.current,
            hostUserId: user.uid,
            hostEmail: user.email || activeRoomRef.current.hostEmail || undefined,
            updatedAt: Date.now(),
          };
          activeRoomRef.current = updatedActive;
          setActiveRoom(updatedActive);
          saveHostedRoom(updatedActive);
          createOrUpdateRoomInFirestore(updatedActive).catch(() => {});
        }

        // Claim all local rooms for this user account in storage & server/Firestore
        if (localCodesToClaim.size > 0) {
          claimHostedRooms(user.uid, user.email || undefined);
          claimRoomsForUser(user.uid, user.email || undefined, Array.from(localCodesToClaim)).catch(() => {});
        }

        // 2. Fetch user's persistent active rooms from server & Firestore
        getUserActiveRooms(user.uid, user.email || '').then((userRooms) => {
          if (userRooms && userRooms.length > 0) {
            const summaries: HostedRoomSummary[] = userRooms.map((r) => ({
              code: r.code,
              roomName: r.roomName || `Room #${r.code}`,
              createdAt: r.createdAt || Date.now(),
              updatedAt: r.updatedAt || Date.now(),
              fileCount: Array.isArray(r.files) ? r.files.length : 0,
              totalBytes: (r.files || []).reduce((sum, f) => sum + (f.size || 0), 0),
              isPaused: Boolean(r.isPaused),
              allowMemberUploads: Boolean(r.allowMemberUploads),
              memberCount: (r.members || []).length || 1,
              hostName: r.hostName || 'Host',
              hostUserId: r.hostUserId || user.uid,
              hostEmail: r.hostEmail || user.email || undefined,
            }));
            const merged = mergeHostedRooms(summaries);
            setHostedRooms(merged);

            // If no room is active in current state, or current room was ended, restore the user's latest active room
            if (!activeRoomRef.current || activeRoomRef.current.isEnded) {
              const latestRoom = userRooms[0];
              if (latestRoom && !latestRoom.isEnded) {
                setActiveRoom(latestRoom);
                setUserRole('sender');
                setStep('upload');
                try {
                  localStorage.setItem('airshare_active_room_code', latestRoom.code);
                  localStorage.setItem('airshare_is_host_' + latestRoom.code, 'true');
                  sessionStorage.setItem('airshare_is_host_' + latestRoom.code, 'true');
                  localStorage.setItem('airshare_user_role_' + latestRoom.code, 'sender');
                  localStorage.setItem('airshare_cached_room_' + latestRoom.code, JSON.stringify(latestRoom));
                } catch {}
              }
            }
          }
        }).catch((err) => console.warn('Could not sync user rooms on auth:', err));
      } else {
        setUserProfile(null);
        setIsPro(false);
        try {
          localStorage.removeItem('airshare_is_pro');
          localStorage.setItem('airshare_plan', 'free');
        } catch {}
      }
    });

    return () => {
      unsubscribe();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  // 0. Dedicated View Mode: 'transfer' | 'advertiser-studio' | 'admin' | 'dashboard' | 'content'
  const [contentTab, setContentTab] = useState<ContentTab>(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname.includes('about')) return 'about';
      if (pathname.includes('privacy')) return 'privacy';
      if (pathname.includes('terms')) return 'terms';
      if (pathname.includes('faq')) return 'faq';
    }
    return 'how-it-works';
  });

  const [viewMode, setViewMode] = useState<'transfer' | 'advertiser-studio' | 'admin' | 'dashboard' | 'content'>(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (
        pathname === '/admin' ||
        pathname.startsWith('/admin/') ||
        params.get('view') === 'admin' ||
        window.location.hash === '#admin'
      ) {
        return 'admin';
      }
      if (
        pathname === '/promote' ||
        pathname === '/campaigns' ||
        pathname === '/advertiser' ||
        params.get('view') === 'advertiser-studio' ||
        params.get('view') === 'campaigns' ||
        params.get('view') === 'promote' ||
        params.get('view') === 'ads' ||
        params.get('view') === 'advertisement' ||
        window.location.hash === '#ads' ||
        window.location.hash === '#campaigns' ||
        window.location.hash === '#promote' ||
        window.location.hash === '#advertiser-studio'
      ) {
        return 'advertiser-studio';
      }
      if (
        pathname === '/dashboard' ||
        pathname.startsWith('/dashboard/') ||
        pathname === '/account' ||
        params.get('view') === 'dashboard' ||
        params.get('view') === 'account' ||
        params.get('view') === 'profile' ||
        window.location.hash === '#dashboard' ||
        window.location.hash === '#account'
      ) {
        return 'dashboard';
      }
      if (
        pathname === '/how-it-works' ||
        pathname === '/guide' ||
        pathname === '/about' ||
        pathname === '/privacy' ||
        pathname === '/terms' ||
        pathname === '/faq'
      ) {
        return 'content';
      }
    }
    return 'transfer';
  });

  // Listen to browser navigation changes
  useEffect(() => {
    const handleLocationCheck = () => {
      const pathname = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (
        pathname === '/admin' ||
        pathname.startsWith('/admin/') ||
        params.get('view') === 'admin' ||
        window.location.hash === '#admin'
      ) {
        setViewMode('admin');
      } else if (
        pathname === '/promote' ||
        pathname === '/campaigns' ||
        pathname === '/advertiser' ||
        params.get('view') === 'advertiser-studio' ||
        params.get('view') === 'campaigns' ||
        params.get('view') === 'promote' ||
        params.get('view') === 'ads' ||
        params.get('view') === 'advertisement' ||
        window.location.hash === '#ads' ||
        window.location.hash === '#campaigns' ||
        window.location.hash === '#promote' ||
        window.location.hash === '#advertiser-studio'
      ) {
        setViewMode('advertiser-studio');
      } else if (
        pathname === '/dashboard' ||
        pathname.startsWith('/dashboard/') ||
        pathname === '/account' ||
        params.get('view') === 'dashboard' ||
        params.get('view') === 'account' ||
        params.get('view') === 'profile' ||
        window.location.hash === '#dashboard' ||
        window.location.hash === '#account'
      ) {
        setViewMode('dashboard');
      } else if (
        pathname === '/how-it-works' ||
        pathname === '/guide' ||
        pathname === '/about' ||
        pathname === '/privacy' ||
        pathname === '/terms' ||
        pathname === '/faq'
      ) {
        if (pathname.includes('about')) setContentTab('about');
        else if (pathname.includes('privacy')) setContentTab('privacy');
        else if (pathname.includes('terms')) setContentTab('terms');
        else if (pathname.includes('faq')) setContentTab('faq');
        else setContentTab('how-it-works');
        setViewMode('content');
      } else {
        setViewMode('transfer');
      }
    };

    window.addEventListener('popstate', handleLocationCheck);
    window.addEventListener('hashchange', handleLocationCheck);
    return () => {
      window.removeEventListener('popstate', handleLocationCheck);
      window.removeEventListener('hashchange', handleLocationCheck);
    };
  }, []);

  const navigateToDashboard = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'dashboard');
      window.history.pushState(null, '', url.toString());
    } catch {}
    setViewMode('dashboard');
  };

  // 1. Terms & Conditions acceptance state (Always true by default to bypass secures/terms gate)
  const [termsAccepted, setTermsAccepted] = useState<boolean>(() => {
    try {
      localStorage.setItem('airshare_terms_accepted', 'true');
    } catch {}
    return true;
  });
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);
  const [showHowItWorksModal, setShowHowItWorksModal] = useState<boolean>(false);
  const [showKnowledgeBaseModal, setShowKnowledgeBaseModal] = useState<boolean>(false);
  const [generatedCode, setGeneratedCode] = useState<string>('');
  const [isGeneratingCode, setIsGeneratingCode] = useState<boolean>(false);
  const [showRoomSettingsModal, setShowRoomSettingsModal] = useState<boolean>(false);
  const [showJoinPasswordModal, setShowJoinPasswordModal] = useState<boolean>(false);
  const [pendingJoinData, setPendingJoinData] = useState<{
    code: string;
    nickname?: string;
    colorId?: string;
    asSender?: boolean;
    allowUploadsOption?: boolean;
    customRoomName?: string;
  } | null>(null);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);

  const handleSaveSecurityAndBranding = async (
    isPassword: boolean,
    pwd: string,
    branding: CustomBranding
  ) => {
    if (!activeRoom) return;
    try {
      // Attempt Express backend patch if not static
      if (!isStaticDeployment()) {
        try {
          await fetch(`/api/rooms/${activeRoom.code}/settings`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              isPasswordProtected: isPassword,
              roomPassword: pwd,
              customBranding: branding,
            }),
          }).catch(() => {});
        } catch (e) {
          console.warn('Express settings patch notice:', e);
        }
      }

      // Always update local React state and Firestore (CRITICAL for shareinair.com static deployment)
      const updatedRoom: Room = {
        ...activeRoom,
        isPasswordProtected: isPassword,
        roomPassword: pwd,
        customBranding: branding,
      };

      setActiveRoom(updatedRoom);
      activeRoomRef.current = updatedRoom;

      if (isPassword) {
        try {
          localStorage.setItem('airshare_auth_' + activeRoom.code, 'true');
          sessionStorage.setItem('airshare_auth_' + activeRoom.code, 'true');
          localStorage.setItem('airshare_is_host_' + activeRoom.code, 'true');
        } catch {}
      }

      try {
        localStorage.setItem('airshare_cached_room_' + activeRoom.code, JSON.stringify(updatedRoom));
      } catch {}

      await createOrUpdateRoomInFirestore(updatedRoom).catch((e) =>
        console.warn('Firestore room security sync notice:', e)
      );

      addToast(
        isPassword ? 'Room Password Set' : 'Room Password Removed',
        isPassword
          ? `Password protection enabled for room #${activeRoom.code}.`
          : 'Password protection removed for this room.',
        'success'
      );
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to update settings', 'error');
    }
  };

  const handleUpdateRoomDuration = async (days: number) => {
    if (!activeRoom) return;
    if (!isPro && days > 7) {
      setShowPricingModal(true);
      addToast('Pro Plan Required', 'Rooms lasting longer than 7 days require a Pro plan.', 'warning');
      return;
    }
    try {
      const res = await fetch(`/api/rooms/${activeRoom.code}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionDurationDays: days }),
      });
      if (!res.ok) throw new Error('Failed to update room duration');
      setActiveRoom((prev) => prev ? { ...prev, sessionDurationDays: days } : null);
      addToast('Room Updated', `Room duration set to ${days} days`, 'success');
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to update duration', 'error');
    }
  };

  const handleGenerateCodeOnly = async (
    allowUploads = false,
    durationDays = 1,
    storageGb = 5,
    customRoomName?: string
  ) => {
    if (!isPro && durationDays > 7) {
      setShowPricingModal(true);
      addToast('Pro Plan Required', 'Rooms longer than 7 days require a paid Pro or Studio plan.', 'warning');
      return;
    }
    const hasActiveRoom = Boolean(activeRoom && !activeRoom.isEnded);
    if (!isPro && hasActiveRoom) {
      setShowPricingModal(true);
      addToast('Free Plan Limit', 'Free plan supports 1 active room. Upgrade to Pro for multiple rooms!', 'warning');
      return;
    }
    setCodeError(null);
    setIsGeneratingCode(true);

    const safetyTimeout = setTimeout(() => {
      setIsGeneratingCode(false);
    }, 4000);

    try {
      const profile = getStoredMemberProfile();
      const cleanRoomName = customRoomName?.trim() || undefined;
      const newCode = generateRoomCode();
      const assignedName = cleanRoomName || `Room #${newCode}`;

      const room: Room = {
        code: newCode,
        roomName: assignedName,
        files: [],
        isPaused: false,
        isEnded: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        sessionDurationDays: durationDays,
        storageLimitGb: storageGb,
        allowMemberUploads: allowUploads,
        hostId: profile.id,
        hostName: profile.name,
        hostUserId: currentUser?.uid || auth.currentUser?.uid,
        hostEmail: currentUser?.email || auth.currentUser?.email || undefined,
        members: [
          {
            id: profile.id,
            name: profile.name,
            color: profile.color,
            isHost: true,
            joinedAt: Date.now(),
            canUpload: true,
          },
        ],
      };

      // 1. Await Firestore persistence confirmation with timeout so it never hangs
      await Promise.race([
        createOrUpdateRoomInFirestore(room),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000))
      ]).catch((err) => {
        console.warn('Firestore sync warning during generation:', err);
      });

      // 2. Await backend persistence confirmation if not static
      if (!isStaticDeployment()) {
        try {
          await safeFetchJson('/api/rooms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              code: newCode,
              allowMemberUploads: allowUploads,
              hostId: profile.id,
              hostName: profile.name,
              hostColor: profile.color,
              hostUserId: currentUser?.uid || auth.currentUser?.uid,
              hostEmail: currentUser?.email || auth.currentUser?.email || undefined,
              sessionDurationDays: durationDays,
              storageLimitGb: storageGb,
              roomName: cleanRoomName,
            }),
          });
        } catch (serverErr) {
          console.warn('Backend server room persist notice:', serverErr);
        }
      }

      // 3. Save local storage state and set generated code AFTER persistence
      try {
        localStorage.setItem('airshare_active_room_code', newCode);
        localStorage.setItem('airshare_is_host_' + newCode, 'true');
        sessionStorage.setItem('airshare_is_host_' + newCode, 'true');
        sessionStorage.setItem('airshare_user_role_' + newCode, 'sender');
        localStorage.setItem('airshare_user_role_' + newCode, 'sender');
        localStorage.setItem('airshare_terms_accepted', 'true');
        localStorage.setItem('airshare_cached_room_' + newCode, JSON.stringify(room));
      } catch {}

      clearTimeout(safetyTimeout);
      setGeneratedCode(newCode);
      setIsGeneratingCode(false);
      addToast('Code Generated', `Room #${newCode} created. Enter code or share with friends!`, 'success');
    } catch (err: any) {
      clearTimeout(safetyTimeout);
      setIsGeneratingCode(false);
      const fallbackCode = generateRoomCode();
      setGeneratedCode(fallbackCode);
      addToast('Code Generated', `Room created successfully: ${fallbackCode}`, 'success');
    }
  };

  // Helper to retrieve saved room code from URL or localStorage across refreshes
  const getInitialActiveRoomCode = (): string | null => {
    try {
      if (typeof window === 'undefined') return null;
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get('code') || params.get('room');
      const savedCode = (urlCode || localStorage.getItem('airshare_active_room_code') || '').trim().toUpperCase();
      if (!savedCode) return null;
      // If this session was ended explicitly by host, do not restore
      if (localStorage.getItem('airshare_ended_' + savedCode)) return null;

      return savedCode;
    } catch {
      return null;
    }
  };

  const initialRoomCode = getInitialActiveRoomCode();

  const getInitialCachedRoom = (code: string | null): Room | null => {
    if (!code) return null;
    try {
      const cleanCode = code.trim().toUpperCase();
      const raw = localStorage.getItem('airshare_cached_room_' + cleanCode);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.code === cleanCode && !parsed.isEnded) {
          const fileCount = Array.isArray(parsed.files) ? parsed.files.length : 0;
          const now = Date.now();
          const lastActive = parsed.updatedAt || parsed.createdAt || now;
          if (fileCount === 0 && cleanCode !== 'AIR888' && now - lastActive >= 5 * 60 * 1000) {
            localStorage.removeItem('airshare_cached_room_' + cleanCode);
            localStorage.removeItem('airshare_active_room_code');
            localStorage.removeItem('airshare_is_host_' + cleanCode);
            localStorage.setItem('airshare_ended_' + cleanCode, 'true');
            return null;
          }
          return parsed;
        }
      }
    } catch {}
    return null;
  };

  const getInitialRole = (code: string | null): 'sender' | 'receiver' => {
    if (!code) return 'receiver';
    try {
      const isHost =
        localStorage.getItem('airshare_is_host_' + code) === 'true' ||
        sessionStorage.getItem('airshare_is_host_' + code) === 'true' ||
        localStorage.getItem('airshare_user_role_' + code) === 'sender';
      if (isHost) return 'sender';
    } catch {}
    // Any joined device without explicit host creator flag is strictly receiver
    return 'receiver';
  };

  const initialCachedRoom = getInitialCachedRoom(initialRoomCode);
  const initialRole = getInitialRole(initialRoomCode);

  // 2. Step state: 'folder' | 'code' | 'upload'
  const [step, setStep] = useState<'folder' | 'code' | 'upload'>(() => {
    if (initialCachedRoom && !initialCachedRoom.isEnded) return 'upload';
    return 'folder';
  });

  // 3. Room & files state
  const [activeRoom, setActiveRoom] = useState<Room | null>(() => initialCachedRoom);
  const activeRoomRef = useRef<Room | null>(activeRoom);
  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());
  const lastMemberUploadsToggleRef = useRef<{ time: number; value: boolean } | null>(null);
  const [userRole, setUserRole] = useState<'sender' | 'receiver'>(() => initialRole);
  const userRoleRef = useRef<'sender' | 'receiver'>(userRole);
  useEffect(() => {
    userRoleRef.current = userRole;
  }, [userRole]);
  const [hostedRooms, setHostedRooms] = useState<HostedRoomSummary[]>(() => getHostedRooms());
  const [isPro, setIsPro] = useState<boolean>(() => {
    try {
      const plan = localStorage.getItem('airshare_plan');
      const isProFlag = localStorage.getItem('airshare_is_pro') === 'true';
      return isProFlag && Boolean(plan && plan !== 'free');
    } catch {
      return false;
    }
  });
  const [roomCodeToEnd, setRoomCodeToEnd] = useState<string | null>(null);
  const [currentMember, setCurrentMember] = useState<{ id: string; name: string; color: string }>(() => {
    return getStoredMemberProfile();
  });
  const currentMemberRef = useRef(currentMember);
  const departedMemberIdsRef = useRef<Set<string>>(new Set());
  const lastAuthoritativeCountRef = useRef<number>(1);
  useEffect(() => {
    currentMemberRef.current = currentMember;
  }, [currentMember]);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const p2pManagerRef = useRef<P2PTransferManager | null>(null);
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>('disconnected');
  const localFilesMapRef = useRef<Map<string, File>>(new Map());
  const deletedFileIdsRef = useRef<Set<string>>(new Set());
  const activeUploadingFilesRef = useRef<Map<string, { progress: number; bytes: number; speed?: string }>>(new Map());
  const clientUploadingIdsRef = useRef<Set<string>>(new Set());

  // Modals state
  const [showEndSessionModal, setShowEndSessionModal] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showRegenerateModal, setShowRegenerateModal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [showFolderSetupModal, setShowFolderSetupModal] = useState(false);
  const [showDisableMemberUploadsModal, setShowDisableMemberUploadsModal] = useState(false);
  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const headerFolderInputRef = useRef<HTMLInputElement>(null);

  // Cache active room to localStorage so page refresh never loses the session
  useEffect(() => {
    if (activeRoom && activeRoom.code && !activeRoom.isEnded) {
      try {
        const roomToCache = {
          ...activeRoom,
          files: (activeRoom.files || []).map((f) => ({
            id: f.id,
            name: f.name,
            folderName: f.folderName,
            size: f.size,
            type: f.type,
            category: f.category,
            uploadedAt: f.uploadedAt,
            downloadUrl: f.downloadUrl,
            storagePath: f.storagePath,
            thumbnailUrl: f.thumbnailUrl,
            uploaderId: f.uploaderId,
            uploaderName: f.uploaderName,
            uploaderColor: f.uploaderColor,
            dataUrl: f.dataUrl ? (f.dataUrl.length > 50000 ? '' : f.dataUrl) : undefined,
            isChunkedInFirestore: f.isChunkedInFirestore,
            chunkCount: f.chunkCount,
          })),
        };
        localStorage.setItem('airshare_active_room_code', activeRoom.code);
        localStorage.setItem('airshare_user_role_' + activeRoom.code, userRole);
        try {
          localStorage.setItem('airshare_cached_room_' + activeRoom.code, JSON.stringify(roomToCache));
        } catch {
          // If storage quota exceeded, store stripped without thumbnails/dataUrls
          const stripped = {
            ...roomToCache,
            files: roomToCache.files.map((f) => ({ ...f, dataUrl: undefined, thumbnailUrl: undefined })),
          };
          try {
            localStorage.setItem('airshare_cached_room_' + activeRoom.code, JSON.stringify(stripped));
          } catch {}
        }

        // If host, keep hostedRooms in sync (only if room is not ended)
        if (userRole !== 'receiver' && activeRoom && activeRoom.code && !activeRoom.isEnded && !localStorage.getItem('airshare_ended_' + activeRoom.code)) {
          const updated = saveHostedRoom(activeRoom);
          setHostedRooms(updated);
        }
      } catch {}
    }
  }, [activeRoom, userRole]);

  // Automatically trigger Member Folder Setup Modal for non-hosts whenever member uploads (Group Mode) is active
  useEffect(() => {
    if (!activeRoom || !activeRoom.code) return;
    const isHostOnThisDevice =
      localStorage.getItem('airshare_is_host_' + activeRoom.code) === 'true' ||
      sessionStorage.getItem('airshare_is_host_' + activeRoom.code) === 'true';

    const isNonHost = userRole === 'receiver' || (!isHostOnThisDevice && userRole !== 'sender');

    if (activeRoom.allowMemberUploads && isNonHost) {
      const code = activeRoom.code;
      const setupKey = `airshare_folder_setup_${code}`;
      const hasCompletedSetup = localStorage.getItem(setupKey) === 'true';
      if (!hasCompletedSetup) {
        setShowFolderSetupModal(true);
      }
    } else {
      setShowFolderSetupModal(false);
    }
  }, [activeRoom?.code, activeRoom?.allowMemberUploads, userRole]);

  // On-mount auto-recovery: If user refreshed or revisited, immediately fetch complete files from server and Firestore
  useEffect(() => {
    const code = getInitialActiveRoomCode();
    if (!code) return;

    const restoreSessionOnMount = async () => {
      try {
        const role = getInitialRole(code);
        let restoredRoom: Room | null = null;
        let fsRoomData: Room | null = null;

        // Query Firestore & Server in parallel for maximum resilience across ephemeral containers
        const [serverResult, fsResult] = await Promise.allSettled([
          safeFetchJson<any>(`/api/rooms/${code}?_t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' },
          }),
          getRoomFromFirestore(code),
        ]);

        const serverVal = serverResult.status === 'fulfilled' ? serverResult.value : null;

        if (serverVal && (serverVal.isEnded || serverVal.status === 410)) {
          try {
            localStorage.removeItem('airshare_cached_room_' + code);
            localStorage.removeItem('airshare_active_room_code');
            localStorage.setItem('airshare_ended_' + code, 'true');
          } catch {}
          removeHostedRoom(code);
          setActiveRoom(null);
          setStep('folder');
          addToast(
            'Room Session Expired',
            serverVal.error || `Room #${code} session has expired.`,
            'info'
          );
          return;
        }

        if (serverVal && (serverVal.code || serverVal.room?.code)) {
          restoredRoom = serverVal.room || serverVal;
        }

        if (fsResult.status === 'fulfilled' && fsResult.value) {
          fsRoomData = fsResult.value;
        }

        // Retry Firestore if first attempt returned null (handles cold cache or write propagation)
        if (!fsRoomData && !restoredRoom) {
          await new Promise((r) => setTimeout(r, 400));
          fsRoomData = await getRoomFromFirestore(code);
        }

        const localCached = getInitialCachedRoom(code);
        const sourceRoom = fsRoomData || restoredRoom || localCached;

        if (sourceRoom && !sourceRoom.isEnded) {
          let persistedDeletedIds = new Set<string>();
          try {
            const rawDel = localStorage.getItem('airshare_deleted_files_' + code);
            if (rawDel) {
              const parsed = JSON.parse(rawDel);
              if (Array.isArray(parsed)) parsed.forEach(id => persistedDeletedIds.add(id));
            }
          } catch {}

          const isExplicitOff = typeof window !== 'undefined' && localStorage.getItem('airshare_explicit_disabled_' + code) === 'true';
          const finalAllowUploads = sourceRoom.allowMemberUploads !== undefined
            ? Boolean(sourceRoom.allowMemberUploads)
            : (isExplicitOff ? false : false);

          const fsFiles = fsRoomData?.files || [];
          const serverFiles = restoredRoom?.files || [];
          const cachedFiles = localCached?.files || [];

          // Merge all files without duplicates, prioritizing authoritative Firestore data
          const seenIds = new Set<string>();
          const mergedFiles: FileItem[] = [];

          for (const f of fsFiles) {
            if (f.id && !seenIds.has(f.id) && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id)) {
              seenIds.add(f.id);
              mergedFiles.push(f);
            }
          }
          for (const f of serverFiles) {
            if (f.id && !seenIds.has(f.id) && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id)) {
              seenIds.add(f.id);
              mergedFiles.push(f);
            }
          }
          for (const f of cachedFiles) {
            if (f.id && !seenIds.has(f.id) && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id)) {
              seenIds.add(f.id);
              mergedFiles.push(f);
            }
          }

          const finalRoom: Room = {
            ...sourceRoom,
            allowMemberUploads: finalAllowUploads,
            files: mergedFiles,
          };

          const isPassProtected = Boolean(finalRoom.isPasswordProtected || (serverVal && serverVal.isPasswordProtected));
          const isAuthenticated = sessionStorage.getItem('airshare_auth_' + finalRoom.code) === 'true' || localStorage.getItem('airshare_auth_' + finalRoom.code) === 'true';
          const isHostOnThisDevice = localStorage.getItem('airshare_is_host_' + finalRoom.code) === 'true' || role === 'sender';

          if (isPassProtected && !isHostOnThisDevice && !isAuthenticated) {
            setPendingJoinData({
              code: finalRoom.code,
              nickname: currentMember.name,
              colorId: currentMember.color,
              asSender: false,
            });
            setShowJoinPasswordModal(true);
            setStep('code');
            return;
          }

          setActiveRoom(finalRoom);
          setUserRole(role);
          setStep('upload');
          updateUrlCode(finalRoom.code);

          // Re-hydrate ephemeral server container if available
          if (mergedFiles.length > 0) {
            fetch(`/api/rooms/${code}/files`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                files: mergedFiles,
                allowMemberUploads: finalRoom.allowMemberUploads === true,
              }),
            }).catch(() => {});
          }
        } else if (localCached && !localCached.isEnded) {
          setActiveRoom(localCached);
          setUserRole(role);
          setStep('upload');
          updateUrlCode(localCached.code);
        }
      } catch (err) {
        console.warn('Auto-restore session error:', err);
      }
    };

    restoreSessionOnMount();
  }, []);

  const isHostFile = (f: any, currentRoom?: Room) => {
    if (!f) return false;
    const room = currentRoom || activeRoom;
    if (f.uploaderId === 'host' || f.uploaderId === 'host_default' || f.uploaderName === 'Host' || f.uploaderName === 'Admin') {
      return true;
    }
    if (room?.hostId && f.uploaderId && f.uploaderId === room.hostId) return true;
    if (room?.hostName && f.uploaderName && f.uploaderName.toLowerCase() === room.hostName.toLowerCase()) return true;
    if (!f.uploaderId && !f.uploaderName) return true;
    return false;
  };

  const handleSaveMemberFolder = (nickname: string, color: string) => {
    // Close modal immediately so UI never blocks
    setShowFolderSetupModal(false);

    const isHost = userRole !== 'receiver';
    const updatedMember = {
      ...currentMember,
      name: nickname.trim() || getRandomNickname(),
      color: color,
    };
    setCurrentMember(updatedMember);
    currentMemberRef.current = updatedMember;
    saveStoredMemberProfile(updatedMember);

    if (activeRoom) {
      try {
        localStorage.setItem(`airshare_folder_setup_${activeRoom.code}`, 'true');
        localStorage.setItem(`shareinair_folder_setup_${activeRoom.code}`, 'true');

        // Immediately update local activeRoom state so folder shows up instantly
        setActiveRoom((prev) => {
          if (!prev) return null;
          const existing = prev.members || [];
          const idx = existing.findIndex((m) => m.id === updatedMember.id);
          const memberEntry = {
            id: updatedMember.id,
            name: updatedMember.name,
            color: updatedMember.color,
            isHost: isHost,
            joinedAt: Date.now(),
            canUpload: true,
          };
          const newMembers =
            idx >= 0
              ? existing.map((m, i) => (i === idx ? { ...m, ...memberEntry } : m))
              : [...existing, memberEntry];
          return {
            ...prev,
            hostName: isHost ? updatedMember.name : prev.hostName,
            members: newMembers,
          };
        });

        addToast(
          isHost ? 'Profile Updated' : 'Personal Folder Created',
          isHost
            ? `Your display name is now "${updatedMember.name}".`
            : `"${updatedMember.name}'s Folder" is ready! You can now upload files directly into your folder.`,
          'success'
        );

        // Run network sync in background
        (async () => {
          try {
            await fetch(`/api/rooms/${activeRoom.code}/members`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: updatedMember.id,
                name: updatedMember.name,
                color: updatedMember.color,
                isHost: isHost,
                allowMemberUploads: activeRoom.allowMemberUploads,
              }),
            });
          } catch {}

          try {
            await joinMemberInFirestore(activeRoom.code, {
              id: updatedMember.id,
              name: updatedMember.name,
              color: updatedMember.color,
              isHost: isHost,
            });
          } catch {}
        })();
      } catch (err) {
        console.warn('Could not save member profile:', err);
      }
    }
  };

  const handleRegenerateCode = async () => {
    if (!activeRoom || userRole === 'receiver') return;
    const oldCode = activeRoom.code;
    try {
      // 1. Request backend room regeneration
      let newRoomData: Room | null = null;
      try {
        const data = await safeFetchJson<any>(`/api/rooms/${oldCode}/regenerate`, {
          method: 'POST',
        });
        if (data) {
          newRoomData = data.room;
        }
      } catch (backendErr) {
        console.warn('Backend regenerate warning:', backendErr);
      }

      // Generate random fallback code if backend failed
      const newCode = newRoomData?.code || generateRoomCode();

      const existingFiles = newRoomData?.files || activeRoom.files;
      const enrichedFiles = existingFiles.map((f: any) => ({
        ...f,
        blobUrl: blobUrlCacheRef.current.get(f.id) || f.blobUrl || f.downloadUrl,
      }));

      const finalNewRoom: Room = {
        code: newCode,
        isPaused: activeRoom.isPaused,
        isEnded: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files: enrichedFiles,
      };

      // 2. CRITICAL: Save new room to Firestore FIRST so real-time listeners find it immediately
      await createOrUpdateRoomInFirestore(finalNewRoom).catch((e) =>
        console.warn('Firestore new room sync warning:', e)
      );

      // 3. Mark old room as ended in Firestore so any remote receivers disconnect
      await endRoomInFirestore(oldCode).catch((e) =>
        console.warn('Firestore old room end warning:', e)
      );

      // 4. Update local state and ENSURE sender stays in the room (upload step)
      activeRoomRef.current = finalNewRoom;
      setActiveRoom(finalNewRoom);
      setStep('upload');
      updateUrlCode(finalNewRoom.code);

      try {
        localStorage.removeItem('airshare_user_role_' + oldCode);
        localStorage.setItem('airshare_active_room_code', finalNewRoom.code);
        localStorage.setItem('airshare_user_role_' + finalNewRoom.code, 'sender');
        localStorage.setItem('airshare_ended_' + oldCode, Date.now().toString());
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const channel = new BroadcastChannel('airshare_session_sync');
          channel.postMessage({ type: 'ROOM_REGENERATED', oldCode, newCode: finalNewRoom.code });
          channel.close();
        }
      } catch {}

      addToast('Room Code Updated', `New 6-digit code: ${finalNewRoom.code}`, 'success');
    } catch (err: any) {
      console.error('Error regenerating code:', err);
    } finally {
      setShowRegenerateModal(false);
    }
  };

  // ShareInAir Promotion Background state
  const [activeCampaignIndex, setActiveCampaignIndex] = useState(0);
  const [isPausedCampaigns, setIsPausedCampaigns] = useState(false);
  const [campaignsList, setCampaignsList] = useState<PromotionCampaign[]>(() => getAllActiveCampaigns());
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);

  useEffect(() => {
    syncCampaignsFromServer().then(() => {
      setCampaignsList(getAllActiveCampaigns());
    }).catch(() => {});

    const handleUpdate = () => {
      setCampaignsList(getAllActiveCampaigns());
    };

    window.addEventListener('shareinair_campaigns_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('focus', handleUpdate);

    return () => {
      window.removeEventListener('shareinair_campaigns_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
    };
  }, []);

  const currentHeroCampaign =
    campaignsList[activeCampaignIndex % Math.max(1, campaignsList.length)] ||
    campaignsList[0] ||
    getAllActiveCampaigns()[0];


  const handleNextHeroWallpaper = () => {
    if (campaignsList.length > 0) {
      setActiveCampaignIndex((prev) => (prev + 1) % campaignsList.length);
    }
  };

  // Online / Offline Internet connection detection
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Toasts state (disabled entirely so no popups/notifications ever appear)
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (
    _title: string,
    _message?: string,
    _type: 'success' | 'info' | 'warning' | 'error' = 'info'
  ) => {
    // Popup notifications are permanently disabled
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Handle Terms Acceptance
  const handleAcceptTerms = () => {
    localStorage.setItem('airshare_terms_accepted', 'true');
    setTermsAccepted(true);
  };

  // Re-open Terms & Conditions
  const handleReviewTerms = () => {
    setShowTermsModal(true);
  };

  // Safe helper to update URL search parameter without throwing in sandboxed iframes
  const updateUrlCode = (code?: string) => {
    try {
      if (typeof window === 'undefined' || !window.history) return;
      const url = new URL(window.location.href);
      if (code) {
        url.searchParams.set('code', code);
      } else {
        url.searchParams.delete('code');
      }
      const search = url.searchParams.toString();
      const relativePath = window.location.pathname + (search ? `?${search}` : '') + window.location.hash;
      window.history.replaceState(null, '', relativePath);
    } catch {
      // Sandboxed iframes safety
    }
  };

  // Broadcast session end notification across tabs & storage (Only when SENDER ends session)
  const notifySessionEnded = (code: string, byRole: 'sender' | 'receiver') => {
    if (byRole !== 'sender') return;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const channel = new BroadcastChannel('airshare_session_sync');
        channel.postMessage({ type: 'SESSION_ENDED', code, senderRole: 'sender', timestamp: Date.now() });
        setTimeout(() => {
          try { channel.close(); } catch {}
        }, 300);
      }
    } catch {}
    try {
      localStorage.setItem('airshare_ended_' + code, Date.now().toString());
    } catch {}
  };

  // Automatically kick user back to dashboard when session ends by other party
  const handleRoomEndedByOther = (customMessage?: string) => {
    // SENDER is the host and owns the room; never auto-kick host out of their own room session
    const isHostOnThisDevice =
      Boolean(activeRoomRef.current?.code) &&
      (localStorage.getItem('airshare_is_host_' + activeRoomRef.current?.code) === 'true' ||
       sessionStorage.getItem('airshare_is_host_' + activeRoomRef.current?.code) === 'true');

    if (userRoleRef.current === 'sender' || isHostOnThisDevice) return;
    if (!activeRoomRef.current) return;
    const endedCode = activeRoomRef.current?.code;
    setActiveRoom(null);
    setStep('folder');
    setShowEndSessionModal(false);
    setShowDeleteAllModal(false);
    setShowQrModal(false);
    setShowRegenerateModal(false);
    setShowFolderSetupModal(false);
    updateUrlCode();
    try {
      localStorage.removeItem('airshare_active_room_code');
      if (endedCode) {
        localStorage.removeItem('airshare_user_role_' + endedCode);
        localStorage.removeItem('airshare_cached_room_' + endedCode);
        sessionStorage.removeItem('airshare_user_role_' + endedCode);
      }
    } catch {}
    addToast(
      'Session Ended',
      customMessage || 'The room session has been ended by the host. You have been returned to the dashboard.',
      'warning'
    );
  };

  // Toggle Room Pause Handler (Sender only)
  const handleTogglePause = async () => {
    if (!activeRoom || userRole === 'receiver') return;
    const newPausedState = !activeRoom.isPaused;
    try {
      await toggleRoomPauseInFirestore(activeRoom.code, newPausedState).catch((e) =>
        console.warn('Firestore toggle pause error:', e)
      );
      setActiveRoom((prev) => (prev ? { ...prev, isPaused: newPausedState } : null));
      safeFetchJson(`/api/rooms/${activeRoom.code}/pause`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPaused: newPausedState }),
      }).catch(() => {});
      addToast(
        newPausedState ? 'Transfers Paused' : 'Transfers Resumed',
        newPausedState ? 'Room participants cannot send files' : 'Room is live for transfers',
        newPausedState ? 'warning' : 'success'
      );
    } catch (err) {
      console.error('Error toggling pause', err);
    }
  };

  // Rename Room Handler (Host only)
  const handleRenameRoom = async (newName: string) => {
    if (!activeRoom || userRole === 'receiver') return;
    const cleanName = newName.trim().slice(0, 60) || `Room #${activeRoom.code}`;
    try {
      setActiveRoom((prev) => (prev ? { ...prev, roomName: cleanName } : null));
      await renameRoomOnServer(activeRoom.code, cleanName).catch(() => {});
      await renameRoomInFirestore(activeRoom.code, cleanName).catch(() => {});
      setHostedRooms((prev) =>
        prev.map((r) => (r.code === activeRoom.code ? { ...r, roomName: cleanName } : r))
      );
      addToast('Room Renamed', `Room is now named "${cleanName}"`, 'success');
    } catch (err: any) {
      console.warn('Failed to rename room:', err);
    }
  };

  // Delete All Files Handler (strictly filtered to requester's own folder files)
  const handleDeleteAllFiles = async (fileIds?: string[]) => {
    if (!activeRoom || activeRoom.files.length === 0) return;

    const isHost = userRole !== 'receiver';
    const idsToDelete = Array.isArray(fileIds) && fileIds.length > 0 ? new Set(fileIds) : null;
    const candidateFiles = idsToDelete
      ? activeRoom.files.filter((f) => idsToDelete.has(f.id))
      : [...activeRoom.files];

    // Ownership constraint: Only folder owner can delete files!
    // "jiske bhi folder me hai files sirf wahi apne folder se delete kr sakta hai koi or kisi ke folder se kush nai delete kr sakta host bhi nai"
    const filesToDelete = candidateFiles.filter((f) => {
      const isFileHost =
        !f.uploaderId ||
        f.uploaderId === 'host' ||
        f.uploaderId === 'host_default' ||
        f.uploaderName === 'Host' ||
        f.uploaderName === 'Admin' ||
        (activeRoom.hostId && f.uploaderId === activeRoom.hostId);

      if (isHost) {
        return isFileHost; // Host can only delete host files
      } else {
        return (
          f.uploaderId === currentMember?.id ||
          Boolean(currentMember?.name && f.uploaderName && f.uploaderName.toLowerCase() === currentMember.name.toLowerCase())
        );
      }
    });

    if (filesToDelete.length === 0) {
      addToast('No Files to Delete', 'You can only delete files from your own folder.', 'info');
      return;
    }

    // Mark file IDs as deleted to prevent incoming snapshot resurrection
    filesToDelete.forEach((f) => {
      deletedFileIdsRef.current.add(f.id);
      if (f.downloadUrl) deletedFileIdsRef.current.add(f.downloadUrl);
      if (f.storagePath) deletedFileIdsRef.current.add(f.storagePath);
    });

    try {
      const deletedList = JSON.parse(localStorage.getItem('airshare_deleted_files_' + activeRoom.code) || '[]');
      filesToDelete.forEach((f) => {
        if (!deletedList.includes(f.id)) deletedList.push(f.id);
        if (f.downloadUrl && !deletedList.includes(f.downloadUrl)) deletedList.push(f.downloadUrl);
        if (f.storagePath && !deletedList.includes(f.storagePath)) deletedList.push(f.storagePath);
      });
      localStorage.setItem('airshare_deleted_files_' + activeRoom.code, JSON.stringify(deletedList));
    } catch {}

    const delSet = new Set(filesToDelete.map((f) => f.id));
    const remainingFiles = activeRoom.files.filter((f) => !delSet.has(f.id));

    // 1. Instantly update local activeRoom state without delay
    setActiveRoom((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        files: remainingFiles,
        updatedAt: Date.now(),
      };
    });
    activeRoomRef.current = {
      ...activeRoom,
      files: remainingFiles,
      updatedAt: Date.now(),
    };

    try {
      const rawCache = localStorage.getItem('airshare_cached_room_' + activeRoom.code);
      if (rawCache) {
        const cachedObj = JSON.parse(rawCache);
        cachedObj.files = remainingFiles;
        cachedObj.updatedAt = Date.now();
        localStorage.setItem('airshare_cached_room_' + activeRoom.code, JSON.stringify(cachedObj));
      }
    } catch {}

    // Post to BroadcastChannel for instant cross-tab sync
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const bc = new BroadcastChannel('airshare_session_sync');
        filesToDelete.forEach((del) => {
          bc.postMessage({
            type: 'FILE_DELETED',
            code: activeRoom.code,
            fileId: del.id,
          });
        });
        bc.postMessage({
          type: 'FILES_UPDATED',
          code: activeRoom.code,
          files: remainingFiles,
        });
        bc.close();
      }
    } catch {}

    try {
      // 2. Delete from Firebase Firestore & Cloud Storage in background
      deleteAllFilesFromFirebaseRoom(activeRoom.code, filesToDelete).catch((e) =>
        console.warn('Firebase bulk delete notice:', e)
      );

      // 3. Sync to Firestore document so all listeners immediately update
      createOrUpdateRoomInFirestore({
        ...activeRoom,
        files: remainingFiles,
        updatedAt: Date.now(),
      }).catch((e) => console.warn('Firestore bulk delete sync notice:', e));

      // 4. Delete from local server with authorization headers
      fetch(`/api/rooms/${activeRoom.code}/files`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-uploader-id': currentMember?.id || (isHost ? 'host' : ''),
          'x-is-host': String(isHost),
        },
        body: JSON.stringify({ fileIds: filesToDelete.map((f) => f.id) }),
      }).catch((e) => console.warn('Local server bulk delete notice:', e));

      addToast('Files Deleted', `Successfully deleted ${filesToDelete.length} file${filesToDelete.length === 1 ? '' : 's'}.`, 'success');
    } catch (err) {
      console.error('Failed to delete files', err);
      addToast('Delete Error', 'Could not delete files.', 'error');
    } finally {
      setShowDeleteAllModal(false);
    }
  };

  // Try end session dialog (supports targeting specific room code)
  const handleTryEndSession = (codeToEnd?: string) => {
    const targetCode = typeof codeToEnd === 'string' && codeToEnd.trim() ? codeToEnd.trim() : activeRoom?.code;
    setRoomCodeToEnd(targetCode || null);
    setShowEndSessionModal(true);
  };

  // Try end all sessions dialog (from outer active rooms window)
  const handleTryEndAllSessions = () => {
    setRoomCodeToEnd('ALL');
    setShowEndSessionModal(true);
  };

  // End Session Handler (Sender ends room/all rooms; Receiver exits only for themselves)
  const handleEndSession = async () => {
    // 1. END ALL ACTIVE SESSIONS SIMULTANEOUSLY
    if (roomCodeToEnd === 'ALL') {
      setShowEndSessionModal(false);
      setRoomCodeToEnd(null);

      const codesSet = new Set<string>();
      if (activeRoom?.code) codesSet.add(activeRoom.code.trim().toUpperCase());
      hostedRooms.forEach((r) => {
        if (r.code) codesSet.add(r.code.trim().toUpperCase());
      });

      const allCodes = Array.from(codesSet);
      if (allCodes.length === 0) {
        setActiveRoom(null);
        setHostedRooms([]);
        clearAllHostedRooms();
        setStep('folder');
        return;
      }

      // Disconnect all sessions locally and in storage immediately
      allCodes.forEach((code) => {
        notifySessionEnded(code, 'sender');
        try {
          localStorage.setItem('airshare_ended_' + code, Date.now().toString());
          localStorage.removeItem('airshare_is_host_' + code);
          sessionStorage.removeItem('airshare_is_host_' + code);
          localStorage.removeItem('airshare_user_role_' + code);
          localStorage.removeItem('airshare_cached_room_' + code);
        } catch {}
      });

      clearAllHostedRooms();
      setHostedRooms([]);
      setActiveRoom(null);
      setStep('folder');
      updateUrlCode();
      try {
        localStorage.removeItem('airshare_active_room_code');
      } catch {}

      // Delete from Firestore & Backend API concurrently
      await Promise.allSettled(
        allCodes.map(async (code) => {
          await endRoomInFirestore(code).catch((e) =>
            console.warn(`Firestore end room error for ${code}:`, e)
          );
          await fetch(`/api/rooms/${code}`, {
            method: 'DELETE',
          }).catch((e) =>
            console.warn(`Server delete room error for ${code}:`, e)
          );
        })
      );

      addToast(
        'All Sessions Ended',
        `All ${allCodes.length} active room sessions ended. All participants have been disconnected.`,
        'info'
      );
      return;
    }

    const code = roomCodeToEnd || activeRoom?.code;
    if (!code) return;
    const targetCode = code.trim().toUpperCase();
    const isReceiverSession =
      userRole === 'receiver' ||
      (sessionStorage.getItem('airshare_user_role_' + targetCode) === 'receiver' &&
        sessionStorage.getItem('airshare_is_host_' + targetCode) !== 'true');

    if (isReceiverSession) {
      // RECEIVER: Exits only on their client.
      // Room and files stay completely intact on server for sender and other receivers.
      setShowEndSessionModal(false);
      setRoomCodeToEnd(null);
      if (activeRoom?.code === targetCode) {
        setActiveRoom(null);
        setStep('folder');
        updateUrlCode();
      }
      try {
        localStorage.removeItem('airshare_active_room_code');
        localStorage.removeItem('airshare_user_role_' + targetCode);
        departedMemberIdsRef.current.add(currentMember.id);
        // Explicitly notify server that member left so count drops immediately!
        fetch(`/api/rooms/${targetCode}/leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: currentMember.id }),
        }).catch(() => {});
        leaveMemberInFirestore(targetCode, currentMember.id).catch(() => {});
      } catch {}
      addToast('Left Room', `You have left room ${targetCode}. The sender's room remains active.`, 'info');
      return;
    }

    // SENDER: Terminates ONLY this specific room in Firestore & server, immediately disconnecting all receivers and clearing state
    setShowEndSessionModal(false);
    setRoomCodeToEnd(null);
    notifySessionEnded(targetCode, 'sender');
    try {
      localStorage.setItem('airshare_ended_' + targetCode, Date.now().toString());
      localStorage.removeItem('airshare_is_host_' + targetCode);
      sessionStorage.removeItem('airshare_is_host_' + targetCode);
      localStorage.removeItem('airshare_user_role_' + targetCode);
      localStorage.removeItem('airshare_cached_room_' + targetCode);
      localStorage.removeItem('airshare_active_room_code');
    } catch {}

    // Remove this room from hosted rooms list immediately
    const remainingHosted = removeHostedRoom(targetCode);
    setHostedRooms(remainingHosted);
    if (activeRoom?.code === targetCode) {
      setActiveRoom(null);
      setStep('folder');
      updateUrlCode();
    }

    // Delete from Firestore & Backend API concurrently in background
    Promise.allSettled([
      endRoomInFirestore(targetCode),
      fetch(`/api/rooms/${targetCode}`, { method: 'DELETE' }),
    ]).catch((e) => console.warn(`Server/Firestore delete room error for ${targetCode}:`, e));

    addToast(
      'Session Ended',
      `Room ${targetCode} session ended. All participants have been disconnected.`,
      'info'
    );
  };

  // End active session and immediately start creating a new room
  const handleEndSessionAndCreateNew = async (codeToEnd?: string) => {
    const code = codeToEnd || activeRoom?.code;
    if (code) {
      try {
        localStorage.setItem('airshare_ended_' + code, Date.now().toString());
        localStorage.removeItem('airshare_is_host_' + code);
        sessionStorage.removeItem('airshare_is_host_' + code);
        localStorage.removeItem('airshare_user_role_' + code);
        localStorage.removeItem('airshare_cached_room_' + code);
        localStorage.removeItem('airshare_active_room_code');
        removeHostedRoom(code);
      } catch {}

      Promise.allSettled([
        endRoomInFirestore(code),
        fetch(`/api/rooms/${code}`, { method: 'DELETE' }),
      ]).catch(() => {});
    }
    setActiveRoom(null);
    setGeneratedCode('');
    setStep('code');
    updateUrlCode();
    addToast('Previous Room Ended', 'Current session closed. You can now create a new room!', 'info');
  };

  // Switch or Resume a specific Room
  const handleResumeRoom = async (codeToOpen?: string) => {
    const targetCode = codeToOpen ? codeToOpen.trim().toUpperCase() : activeRoom?.code;
    if (!targetCode) {
      setStep('code');
      return;
    }

    // Clear any past ended markers for this room
    try {
      localStorage.removeItem('airshare_ended_' + targetCode);
      sessionStorage.removeItem('airshare_ended_' + targetCode);
    } catch {}

    const hostSummary = hostedRooms.find((r) => r.code === targetCode);
    const cached = getInitialCachedRoom(targetCode);
    const isHostOnThisDevice =
      Boolean(currentUser && (hostSummary?.hostUserId === currentUser.uid || (currentUser.email && hostSummary?.hostEmail === currentUser.email))) ||
      sessionStorage.getItem('airshare_is_host_' + targetCode) === 'true' ||
      localStorage.getItem('airshare_user_role_' + targetCode) === 'sender' ||
      hostedRooms.some((r) => r.code === targetCode) ||
      getHostedRooms().some((r) => r.code === targetCode);

    // If not hosted locally or cached, verify room existence FIRST before opening room view
    let verifiedRoomData: Room | null = null;
    if (!isHostOnThisDevice && !cached && !hostSummary) {
      try {
        const res = await fetch(`/api/rooms/${targetCode}`);
        if (res.ok) {
          const data = await res.json();
          if (data && !data.isEnded) {
            verifiedRoomData = data.code ? data : (data.room || data);
          }
        }
      } catch {}
      if (!verifiedRoomData) {
        verifiedRoomData = await getRoomFromFirestore(targetCode).catch(() => null);
      }
      if (!verifiedRoomData) {
        addToast('Room Not Found', `Room #${targetCode} does not exist. Please verify the 6-digit code or ask the host.`, 'error');
        setActiveRoom(null);
        setStep('folder');
        updateUrlCode();
        return;
      }
    }

    const role: 'sender' | 'receiver' = isHostOnThisDevice ? 'sender' : (getInitialRole(targetCode) || 'receiver');
    setUserRole(role);
    userRoleRef.current = role;

    try {
      if (isHostOnThisDevice) {
        sessionStorage.setItem('airshare_is_host_' + targetCode, 'true');
        localStorage.setItem('airshare_is_host_' + targetCode, 'true');
      }
      sessionStorage.setItem('airshare_user_role_' + targetCode, role);
      localStorage.setItem('airshare_user_role_' + targetCode, role);
      localStorage.setItem('airshare_active_room_code', targetCode);
    } catch {}

    const fallback: Room = {
      code: targetCode,
      roomName: hostSummary?.roomName || verifiedRoomData?.roomName || `Room #${targetCode}`,
      isPaused: false,
      isEnded: false,
      allowMemberUploads: hostSummary ? true : (verifiedRoomData?.allowMemberUploads ?? false),
      createdAt: hostSummary?.createdAt || verifiedRoomData?.createdAt || Date.now(),
      updatedAt: hostSummary?.updatedAt || verifiedRoomData?.updatedAt || Date.now(),
      files: verifiedRoomData?.files || [],
      hostUserId: hostSummary?.hostUserId || verifiedRoomData?.hostUserId || currentUser?.uid,
      hostEmail: hostSummary?.hostEmail || verifiedRoomData?.hostEmail || currentUser?.email || undefined,
      members: verifiedRoomData?.members || (isHostOnThisDevice
        ? [{ id: currentMember.id, name: currentMember.name, color: currentMember.color, isHost: true, joinedAt: Date.now(), canUpload: true }]
        : [{ id: 'host', name: 'Host', color: 'sky', isHost: true, joinedAt: Date.now() }]),
    };

    const initialRoom: Room = {
      ...(verifiedRoomData || cached || fallback),
      isEnded: false,
    };
    setActiveRoom(initialRoom);
    activeRoomRef.current = initialRoom;
    setStep('upload');
    updateUrlCode(targetCode);

    // Notify backend and reactivate room in background
    fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: targetCode,
        isJoin: !isHostOnThisDevice,
        roomName: initialRoom.roomName,
        allowMemberUploads: initialRoom.allowMemberUploads,
        hostId: isHostOnThisDevice ? currentMember.id : undefined,
        hostName: isHostOnThisDevice ? currentMember.name : undefined,
        hostUserId: currentUser?.uid || auth.currentUser?.uid,
        hostEmail: currentUser?.email || auth.currentUser?.email || undefined,
      }),
    }).catch(() => {});

    try {
      let roomData: Room | null = null;
      try {
        const data = await safeFetchJson<any>(`/api/rooms/${targetCode}`);
        if (data && (data.isEnded || data.status === 410)) {
          // Room expired (> 5 minutes host absence with 0 files)
          removeHostedRoom(targetCode);
          try {
            localStorage.removeItem('airshare_cached_room_' + targetCode);
            localStorage.removeItem('airshare_active_room_code');
            localStorage.setItem('airshare_ended_' + targetCode, 'true');
          } catch {}
          setActiveRoom(null);
          setStep('folder');
          updateUrlCode();
          addToast(
            'Empty Room Expired',
            data.error || `Room #${targetCode} was closed because no files were uploaded within 5 minutes.`,
            'info'
          );
          return;
        }
        if (data) {
          roomData = data.code ? data : (data.room || data);
        }
      } catch (fetchErr) {
        console.warn('Backend fetch room notice:', fetchErr);
      }

      if (!roomData) {
        roomData = await getRoomFromFirestore(targetCode).catch(() => null);
      }

      if (roomData && roomData.code) {
        const cleanRoom = { ...roomData, isEnded: false };
        setActiveRoom((prev) => (prev && prev.code === targetCode ? { ...prev, ...cleanRoom } : cleanRoom));
        activeRoomRef.current = cleanRoom;
      }
    } catch (err) {
      console.warn('Could not refresh resumed room data:', err);
    }
  };

  // Navigate back to Folder / Dashboard without terminating the session
  const handleGoBackToFolder = () => {
    setStep('folder');
  };

  // Create or Join Room
  const handleJoinOrCreateRoom = async (
    codeToJoin?: string,
    nickname?: string,
    colorId?: string,
    asSender = false,
    allowUploadsOption?: boolean,
    customRoomName?: string,
    enteredPassword?: string
  ) => {
    setIsLoading(true);
    setCodeError(null);
    const cleanCode = codeToJoin ? codeToJoin.trim().toUpperCase() : undefined;
    const isReceiverJoin = Boolean(codeToJoin) && !asSender;
    const cleanRoomName = customRoomName?.trim() || undefined;

    const assignedRole: 'sender' | 'receiver' = isReceiverJoin ? 'receiver' : 'sender';
    setUserRole(assignedRole);
    if (cleanCode) {
      try {
        if (!isReceiverJoin) {
          localStorage.setItem('airshare_is_host_' + cleanCode, 'true');
          sessionStorage.setItem('airshare_is_host_' + cleanCode, 'true');
        }
        sessionStorage.setItem('airshare_user_role_' + cleanCode, assignedRole);
        localStorage.setItem('airshare_user_role_' + cleanCode, assignedRole);
        localStorage.setItem('airshare_terms_accepted', 'true');
      } catch {}
    }

    // Update active profile
    let myMemberProfile = currentMember;
    if (!isReceiverJoin) {
      myMemberProfile = {
        id: 'host',
        name: 'Host',
        color: 'cream',
      };
      setCurrentMember(myMemberProfile);
      currentMemberRef.current = myMemberProfile;
      saveStoredMemberProfile(myMemberProfile);
    } else {
      const receiverName = nickname?.trim()
        ? nickname.trim()
        : (currentMember.name || getRandomNickname());
      const receiverColor = colorId && colorId !== 'sky'
        ? colorId
        : (currentMember.color && currentMember.color !== 'sky' ? currentMember.color : 'purple');

      const receiverId = (currentMember.id && currentMember.id !== 'host')
        ? currentMember.id
        : `m_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;

      myMemberProfile = {
        id: receiverId,
        name: receiverName,
        color: receiverColor,
      };
      setCurrentMember(myMemberProfile);
      currentMemberRef.current = myMemberProfile;
      saveStoredMemberProfile(myMemberProfile);
    }

    const safetyTimeout = setTimeout(() => {
      setIsLoading(false);
    }, 4500);

    try {
      // 1. Instant entry for host if room is cached locally on this device
      if (!isReceiverJoin && cleanCode) {
        const cached = getInitialCachedRoom(cleanCode);
        if (cached && !cached.isEnded) {
          const roomWithHost: Room = {
            ...cached,
            roomName: cleanRoomName || cached.roomName || `Room #${cleanCode}`,
            allowMemberUploads: allowUploadsOption !== undefined ? allowUploadsOption : Boolean(cached.allowMemberUploads),
            members: [
              ...(cached.members || []).filter((m) => m.id !== 'host'),
              {
                id: 'host',
                name: myMemberProfile.name || 'Host',
                color: myMemberProfile.color || 'cream',
                isHost: true,
                joinedAt: Date.now(),
                canUpload: true,
              },
            ],
          };

          setActiveRoom(roomWithHost);
          setCodeError(null);
          setStep('upload');
          updateUrlCode(cleanCode);
          clearTimeout(safetyTimeout);
          setIsLoading(false);

          try {
            sessionStorage.setItem('airshare_auth_' + cleanCode, 'true');
            localStorage.setItem('airshare_auth_' + cleanCode, 'true');
            localStorage.setItem('airshare_active_room_code', cleanCode);
            localStorage.setItem('airshare_user_role_' + cleanCode, 'sender');
            sessionStorage.setItem('airshare_user_role_' + cleanCode, 'sender');
            localStorage.setItem('airshare_is_host_' + cleanCode, 'true');
            sessionStorage.setItem('airshare_is_host_' + cleanCode, 'true');
          } catch {}

          // Ensure backend and Firestore know host has entered
          safeFetchJson('/api/rooms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              code: cleanCode,
              isJoin: false,
              roomName: roomWithHost.roomName,
              allowMemberUploads: roomWithHost.allowMemberUploads,
              hostId: myMemberProfile.id,
              hostName: myMemberProfile.name,
              hostColor: myMemberProfile.color,
              hostUserId: currentUser?.uid || auth.currentUser?.uid,
              hostEmail: currentUser?.email || auth.currentUser?.email || undefined,
              files: roomWithHost.files || [],
            }),
          }).catch(() => {});

          createOrUpdateRoomInFirestore(roomWithHost).catch(() => {});
          return;
        }
      }

      // 2. Query Server and Firestore in parallel for robust cross-device sync
      const [serverResult, firestoreResult] = await Promise.allSettled([
        !isStaticDeployment() && cleanCode
          ? safeFetchJson<any>('/api/rooms', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                code: cleanCode,
                isJoin: isReceiverJoin,
                password: enteredPassword,
                allowMemberUploads: isReceiverJoin ? undefined : (allowUploadsOption !== undefined ? allowUploadsOption : false),
                hostId: isReceiverJoin ? undefined : myMemberProfile.id,
                hostName: isReceiverJoin ? undefined : myMemberProfile.name,
                hostColor: isReceiverJoin ? undefined : myMemberProfile.color,
                hostUserId: isReceiverJoin ? undefined : (currentUser?.uid || auth.currentUser?.uid),
                hostEmail: isReceiverJoin ? undefined : (currentUser?.email || auth.currentUser?.email || undefined),
                roomName: isReceiverJoin ? undefined : cleanRoomName,
              }),
            })
          : Promise.resolve(null),
        cleanCode ? getRoomFromFirestore(cleanCode).catch(() => null) : Promise.resolve(null),
      ]);

      let serverData = serverResult.status === 'fulfilled' ? serverResult.value : null;
      let firestoreRoom = firestoreResult.status === 'fulfilled' ? firestoreResult.value : null;

      if (serverData && isReceiverJoin && (serverData.status === 401 || serverData.requiresPassword || (serverData.error && serverData.error.toLowerCase().includes('password')))) {
        setPendingJoinData({
          code: cleanCode || '',
          nickname,
          colorId,
          asSender,
          allowUploadsOption,
          customRoomName,
        });
        setPasswordModalError(enteredPassword ? 'Incorrect room password. Please try again.' : null);
        setShowJoinPasswordModal(true);
        setIsLoading(false);
        clearTimeout(safetyTimeout);
        return;
      }

      let roomToProcess: Room | null = null;

      if (serverData && !serverData.error && (serverData.room || serverData.code)) {
        const data = serverData;
        roomToProcess = data.room || (data.code ? data : null);
      }
      if (!roomToProcess && firestoreRoom) {
        roomToProcess = { ...firestoreRoom, isEnded: false };
      }

      if (!roomToProcess) {
        if (isReceiverJoin) {
          throw new Error('Room not found. Please verify the 6-digit code or ask the host.');
        }
        const targetCode = cleanCode || generateRoomCode();
        const assignedRoomName = cleanRoomName || `Room #${targetCode}`;
        const cached = getInitialCachedRoom(targetCode);
        const existingFiles = (cached?.files && cached.files.length > 0)
          ? cached.files
          : (activeRoom?.code === targetCode ? activeRoom.files : []);

        roomToProcess = {
          code: targetCode,
          roomName: assignedRoomName,
          isPaused: false,
          isEnded: false,
          createdAt: cached?.createdAt || Date.now(),
          updatedAt: Date.now(),
          allowMemberUploads: allowUploadsOption !== undefined ? allowUploadsOption : (cached?.allowMemberUploads ?? true),
          hostId: isReceiverJoin ? 'host' : myMemberProfile.id,
          hostName: isReceiverJoin ? 'Host' : myMemberProfile.name,
          members: [
            {
              id: myMemberProfile.id,
              name: myMemberProfile.name,
              color: myMemberProfile.color,
              isHost: !isReceiverJoin,
              joinedAt: Date.now(),
              canUpload: true,
            },
          ],
          files: existingFiles,
        };
        createOrUpdateRoomInFirestore(roomToProcess).catch((e) =>
          console.warn('Firestore room initial sync notice:', e)
        );
      }

      const room: Room = roomToProcess;

      try {
        sessionStorage.setItem('airshare_auth_' + room.code, 'true');
        localStorage.setItem('airshare_auth_' + room.code, 'true');
      } catch {}

      // Check Password Protection
      if (isReceiverJoin && room.isPasswordProtected) {
        const expectedPwd = String(room.roomPassword || '').trim();
        const givenPwd = String(enteredPassword || '').trim();

        if (expectedPwd && givenPwd !== expectedPwd) {
          setPendingJoinData({
            code: cleanCode || '',
            nickname,
            colorId,
            asSender,
            allowUploadsOption,
            customRoomName,
          });
          setPasswordModalError(enteredPassword ? 'Incorrect room password. Please try again.' : null);
          setShowJoinPasswordModal(true);
          setIsLoading(false);
          clearTimeout(safetyTimeout);
          return;
        }
      }

      const assignedRoomName = room.roomName || cleanRoomName || `Room #${room.code}`;
      const baseMembers = (room.members || []).filter((m) => m.id !== myMemberProfile.id);
      const roomMembers = [
        ...baseMembers,
        {
          id: myMemberProfile.id,
          name: myMemberProfile.name,
          color: myMemberProfile.color,
          isHost: !isReceiverJoin,
          joinedAt: Date.now(),
        },
      ];

      const roomWithMember: Room = {
        ...room,
        roomName: assignedRoomName,
        allowMemberUploads: isReceiverJoin
          ? (room.allowMemberUploads !== undefined ? Boolean(room.allowMemberUploads) : false)
          : (allowUploadsOption !== undefined ? allowUploadsOption : (room.allowMemberUploads !== undefined ? Boolean(room.allowMemberUploads) : false)),
        members: roomMembers,
      };

      setActiveRoom(roomWithMember);
      setCodeError(null);
      setStep('upload');

      if (isReceiverJoin) {
        if (roomWithMember.allowMemberUploads) {
          setShowFolderSetupModal(true);
        }
        joinMemberInFirestore(roomWithMember.code, {
          ...myMemberProfile,
          isHost: false,
        }).catch((e) => console.warn('Member join warning:', e));

        safeFetchJson(`/api/rooms/${roomWithMember.code}/members`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...myMemberProfile,
            isHost: false,
            allowMemberUploads: roomWithMember.allowMemberUploads,
          }),
        }).catch(() => {});
      }

      try {
        localStorage.setItem('airshare_active_room_code', roomWithMember.code);
        localStorage.setItem('airshare_user_role_' + roomWithMember.code, assignedRole);
        if (!isReceiverJoin) {
          localStorage.setItem('airshare_is_host_' + roomWithMember.code, 'true');
          sessionStorage.setItem('airshare_is_host_' + roomWithMember.code, 'true');
          sessionStorage.setItem('airshare_user_role_' + roomWithMember.code, 'sender');
        }
      } catch {}
      updateUrlCode(roomWithMember.code);
      return;

    } catch (err: any) {
      console.warn('Notice connecting to room:', err?.message || err);

      const isNotFound =
        err?.message?.toLowerCase().includes('no room found') ||
        err?.message?.toLowerCase().includes('not found') ||
        err?.message?.toLowerCase().includes('does not exist');



      const finalMsg = isNotFound ? 'Room does not exist. Please check the code.' : (err?.message || 'Room does not exist');

      if (isReceiverJoin) {
        setCodeError(finalMsg);
        setStep('code');
        addToast(
          'Room Does Not Exist',
          codeToJoin
            ? `Room "${codeToJoin}" does not exist. Please check the code.`
            : 'Room does not exist. Please check the code.',
          'error'
        );
      } else {
        addToast('Connection Error', err?.message || 'Could not create room', 'error');
      }
    } finally {
      clearTimeout(safetyTimeout);
      setIsLoading(false);
    }
  };

  // Toggle Member Uploads Handler (Host only)
  const handleToggleMemberUploads = () => {
    if (!activeRoom || userRole === 'receiver') return;
    const isCurrentlyOn = Boolean(activeRoom.allowMemberUploads);

    if (isCurrentlyOn) {
      // Show warning confirmation modal before turning OFF
      setShowDisableMemberUploadsModal(true);
    } else {
      // Turn ON directly
      executeSetMemberUploads(true);
    }
  };

  const handleConfirmDisableMemberUploads = async () => {
    setShowDisableMemberUploadsModal(false);
    await executeSetMemberUploads(false, true);
  };

  const executeSetMemberUploads = async (newAllowance: boolean, removeMemberFiles: boolean = true) => {
    const currentRoom = activeRoomRef.current || activeRoom;
    if (!currentRoom || userRole === 'receiver') return;
    lastMemberUploadsToggleRef.current = { time: Date.now(), value: newAllowance };
    try {
      let persistedDeletedIds = new Set<string>();
      try {
        const rawDel = localStorage.getItem('airshare_deleted_files_' + currentRoom.code);
        if (rawDel) {
          const parsed = JSON.parse(rawDel);
          if (Array.isArray(parsed)) parsed.forEach((id: string) => persistedDeletedIds.add(id));
        }
      } catch {}

      // Identify member files to purge when turning group OFF
      const memberFilesToDelete = (!newAllowance)
        ? (currentRoom.files || []).filter((f) => !isHostFile(f, currentRoom))
        : [];

      // Collect all identifiers for deleted member files
      const newDeletedIds: string[] = [];
      for (const f of memberFilesToDelete) {
        if (f.id) newDeletedIds.push(f.id);
        if (f.downloadUrl) newDeletedIds.push(f.downloadUrl);
        if (f.storagePath) newDeletedIds.push(f.storagePath);
        if (f.name && f.size) newDeletedIds.push(`${f.name}_${f.size}`);
        deletedFileIdsRef.current.add(f.id);
        persistedDeletedIds.add(f.id);
      }

      try {
        const rawDel = localStorage.getItem('airshare_deleted_files_' + currentRoom.code);
        const parsed = rawDel ? JSON.parse(rawDel) : [];
        const merged = Array.from(new Set([...parsed, ...newDeletedIds]));
        localStorage.setItem('airshare_deleted_files_' + currentRoom.code, JSON.stringify(merged));
      } catch {}

      const allDeletedIds = Array.from(new Set([
        ...Array.from(deletedFileIdsRef.current),
        ...Array.from(persistedDeletedIds),
        ...newDeletedIds,
      ]));

      // Guarantee no deleted file is ever included in keptFiles, and when newAllowance is false strictly keep host files
      const keptFiles = (!newAllowance)
        ? (currentRoom.files || []).filter((f) => isHostFile(f, currentRoom) && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id))
        : (currentRoom.files || []).filter((f) => !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id));

      const keptMembers = (!newAllowance)
        ? (currentRoom.members || []).filter((m) => m.isHost || m.id === 'host' || (currentRoom.hostId && m.id === currentRoom.hostId))
        : (currentRoom.members || []);
      const removedCount = (currentRoom.files?.length || 0) - keptFiles.length;

      setActiveRoom((prev) => (prev ? { ...prev, allowMemberUploads: newAllowance, files: keptFiles, members: keptMembers } : null));
      activeRoomRef.current = {
        ...currentRoom,
        allowMemberUploads: newAllowance,
        files: keptFiles,
        members: keptMembers,
        updatedAt: Date.now(),
      };

      try {
        if (newAllowance) {
          localStorage.setItem(`airshare_locked_allow_member_uploads_${currentRoom.code}`, 'true');
          localStorage.removeItem(`airshare_explicit_disabled_${currentRoom.code}`);
        } else {
          localStorage.removeItem(`airshare_locked_allow_member_uploads_${currentRoom.code}`);
          localStorage.setItem(`airshare_explicit_disabled_${currentRoom.code}`, 'true');
        }
      } catch {}

      // 1. Post to local BroadcastChannel for zero-latency cross-tab sync
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const bc = new BroadcastChannel('airshare_session_sync');
          bc.postMessage({
            type: 'ROOM_UPDATED',
            code: currentRoom.code,
            allowMemberUploads: newAllowance,
            files: keptFiles,
            members: keptMembers,
            deletedFileIds: allDeletedIds,
          });
          bc.close();
        }
      } catch {}

      // 2. Immediately notify server so SSE pushes update to all devices instantly
      await fetch(`/api/rooms/${currentRoom.code}/allow-uploads`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allowMemberUploads: newAllowance,
          removeMemberFiles: true,
          files: keptFiles,
          deletedFileIds: allDeletedIds,
        }),
      }).catch((e) => console.warn('Server toggle notice:', e));

      // 3. Sync to Firestore
      await toggleMemberUploadsInFirestore(currentRoom.code, newAllowance, keptFiles, keptMembers).catch((e) =>
        console.warn('Firestore toggle notice:', e)
      );

      if (newAllowance) {
        addToast(
          'Collaborative Uploads Enabled',
          'Room members can now drop and upload files into their folders.',
          'info'
        );
      } else {
        addToast(
          'Uploads Restricted to Host',
          removedCount > 0
            ? `Member uploads disabled. ${removedCount} file${removedCount === 1 ? '' : 's'} in member folders were removed.`
            : 'Member uploads disabled. Room members can now only download files.',
          'info'
        );
        setShowFolderSetupModal(false);
      }
    } catch (err) {
      console.warn('Could not toggle member uploads:', err);
    }
  };

  // Toggle Single Member's Upload Permission (Host only)
  const handleToggleSingleMemberUpload = async (memberId: string, canUpload: boolean) => {
    if (!activeRoom || userRole === 'receiver') return;
    try {
      const targetMember = (activeRoom.members || []).find((m) => m.id === memberId);
      const memberName = targetMember?.name || 'Member';

      setActiveRoom((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          members: (prev.members || []).map((m) => {
            if (m.id === memberId) {
              return { ...m, canUpload };
            }
            return m;
          }),
        };
      });

      await updateMemberUploadPermissionInFirestore(activeRoom.code, memberId, canUpload);
      fetch(`/api/rooms/${activeRoom.code}/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canUpload }),
      }).catch(() => {});
      addToast(
        canUpload ? 'Member Upload Enabled' : 'Member Upload Disabled',
        canUpload
          ? `${memberName} can now upload files.`
          : `${memberName}'s upload access is disabled. Their upload button is now hidden.`,
        canUpload ? 'success' : 'warning'
      );
    } catch (err) {
      console.warn('Could not toggle single member upload:', err);
    }
  };

  // Delete specific member folder & all their files (Host only)
  const handleDeleteMemberFolder = async (memberId: string) => {
    if (!activeRoom || userRole === 'receiver') return;
    try {
      const targetMember = (activeRoom.members || []).find((m) => m.id === memberId);
      const memberName = targetMember?.name || 'Member';

      setActiveRoom((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          files: prev.files.filter((f) => f.uploaderId !== memberId),
          members: (prev.members || []).filter((m) => m.id !== memberId),
        };
      });

      await deleteMemberFilesFromFirestore(activeRoom.code, memberId);
      fetch(`/api/rooms/${activeRoom.code}/members/${memberId}`, {
        method: 'DELETE',
      }).catch(() => {});

      // Cross-tab broadcast to instantly remove folder across devices/tabs
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const channel = new BroadcastChannel('airshare_session_sync');
          channel.postMessage({
            type: 'MEMBER_DELETED',
            code: activeRoom.code,
            memberId,
          });
          channel.close();
        }
      } catch {}

      addToast(
        'Folder Deleted',
        `Deleted ${memberName}'s folder and removed their uploaded files.`,
        'info'
      );
    } catch (err) {
      console.warn('Could not delete member folder:', err);
    }
  };

  // Cross-tab broadcast channel & local storage listener for real-time kick
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        channel = new BroadcastChannel('airshare_session_sync');
        channel.onmessage = (event) => {
          const { type, oldCode, code, memberId } = event.data || {};
          if (
            type === 'MEMBER_DELETED' &&
            activeRoomRef.current?.code === code &&
            memberId
          ) {
            setActiveRoom((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                files: prev.files.filter((f) => f.uploaderId !== memberId),
                members: (prev.members || []).filter((m) => m.id !== memberId),
              };
            });
            if (userRole === 'receiver' && currentMember?.id === memberId) {
              try {
                localStorage.removeItem(`airshare_folder_setup_${code}`);
              } catch {}
              addToast('Folder Deleted', 'The host has deleted your personal folder and files.', 'warning');
            }
          }

          if (
            type === 'MEMBER_UPDATED' &&
            activeRoomRef.current?.code === code &&
            event.data?.member
          ) {
            const updated = event.data.member;
            setActiveRoom((prev) => {
              if (!prev) return null;
              const existing = prev.members || [];
              const idx = existing.findIndex((m) => m.id === updated.id);
              const newMembers =
                idx >= 0
                  ? existing.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
                  : [
                      ...existing,
                      {
                        ...updated,
                        isHost: false,
                        joinedAt: Date.now(),
                        canUpload: true,
                      },
                    ];
              return {
                ...prev,
                members: newMembers,
              };
            });
          }

          if (
            type === 'FILE_DELETED' &&
            activeRoomRef.current?.code === code &&
            event.data?.fileId
          ) {
            const delFileId = event.data.fileId;
            deletedFileIdsRef.current.add(delFileId);
            try {
              const deletedList = JSON.parse(localStorage.getItem('airshare_deleted_files_' + code) || '[]');
              if (!deletedList.includes(delFileId)) {
                deletedList.push(delFileId);
                localStorage.setItem('airshare_deleted_files_' + code, JSON.stringify(deletedList));
              }
            } catch {}
            setActiveRoom((prev) => {
              if (!prev || prev.code !== code) return prev;
              return {
                ...prev,
                files: prev.files.filter((f) => f.id !== delFileId),
                updatedAt: Date.now(),
              };
            });
          }

          if (
            type === 'ROOM_UPDATED' &&
            activeRoomRef.current?.code === code &&
            event.data?.allowMemberUploads !== undefined
          ) {
            const newAllowance = Boolean(event.data.allowMemberUploads);
            if (Array.isArray(event.data.deletedFileIds)) {
              event.data.deletedFileIds.forEach((id: string) => {
                if (typeof id === 'string') deletedFileIdsRef.current.add(id);
              });
            }
            try {
              if (newAllowance) {
                localStorage.setItem(`airshare_locked_allow_member_uploads_${code}`, 'true');
              } else {
                localStorage.removeItem(`airshare_locked_allow_member_uploads_${code}`);
              }
            } catch {}

            if (!newAllowance) {
              setShowFolderSetupModal(false);
            }
            setActiveRoom((prev) => {
              if (!prev) return null;

              let persistedDeletedIds = new Set<string>();
              try {
                const rawDel = localStorage.getItem('airshare_deleted_files_' + code);
                if (rawDel) {
                  const parsed = JSON.parse(rawDel);
                  if (Array.isArray(parsed)) parsed.forEach((id: string) => persistedDeletedIds.add(id));
                }
              } catch {}

              let updatedFiles = prev.files;
              if (Array.isArray(event.data.files)) {
                updatedFiles = event.data.files.filter((f: any) => f && f.id && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id));
              }
              if (!newAllowance) {
                updatedFiles = updatedFiles.filter((f) => isHostFile(f, prev) && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id));
              } else {
                updatedFiles = updatedFiles.filter((f) => !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id));
              }

              let updatedMembers = prev.members;
              if (Array.isArray(event.data.members)) {
                updatedMembers = event.data.members;
              } else if (!newAllowance) {
                updatedMembers = (prev.members || []).filter((m) => m.isHost || m.id === 'host' || (prev.hostId && m.id === prev.hostId));
              }

              return {
                ...prev,
                allowMemberUploads: newAllowance,
                files: updatedFiles,
                members: updatedMembers,
              };
            });
          }

          if (
            type === 'FILES_UPDATED' &&
            activeRoomRef.current?.code === code &&
            Array.isArray(event.data?.files)
          ) {
            let persistedDeletedIds = new Set<string>();
            try {
              const rawDel = localStorage.getItem('airshare_deleted_files_' + code);
              if (rawDel) {
                const parsed = JSON.parse(rawDel);
                if (Array.isArray(parsed)) parsed.forEach((id: string) => persistedDeletedIds.add(id));
              }
            } catch {}
            setActiveRoom((prev) => {
              if (!prev || prev.code !== code) return prev;
              const incomingFiles = event.data.files.filter((f: any) => f && f.id && !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id));
              const localUploadingMap = new Map<string, FileItem>();
              for (const f of prev.files) {
                if (f.isUploading || activeUploadingFilesRef.current.has(f.id) || clientUploadingIdsRef.current.has(f.id)) {
                  localUploadingMap.set(f.id, f);
                }
              }

              const mergedFiles = incomingFiles.map((inc: FileItem) => {
                const localUp = localUploadingMap.get(inc.id);
                if (localUp && localUp.isUploading) {
                  return { ...inc, ...localUp };
                }
                return inc;
              });

              for (const [id, localUp] of localUploadingMap.entries()) {
                if (!mergedFiles.some((m: FileItem) => m.id === id)) {
                  mergedFiles.unshift(localUp);
                }
              }

              return {
                ...prev,
                files: mergedFiles,
              };
            });
          }

          if (
            (type === 'SESSION_ENDED' && (!code || activeRoomRef.current?.code === code)) ||
            (type === 'ROOM_REGENERATED' && (!oldCode || activeRoomRef.current?.code === oldCode))
          ) {
            if (userRoleRef.current === 'receiver') {
              handleRoomEndedByOther('The room session was ended by the host.');
            }
          }
        };
      }
    } catch (e) {
      console.debug('BroadcastChannel error', e);
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith('airshare_ended_') && e.newValue) {
        const endedCode = e.key.replace('airshare_ended_', '');
        if (!endedCode || activeRoomRef.current?.code === endedCode) {
          if (userRoleRef.current === 'receiver') {
            handleRoomEndedByOther('The room session was ended by the host.');
          }
        }
      }
    };

    window.addEventListener('storage', handleStorage);

    return () => {
      channel?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, [userRole]);

  // P2P WebRTC connection for direct zero-latency transfer
  useEffect(() => {
    if (!activeRoom?.code) {
      p2pManagerRef.current?.cleanup();
      p2pManagerRef.current = null;
      setP2pStatus('disconnected');
      return;
    }

    const currentCode = activeRoom.code;
    const p2p = new P2PTransferManager({
      onStatusChange: (status) => {
        setP2pStatus(status);
        if (status === 'connected' && userRole === 'sender') {
          // Proactively send cached files to connected receiver
          localFilesMapRef.current.forEach((file, fileId) => {
            p2p.sendFile(fileId, file);
          });
        }
      },
      onFileRequested: (fileId) => {
        return localFilesMapRef.current.get(fileId);
      },
      onFileReceived: (fileId, blob) => {
        const blobUrl = URL.createObjectURL(blob);
        blobUrlCacheRef.current.set(fileId, blobUrl);
        setActiveRoom((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            files: prev.files.map((f) =>
              f.id === fileId ? { ...f, blobUrl, isTransferring: false, transferProgress: 100 } : f
            ),
          };
        });
        addToast('File Synced', 'Direct peer transfer completed successfully', 'success');
      },
      onFileTransferProgress: (fileId, pct) => {
        setActiveRoom((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            files: prev.files.map((f) =>
              f.id === fileId ? { ...f, isTransferring: pct < 100, transferProgress: pct } : f
            ),
          };
        });
      },
    });

    p2p.init(currentCode, userRole);
    p2pManagerRef.current = p2p;

    return () => {
      p2p.cleanup();
    };
  }, [activeRoom?.code, userRole]);

  // Real-Time Firestore Subscription for Active Room
  useEffect(() => {
    if (!activeRoom?.code) return;
    const currentCode = activeRoom.code;

    const unsubscribeFirestore = subscribeToRoom(
      currentCode,
      (firestoreRoom) => {
        if (!activeRoomRef.current || activeRoomRef.current.code !== currentCode) return;

        if (firestoreRoom.isEnded) {
          if (userRoleRef.current === 'receiver') {
            handleRoomEndedByOther('The room session was ended by the host.');
          }
          return;
        }

        // When member uploads is turned OFF, dismiss any open setup modal immediately
        if (firestoreRoom.allowMemberUploads === false) {
          setShowFolderSetupModal(false);
        }

        setActiveRoom((prev) => {
          if (!prev) return null;

          const fsFilesMap = new Map<string, any>();
          firestoreRoom.files.forEach((f) => {
            if (f.id) fsFilesMap.set(f.id, f);
            if (f.downloadUrl) fsFilesMap.set(f.downloadUrl, f);
            if (f.storagePath) fsFilesMap.set(f.storagePath, f);
            if (f.name && f.size) fsFilesMap.set(`${f.name}_${f.size}`, f);
          });

          let persistedDeletedIds = new Set<string>();
          try {
            const rawDel = localStorage.getItem('airshare_deleted_files_' + currentCode);
            if (rawDel) {
              const parsed = JSON.parse(rawDel);
              if (Array.isArray(parsed)) parsed.forEach(id => persistedDeletedIds.add(id));
            }
          } catch {}

          // Build merged files strictly preserving the EXACT placed order in prev.files
          const mergedFiles: FileItem[] = [];
          const processedIds = new Set<string>();

          // 1. Maintain existing files in their EXACT current positions in prev.files - NEVER MOVE OR DROP!
          for (const prevLocalFile of prev.files) {
            if (deletedFileIdsRef.current.has(prevLocalFile.id) || persistedDeletedIds.has(prevLocalFile.id)) {
              continue;
            }
            const fsFile =
              fsFilesMap.get(prevLocalFile.id) ||
              (prevLocalFile.downloadUrl ? fsFilesMap.get(prevLocalFile.downloadUrl) : undefined) ||
              (prevLocalFile.storagePath ? fsFilesMap.get(prevLocalFile.storagePath) : undefined) ||
              (!prevLocalFile.isUploading && !activeUploadingFilesRef.current.has(prevLocalFile.id) && !clientUploadingIdsRef.current.has(prevLocalFile.id)
                ? fsFilesMap.get(`${prevLocalFile.name}_${prevLocalFile.size}`)
                : undefined);

            const activeUpload = activeUploadingFilesRef.current.get(prevLocalFile.id) || (fsFile ? activeUploadingFilesRef.current.get(fsFile.id) : undefined);
            const isLocalUploading =
              activeUploadingFilesRef.current.has(prevLocalFile.id) ||
              (fsFile ? activeUploadingFilesRef.current.has(fsFile.id) : false) ||
              clientUploadingIdsRef.current.has(prevLocalFile.id) ||
              (fsFile ? clientUploadingIdsRef.current.has(fsFile.id) : false);

            const hasReadyMedia = (item: any) =>
              Boolean(
                item &&
                (item.downloadUrl ||
                  item.dataUrl ||
                  item.isChunkedInFirestore)
              );

            const pickBestDownloadUrl = (a?: string, b?: string): string => {
              if (!a) return b || '';
              if (!b) return a || '';
              if (a.includes('dlToken=')) return a;
              if (b.includes('dlToken=')) return b;
              if (a.startsWith('http') && !a.includes('/api/rooms/')) return a;
              if (b.startsWith('http') && !b.includes('/api/rooms/')) return b;
              return a.startsWith('/') ? a : b;
            };

            const prevCompleted =
              prevLocalFile.isUploading === false &&
              (Number(prevLocalFile.uploadProgress ?? 0) >= 100 || hasReadyMedia(prevLocalFile));
            const fsCompleted =
              Boolean(fsFile) &&
              (fsFile.isUploading === false ||
                Number(fsFile.uploadProgress ?? 0) >= 100 ||
                hasReadyMedia(fsFile));

            const isRemoteUploading =
              !isLocalUploading &&
              !prevCompleted &&
              !fsCompleted &&
              fsFile?.isUploading === true &&
              !fsFile.error;

            const isActivelyUploading = isLocalUploading || isRemoteUploading;

            const computedProgress = isLocalUploading && activeUpload
              ? activeUpload.progress
              : isRemoteUploading
              ? (fsFile?.uploadProgress ?? 0)
              : 100;

            const cachedBlob = blobUrlCacheRef.current.get(prevLocalFile.id);
            const validBlob =
              cachedBlob && cachedBlob.startsWith('blob:')
                ? cachedBlob
                : prevLocalFile?.blobUrl && prevLocalFile.blobUrl.startsWith('blob:')
                ? prevLocalFile.blobUrl
                : undefined;

            processedIds.add(prevLocalFile.id);
            if (prevLocalFile.downloadUrl) processedIds.add(prevLocalFile.downloadUrl);
            if (prevLocalFile.storagePath) processedIds.add(prevLocalFile.storagePath);

            if (fsFile) {
              if (fsFile.downloadUrl) processedIds.add(fsFile.downloadUrl);
              if (fsFile.storagePath) processedIds.add(fsFile.storagePath);
              processedIds.add(fsFile.id);

              const liveBytes = isLocalUploading && activeUpload
                ? activeUpload.bytes
                : isActivelyUploading
                ? Math.max(activeUpload?.bytes ?? 0, prevLocalFile?.uploadedBytes ?? 0)
                : (fsFile.size || prevLocalFile.size);

              mergedFiles.push({
                ...prevLocalFile,
                ...fsFile,
                id: prevLocalFile.id || fsFile.id,
                name: prevLocalFile.name || fsFile.name,
                folderName: fsFile.folderName || prevLocalFile.folderName || undefined,
                downloadUrl: pickBestDownloadUrl(fsFile.downloadUrl, prevLocalFile?.downloadUrl),
                storagePath: fsFile.storagePath || prevLocalFile?.storagePath || '',
                dataUrl: fsFile.dataUrl || prevLocalFile?.dataUrl || undefined,
                isChunkedInFirestore: Boolean(fsFile.isChunkedInFirestore || prevLocalFile?.isChunkedInFirestore),
                blobUrl: validBlob,
                thumbnailUrl:
                  fsFile.thumbnailUrl ||
                  (fsFile.category === 'image' && fsFile.dataUrl ? fsFile.dataUrl : prevLocalFile?.thumbnailUrl || ''),
                isUploading: isActivelyUploading,
                uploadProgress: isActivelyUploading ? computedProgress : 100,
                uploadedBytes: liveBytes,
                uploadSpeed: isActivelyUploading
                  ? (activeUpload?.speed || prevLocalFile?.uploadSpeed)
                  : undefined,
                uploadedAt: prevLocalFile.uploadedAt || fsFile.uploadedAt || Date.now(),
                uploaderId: prevLocalFile.uploaderId || fsFile.uploaderId,
                uploaderName: prevLocalFile.uploaderName || fsFile.uploaderName,
                uploaderColor: prevLocalFile.uploaderColor || fsFile.uploaderColor,
              });
            } else if (!deletedFileIdsRef.current.has(prevLocalFile.id) && !persistedDeletedIds.has(prevLocalFile.id)) {
              // Retain completed local files so folder size and count remain rock solid on receiver side
              processedIds.add(prevLocalFile.id);
              if (prevLocalFile.downloadUrl) processedIds.add(prevLocalFile.downloadUrl);
              if (prevLocalFile.storagePath) processedIds.add(prevLocalFile.storagePath);
              mergedFiles.push(prevLocalFile);
            }
          }

          // 2. Append any incoming files from other peers that are NOT yet in prev.files
          for (const fsFile of firestoreRoom.files) {
            if (
              processedIds.has(fsFile.id) ||
              (fsFile.downloadUrl && processedIds.has(fsFile.downloadUrl)) ||
              (fsFile.storagePath && processedIds.has(fsFile.storagePath)) ||
              deletedFileIdsRef.current.has(fsFile.id) ||
              persistedDeletedIds.has(fsFile.id) ||
              mergedFiles.some(
                (mf) =>
                  mf.id === fsFile.id ||
                  (mf.downloadUrl && fsFile.downloadUrl && mf.downloadUrl === fsFile.downloadUrl) ||
                  (mf.storagePath && fsFile.storagePath && mf.storagePath === fsFile.storagePath) ||
                  (mf.name === fsFile.name && Number(mf.size) === Number(fsFile.size))
              )
            ) {
              continue;
            }
            const cachedBlob = blobUrlCacheRef.current.get(fsFile.id);
            const fsHasReady = Boolean(fsFile.downloadUrl || fsFile.dataUrl || fsFile.isChunkedInFirestore);
            const isFsUploading = !fsHasReady && fsFile.isUploading === true && (fsFile.uploadProgress === undefined || fsFile.uploadProgress < 100);
            mergedFiles.push({
              ...fsFile,
              blobUrl: cachedBlob && cachedBlob.startsWith('blob:') ? cachedBlob : undefined,
              isUploading: isFsUploading,
              uploadProgress: isFsUploading ? (fsFile.uploadProgress ?? 0) : 100,
              uploadedBytes: isFsUploading ? (fsFile.uploadedBytes ?? 0) : fsFile.size,
              uploadSpeed: isFsUploading ? fsFile.uploadSpeed : undefined,
            });
          }

          // Authoritative members list from Firestore
          const prevMembersMap = new Map<string, any>();
          (prev.members || []).forEach((m) => {
            if (m && m.id) prevMembersMap.set(m.id, m);
          });
          const rawFirestoreMembers = (firestoreRoom.members !== undefined ? firestoreRoom.members : (prev.members || []))
            .filter((m: any) => m && m.id && !departedMemberIdsRef.current.has(m.id));

          const prevNonHostIds = (prev.members || []).filter((m: any) => m && !m.isHost && m.id !== 'host').map((m: any) => m.id);
          const newNonHostIds = rawFirestoreMembers.filter((m: any) => m && !m.isHost && m.id !== 'host').map((m: any) => m.id);
          const memberLeft = prevNonHostIds.some((id: string) => !newNonHostIds.includes(id));

          const effectiveFirestoreMembers = rawFirestoreMembers;

          if (effectiveFirestoreMembers.length > 0) {
            lastAuthoritativeCountRef.current = effectiveFirestoreMembers.length;
          }

          const mergedMembers: any[] = effectiveFirestoreMembers.map((m: any) => {
            if (!m || !m.id) return null;
            const existing = prevMembersMap.get(m.id);
            const isMe = m.id === currentMemberRef.current?.id;
            return {
              ...existing,
              ...m,
              name: (isMe ? currentMemberRef.current.name : null) || m.name || existing?.name || 'Member',
              color: (isMe ? currentMemberRef.current.color : null) || m.color || existing?.color || 'purple',
            };
          }).filter(Boolean);

          const fsMemberIds = new Set(effectiveFirestoreMembers.map((m: any) => m && m.id).filter(Boolean));
          (prev.members || []).forEach((prevM: any) => {
            if (
              prevM &&
              prevM.id &&
              !prevM.isHost &&
              prevM.id !== 'host' &&
              !fsMemberIds.has(prevM.id) &&
              !departedMemberIdsRef.current.has(prevM.id)
            ) {
              mergedMembers.push(prevM);
            }
          });

          // Ensure current receiver is preserved in members if active
          if (userRoleRef.current === 'receiver' && currentMemberRef.current?.id) {
            const myId = currentMemberRef.current.id;
            const found = mergedMembers.find((m) => m.id === myId);
            if (!found) {
              const existingMem = prevMembersMap.get(myId);
              mergedMembers.push({
                id: myId,
                name: currentMemberRef.current.name || existingMem?.name || 'My Folder',
                color: currentMemberRef.current.color || existingMem?.color || 'purple',
                isHost: false,
                joinedAt: existingMem?.joinedAt || Date.now(),
                canUpload: existingMem?.canUpload !== false,
              });
            }
          }

          let finalAllowUploads: boolean;
          if (lastMemberUploadsToggleRef.current && (Date.now() - lastMemberUploadsToggleRef.current.time < 5000)) {
            finalAllowUploads = lastMemberUploadsToggleRef.current.value;
          } else {
            finalAllowUploads = firestoreRoom.allowMemberUploads !== undefined
              ? Boolean(firestoreRoom.allowMemberUploads)
              : (typeof window !== 'undefined' && localStorage.getItem('airshare_explicit_disabled_' + currentCode) === 'true'
                ? false
                : Boolean(prev.allowMemberUploads));
          }

          if (finalAllowUploads) {
            try {
              localStorage.setItem('airshare_locked_allow_member_uploads_' + currentCode, 'true');
            } catch {}
          } else {
            try {
              localStorage.removeItem('airshare_locked_allow_member_uploads_' + currentCode);
            } catch {}
          }

          if (userRoleRef.current === 'receiver' && prev.allowMemberUploads !== finalAllowUploads) {
            if (finalAllowUploads) {
              setShowFolderSetupModal(true);
            } else {
              setShowFolderSetupModal(false);
            }
          }

          const resultFiles = mergedFiles.filter(
            (f) => !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id)
          );

          const finalIsPasswordProtected = firestoreRoom.isPasswordProtected !== undefined
            ? Boolean(firestoreRoom.isPasswordProtected)
            : Boolean(prev.isPasswordProtected);

          const finalRoomPassword = firestoreRoom.roomPassword !== undefined && firestoreRoom.roomPassword !== ''
            ? firestoreRoom.roomPassword
            : (prev.roomPassword || '');

          const normUrl = (u?: string) => {
            if (!u) return '';
            try {
              const p = new URL(u, window.location.origin);
              return p.pathname + (p.searchParams.has('dlToken') ? '?dlToken' : '');
            } catch {
              return u.split('?')[0];
            }
          };

          if (
            prev.files.length === resultFiles.length &&
            prev.files.every((f, idx) => {
              const rf = resultFiles[idx];
              return (
                f.id === rf.id &&
                f.uploadProgress === rf.uploadProgress &&
                f.isUploading === rf.isUploading &&
                normUrl(f.downloadUrl) === normUrl(rf.downloadUrl) &&
                Boolean(f.isChunkedInFirestore) === Boolean(rf.isChunkedInFirestore) &&
                f.name === rf.name &&
                f.size === rf.size
              );
            }) &&
            areMembersEquivalent(prev.members, mergedMembers) &&
            prev.allowMemberUploads === finalAllowUploads &&
            prev.isPasswordProtected === finalIsPasswordProtected &&
            prev.roomPassword === finalRoomPassword
          ) {
            return prev;
          }

          return {
            ...firestoreRoom,
            isPaused: firestoreRoom.isPaused,
            allowMemberUploads: finalAllowUploads,
            isPasswordProtected: finalIsPasswordProtected,
            roomPassword: finalRoomPassword,
            customBranding: firestoreRoom.customBranding || prev.customBranding,
            members: mergedMembers,
            files: resultFiles,
          };
        });
      },
      (reason) => {
        if (userRoleRef.current === 'receiver') {
          handleRoomEndedByOther('The room session was ended by the host.');
        }
      },
      (err) => {
        console.debug('Firestore subscription notice (fallback to HTTP polling):', err);
      }
    );

    return () => {
      unsubscribeFirestore();
    };
  }, [activeRoom?.code, userRole, currentMember.name]);

  // Real-Time Multi-Device Sync: Instant Push via Server-Sent Events (SSE) + Polling Fallback
  useEffect(() => {
    if (!activeRoom?.code) return;
    const currentCode = activeRoom.code;
    let isCleanedUp = false;
    let eventSource: EventSource | null = null;
    let sseRetryTimer: any = null;

    // Helper to safely apply room state from either SSE or polling
    const applyServerSync = (serverRoom: any) => {
      if (!serverRoom || isCleanedUp) return;

      if (serverRoom.isEnded) {
        if (userRoleRef.current === 'receiver') {
          handleRoomEndedByOther('The room session was ended by the host.');
        }
        return;
      }

      setActiveRoom((prev) => {
        if (!prev || prev.code !== currentCode) return prev;

        const isLockedOn =
          typeof window !== 'undefined' &&
          localStorage.getItem('airshare_locked_allow_member_uploads_' + currentCode) === 'true';
        const isExplicitOff =
          typeof window !== 'undefined' &&
          localStorage.getItem('airshare_explicit_disabled_' + currentCode) === 'true';

        let newAllowUploads: boolean;
        if (lastMemberUploadsToggleRef.current && (Date.now() - lastMemberUploadsToggleRef.current.time < 5000)) {
          newAllowUploads = lastMemberUploadsToggleRef.current.value;
        } else if (serverRoom.allowMemberUploads !== undefined) {
          newAllowUploads = Boolean(serverRoom.allowMemberUploads);
        } else if (serverRoom.isExplicitToggle === true) {
          newAllowUploads = Boolean(serverRoom.allowMemberUploads);
        } else if (isExplicitOff) {
          newAllowUploads = false;
        } else if (isLockedOn) {
          newAllowUploads = true;
        } else {
          newAllowUploads = Boolean(prev.allowMemberUploads);
        }

        if (newAllowUploads) {
          try {
            localStorage.setItem('airshare_locked_allow_member_uploads_' + currentCode, 'true');
            localStorage.removeItem('airshare_explicit_disabled_' + currentCode);
          } catch {}
        } else {
          try {
            localStorage.removeItem('airshare_locked_allow_member_uploads_' + currentCode);
          } catch {}
        }

        if (userRoleRef.current === 'receiver' && prev.allowMemberUploads !== newAllowUploads) {
          if (newAllowUploads) {
            try {
              localStorage.removeItem(`airshare_folder_setup_${currentCode}`);
            } catch {}
            addToast('Group Mode Enabled', 'Host enabled member uploads. Customize your folder name below!', 'success');
            setShowFolderSetupModal(true);
          } else {
            addToast('Group Mode Disabled', 'Host disabled member uploads. You can now only download files.', 'info');
            setShowFolderSetupModal(false);
          }
        } else if (
          userRoleRef.current === 'receiver' &&
          !newAllowUploads
        ) {
          setShowFolderSetupModal(false);
        }

        let persistedDeletedIds = new Set<string>();
        try {
          const rawDel = localStorage.getItem('airshare_deleted_files_' + currentCode);
          if (rawDel) {
            const parsed = JSON.parse(rawDel);
            if (Array.isArray(parsed)) parsed.forEach((id: string) => persistedDeletedIds.add(id));
          }
        } catch {}

        const serverFiles: any[] = (serverRoom.files || []).filter(
          (f: any) =>
            f &&
            f.id &&
            !deletedFileIdsRef.current.has(f.id) &&
            !persistedDeletedIds.has(f.id) &&
            (!f.downloadUrl || (!deletedFileIdsRef.current.has(f.downloadUrl) && !persistedDeletedIds.has(f.downloadUrl))) &&
            (!f.storagePath || (!deletedFileIdsRef.current.has(f.storagePath) && !persistedDeletedIds.has(f.storagePath))) &&
            (!f.name || !f.size || (!deletedFileIdsRef.current.has(`${f.name}_${f.size}`) && !persistedDeletedIds.has(`${f.name}_${f.size}`)))
        );
        const serverFilesMap = new Map<string, any>();
        for (const sFile of serverFiles) {
          if (sFile.id) serverFilesMap.set(sFile.id, sFile);
          if (sFile.downloadUrl) serverFilesMap.set(sFile.downloadUrl, sFile);
          if (sFile.storagePath) serverFilesMap.set(sFile.storagePath, sFile);
          if (sFile.name && sFile.size) {
            serverFilesMap.set(`${sFile.name}_${sFile.size}`, sFile);
          }
        }

        const mergedFiles: FileItem[] = [];
        const processedIds = new Set<string>();

        // 1. Maintain existing files in their EXACT existing position in prev.files - NEVER MOVE OR DROP!
        for (const prevLocalFile of prev.files) {
          if (
            deletedFileIdsRef.current.has(prevLocalFile.id) ||
            persistedDeletedIds.has(prevLocalFile.id) ||
            (prevLocalFile.downloadUrl && (deletedFileIdsRef.current.has(prevLocalFile.downloadUrl) || persistedDeletedIds.has(prevLocalFile.downloadUrl))) ||
            (prevLocalFile.storagePath && (deletedFileIdsRef.current.has(prevLocalFile.storagePath) || persistedDeletedIds.has(prevLocalFile.storagePath))) ||
            (prevLocalFile.name && prevLocalFile.size && (deletedFileIdsRef.current.has(`${prevLocalFile.name}_${prevLocalFile.size}`) || persistedDeletedIds.has(`${prevLocalFile.name}_${prevLocalFile.size}`))) ||
            isUploadCancelled(prevLocalFile.id)
          ) {
            continue;
          }
          const sFile =
            serverFilesMap.get(prevLocalFile.id) ||
            (prevLocalFile.downloadUrl ? serverFilesMap.get(prevLocalFile.downloadUrl) : undefined) ||
            (prevLocalFile.storagePath ? serverFilesMap.get(prevLocalFile.storagePath) : undefined) ||
            (!prevLocalFile.isUploading && !activeUploadingFilesRef.current.has(prevLocalFile.id) && !clientUploadingIdsRef.current.has(prevLocalFile.id)
              ? serverFilesMap.get(`${prevLocalFile.name}_${prevLocalFile.size}`)
              : undefined);

          const activeUpload = activeUploadingFilesRef.current.get(prevLocalFile.id) || (sFile ? activeUploadingFilesRef.current.get(sFile.id) : undefined);
          const isLocalUploading =
            activeUploadingFilesRef.current.has(prevLocalFile.id) ||
            (sFile ? activeUploadingFilesRef.current.has(sFile.id) : false) ||
            clientUploadingIdsRef.current.has(prevLocalFile.id) ||
            (sFile ? clientUploadingIdsRef.current.has(sFile.id) : false);

          const hasReadyMedia = (item: any) =>
            Boolean(item && (item.downloadUrl || item.dataUrl || item.isChunkedInFirestore));

          const pickBestDownloadUrl = (a?: string, b?: string): string => {
            if (!a) return b || '';
            if (!b) return a || '';
            if (a.includes('dlToken=')) return a;
            if (b.includes('dlToken=')) return b;
            if (a.startsWith('http') && !a.includes('/api/rooms/')) return a;
            if (b.startsWith('http') && !b.includes('/api/rooms/')) return b;
            return a.startsWith('/') ? a : b;
          };

          const prevCompleted =
            prevLocalFile.isUploading === false &&
            (Number(prevLocalFile.uploadProgress ?? 0) >= 100 || hasReadyMedia(prevLocalFile));
          const serverCompleted =
            Boolean(sFile) &&
            (sFile.isUploading === false ||
              Number(sFile.uploadProgress ?? 0) >= 100 ||
              hasReadyMedia(sFile));

          const isRemoteUploading =
            !isLocalUploading &&
            !prevCompleted &&
            !serverCompleted &&
            sFile?.isUploading === true &&
            !sFile.error;

          const isActivelyUploading = isLocalUploading || isRemoteUploading;

          const computedProgress = isLocalUploading && activeUpload
            ? activeUpload.progress
            : isRemoteUploading
            ? (sFile?.uploadProgress ?? 0)
            : 100;
          const computedIsUploading = isActivelyUploading;

          const cachedBlob = blobUrlCacheRef.current.get(prevLocalFile.id);
          const validBlob =
            cachedBlob && cachedBlob.startsWith('blob:')
              ? cachedBlob
              : prevLocalFile?.blobUrl && prevLocalFile.blobUrl.startsWith('blob:')
              ? prevLocalFile.blobUrl
              : undefined;

          if (sFile) {
            processedIds.add(sFile.id);
            if (sFile.downloadUrl) processedIds.add(sFile.downloadUrl);
            if (sFile.storagePath) processedIds.add(sFile.storagePath);
            processedIds.add(prevLocalFile.id);
            if (prevLocalFile.downloadUrl) processedIds.add(prevLocalFile.downloadUrl);

            const liveBytes = isLocalUploading && activeUpload
              ? activeUpload.bytes
              : isActivelyUploading
              ? Math.max(activeUpload?.bytes ?? 0, prevLocalFile?.uploadedBytes ?? 0, Math.round((sFile.size * computedProgress) / 100))
              : sFile.size;

            mergedFiles.push({
              ...prevLocalFile,
              ...sFile,
              id: prevLocalFile.id || sFile.id,
              name: prevLocalFile.name || sFile.name,
              folderName: prevLocalFile.folderName || sFile.folderName || undefined,
              size: prevLocalFile.size || sFile.size,
              type: prevLocalFile.type || sFile.type || 'application/octet-stream',
              category: prevLocalFile.category || sFile.category || getFileCategory(sFile.name, sFile.type),
              uploadedAt: prevLocalFile.uploadedAt || sFile.uploadedAt || Date.now(),
              downloadUrl: pickBestDownloadUrl(sFile.downloadUrl, prevLocalFile?.downloadUrl),
              storagePath: sFile.storagePath || prevLocalFile?.storagePath || '',
              dataUrl: sFile.dataUrl || prevLocalFile?.dataUrl || undefined,
              isChunkedInFirestore: Boolean(sFile.isChunkedInFirestore || prevLocalFile?.isChunkedInFirestore),
              chunkCount: Number(sFile.chunkCount || prevLocalFile?.chunkCount || 0),
              thumbnailUrl: sFile.thumbnailUrl || prevLocalFile?.thumbnailUrl || '',
              blobUrl: validBlob,
              isUploading: computedIsUploading,
              uploadProgress: computedIsUploading ? computedProgress : 100,
              uploadedBytes: computedIsUploading ? liveBytes : sFile.size,
              uploadSpeed: computedIsUploading
                ? (activeUpload?.speed || prevLocalFile?.uploadSpeed || sFile?.uploadSpeed)
                : undefined,
              uploaderId: prevLocalFile.uploaderId || sFile.uploaderId || '',
              uploaderName: prevLocalFile.uploaderName || sFile.uploaderName || '',
              uploaderColor: prevLocalFile.uploaderColor || sFile.uploaderColor || '',
            });
          } else if (!deletedFileIdsRef.current.has(prevLocalFile.id) && !persistedDeletedIds.has(prevLocalFile.id)) {
            // Retain completed local files so folder size and count remain rock solid and never flicker
            processedIds.add(prevLocalFile.id);
            if (prevLocalFile.downloadUrl) processedIds.add(prevLocalFile.downloadUrl);
            if (prevLocalFile.storagePath) processedIds.add(prevLocalFile.storagePath);
            mergedFiles.push(prevLocalFile);
          }
        }

        // 2. Append incoming files from server that are NOT yet in prev.files
        for (const sFile of serverFiles) {
          if (
            processedIds.has(sFile.id) ||
            (sFile.downloadUrl && processedIds.has(sFile.downloadUrl)) ||
            (sFile.storagePath && processedIds.has(sFile.storagePath)) ||
            deletedFileIdsRef.current.has(sFile.id) ||
            persistedDeletedIds.has(sFile.id) ||
            isUploadCancelled(sFile.id) ||
            mergedFiles.some(
              (mf) =>
                mf.id === sFile.id ||
                (mf.downloadUrl && sFile.downloadUrl && mf.downloadUrl === sFile.downloadUrl) ||
                (mf.storagePath && sFile.storagePath && mf.storagePath === sFile.storagePath) ||
                (mf.name === sFile.name && Number(mf.size) === Number(sFile.size))
            )
          ) {
            continue;
          }
          const cachedBlob = blobUrlCacheRef.current.get(sFile.id);
          const sHasReady = Boolean(sFile.downloadUrl || sFile.dataUrl || sFile.isChunkedInFirestore);
          const isSUploading = !sHasReady && sFile.isUploading === true && (sFile.uploadProgress === undefined || sFile.uploadProgress < 100);
          mergedFiles.push({
            id: sFile.id,
            name: sFile.name,
            folderName: sFile.folderName || undefined,
            size: sFile.size,
            type: sFile.type || 'application/octet-stream',
            category: sFile.category || getFileCategory(sFile.name, sFile.type),
            uploadedAt: sFile.uploadedAt || Date.now(),
            downloadUrl: sFile.downloadUrl || '',
            storagePath: sFile.storagePath || '',
            dataUrl: sFile.dataUrl || undefined,
            isChunkedInFirestore: Boolean(sFile.isChunkedInFirestore),
            chunkCount: Number(sFile.chunkCount || 0),
            thumbnailUrl: sFile.thumbnailUrl || '',
            blobUrl: cachedBlob && cachedBlob.startsWith('blob:') ? cachedBlob : undefined,
            isUploading: isSUploading,
            uploadProgress: isSUploading ? (sFile.uploadProgress ?? 0) : 100,
            uploadedBytes: isSUploading ? (sFile.uploadedBytes ?? 0) : sFile.size,
            uploadSpeed: isSUploading ? sFile.uploadSpeed : undefined,
            uploaderId: sFile.uploaderId || '',
            uploaderName: sFile.uploaderName || '',
            uploaderColor: sFile.uploaderColor || '',
          });
        }

        // Authoritative members list from server (preventing stale snapshot count drops)
        const prevMembersMap = new Map<string, any>();
        (prev.members || []).forEach((m) => {
          if (m && m.id) prevMembersMap.set(m.id, m);
        });
        const rawServerMembers = (serverRoom.members !== undefined ? serverRoom.members : (prev.members || []))
          .filter((m: any) => m && m.id && !departedMemberIdsRef.current.has(m.id));

        const effectiveServerMembers = (rawServerMembers.length < lastAuthoritativeCountRef.current)
          ? (prev.members || [])
          : rawServerMembers;

        if (effectiveServerMembers.length > 0) {
          lastAuthoritativeCountRef.current = effectiveServerMembers.length;
        }

        const mergedMembers: any[] = effectiveServerMembers.map((m: any) => {
          if (!m || !m.id) return null;
          const existing = prevMembersMap.get(m.id);
          const isMe = m.id === currentMemberRef.current?.id;
          return {
            ...existing,
            ...m,
            name: (isMe ? currentMemberRef.current.name : null) || m.name || existing?.name || 'Member',
            color: (isMe ? currentMemberRef.current.color : null) || m.color || existing?.color || 'purple',
          };
        }).filter(Boolean);

        const serverMemberIds = new Set(effectiveServerMembers.map((m: any) => m && m.id).filter(Boolean));
        (prev.members || []).forEach((prevM: any) => {
          if (
            prevM &&
            prevM.id &&
            !prevM.isHost &&
            prevM.id !== 'host' &&
            !serverMemberIds.has(prevM.id) &&
            !departedMemberIdsRef.current.has(prevM.id)
          ) {
            mergedMembers.push(prevM);
          }
        });

        // Ensure current receiver is present if active
        if (userRoleRef.current === 'receiver' && currentMemberRef.current?.id) {
          const myId = currentMemberRef.current.id;
          const found = mergedMembers.find((m) => m.id === myId);
          if (!found) {
            const existingMem = prevMembersMap.get(myId);
            mergedMembers.push({
              id: myId,
              name: currentMemberRef.current.name || existingMem?.name || 'My Folder',
              color: currentMemberRef.current.color || existingMem?.color || 'purple',
              isHost: false,
              joinedAt: existingMem?.joinedAt || Date.now(),
              canUpload: existingMem?.canUpload !== false,
            });
          }
        }

        const finalMembers = mergedMembers;

        const resultFiles = mergedFiles.filter(
          (f) => !deletedFileIdsRef.current.has(f.id) && !persistedDeletedIds.has(f.id)
        );

        const newIsPasswordProtected = serverRoom.isPasswordProtected !== undefined
          ? Boolean(serverRoom.isPasswordProtected)
          : Boolean(prev.isPasswordProtected);

        const newRoomPassword = serverRoom.roomPassword !== undefined && serverRoom.roomPassword !== ''
          ? serverRoom.roomPassword
          : (prev.roomPassword || '');

        const normUrl = (u?: string) => {
          if (!u) return '';
          try {
            const p = new URL(u, window.location.origin);
            return p.pathname + (p.searchParams.has('dlToken') ? '?dlToken' : '');
          } catch {
            return u.split('?')[0];
          }
        };

        if (
          prev.files.length === resultFiles.length &&
          prev.files.every((f, idx) => {
            const rf = resultFiles[idx];
            return (
              f.id === rf.id &&
              f.uploadProgress === rf.uploadProgress &&
              f.isUploading === rf.isUploading &&
              normUrl(f.downloadUrl) === normUrl(rf.downloadUrl) &&
              Boolean(f.isChunkedInFirestore) === Boolean(rf.isChunkedInFirestore) &&
              f.name === rf.name &&
              f.size === rf.size
            );
          }) &&
          areMembersEquivalent(prev.members, finalMembers) &&
          prev.allowMemberUploads === newAllowUploads &&
          prev.isPaused === (serverRoom.isPaused !== undefined ? serverRoom.isPaused : prev.isPaused) &&
          prev.isPasswordProtected === newIsPasswordProtected &&
          prev.roomPassword === newRoomPassword
        ) {
          return prev;
        }

        return {
          ...prev,
          isPaused: serverRoom.isPaused !== undefined ? serverRoom.isPaused : prev.isPaused,
          allowMemberUploads: newAllowUploads,
          isPasswordProtected: newIsPasswordProtected,
          roomPassword: newRoomPassword,
          customBranding: serverRoom.customBranding !== undefined ? serverRoom.customBranding : prev.customBranding,
          hostId: serverRoom.hostId || prev.hostId,
          hostName: serverRoom.hostName || prev.hostName,
          members: finalMembers,
          files: resultFiles,
        };
      });
    };

    // 1. Establish SSE Connection for instant sub-50ms push updates across all devices
    const connectSSE = () => {
      if (isCleanedUp) return;
      try {
        const savedRoomToken = (() => {
          try {
            return sessionStorage.getItem(`airshare_room_token_${currentCode.toUpperCase()}`) || '';
          } catch {
            return '';
          }
        })();
        const sseUrl = savedRoomToken
          ? `/api/rooms/${currentCode}/events?roomToken=${encodeURIComponent(savedRoomToken)}`
          : `/api/rooms/${currentCode}/events`;
        eventSource = new EventSource(sseUrl);

        eventSource.addEventListener('sync', (e) => {
          try {
            const data = JSON.parse(e.data);
            applyServerSync(data);
          } catch {}
        });

        eventSource.addEventListener('room_update', (e) => {
          try {
            const data = JSON.parse(e.data);
            applyServerSync(data.room || data);
          } catch {}
        });

        eventSource.addEventListener('file_deleted', (e) => {
          try {
            const data = JSON.parse(e.data);
            const delId = data.fileId || data.deletedFileId;
            if (delId) {
              deletedFileIdsRef.current.add(delId);
              try {
                const rawDel = localStorage.getItem('airshare_deleted_files_' + currentCode);
                const parsed = rawDel ? JSON.parse(rawDel) : [];
                if (!parsed.includes(delId)) {
                  parsed.push(delId);
                  localStorage.setItem('airshare_deleted_files_' + currentCode, JSON.stringify(parsed));
                }
              } catch {}
              setActiveRoom((prev) => {
                if (!prev || prev.code !== currentCode) return prev;
                return {
                  ...prev,
                  files: prev.files.filter((f) => f.id !== delId),
                  updatedAt: Date.now(),
                };
              });
            }
            if (Array.isArray(data.files)) {
              applyServerSync({ files: data.files });
            }
          } catch {}
        });

        eventSource.addEventListener('files_updated', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.deletedFileId) {
              deletedFileIdsRef.current.add(data.deletedFileId);
              try {
                const rawDel = localStorage.getItem('airshare_deleted_files_' + currentCode);
                const parsed = rawDel ? JSON.parse(rawDel) : [];
                if (!parsed.includes(data.deletedFileId)) {
                  parsed.push(data.deletedFileId);
                  localStorage.setItem('airshare_deleted_files_' + currentCode, JSON.stringify(parsed));
                }
              } catch {}
            }
            if (Array.isArray(data.deletedFileIds)) {
              data.deletedFileIds.forEach((id: string) => {
                deletedFileIdsRef.current.add(id);
              });
            }
            if (data.room) {
              applyServerSync(data.room);
            } else if (Array.isArray(data.files)) {
              applyServerSync({ files: data.files });
            }
          } catch {}
        });

        eventSource.addEventListener('members_updated', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (Array.isArray(data.members)) {
              if (data.members.length > 0) {
                lastAuthoritativeCountRef.current = data.members.length;
              }
              setActiveRoom((prev) => {
                if (!prev || prev.code !== currentCode) return prev;
                const prevMembersMap = new Map<string, any>();
                (prev.members || []).forEach((m) => {
                  if (m && m.id) prevMembersMap.set(m.id, m);
                });
                const incomingMembers = (data.members || [])
                  .filter((m: any) => m && m.id && !departedMemberIdsRef.current.has(m.id));

                const authoritativeMembers = incomingMembers.map((m: any) => {
                  if (!m || !m.id) return null;
                  const existing = prevMembersMap.get(m.id);
                  const isMe = m.id === currentMemberRef.current?.id;
                  return {
                    ...existing,
                    ...m,
                    name: (isMe ? currentMemberRef.current.name : null) || m.name || existing?.name || 'Member',
                    color: (isMe ? currentMemberRef.current.color : null) || m.color || existing?.color || 'purple',
                  };
                }).filter(Boolean);

                // Ensure current receiver is preserved if active
                if (userRoleRef.current === 'receiver' && currentMemberRef.current?.id) {
                  const myId = currentMemberRef.current.id;
                  const found = authoritativeMembers.find((m) => m.id === myId);
                  if (!found) {
                    const existingMem = prevMembersMap.get(myId);
                    authoritativeMembers.push({
                      id: myId,
                      name: currentMemberRef.current.name || existingMem?.name || 'My Folder',
                      color: currentMemberRef.current.color || existingMem?.color || 'purple',
                      isHost: false,
                      joinedAt: existingMem?.joinedAt || Date.now(),
                      canUpload: existingMem?.canUpload !== false,
                    });
                  }
                }

                const updatedRoom = { ...prev, members: authoritativeMembers };
                if (userRoleRef.current === 'sender') {
                  createOrUpdateRoomInFirestore(updatedRoom).catch(() => {});
                }
                return updatedRoom;
              });
            }
          } catch {}
        });

        eventSource.addEventListener('member_deleted', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.memberId) {
              setActiveRoom((prev) => {
                if (!prev || prev.code !== currentCode) return prev;
                return {
                  ...prev,
                  members: (prev.members || []).filter((m) => m.id !== data.memberId),
                  files: prev.files.filter((f) => f.uploaderId !== data.memberId),
                };
              });
              if (userRole === 'receiver' && currentMemberRef.current?.id === data.memberId) {
                try {
                  localStorage.removeItem(`airshare_folder_setup_${currentCode}`);
                } catch {}
                addToast('Folder Deleted', 'The host has deleted your personal folder and files.', 'warning');
              }
            }
          } catch {}
        });

        eventSource.addEventListener('webrtc_signal', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.signal && p2pManagerRef.current) {
              p2pManagerRef.current.handleIncomingSignal(data.signal);
            }
          } catch {}
        });

        eventSource.addEventListener('room_ended', (e: any) => {
          let reason = '';
          let isTimeout = false;
          try {
            const parsed = JSON.parse(e.data);
            if (parsed.reason === 'empty_room_timeout' || parsed.reason === 'empty_room_exit') {
              isTimeout = true;
            }
            if (parsed.message) reason = parsed.message;
          } catch {}

          if (isTimeout) {
            removeHostedRoom(currentCode);
            try {
              localStorage.removeItem('airshare_cached_room_' + currentCode);
              localStorage.removeItem('airshare_active_room_code');
              localStorage.setItem('airshare_ended_' + currentCode, 'true');
            } catch {}
            setActiveRoom(null);
            setStep('folder');
            updateUrlCode();
            addToast('Empty Room Expired', reason || 'Room closed because no files were uploaded and it was inactive for 5 minutes.', 'info');
            return;
          }

          if (userRoleRef.current === 'receiver') {
            handleRoomEndedByOther(reason || 'The room session was ended by the host.');
          }
        });

        eventSource.addEventListener('room_regenerated', () => {
          if (userRoleRef.current === 'receiver') {
            handleRoomEndedByOther('The room code was regenerated by the host.');
          }
        });

        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (!isCleanedUp && !isStaticDeployment()) {
            sseRetryTimer = setTimeout(connectSSE, 3000);
          }
        };
      } catch (err) {
        if (!isCleanedUp) {
          sseRetryTimer = setTimeout(connectSSE, 1000);
        }
      }
    };

    connectSSE();

    // 2. Periodic Heartbeat & Resilient Polling Fallback (with cache buster)
    let heartbeatCount = 0;
    const sendHeartbeat = () => {
      const activeMem = currentMemberRef.current;
      if (activeMem?.id) {
        fetch(`/api/rooms/${currentCode}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: activeMem.id,
            name: activeMem.name,
            color: activeMem.color,
            isHost: userRoleRef.current !== 'receiver',
          }),
        }).catch(() => {});

        // Sync member to Firestore every 3 heartbeats to ensure up to 10 members stay in real-time sync across devices
        heartbeatCount++;
        if (heartbeatCount % 3 === 0) {
          joinMemberInFirestore(currentCode, {
            id: activeMem.id,
            name: activeMem.name,
            color: activeMem.color,
            isHost: userRoleRef.current !== 'receiver',
          }).catch(() => {});
        }
      }
    };

    sendHeartbeat();

    let isServerApiAvailable = !isStaticDeployment();
    const interval = setInterval(async () => {
      try {
        sendHeartbeat();
        if (!isServerApiAvailable) return;
        // Skip polling during active uploads to prevent UI jitter/flickering
        if (activeUploadingFilesRef.current.size > 0) return;

        const res = await apiFetch(`/api/rooms/${currentCode}?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) {
          if (res.status === 410 && userRoleRef.current === 'receiver') {
            handleRoomEndedByOther('This room session has expired.');
          }
          return;
        }

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          // Static SPA returning index.html: disable HTTP polling, Firestore onSnapshot handles sync!
          isServerApiAvailable = false;
          return;
        }

        const serverRoom = await res.json();
        if (serverRoom && serverRoom.isEnded && userRoleRef.current === 'receiver') {
          handleRoomEndedByOther(serverRoom.error || 'This room session has expired.');
          return;
        }
        applyServerSync(serverRoom);
      } catch (pollErr) {
        // Silent network catch
      }
    }, 1500);

    const handleBeforeUnload = () => {
      if (userRole === 'receiver' && currentMember?.id) {
        try {
          const payload = JSON.stringify({ id: currentMember.id });
          if (navigator.sendBeacon) {
            navigator.sendBeacon(
              `/api/rooms/${currentCode}/leave`,
              new Blob([payload], { type: 'application/json' })
            );
          }
        } catch {}
      } else if (userRole !== 'receiver') {
        // Host closing browser/tab - update activity without killing the room
        try {
          const payload = JSON.stringify({
            isHost: true,
            id: currentMemberRef.current?.id || 'host',
          });
          if (navigator.sendBeacon) {
            navigator.sendBeacon(
              `/api/rooms/${currentCode}/leave`,
              new Blob([payload], { type: 'application/json' })
            );
          }
        } catch {}
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      isCleanedUp = true;
      if (sseRetryTimer) clearTimeout(sseRetryTimer);
      if (eventSource) eventSource.close();
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [activeRoom?.code, userRole]);

  // Upload Files Handler (Universally handles images, docs, and massive 140MB+ videos)
  const handleFilesSelected = async (files: FileList | File[]) => {
    if (!activeRoom) return;
    const rawList = Array.from(files);
    if (rawList.length === 0) return;

    const fileList = await processUploadedFiles(rawList);
    if (fileList.length === 0) return;

    // Active plan storage quota check across ALL active rooms for this host
    const activePlan = userProfile?.plan || (typeof window !== 'undefined' ? localStorage.getItem('airshare_plan') : null) || 'free';
    const activeLimitBytes = userProfile?.storageLimitBytes || getPlanStorageLimitBytes(activePlan);

    const newFilesSize = fileList.reduce((sum, f) => sum + f.size, 0);
    const quota = evaluateStorageQuota(
      newFilesSize,
      hostedRooms,
      activeRoom.code,
      activeRoom.files,
      activeLimitBytes
    );

    if (quota.exceeded) {
      addToast(
        'Storage Quota Exceeded',
        `Your ${activePlan.toUpperCase()} plan storage limit (${formatFileSize(activeLimitBytes)}) has been reached across all active rooms. Please delete files or upgrade your plan.`,
        'error'
      );
      setShowPricingModal(true);
      return;
    }

    const isHostUser = userRole !== 'receiver';
    const uploaderId = isHostUser ? 'host' : currentMember.id;
    const uploaderName = isHostUser ? 'Host' : currentMember.name;
    const uploaderColor = isHostUser ? 'cream' : (currentMember.color || 'purple');

    setIsUploading(true);

    // High-speed parallel upload pipeline (up to 3 concurrent streams for maximum bandwidth utilization)
    const MAX_CONCURRENT_FILES = 3;

    // Create immediate optimistic entries
    const optimisticFiles: FileItem[] = [];
    const baseUploadTime = Date.now();
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const tempId = generateFileId();
      const localBlobUrl = URL.createObjectURL(file);
      blobUrlCacheRef.current.set(tempId, localBlobUrl);
      localFilesMapRef.current.set(tempId, file);
      activeUploadingFilesRef.current.set(tempId, { progress: 0, bytes: 0 });
      clientUploadingIdsRef.current.add(tempId);

      const relPath = (file as any).webkitRelativePath;
      let folderName = '';
      let displayName = file.name;
      if (relPath && relPath.length > 0) {
        const parts = relPath.split('/');
        if (parts.length > 1) {
          folderName = parts[0];
        }
        displayName = relPath;
      }

      optimisticFiles.push({
        id: tempId,
        name: displayName,
        folderName: folderName || undefined,
        size: file.size,
        type: file.type || 'application/octet-stream',
        category: getFileCategory(displayName, file.type),
        uploadedAt: baseUploadTime + (fileList.length - i),
        blobUrl: localBlobUrl,
        isUploading: true,
        uploadProgress: 0,
        uploadedBytes: 0,
        uploadSpeed: i < 3 ? undefined : 'Queued',
        uploaderId,
        uploaderName,
        uploaderColor,
      });
    }

    setActiveRoom((prev) => (prev ? { ...prev, files: [...optimisticFiles, ...prev.files] } : null));

    const results: (FileItem | null)[] = new Array(fileList.length).fill(null);

    try {
      let currentIndex = 0;

      const uploadWorker = async () => {
        while (currentIndex < fileList.length) {
          const i = currentIndex++;
          const file = fileList[i];
          const tempId = optimisticFiles[i].id;

          // Skip if already cancelled while in queue
          if (deletedFileIdsRef.current.has(tempId) || isUploadCancelled(tempId)) {
            continue;
          }

          // Immediately mark as actively uploading (remove "Queued" status)
          setActiveRoom((prev) => {
            if (!prev) return null;
            return {
              ...prev,
              files: prev.files.map((f) => {
                if (f.id === tempId) {
                  return { ...f, isUploading: true, uploadSpeed: undefined, uploadProgress: 0 };
                }
                return f;
              }),
            };
          });

          // Try direct peer transfer if WebRTC data channel is open
          if (p2pManagerRef.current?.getStatus() === 'connected') {
            p2pManagerRef.current.sendFile(tempId, file);
          }

          try {
            const uploadedFile = await uploadFileUniversally(
              activeRoom.code,
              file,
              tempId,
              (progress, bytesTransferred, speed) => {
                // @ts-ignore
                if (!window._uploadProgressMeta) {
                  // @ts-ignore
                  window._uploadProgressMeta = new Map();
                }
                // @ts-ignore
                const meta = window._uploadProgressMeta.get(tempId) || { lastProg: 0, lastBytes: 0, lastTime: 0 };
                
                // Track genuine bytes transferred bounded by total file size
                const computedBytes = bytesTransferred > 0 
                  ? Math.min(file.size, Math.max(meta.lastBytes, bytesTransferred))
                  : meta.lastBytes;

                const isComplete = progress === 100;
                // Calculate genuine percentage: (uploaded bytes / total bytes) * 100
                const calculatedPct = file.size > 0 
                  ? Math.round((computedBytes / file.size) * 100) 
                  : (progress || 0);

                // Cap in-flight progress strictly at 99% until server confirms
                const inFlightPct = Math.min(99, Math.max(0, calculatedPct));
                const safeProgress = isComplete ? 100 : Math.min(99, Math.max(meta.lastProg, inFlightPct));

                const isFinalizing = !isComplete && (computedBytes >= file.size || speed === 'Finalizing upload...' || speed === 'Finalizing...');
                const effectiveSpeed = isFinalizing ? 'Finalizing upload...' : speed;

                activeUploadingFilesRef.current.set(tempId, {
                  progress: safeProgress,
                  bytes: computedBytes,
                  speed: effectiveSpeed || undefined,
                });

                const now = Date.now();
                if (safeProgress === 100 || safeProgress !== meta.lastProg || now - meta.lastTime > 150) {
                  meta.lastProg = safeProgress;
                  meta.lastBytes = computedBytes;
                  meta.lastTime = now;
                  // @ts-ignore
                  window._uploadProgressMeta.set(tempId, meta);

                  setActiveRoom((prev) => {
                    if (!prev) return null;
                    return {
                      ...prev,
                      files: prev.files.map((f) => {
                        if (f.id === tempId) {
                          return {
                            ...f,
                            uploadProgress: safeProgress,
                            uploadedBytes: computedBytes,
                            uploadSpeed: effectiveSpeed || f.uploadSpeed,
                            isUploading: true,
                          };
                        }
                        return f;
                      }),
                    };
                  });
                }
              },
              {
                id: uploaderId,
                name: uploaderName,
                color: uploaderColor,
                uploadedAt: optimisticFiles[i].uploadedAt,
                folderName: optimisticFiles[i].folderName,
              }
            );

            activeUploadingFilesRef.current.delete(tempId);
            clientUploadingIdsRef.current.delete(tempId);

            const origFile = optimisticFiles[i];
            const finalizedFile: FileItem = {
              ...origFile,
              ...uploadedFile,
              uploadedAt: origFile.uploadedAt,
              uploaderId: origFile.uploaderId || uploadedFile.uploaderId,
              uploaderName: origFile.uploaderName || uploadedFile.uploaderName,
              uploaderColor: origFile.uploaderColor || uploadedFile.uploaderColor,
              folderName: origFile.folderName || uploadedFile.folderName,
              isUploading: false,
              isProcessing: false,
              uploadProgress: 100,
              uploadedBytes: file.size,
            };

            setActiveRoom((prev) => {
              if (!prev) return null;
              const exists = prev.files.some(
                (f) =>
                  f.id === tempId ||
                  f.id === finalizedFile.id ||
                  (f.downloadUrl && finalizedFile.downloadUrl && f.downloadUrl === finalizedFile.downloadUrl) ||
                  (f.name === finalizedFile.name && Number(f.size) === Number(finalizedFile.size))
              );
              return {
                ...prev,
                files: exists
                  ? prev.files.map((f) =>
                      f.id === tempId ||
                      f.id === finalizedFile.id ||
                      (f.downloadUrl && finalizedFile.downloadUrl && f.downloadUrl === finalizedFile.downloadUrl) ||
                      (f.name === finalizedFile.name && Number(f.size) === Number(finalizedFile.size))
                        ? finalizedFile
                        : f
                    )
                  : [finalizedFile, ...prev.files],
              };
            });
            results[i] = finalizedFile;

            // Instantly register completed file on Express server (non-blocking); uploadFileUniversally already synced Firestore cleanly!
            const targetRoomCode = activeRoom.code;
            apiFetch(`/api/rooms/${targetRoomCode}/files`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                files: [
                  {
                    ...finalizedFile,
                    blobUrl: undefined,
                    dataUrl: finalizedFile.dataUrl && !finalizedFile.isChunkedInFirestore && finalizedFile.dataUrl.length <= 250000 ? finalizedFile.dataUrl : undefined,
                  },
                ],
                allowMemberUploads: activeRoomRef.current?.allowMemberUploads === true,
              }),
            }).catch(() => {});

          } catch (uploadErr: any) {
            console.error('Upload failed:', uploadErr);
            activeUploadingFilesRef.current.delete(tempId);
            clientUploadingIdsRef.current.delete(tempId);

            const isCancelled =
              deletedFileIdsRef.current.has(tempId) ||
              isUploadCancelled(tempId) ||
              String(uploadErr?.message || '').toLowerCase().includes('cancel') ||
              String(uploadErr?.message || '').toLowerCase().includes('abort');

            if (isCancelled) {
              deletedFileIdsRef.current.add(tempId);
              localFilesMapRef.current.delete(tempId);
              const blobUrl = blobUrlCacheRef.current.get(tempId);
              if (blobUrl && blobUrl.startsWith('blob:')) {
                try { URL.revokeObjectURL(blobUrl); } catch {}
                blobUrlCacheRef.current.delete(tempId);
              }
            }

            setActiveRoom((prev) => {
              if (!prev) return null;
              if (isCancelled) {
                return {
                  ...prev,
                  files: prev.files.filter((f) => f.id !== tempId),
                };
              }
              return {
                ...prev,
                files: prev.files.map((f) =>
                  f.id === tempId ? { ...f, isUploading: false, error: 'Upload failed. Click to resume.' } : f
                ),
              };
            });
          }
        }
      };

      const workerPromises = Array.from(
        { length: Math.min(MAX_CONCURRENT_FILES, fileList.length) },
        () => uploadWorker()
      );
      await Promise.all(workerPromises);

      const preparedFiles = results.filter((r) => r !== null) as FileItem[];

      if (preparedFiles.length === 0) {
        setIsUploading(false);
        return;
      }

      // CRITICAL FOR REAL-TIME MULTI-DEVICE SYNC:
      // Merge with latest Firestore room state and write doc so Receiver's onSnapshot triggers immediately!
      try {
        const latestRoomSnap = await getRoomFromFirestore(activeRoom.code);
        const existingFsFiles = latestRoomSnap?.files || [];
        const filteredFsFiles = existingFsFiles.filter((f) =>
          !deletedFileIdsRef.current.has(f.id) &&
          !isUploadCancelled(f.id) &&
          !preparedFiles.some(
            (pf) =>
              pf.id === f.id ||
              (f.name === pf.name && Number(f.size) === Number(pf.size))
          )
        );
        // CRITICAL: Keep newly uploaded batch (in its original selected order) at the top,
        // and existing older files underneath, exactly matching local state!
        const mergedFsFiles = [...preparedFiles, ...filteredFsFiles];
        await createOrUpdateRoomInFirestore({
          ...activeRoom,
          files: mergedFsFiles,
          updatedAt: Date.now(),
        });
      } catch (fsSyncErr) {
        console.warn('Firestore room sync notice:', fsSyncErr);
      }

      // Also sync to local backend if available
      try {
        await fetch(`/api/rooms/${activeRoom.code}/files`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: preparedFiles,
            allowMemberUploads: activeRoom.allowMemberUploads === true,
          }),
        });
      } catch {}
    } catch (err: any) {
      console.error('File upload error', err);
    } finally {
      activeUploadingFilesRef.current.clear();
      setIsUploading(false);
      setActiveRoom((prev) => {
        if (!prev) return null;
        const unique: FileItem[] = [];
        for (const f of prev.files) {
          if (deletedFileIdsRef.current.has(f.id) || isUploadCancelled(f.id)) {
            continue;
          }
          const dup = unique.some(
            (u) =>
              u.id === f.id ||
              (u.downloadUrl && f.downloadUrl && u.downloadUrl === f.downloadUrl) ||
              (u.storagePath && f.storagePath && u.storagePath === f.storagePath) ||
              (u.name === f.name && Number(u.size) === Number(f.size))
          );
          if (!dup) {
            unique.push({
              ...f,
              isUploading: f.error ? false : (f.isUploading ?? false),
              uploadProgress: f.error ? 0 : (f.uploadProgress !== undefined ? f.uploadProgress : 100),
            });
          }
        }
        // Guarantee all successfully prepared files from this upload session are included
        const successfullyPreparedFiles = results.filter((r): r is FileItem => r !== null);
        for (const pf of successfullyPreparedFiles) {
          if (deletedFileIdsRef.current.has(pf.id) || isUploadCancelled(pf.id)) continue;
          const exists = unique.some(
            (u) =>
              u.id === pf.id ||
              (u.downloadUrl && pf.downloadUrl && u.downloadUrl === pf.downloadUrl) ||
              (u.name === pf.name && Number(u.size) === Number(pf.size))
          );
          if (!exists) {
            unique.unshift(pf);
          }
        }

        activeRoomRef.current = {
          ...prev,
          files: unique,
        };

        return {
          ...prev,
          files: unique,
        };
      });

      // Synchronize immediately to localStorage so refresh within milliseconds retains files
      try {
        const curRoom = activeRoomRef.current || activeRoom;
        if (curRoom && curRoom.code) {
          const roomToCache = {
            ...curRoom,
            files: (curRoom.files || []).map((f) => ({
              id: f.id,
              name: f.name,
              folderName: f.folderName,
              size: f.size,
              type: f.type,
              category: f.category,
              uploadedAt: f.uploadedAt,
              downloadUrl: f.downloadUrl,
              storagePath: f.storagePath,
              thumbnailUrl: f.thumbnailUrl,
              uploaderId: f.uploaderId,
              uploaderName: f.uploaderName,
              uploaderColor: f.uploaderColor,
              dataUrl: f.dataUrl ? (f.dataUrl.length > 50000 ? '' : f.dataUrl) : undefined,
              isChunkedInFirestore: f.isChunkedInFirestore,
              chunkCount: f.chunkCount,
            })),
          };
          localStorage.setItem('airshare_cached_room_' + curRoom.code, JSON.stringify(roomToCache));
        }
      } catch {}
    }
  };

  // Delete file handler
  const handleDeleteFile = async (fileId: string) => {
    const currentRoom = activeRoomRef.current || activeRoom;
    if (!currentRoom) return;

    deletedFileIdsRef.current.add(fileId);
    const fileToDelete = (currentRoom.files || []).find((f) => f.id === fileId);
    if (fileToDelete?.downloadUrl) deletedFileIdsRef.current.add(fileToDelete.downloadUrl);
    if (fileToDelete?.storagePath) deletedFileIdsRef.current.add(fileToDelete.storagePath);
    if (fileToDelete?.name && fileToDelete?.size) deletedFileIdsRef.current.add(`${fileToDelete.name}_${fileToDelete.size}`);

    try {
      const deletedList = JSON.parse(localStorage.getItem('airshare_deleted_files_' + currentRoom.code) || '[]');
      const toAdd = [
        fileId,
        fileToDelete?.downloadUrl,
        fileToDelete?.storagePath,
        fileToDelete?.name && fileToDelete?.size ? `${fileToDelete.name}_${fileToDelete.size}` : null,
      ].filter(Boolean) as string[];

      toAdd.forEach((item) => {
        if (!deletedList.includes(item)) deletedList.push(item);
      });
      localStorage.setItem('airshare_deleted_files_' + currentRoom.code, JSON.stringify(deletedList));
    } catch {}

    const updatedFiles = (currentRoom.files || []).filter(
      (f) =>
        f.id !== fileId &&
        (!fileToDelete?.downloadUrl || f.downloadUrl !== fileToDelete.downloadUrl) &&
        (!fileToDelete?.storagePath || f.storagePath !== fileToDelete.storagePath) &&
        (!fileToDelete || f.name !== fileToDelete.name || Number(f.size) !== Number(fileToDelete.size))
    );

    // 1. Instantly remove from local activeRoom state and activeRoomRef without delay/flicker
    setActiveRoom((prev) =>
      prev ? { ...prev, files: updatedFiles, updatedAt: Date.now() } : null
    );
    activeRoomRef.current = {
      ...currentRoom,
      files: updatedFiles,
      updatedAt: Date.now(),
    };

    try {
      const rawCache = localStorage.getItem('airshare_cached_room_' + currentRoom.code);
      if (rawCache) {
        const cachedObj = JSON.parse(rawCache);
        cachedObj.files = updatedFiles;
        cachedObj.updatedAt = Date.now();
        localStorage.setItem('airshare_cached_room_' + currentRoom.code, JSON.stringify(cachedObj));
      }
    } catch {}

    // Post to BroadcastChannel so cross tabs remove it immediately
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const bc = new BroadcastChannel('airshare_session_sync');
        bc.postMessage({
          type: 'FILE_DELETED',
          code: currentRoom.code,
          fileId,
        });
        bc.close();
      }
    } catch {}

    try {
      // 1. Delete from local server with uploader identity headers
      await fetch(`/api/rooms/${currentRoom.code}/files/${fileId}`, {
        method: 'DELETE',
        headers: {
          'x-uploader-id': currentMember?.id || (userRole === 'sender' ? 'host' : ''),
          'x-is-host': String(userRole !== 'receiver'),
        },
      }).catch((e) => console.warn('Local server delete notice:', e));

      // 2. Sync updated files list to Firestore immediately so refresh doesn't resurrect deleted files
      await createOrUpdateRoomInFirestore({
        ...currentRoom,
        files: updatedFiles,
        updatedAt: Date.now(),
      }).catch((e) => console.warn('Firestore delete sync warning:', e));

      // 3. Delete from Firebase Firestore & Storage in background
      deleteFileFromFirebaseRoom(currentRoom.code, fileId, fileToDelete?.storagePath).catch((e) =>
        console.warn('Firebase delete notice:', e)
      );
    } catch (err) {
      console.error('Failed to delete file', err);
    }
  };

  // Cancel upload handler
  const handleCancelUpload = (fileId: string) => {
    cancelUploadFile(fileId);
    deletedFileIdsRef.current.add(fileId);
    activeUploadingFilesRef.current.delete(fileId);
    localFilesMapRef.current.delete(fileId);

    const blobUrl = blobUrlCacheRef.current.get(fileId);
    if (blobUrl && blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {}
      blobUrlCacheRef.current.delete(fileId);
    }

    setActiveRoom((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        files: prev.files.filter((f) => f.id !== fileId),
      };
    });

    if (activeRoom) {
      fetch(`/api/rooms/${activeRoom.code}/files/${fileId}`, {
        method: 'DELETE',
      }).catch(() => {});
      deleteFileFromFirebaseRoom(activeRoom.code, fileId).catch(() => {});
    }

    addToast('Upload Cancelled', 'File upload was cancelled and removed.', 'info');
  };

  // Resume upload handler
  const handleResumeUpload = async (fileId: string) => {
    const file = localFilesMapRef.current.get(fileId);
    if (!file || !activeRoom) return;
    
    activeUploadingFilesRef.current.set(fileId, { progress: 0, bytes: 0 });
    clientUploadingIdsRef.current.add(fileId);

    setActiveRoom((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        files: prev.files.map((f) => 
          f.id === fileId ? { ...f, isUploading: true, error: undefined } : f
        )
      };
    });

    try {
      const uploaderId = currentMember?.id || 'host';
      const uploaderName = currentMember?.name || 'Host';
      const uploaderColor = currentMember?.color || '#38bdf8';

      const uploadedFile = await uploadFileUniversally(
        activeRoom.code,
        file as File,
        fileId,
        (progress, bytesTransferred, speed) => {
          // @ts-ignore
          if (!window._uploadProgressMeta) {
            // @ts-ignore
            window._uploadProgressMeta = new Map();
          }
          // @ts-ignore
          const meta = window._uploadProgressMeta.get(fileId) || { lastProg: 0, lastBytes: 0, lastTime: 0 };
          
          const computedBytes = bytesTransferred > 0 
            ? Math.min((file as File).size, Math.max(meta.lastBytes, bytesTransferred))
            : meta.lastBytes;

          const isComplete = progress === 100;
          const calculatedPct = (file as File).size > 0 
            ? Math.round((computedBytes / (file as File).size) * 100) 
            : (progress || 0);

          const inFlightPct = Math.min(99, Math.max(0, calculatedPct));
          const safeProgress = isComplete ? 100 : Math.min(99, Math.max(meta.lastProg, inFlightPct));

          const isFinalizing = !isComplete && (computedBytes >= (file as File).size || speed === 'Finalizing upload...' || speed === 'Finalizing...');
          const effectiveSpeed = isFinalizing ? 'Finalizing upload...' : speed;

          activeUploadingFilesRef.current.set(fileId, {
            progress: safeProgress,
            bytes: computedBytes,
            speed: effectiveSpeed || undefined,
          });

          const now = Date.now();
          if (safeProgress === 100 || safeProgress !== meta.lastProg || now - meta.lastTime > 150) {
            meta.lastProg = safeProgress;
            meta.lastBytes = computedBytes;
            meta.lastTime = now;
            // @ts-ignore
            window._uploadProgressMeta.set(fileId, meta);

            setActiveRoom((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                files: prev.files.map((f) => {
                  if (f.id === fileId) {
                    return {
                      ...f,
                      uploadProgress: safeProgress,
                      uploadedBytes: computedBytes,
                      uploadSpeed: effectiveSpeed || f.uploadSpeed,
                      isUploading: true,
                    };
                  }
                  return f;
                }),
              };
            });
          }
        },
        { id: uploaderId, name: uploaderName, color: uploaderColor }
      );
      
      activeUploadingFilesRef.current.delete(fileId);
      clientUploadingIdsRef.current.delete(fileId);

      setActiveRoom((prev) => {
        if (!prev) return null;
        const existingF = prev.files.find(item => item.id === fileId);
        const finalizedFile: FileItem = {
          ...(existingF || {}),
          ...uploadedFile,
          uploadedAt: existingF?.uploadedAt || uploadedFile.uploadedAt,
          uploaderId: existingF?.uploaderId || uploadedFile.uploaderId,
          uploaderName: existingF?.uploaderName || uploadedFile.uploaderName,
          uploaderColor: existingF?.uploaderColor || uploadedFile.uploaderColor,
          folderName: existingF?.folderName || uploadedFile.folderName,
          isUploading: false,
          uploadProgress: 100,
        };
        const exists = prev.files.some(item => item.id === fileId || (item.name === finalizedFile.name && Number(item.size) === Number(finalizedFile.size)));
        return {
          ...prev,
          files: exists
            ? prev.files.map((f) =>
                f.id === fileId || (f.name === finalizedFile.name && Number(f.size) === Number(finalizedFile.size)) ? finalizedFile : f
              )
            : [finalizedFile, ...prev.files],
        };
      });

      // Sync to firestore preserving existing position
      const latestRoomSnap = await getRoomFromFirestore(activeRoom.code);
      const existingFsFiles = latestRoomSnap?.files || [];
      const updatedFiles = existingFsFiles.map(f => (f.id === uploadedFile.id || (f.name === uploadedFile.name && Number(f.size) === Number(uploadedFile.size))) ? { ...f, ...uploadedFile } : f);
      if (!updatedFiles.some(f => f.id === uploadedFile.id || (f.name === uploadedFile.name && Number(f.size) === Number(uploadedFile.size)))) {
        updatedFiles.push(uploadedFile);
      }
      await createOrUpdateRoomInFirestore({ ...(latestRoomSnap || activeRoom), files: updatedFiles, updatedAt: Date.now() });

      // Sync to local server
      await fetch(`/api/rooms/${activeRoom.code}/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: [uploadedFile] }),
      }).catch(()=>{});

    } catch (err) {
      activeUploadingFilesRef.current.delete(fileId);
      clientUploadingIdsRef.current.delete(fileId);
      setActiveRoom((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          files: prev.files.map((f) =>
            f.id === fileId ? { ...f, isUploading: false, error: 'Upload failed. Click to resume.' } : f
          ),
        };
      });
    }
  };

  return (
    <AnimatePresence mode="wait">
      {viewMode === 'admin' ? (
        <motion.div
          key="view-admin"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen w-full"
        >
          <AdminDashboard />
        </motion.div>
      ) : viewMode === 'dashboard' ? (
        <motion.div
          key="view-dashboard"
          initial={{ opacity: 0, y: 14, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.995 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen w-full bg-[#f8fafc] text-slate-900"
        >
          <UserDashboardPage
            currentUser={currentUser}
            userProfile={userProfile}
            hostedRooms={hostedRooms}
            activeRoom={activeRoom}
            onBackToTransfer={() => {
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('view');
                const search = url.searchParams.toString();
                const relativePath = window.location.pathname + (search ? `?${search}` : '');
                window.history.replaceState(null, '', relativePath);
              } catch {}
              setViewMode('transfer');
            }}
            onResumeRoom={handleResumeRoom}
            onEndRoom={handleTryEndSession}
            onOpenPricing={() => setShowPricingModal(true)}
            onCreateNewRoom={() => {
              setGeneratedCode('');
              setStep('code');
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('view');
                window.history.replaceState(null, '', window.location.pathname);
              } catch {}
              setViewMode('transfer');
            }}
            onShowToast={addToast}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
          {/* Pricing Modal */}
          <PricingModal 
            isOpen={showPricingModal} 
            onClose={() => setShowPricingModal(false)} 
            onSelectPlan={(tier, cycle) => {
              setShowPricingModal(false);
              setCashfreePlanId(tier);
              if (cycle) setCashfreeCycle(cycle);
              setShowCashfreeModal(true);
            }}
            onUpgrade={() => {
              setShowPricingModal(false);
              setCashfreePlanId('pro');
              setShowCashfreeModal(true);
            }}
          />

          {/* Cashfree Payment Gateway Modal for Dashboard */}
          <CashfreePaymentModal
            isOpen={showCashfreeModal}
            onClose={() => setShowCashfreeModal(false)}
            selectedPlanId={cashfreePlanId}
            billingCycle={cashfreeCycle}
            currentUser={currentUser}
            userProfile={userProfile}
            onPaymentSuccess={(planId, _orderId) => {
              setShowCashfreeModal(false);
              handleActivatePlan(planId, cashfreeCycle);
            }}
            onShowToast={addToast}
          />
        </motion.div>
      ) : viewMode === 'advertiser-studio' ? (
        <motion.div
          key="view-advertiser"
          initial={{ opacity: 0, y: 14, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.995 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen w-full bg-[#fbf9f5]"
        >
          <AdvertiserDashboardPage
            onBackToTransfer={() => {
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('view');
                const search = url.searchParams.toString();
                const relativePath = window.location.pathname + (search ? `?${search}` : '');
                window.history.replaceState(null, '', relativePath);
              } catch {}
              setViewMode('transfer');
            }}
            onShowToast={addToast}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </motion.div>
      ) : viewMode === 'content' ? (
        <motion.div
          key="view-content"
          initial={{ opacity: 0, y: 14, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.995 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen w-full bg-slate-950"
        >
          <ContentPages
            initialTab={contentTab}
            onBackToHome={() => {
              try {
                window.history.pushState(null, '', '/');
              } catch {}
              setViewMode('transfer');
            }}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </motion.div>
      ) : (
        <motion.div
          key="view-transfer"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-full w-full"
        >
          <ShareInAirBackground
      activeCampaignIndex={activeCampaignIndex}
      onCampaignChange={setActiveCampaignIndex}
      isPausedCampaigns={isPausedCampaigns}
      onTogglePauseCampaigns={() => setIsPausedCampaigns((prev) => !prev)}
      isStoryOpen={isStoryModalOpen}
      onOpenStory={() => setIsStoryModalOpen(true)}
      onCloseStory={() => setIsStoryModalOpen(false)}
      isExternalModalOpen={showCashfreeModal || showPricingModal}
      isRoomActive={Boolean(activeRoom && step === 'upload')}
      onOpenCampaignStudio={() => {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('view', 'advertiser-studio');
          window.history.pushState(null, '', url.toString());
        } catch {}
        setViewMode('advertiser-studio');
      }}
      onShowToast={addToast}
      onRequestUpgrade={() => setShowAuthModal(true)}
      currentUser={currentUser}
      onOpenAuth={() => setShowAuthModal(true)}
      onOpenDashboard={navigateToDashboard}
      onSelectPlan={(tier, cycle) => {
        setCashfreePlanId(tier);
        if (cycle) setCashfreeCycle(cycle);
        setShowCashfreeModal(true);
      }}
      onNavigateToContent={(tab) => {
        setContentTab(tab);
        window.history.pushState(null, '', `/${tab}`);
        setViewMode('content');
      }}
    >
      <div
        id="app-root-layout"
        className="min-h-full w-full flex-1 flex flex-col min-h-0 bg-transparent text-white selection:bg-sky-500/30 selection:text-white"
      >
        {/* Top Bar: ActiveRoomHeader with End Session and room management when in upload step, or minimal header otherwise */}
        {activeRoom && step === 'upload' ? (
          <>
            <input
              ref={headerFileInputRef}
              id="header-hidden-file-input"
              type="file"
              multiple
              accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <input
              ref={headerFolderInputRef}
              id="header-hidden-folder-input"
              type="file"
              multiple
              accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
              {...({ webkitdirectory: '', directory: '' } as any)}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <ActiveRoomHeader
              roomCode={activeRoom.code}
              roomName={activeRoom.roomName || `Room #${activeRoom.code}`}
              isPaused={activeRoom.isPaused}
              fileCount={activeRoom.files.length}
              isReceiver={userRole === 'receiver'}
              allowMemberUploads={Boolean(activeRoom.allowMemberUploads)}
              isPasswordProtected={Boolean(activeRoom.isPasswordProtected || activeRoom.roomPassword)}
              members={activeRoom.members || []}
              currentMember={currentMember}
              isOnline={isOnline}
              hostedRooms={hostedRooms}
              onSwitchRoom={handleResumeRoom}
              onCreateNewRoom={() => {
                setGeneratedCode('');
                setStep('code');
              }}
              totalStorageUsed={calculateTotalStorageUsed(hostedRooms)}
              maxStorageLimit={FREE_PLAN_STORAGE_LIMIT_BYTES}
              canUpload={
                userRole !== 'receiver' ||
                (Boolean(activeRoom.allowMemberUploads) &&
                  (!activeRoom.members ||
                    activeRoom.members.find((m) => m.id === currentMember.id)?.canUpload !== false))
              }
              onUploadClick={() => headerFileInputRef.current?.click()}
              onUploadFilesClick={() => headerFileInputRef.current?.click()}
              onUploadFolderClick={() => headerFolderInputRef.current?.click()}
              onBack={handleGoBackToFolder}
              onTogglePause={handleTogglePause}
              onToggleMemberUploads={handleToggleMemberUploads}
              onConfirmDeleteAll={handleDeleteAllFiles}
              onConfirmEndSession={handleTryEndSession}
              onOpenQrModal={() => setShowQrModal(true)}
              onCustomizeFolder={() => setShowFolderSetupModal(true)}
              onRenameRoom={handleRenameRoom}
              sessionDurationDays={activeRoom.sessionDurationDays || 1}
              onOpenSettings={() => setShowRoomSettingsModal(true)}
              onShowToast={addToast}
              currentUser={currentUser}
              userProfile={userProfile}
              onOpenDashboard={navigateToDashboard}
              onOpenAuth={() => setShowAuthModal(true)}
            />
          </>
        ) : (
          <header 
            className="shrink-0 sticky top-0 z-30 pt-2 pb-0 px-3 sm:px-6 w-full max-w-full box-border backdrop-blur-xl bg-slate-950/40 sm:bg-slate-950/50 border-b border-white/5 relative"
          >
            <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                {/* Invisible spacer matching exact dimensions & margin of back button in ActiveRoomHeader so logo stays 100% locked */}
                <div
                  className="w-9 sm:w-10 h-9 sm:h-10 shrink-0 hidden sm:block pointer-events-none opacity-0"
                  aria-hidden="true"
                />
                <div
                  onClick={handleGoBackToFolder}
                  className="flex items-center px-1 cursor-pointer group select-none shrink-0"
                  title="ShareInAir Home"
                >
                  <ShareInAirLogo size="sm" allowUpload={false} />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {currentUser && (
                  <button
                    id="btn-nav-user-account"
                    onClick={navigateToDashboard}
                    className="text-[11px] font-bold text-white hover:text-cyan-300 transition-all flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/60 hover:bg-slate-900/80 border border-white/20 shadow-sm backdrop-blur-md cursor-pointer group"
                    title="Open Account & Storage Dashboard"
                  >
                    {userProfile?.photoURL || currentUser.photoURL ? (
                      <img
                        src={userProfile?.photoURL || currentUser.photoURL || ''}
                        alt="User"
                        className="w-4 h-4 rounded-full object-cover border border-cyan-400/50"
                      />
                    ) : (
                      <div className="w-4 h-4 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center text-[9px] font-black">
                        {((userProfile?.displayName || currentUser.displayName || currentUser.email || 'U')[0]).toUpperCase()}
                      </div>
                    )}
                    <span className="max-w-[70px] sm:max-w-[110px] truncate">
                      {userProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0]}
                    </span>
                    {userProfile?.plan && userProfile.plan !== 'free' && (
                      <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                    )}
                  </button>
                )}

                <button
                  id="btn-nav-guide"
                  onClick={() => {
                    setContentTab('how-it-works');
                    window.history.pushState(null, '', '/how-it-works');
                    setViewMode('content');
                  }}
                  className="text-[11px] font-semibold text-white/90 hover:text-white transition-colors flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/60 hover:bg-slate-900/80 border border-white/20 shadow-sm backdrop-blur-md cursor-pointer"
                  title="How ShareInAir Works (Guide)"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Guide</span>
                </button>
              </div>
            </div>

            {/* 4D Motion VFX Shining Partition Line - Main Header Bottom Boundary */}
            <ShiningPartitionLine className="w-full absolute bottom-0 left-0 right-0 z-20 pointer-events-none" />
          </header>
        )}

        {/* Main Content Area: Fully scrollable on mobile */}
        <main className="flex-1 min-h-0 flex flex-col relative z-20 overflow-y-auto">
          <AnimatePresence mode="wait">
            {step === 'folder' ? (
              /* STEP 2: Sharing room folder positioned on the right on desktop, with campaign spotlight on the left */
              <motion.div
                key="folder-step"
                variants={stepTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full flex-1 flex flex-col justify-center overflow-y-auto pt-2 pb-6 px-4 sm:px-6 lg:px-8"
              >
                <div className="w-full max-w-none px-4 sm:px-6 lg:pl-10 lg:pr-1 xl:pr-2 2xl:pr-3 flex flex-col lg:flex-row items-center lg:items-center justify-between gap-8 lg:gap-8 flex-1 my-auto">
                  {/* LEFT: EDITORIAL CAMPAIGN SPOTLIGHT (DESKTOP) */}
                  <div className="hidden lg:flex flex-1 flex-col justify-center max-w-3xl self-center pb-4 text-left lg:pl-2">
                    <motion.div
                      key={currentHeroCampaign.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.35 }}
                      className="flex flex-col items-start gap-3"
                    >
                      {/* Big Editorial Headline */}
                      <h1 className="text-4xl xl:text-5xl 2xl:text-6xl font-black text-white tracking-tight leading-[1.12] drop-shadow-2xl max-w-2xl">
                        {currentHeroCampaign.title}
                      </h1>

                      {/* Subtitle / Quote */}
                      <p className="text-base sm:text-lg text-slate-100 leading-relaxed font-serif italic max-w-xl drop-shadow-md">
                        &ldquo;{currentHeroCampaign.tagline}&rdquo;
                      </p>
                    </motion.div>
                  </div>

                  {/* RIGHT: SHARING ROOM FOLDER MODULE (TIGHT AGAINST RIGHT BORDER) */}
                  <div className="w-full lg:w-auto lg:max-w-[320px] xl:max-w-[340px] shrink-0 flex flex-col items-center lg:items-end justify-center lg:ml-auto lg:mr-0">
                    <SharingRoomFolderStep
                      isPro={isPro}
                      onOpenFolder={() => {
                        const hasActiveRoom = Boolean(activeRoom && !activeRoom.isEnded);
                        if (!isPro && hasActiveRoom) {
                          setShowPricingModal(true);
                          addToast('Free Plan Limit', 'Free plan supports 1 active room. Upgrade to Pro for multiple rooms!', 'warning');
                          return;
                        }
                        setGeneratedCode('');
                        setStep('code');
                      }}
                      onCreateNewRoom={() => {
                        const hasActiveRoom = Boolean(activeRoom && !activeRoom.isEnded);
                        if (!isPro && hasActiveRoom) {
                          setShowPricingModal(true);
                          addToast('Free Plan Limit', 'Free plan supports 1 active room. Upgrade to Pro for multiple rooms!', 'warning');
                          return;
                        }
                        setGeneratedCode('');
                        setStep('code');
                      }}
                      onOpenPricing={() => setShowPricingModal(true)}
                      activeRoom={activeRoom}
                      hostedRooms={hostedRooms}
                      userRole={userRole}
                      onResumeRoom={handleResumeRoom}
                      onEndSession={handleTryEndSession}
                      onEndAllSessions={handleTryEndAllSessions}
                    />
                  </div>
                </div>
              </motion.div>
            ) : step === 'code' ? (
              /* STEP 3: Generate Code / Join room step positioned on the right on desktop, with campaign spotlight on the left */
              <motion.div
                key="code-step"
                variants={stepTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                data-google-anno-skip="true"
                className="google-anno-skip w-full flex-1 flex flex-col justify-center overflow-y-auto pt-2 pb-6 px-4 sm:px-6 lg:px-8"
              >
                <div className="w-full max-w-none px-4 sm:px-6 lg:pl-10 lg:pr-1 xl:pr-2 2xl:pr-3 flex flex-col lg:flex-row items-center lg:items-center justify-between gap-8 lg:gap-8 flex-1 my-auto">
                  {/* LEFT: EDITORIAL CAMPAIGN SPOTLIGHT (DESKTOP) */}
                  <div className="hidden lg:flex flex-1 flex-col justify-center max-w-3xl self-center pb-4 text-left lg:pl-2">
                    <motion.div
                      key={currentHeroCampaign.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.35 }}
                      className="flex flex-col items-start gap-3"
                    >
                      {/* Big Editorial Headline */}
                      <h1 className="text-4xl xl:text-5xl 2xl:text-6xl font-black text-white tracking-tight leading-[1.12] drop-shadow-2xl max-w-2xl">
                        {currentHeroCampaign.title}
                      </h1>

                      {/* Subtitle / Quote */}
                      <p className="text-base sm:text-lg text-slate-100 leading-relaxed font-serif italic max-w-xl drop-shadow-md">
                        &ldquo;{currentHeroCampaign.tagline}&rdquo;
                      </p>
                    </motion.div>
                  </div>

                  {/* RIGHT: GENERATE / JOIN CODE MODULE (TIGHT AGAINST RIGHT BORDER) */}
                  <div className="w-full lg:w-auto lg:max-w-[320px] xl:max-w-[340px] shrink-0 flex flex-col items-center lg:items-end justify-center lg:ml-auto lg:mr-0">
                    <GenerateCodeStep
                      onGenerateCode={(allowUploads, durationDays, storageGb, roomName) => {
                        handleGenerateCodeOnly(allowUploads, durationDays, storageGb, roomName);
                      }}
                      generatedCode={generatedCode}
                      onJoinWithCode={(code, name, col, allowUploads, roomName) => {
                        const clean = code.trim().toUpperCase();
                        const isHostOnThisDevice = Boolean(
                          (generatedCode && clean === generatedCode.trim().toUpperCase()) ||
                          sessionStorage.getItem('airshare_is_host_' + clean) === 'true'
                        );
                        handleJoinOrCreateRoom(code, name, col, isHostOnThisDevice, allowUploads, roomName);
                      }}
                      onBack={() => {
                        setCodeError(null);
                        setGeneratedCode('');
                        setStep('folder');
                      }}
                      isLoading={isLoading}
                      isGenerating={isGeneratingCode}
                      joinError={codeError}
                      onClearError={() => setCodeError(null)}
                      isPro={isPro}
                      onOpenPricing={() => setShowPricingModal(true)}
                      onOpenGuide={() => setShowHowItWorksModal(true)}
                    />
                  </div>
                </div>
              </motion.div>
            ) : activeRoom ? (
              /* STEP 4: Active room upload & file management - Skip auto ads on functional dropzones */
              <motion.div
                key="upload-step"
                variants={stepTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                data-google-anno-skip="true"
                className="google-anno-skip w-full min-h-full flex-1 flex flex-col overflow-y-auto pb-6"
              >
                <UploadRoomStep
                  room={activeRoom}
                  onFilesSelected={handleFilesSelected}
                  isUploading={isUploading}
                  onDeleteFile={handleDeleteFile}
                  onDeleteAllFiles={handleDeleteAllFiles}
                  onResumeUpload={handleResumeUpload}
                  onCancelUpload={handleCancelUpload}
                  isReceiver={userRole === 'receiver'}
                  currentMember={currentMember}
                  totalStorageUsed={calculateTotalStorageUsed(hostedRooms)}
                  maxStorageLimit={getPlanStorageLimitBytes(userProfile?.plan || (typeof window !== 'undefined' ? localStorage.getItem('airshare_plan') : null) || 'free')}
                  hostedRoomsCount={hostedRooms.length}
                  onShowToast={addToast}
                  onToggleMemberUpload={handleToggleSingleMemberUpload}
                  onDeleteMemberFolder={handleDeleteMemberFolder}
                  onOpenFolderSetup={() => setShowFolderSetupModal(true)}
                />
              </motion.div>
            ) : (
              /* Reconnecting / Loading Room fallback */
              <motion.div
                key="connecting-room-step"
                variants={stepTransitionVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                data-google-anno-skip="true"
                className="google-anno-skip w-full h-full flex flex-col items-center justify-center min-h-0 p-6"
              >
                <div className="flex flex-col items-center gap-4 p-8 rounded-3xl bg-slate-900/80 border border-white/10 backdrop-blur-xl shadow-2xl text-center max-w-sm">
                  <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white mb-1">Connecting to Room...</h3>
                    <p className="text-xs text-slate-400">Loading your secure file transfer workspace</p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveRoom(null);
                      setStep('folder');
                      updateUrlCode();
                    }}
                    className="mt-2 text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
                  >
                    Back to Home
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Confirm Modal for End Session / Leave Room */}
        <ConfirmModal
          isOpen={showEndSessionModal}
          title={
            roomCodeToEnd === 'ALL'
              ? hostedRooms.length > 1
                ? `End All Active Sessions (${hostedRooms.length})?`
                : 'End Active Session?'
              : (roomCodeToEnd && sessionStorage.getItem('airshare_user_role_' + roomCodeToEnd) === 'receiver' && sessionStorage.getItem('airshare_is_host_' + roomCodeToEnd) !== 'true') || userRole === 'receiver'
                ? 'Leave Room?'
                : `End Session (${roomCodeToEnd || activeRoom?.code})?`
          }
          description={
            roomCodeToEnd === 'ALL'
              ? hostedRooms.length > 1
                ? `Warning: Ending all sessions will permanently delete all ${hostedRooms.length} active rooms and their uploaded files. All connected participants will be disconnected. Are you sure you want to end all sessions?`
                : 'Warning: Ending this active session will permanently delete the room and its uploaded files. All connected participants will be disconnected. Are you sure you want to end this session?'
              : (roomCodeToEnd && sessionStorage.getItem('airshare_user_role_' + roomCodeToEnd) === 'receiver' && sessionStorage.getItem('airshare_is_host_' + roomCodeToEnd) !== 'true') || userRole === 'receiver'
                ? 'Are you sure you want to leave this room? If you leave, you will need to enter the 6-digit room code again to rejoin. (The sender’s session will remain active).'
                : `Warning: Ending room ${roomCodeToEnd || activeRoom?.code} will permanently delete this room and its uploaded files. Connected participants will be disconnected. Are you sure you want to end this session?`
          }
          confirmText={
            roomCodeToEnd === 'ALL'
              ? hostedRooms.length > 1
                ? 'End All Sessions'
                : 'End Session'
              : (roomCodeToEnd && sessionStorage.getItem('airshare_user_role_' + roomCodeToEnd) === 'receiver' && sessionStorage.getItem('airshare_is_host_' + roomCodeToEnd) !== 'true') || userRole === 'receiver'
                ? 'Leave Room'
                : 'End Session'
          }
          cancelText="Cancel"
          variant={
            (roomCodeToEnd && sessionStorage.getItem('airshare_user_role_' + roomCodeToEnd) === 'receiver' && sessionStorage.getItem('airshare_is_host_' + roomCodeToEnd) !== 'true') || userRole === 'receiver'
              ? 'warning'
              : 'danger'
          }
          icon={
            (roomCodeToEnd && sessionStorage.getItem('airshare_user_role_' + roomCodeToEnd) === 'receiver' && sessionStorage.getItem('airshare_is_host_' + roomCodeToEnd) !== 'true') || userRole === 'receiver'
              ? 'leave'
              : 'power'
          }
          onConfirm={handleEndSession}
          onCancel={() => {
            setShowEndSessionModal(false);
            setRoomCodeToEnd(null);
          }}
        />

        {/* Confirm Modal for Clear All Files */}
        <ConfirmModal
          isOpen={showDeleteAllModal}
          title="Clear All Files?"
          description="Are you sure you want to delete all files in this room? This action cannot be undone."
          confirmText="Clear All"
          cancelText="Cancel"
          variant="danger"
          icon="trash"
          onConfirm={handleDeleteAllFiles}
          onCancel={() => setShowDeleteAllModal(false)}
        />

        {/* Confirm Modal for Re-generating Code */}
        <ConfirmModal
          isOpen={showRegenerateModal}
          title="Re-generate Room Code?"
          description="A new 6-digit code will be generated right here in this room. All current files will remain saved, while any old receivers will be disconnected."
          confirmText="Re-generate Code"
          cancelText="Cancel"
          variant="warning"
          icon="warning"
          onConfirm={handleRegenerateCode}
          onCancel={() => setShowRegenerateModal(false)}
        />

        {/* Confirm Modal for Disabling Member Uploads */}
        <ConfirmModal
          isOpen={showDisableMemberUploadsModal}
          title="Turn Off Member Uploads?"
          description={
            activeRoom
              ? (() => {
                  const memberFilesCount = activeRoom.files.filter((f) => !isHostFile(f, activeRoom)).length;

                  return memberFilesCount > 0
                    ? `Warning: Turning off member uploads will permanently delete all ${memberFilesCount} file(s) uploaded in member folders, and restrict future uploads to the host only. Are you sure you want to proceed?`
                    : 'Warning: Turning off member uploads will hide all member folders and restrict uploading to the host only. Are you sure you want to proceed?';
                })()
              : 'Warning: Turning off member uploads will delete all files uploaded in member folders.'
          }
          confirmText="Turn Off & Delete"
          cancelText="Cancel"
          variant="danger"
          icon="trash"
          onConfirm={handleConfirmDisableMemberUploads}
          onCancel={() => setShowDisableMemberUploadsModal(false)}
        />

        {/* QR Code & Share Modal */}
        {activeRoom && (
          <QrCodeModal
            isOpen={showQrModal}
            roomCode={activeRoom.code}
            onClose={() => setShowQrModal(false)}
            onShowToast={addToast}
          />
        )}

        {/* Member Personal Folder Setup Modal (Appears for receivers/members when member uploads is enabled) */}
        {activeRoom && Boolean(activeRoom.allowMemberUploads) && showFolderSetupModal && (localStorage.getItem('airshare_is_host_' + activeRoom.code) !== 'true') && (
          <MemberFolderSetupModal
            roomCode={activeRoom.code}
            defaultName={currentMember.name}
            defaultColor={currentMember.color}
            onSaveProfile={handleSaveMemberFolder}
            onClose={() => setShowFolderSetupModal(false)}
          />
        )}

        {/* Toast Notifications */}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />

        {/* Auth Modal */}
        <AuthModal 
          isOpen={showAuthModal} 
          onClose={() => {
            setShowAuthModal(false);
            setPendingPlan(null);
          }} 
          pendingPlan={pendingPlan}
          onSuccess={() => {
            if (pendingPlan) {
              const planToActivate = pendingPlan;
              setPendingPlan(null);
              setCashfreePlanId(planToActivate);
              setShowCashfreeModal(true);
            } else {
              addToast('Signed In', 'Welcome to ShareInAir!', 'success');
            }
          }}
        />

        {/* User Account & Storage Dashboard Modal */}
        <UserAccountDashboardModal
          isOpen={showUserDashboard}
          onClose={() => setShowUserDashboard(false)}
          currentUser={currentUser}
          userProfile={userProfile}
          hostedRooms={hostedRooms}
          activeRoom={activeRoom}
          onResumeRoom={handleResumeRoom}
          onEndRoom={handleTryEndSession}
          onOpenPricing={() => setShowPricingModal(true)}
          onCreateNewRoom={() => {
            setGeneratedCode('');
            setStep('code');
          }}
          onShowToast={addToast}
        />

        {/* Pricing & Plan Modal */}
        <PricingModal 
          isOpen={showPricingModal} 
          onClose={() => setShowPricingModal(false)} 
          onSelectPlan={(tier, cycle) => {
            setShowPricingModal(false);
            setCashfreePlanId(tier);
            if (cycle) setCashfreeCycle(cycle);
            setShowCashfreeModal(true);
          }}
          onUpgrade={() => {
            setShowPricingModal(false);
            setCashfreePlanId('pro');
            setShowCashfreeModal(true);
          }} 
        />

        {/* Cashfree Payment Gateway Modal */}
        <CashfreePaymentModal
          isOpen={showCashfreeModal}
          onClose={() => setShowCashfreeModal(false)}
          selectedPlanId={cashfreePlanId}
          billingCycle={cashfreeCycle}
          currentUser={currentUser}
          userProfile={userProfile}
          onPaymentSuccess={(planId, _orderId) => {
            setShowCashfreeModal(false);
            handleActivatePlan(planId, cashfreeCycle);
          }}
          onShowToast={addToast}
        />

        {/* Terms of Service & Privacy Policy Modal */}
        <TermsModal
          isOpen={showTermsModal}
          onClose={() => setShowTermsModal(false)}
        />

        {/* How It Works Guide Modal */}
        <HowItWorksModal
          isOpen={showHowItWorksModal}
          onClose={() => setShowHowItWorksModal(false)}
          onOpenCreate={() => {
            setGeneratedCode('');
            setStep('code');
          }}
        />

        {/* Knowledge Base & Guides Modal for AdSense Publisher Content */}
        <KnowledgeBaseModal
          isOpen={showKnowledgeBaseModal}
          onClose={() => setShowKnowledgeBaseModal(false)}
        />

        {/* Room Settings / Duration & B2B Branding Modal */}
        {activeRoom && (
          <RoomSettingsModal
            isOpen={showRoomSettingsModal}
            onClose={() => setShowRoomSettingsModal(false)}
            currentDuration={activeRoom.sessionDurationDays || 1}
            onSelectDuration={handleUpdateRoomDuration}
            isPasswordProtected={activeRoom.isPasswordProtected}
            roomPassword={activeRoom.roomPassword}
            customBranding={activeRoom.customBranding}
            onSaveSecurityAndBranding={handleSaveSecurityAndBranding}
            isPro={isPro}
            onOpenPricing={() => {
              setShowRoomSettingsModal(false);
              setShowPricingModal(true);
            }}
          />
        )}

        {/* Join Password Modal for Password-Protected Rooms */}
        {showJoinPasswordModal && pendingJoinData && (
          <JoinRoomModal
            roomCode={pendingJoinData.code}
            defaultName={pendingJoinData.nickname || currentMember.name}
            defaultColor={pendingJoinData.colorId || currentMember.color}
            isPasswordProtected={true}
            externalError={passwordModalError}
            isLoading={isLoading}
            onConfirmJoin={(nick, col, pwd) => {
              setPasswordModalError(null);
              handleJoinOrCreateRoom(
                pendingJoinData.code,
                nick,
                col,
                pendingJoinData.asSender,
                pendingJoinData.allowUploadsOption,
                pendingJoinData.customRoomName,
                pwd
              );
            }}
            onCancel={() => {
              setShowJoinPasswordModal(false);
              setPendingJoinData(null);
              setPasswordModalError(null);
              setIsLoading(false);
            }}
          />
        )}
      </div>
    </ShareInAirBackground>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
