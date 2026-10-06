import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Megaphone,
  PlusCircle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Upload,
  BarChart3,
  ShieldCheck,
  Zap,
  Trash2,
  Image as ImageIcon,
  LogOut,
  Lock,
  Check,
  Clock,
  Calendar,
  DollarSign,
  Timer,
  Pause,
  Play,
  ArrowLeft,
  Info,
  Radio,
  Eye,
  RefreshCw,
  Search,
  Filter,
  AlertTriangle,
  X,
  Sparkles,
  TrendingUp,
  MousePointerClick,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import {
  PromotionCampaign,
  WALLPAPER_PRESETS,
  WallpaperPreset,
  FLIGHT_DURATION_OPTIONS,
  FlightOption,
  CampaignSchedule,
  getSavedUserCampaigns,
  saveUserCampaign,
  deleteUserCampaign,
  getAllActiveCampaigns,
  getUserUploadedWallpapers,
  saveUserUploadedWallpapers,
  deleteUserUploadedWallpaper,
  addUserUploadedWallpaper,
  clearUserUploadedWallpapers,
  uploadCampaignVisual,
  syncCampaignsFromServer,
  syncUserUploadedWallpapers,
  fetchUserCampaignsDirect,
  updateUserCampaignStatusDirect,
  FALLBACK_CAMPAIGN_WALLPAPER,
  PaymentSuccessResult,
} from '../data/promotions';
import { saveDraftCampaignForm, loadDraftCampaignForm } from '../utils/wallpaperStorage';
import { auth, signInWithGoogle, logoutUser } from '../services/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ConfirmModal } from './ConfirmModal';
import { AdvertiserAnalyticsView } from './AdvertiserAnalyticsView';
import { CashfreePaymentModal } from './CashfreePaymentModal';
import { validateAndFitAdImage } from '../utils/adImageOptimizer';

interface AdvertiserDashboardPageProps {
  onBackToTransfer?: () => void;
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

type TabType = 'create_campaign' | 'analytics' | 'my_campaigns';

const CATEGORIES = [
  'Tech & AI',
  'Automotive & Luxury',
  'Design & Architecture',
  'Gaming & Entertainment',
  'Fashion & Lifestyle',
  'Productivity & SaaS',
  'Eco & Sustainability',
  'Art & Culture',
];

interface LocalAdvertiserUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export const AdvertiserDashboardPage: React.FC<AdvertiserDashboardPageProps> = ({
  onBackToTransfer,
  onShowToast,
}) => {
  const [currentUser, setCurrentUser] = useState<User | LocalAdvertiserUser | null>(() => {
    if (auth.currentUser) return auth.currentUser;
    try {
      const saved = localStorage.getItem('airshare_local_advertiser');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [authError, setAuthError] = useState<{
    code: string;
    message: string;
    hostname: string;
    description?: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<TabType>('my_campaigns');
  const [userCampaigns, setUserCampaigns] = useState<PromotionCampaign[]>(() => getSavedUserCampaigns());
  const [campaignFilter, setCampaignFilter] = useState<'all' | 'active' | 'pending' | 'paused' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [previewModalCampaign, setPreviewModalCampaign] = useState<PromotionCampaign | null>(null);

  const refreshCampaignsFromBackend = async (showToast = false) => {
    setIsSyncing(true);
    try {
      const liveCamps = await fetchUserCampaignsDirect();
      if (Array.isArray(liveCamps)) {
        setUserCampaigns(liveCamps);
        if (showToast) {
          onShowToast('Synced with Server', `Refreshed ${liveCamps.length} wallpaper flight records`, 'success');
        }
      }
    } catch (err) {
      console.warn('Error refreshing campaigns:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // Real-time sync on mount and auto-poll interval
  useEffect(() => {
    refreshCampaignsFromBackend();

    const handleCampaignsUpdate = () => {
      fetchUserCampaignsDirect().then((camps) => setUserCampaigns(camps));
    };

    window.addEventListener('shareinair_campaigns_updated', handleCampaignsUpdate);
    window.addEventListener('storage', handleCampaignsUpdate);
    window.addEventListener('focus', handleCampaignsUpdate);

    // Auto-poll server every 3.5s so admin approval immediately updates in real-time
    const pollTimer = setInterval(() => {
      fetchUserCampaignsDirect().then((camps) => {
        if (Array.isArray(camps)) {
          setUserCampaigns(camps);
        }
      });
    }, 3500);

    return () => {
      window.removeEventListener('shareinair_campaigns_updated', handleCampaignsUpdate);
      window.removeEventListener('storage', handleCampaignsUpdate);
      window.removeEventListener('focus', handleCampaignsUpdate);
      clearInterval(pollTimer);
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          localStorage.setItem(
            'airshare_local_advertiser',
            JSON.stringify({
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
              photoURL: user.photoURL,
            })
          );
        } catch {}
      }
    });
    return () => unsubscribe();
  }, []);

  // Form State for creating a campaign (with draft auto-restore)
  const initialDraft = typeof window !== 'undefined' ? loadDraftCampaignForm() : null;
  const initialStoredWallpapers = getUserUploadedWallpapers();

  const [brandName, setBrandName] = useState(initialDraft?.brandName || '');
  const [campaignTitle, setCampaignTitle] = useState(initialDraft?.campaignTitle || '');
  const [description, setDescription] = useState(initialDraft?.description || '');
  const [tagline, setTagline] = useState(initialDraft?.tagline || '');
  const [category, setCategory] = useState(initialDraft?.category || CATEGORIES[0]);
  const [ctaText, setCtaText] = useState(initialDraft?.ctaText || 'Explore Drop');
  const [ctaLink, setCtaLink] = useState(initialDraft?.ctaLink || 'https://');
  const [badgeText, setBadgeText] = useState('SPONSORED');
  const [wallpapers, setWallpapers] = useState<WallpaperPreset[]>(() => initialStoredWallpapers);
  const [imageUrl, setImageUrl] = useState<string>(() => {
    if (initialDraft?.imageUrl) return initialDraft.imageUrl;
    return initialStoredWallpapers.length > 0 ? initialStoredWallpapers[0].imageUrl : '';
  });
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    if (initialDraft?.selectedPresetId) return initialDraft.selectedPresetId;
    return initialStoredWallpapers.length > 0 ? initialStoredWallpapers[0].id : '';
  });
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // Flight & Budget State
  const [selectedFlightId, setSelectedFlightId] = useState<string>(initialDraft?.selectedFlightId || 'flight_7d');
  const [customHours, setCustomHours] = useState<number>(48);
  const [dailyBudget, setDailyBudget] = useState<number>(200);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  // Sync IndexedDB wallpapers on mount
  useEffect(() => {
    syncUserUploadedWallpapers().then((persisted) => {
      if (persisted && persisted.length > 0) {
        setWallpapers(persisted);
        setImageUrl((prev) => {
          if (!prev || prev.startsWith('/uploads/')) {
            return persisted[0].imageUrl;
          }
          return prev;
        });
        setSelectedPresetId((prev) => prev || persisted[0].id);
      }
    });
  }, []);

  // Auto-save draft form changes
  useEffect(() => {
    saveDraftCampaignForm({
      brandName,
      campaignTitle,
      description,
      tagline,
      category,
      ctaText,
      ctaLink,
      imageUrl,
      selectedPresetId,
      selectedFlightId,
    });
  }, [brandName, campaignTitle, description, tagline, category, ctaText, ctaLink, imageUrl, selectedPresetId, selectedFlightId]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flight calculations
  const currentFlight =
    FLIGHT_DURATION_OPTIONS.find((f) => f.id === selectedFlightId) || FLIGHT_DURATION_OPTIONS[0];
  const effectiveHours = selectedFlightId === 'flight_custom' ? customHours : currentFlight.hours;
  const effectiveDays = Math.max(1, Math.round((effectiveHours / 24) * 10) / 10);
  const totalBudget =
    currentFlight.fixedTotalBudget !== undefined
      ? currentFlight.fixedTotalBudget
      : Math.max(1, Math.round(dailyBudget * (effectiveHours / 24)));
  const cpmRate = currentFlight.cpm;
  const estimatedImpressions = Math.max(
    100,
    Math.round((totalBudget / Math.max(0.1, cpmRate)) * 1000)
  );
  const estimatedClicks = Math.round(estimatedImpressions * 0.052);
  const estimatedCpc = totalBudget > 0 && estimatedClicks > 0 ? (totalBudget / estimatedClicks).toFixed(2) : '0.25';

  // Quick Instant Login for Advertiser
  const handleInstantSignIn = (email = 'manindersinghjudge@gmail.com', name = 'Maninder Singh') => {
    const localUser: LocalAdvertiserUser = {
      uid: 'adv_' + Date.now(),
      displayName: name,
      email: email,
      photoURL: null,
    };
    setCurrentUser(localUser);
    setAuthError(null);
    try {
      localStorage.setItem('airshare_local_advertiser', JSON.stringify(localUser));
    } catch {}
    if (!brandName) {
      setBrandName(name.split(' ')[0] + ' Studios');
    }
    onShowToast('Signed In Successfully', `Welcome ${name} to Advertiser Studio!`, 'success');
  };

  // Handle Google Sign In
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogle();
      if (user) {
        setCurrentUser(user);
        try {
          localStorage.setItem(
            'airshare_local_advertiser',
            JSON.stringify({
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
              photoURL: user.photoURL,
            })
          );
        } catch {}
        onShowToast(
          'Welcome to Advertiser Studio!',
          `Signed in as ${user.displayName || user.email}`,
          'success'
        );
        if (!brandName && user.displayName) {
          setBrandName(user.displayName.split(' ')[0] + ' Studios');
        }
      }
    } catch (error: any) {
      console.error('Sign-in error:', error);
      const isUnauthorizedDomain =
        error?.code === 'auth/unauthorized-domain' ||
        error?.message?.includes('unauthorized-domain');
      const isPopupBlocked =
        error?.code === 'auth/popup-blocked' ||
        error?.message?.includes('popup-blocked');
      const isPopupClosed =
        error?.code === 'auth/popup-closed-by-user' ||
        error?.code === 'auth/cancelled-popup-request';
      const hostname = typeof window !== 'undefined' ? window.location.hostname : 'current domain';

      let description = 'Could not complete Google Sign-in.';
      if (isUnauthorizedDomain) {
        description = `Domain "${hostname}" is not yet added to Authorized Domains in Firebase Console.`;
      } else if (isPopupBlocked) {
        description = 'The Google sign-in popup was blocked by your browser settings.';
      } else if (isPopupClosed) {
        description = 'The sign-in popup was closed before completing.';
      } else if (error?.message) {
        description = error.message;
      }

      setAuthError({
        code: error?.code || 'auth/error',
        message: error?.message || 'Authentication error',
        hostname,
        description,
      });

      if (isUnauthorizedDomain) {
        onShowToast(
          'Domain Authorization Needed',
          `Add ${hostname} to Firebase Console Authorized Domains or use 1-Click Instant Sign-In below.`,
          'info'
        );
      } else if (!isPopupClosed) {
        onShowToast(
          'Google Sign In Notice',
          description,
          'error'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  // Handle Sign Out
  const handleSignOut = async () => {
    try {
      await logoutUser();
    } catch (err: any) {
      console.error('Sign out error:', err);
    }
    setCurrentUser(null);
    try {
      localStorage.removeItem('airshare_local_advertiser');
    } catch {}
    onShowToast('Signed Out', 'You have been signed out of Advertiser Studio', 'info');
  };

  // Preset Selection
  const handleSelectPreset = (preset: WallpaperPreset) => {
    setSelectedPresetId(preset.id);
    setImageUrl(preset.imageUrl);
  };

  // Delete Individual Wallpaper Picture
  const handleDeleteWallpaper = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteUserUploadedWallpaper(id);
    setWallpapers(updated);
    if (selectedPresetId === id) {
      if (updated.length > 0) {
        setSelectedPresetId(updated[0].id);
        setImageUrl(updated[0].imageUrl);
      } else {
        setSelectedPresetId('');
        setImageUrl('');
      }
    }
    onShowToast('Visual Removed', 'Ad visual removed from your library', 'info');
  };

  // Clear all uploaded visuals
  const handleClearAllWallpapers = () => {
    clearUserUploadedWallpapers();
    setWallpapers([]);
    setSelectedPresetId('');
    setImageUrl('');
    onShowToast('Cleared All', 'Uploaded visual library cleared', 'info');
  };

  const [isUploadingVisual, setIsUploadingVisual] = useState(false);

  // Custom File Upload for Wallpaper with 16:9 Screen Fit Auto-Optimizer
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const rawFile = files[0];
    if (!rawFile.type.startsWith('image/')) {
      onShowToast('Invalid File', 'Please upload a valid image file (JPG, PNG, WebP)', 'error');
      return;
    }
    if (rawFile.size > 25 * 1024 * 1024) {
      onShowToast('File Too Large', 'Maximum image size is 25MB', 'error');
      return;
    }

    setIsUploadingVisual(true);
    onShowToast('Optimizing Screen Fit...', 'Calibrating image to standard 16:9 widescreen format (1920x1080)', 'info');

    try {
      // Auto calibrate and center-crop to 16:9 widescreen canvas
      const processed = await validateAndFitAdImage(rawFile);
      const file = processed.file;

      const customId = 'custom-' + Date.now();
      const newPreset: WallpaperPreset = {
        id: customId,
        name: brandName.trim() ? `${brandName.trim()} Ad` : rawFile.name.replace(/\.[^/.]+$/, ''),
        category: category || 'Custom Ad',
        imageUrl: processed.dataUrl,
        previewUrl: processed.dataUrl,
        recommendedColor: '#0ea5e9',
      };

      // 1. Instantly store in persistent browser storage so it NEVER disappears on refresh
      const updated = addUserUploadedWallpaper(newPreset);
      setWallpapers(updated);
      setSelectedPresetId(customId);
      setImageUrl(processed.dataUrl);

      // 2. Also background upload to server
      uploadCampaignVisual(file).catch((err) => {
        console.warn('Background server visual upload:', err);
      });

      if (processed.wasCropped) {
        onShowToast(
          'Screen Fit Optimized! 🎯',
          `Auto-fitted from ${processed.originalDimensions} to 16:9 Full HD (${processed.width}x${processed.height}) for perfect screen fit`,
          'success'
        );
      } else {
        onShowToast(
          'Artwork Ready! 🎨',
          `16:9 Full HD wallpaper (${processed.width}x${processed.height}) locked in for this flight`,
          'success'
        );
      }
    } catch (err: any) {
      console.warn('Image fit processing failed, falling back:', err);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          const customId = 'custom-' + Date.now();
          const fallbackPreset: WallpaperPreset = {
            id: customId,
            name: brandName.trim() ? `${brandName.trim()} Ad` : 'My Custom Ad',
            category: category || 'Custom Ad',
            imageUrl: event.target.result,
            previewUrl: event.target.result,
            recommendedColor: '#0ea5e9',
          };
          const updated = addUserUploadedWallpaper(fallbackPreset);
          setWallpapers(updated);
          setSelectedPresetId(customId);
          setImageUrl(event.target.result);
          onShowToast('Artwork Selected', 'Visual ready for flight', 'success');
        }
      };
      reader.readAsDataURL(rawFile);
    } finally {
      setIsUploadingVisual(false);
      e.target.value = '';
    }
  };

  // Campaign Form Submission - validates and opens payment checkout
  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);

    if (!brandName.trim()) {
      onShowToast('Missing Brand Name', 'Please specify your brand or advertiser name', 'error');
      return;
    }

    if (!campaignTitle.trim()) {
      onShowToast('Missing Headline', 'Please specify a campaign headline for the wallpaper', 'error');
      return;
    }

    if (!ctaLink.trim() || !ctaLink.includes('.')) {
      onShowToast(
        'Missing Destination Link',
        'Please enter a valid website link (e.g. https://brand.com)',
        'error'
      );
      return;
    }

    const finalImageUrl =
      imageUrl && imageUrl.trim()
        ? imageUrl.trim()
        : wallpapers.length > 0 && wallpapers[0].imageUrl
        ? wallpapers[0].imageUrl
        : '';

    if (!finalImageUrl) {
      onShowToast('Visual Artwork Required', 'Please upload or select a brand wallpaper image before proceeding to payment', 'error');
      return;
    }

    // Open Cashfree Checkout Modal
    setIsPaymentModalOpen(true);
  };

  // Called after payment is verified and confirmed
  const handlePaymentSuccess = (paymentResult: PaymentSuccessResult) => {
    setIsSubmitting(true);

    const now = Date.now();
    const flightEnd = now + effectiveHours * 60 * 60 * 1000;

    const schedule: CampaignSchedule = {
      durationHours: effectiveHours,
      durationLabel: selectedFlightId === 'flight_custom' ? `${effectiveHours} Hours Flight` : currentFlight.label,
      startDate: now,
      endDate: flightEnd,
      cpmRate,
      budgetType: 'daily',
      dailyBudget,
      totalBudget,
      targetImpressions: estimatedImpressions,
      estimatedClicks,
      currency: '$',
      shareOfVoice: currentFlight.shareOfVoice,
    };

    const finalImageUrl =
      imageUrl && imageUrl.trim()
        ? imageUrl.trim()
        : wallpapers.length > 0 && wallpapers[0].imageUrl
        ? wallpapers[0].imageUrl
        : '';

    const newCampaign: PromotionCampaign = {
      id: `campaign-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      title: campaignTitle.trim(),
      subtitle: `${effectiveDays} Day Full-Screen Takeover (${currentFlight.shareOfVoice})`,
      sponsorOrArtist: brandName.trim(),
      category,
      tagline: description.trim() || tagline.trim() || `Official brand presentation by ${brandName.trim()}.`,
      description: description.trim() || tagline.trim() || `Premium full-screen takeover flight running for ${effectiveHours} hours on AirShare. Target: ${estimatedImpressions.toLocaleString()} views.`,
      author: {
        name: currentUser?.displayName || brandName.trim(),
        handle: `@${(currentUser?.displayName || brandName).trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        location: 'Verified Brand Flight',
        role: 'Official Advertiser',
      },
      ctaText: ctaText.trim() || 'Visit Website',
      ctaLink: ctaLink.trim().startsWith('http') ? ctaLink.trim() : `https://${ctaLink.trim()}`,
      badge: badgeText.trim().toUpperCase() || 'SPONSORED',
      imageUrl: finalImageUrl,
      imageUrls: imageUrls.length > 0 ? imageUrls : [finalImageUrl],
      isUserCreated: true,
      status: 'pending_approval',
      paymentStatus: 'paid',
      paymentDetails: paymentResult,
      impressions: 0,
      clicks: 0,
      createdAt: now,
      plan: 'custom',
      schedule,
      specs: {
        medium: '100% Share of Voice Full Wallpaper Takeover',
        curatedBy: 'AirShare Advertising Engine',
        edition: `${effectiveHours}h Flight · $${cpmRate.toFixed(2)} CPM`,
      },
    };

    // Save to local storage and sync to server
    const updated = saveUserCampaign(newCampaign);
    setUserCampaigns(updated);

    // Sync to server API immediately
    syncCampaignsFromServer().catch(() => {});

    setIsSubmitting(false);
    onShowToast(
      'Campaign Launched! 🚀',
      `"${newCampaign.title}" has been booked and submitted for live wallpaper rotation!`,
      'success'
    );
    setActiveTab('my_campaigns');
  };

  const handleDeleteCampaign = async (id: string) => {
    if (!window.confirm('Are you sure you want to remove this campaign record?')) return;
    const updated = deleteUserCampaign(id);
    setUserCampaigns(updated);
    onShowToast('Campaign Removed', 'Campaign removed from your advertiser dashboard', 'info');
  };

  const handleToggleCampaignStatus = async (camp: PromotionCampaign) => {
    const nextStatus = camp.status === 'paused' ? 'active' : 'paused';
    const updated = await updateUserCampaignStatusDirect(camp.id, nextStatus);
    setUserCampaigns(updated);
    onShowToast(
      nextStatus === 'active' ? 'Flight Resumed 🟢' : 'Flight Paused ⏸️',
      `"${camp.title}" is now ${nextStatus}`,
      'info'
    );
  };

  const handleBack = () => {
    if (onBackToTransfer) {
      onBackToTransfer();
    } else {
      window.location.href = window.location.origin + window.location.pathname;
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#fbf9f5] text-stone-900 flex flex-col font-sans selection:bg-amber-200">
      {/* ================= TOP NAVIGATION BAR ================= */}
      <header className="sticky top-0 z-30 px-4 sm:px-8 py-3.5 bg-[#f5f1e8]/95 backdrop-blur-md border-b border-[#e5dfd5] flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 border border-[#d6cec0] text-stone-800 text-xs font-bold transition-all shadow-sm cursor-pointer"
            title="Return to file transfer screen"
          >
            <ArrowLeft className="w-4 h-4 text-stone-600" />
            <span>Back to File Transfer</span>
          </button>

          <div className="hidden sm:block h-5 w-px bg-stone-300" />

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center shadow-sm">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-stone-900 tracking-tight leading-none">
                ShareInAir Advertiser Studio
              </h1>
              <span className="text-[10px] text-stone-500 font-medium">
                ShareInAir Wallpaper Advertising Network
              </span>
            </div>
          </div>
        </div>

        {/* User profile / Auth Status */}
        <div className="flex items-center gap-3">
          {currentUser ? (
            <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-2xl bg-white border border-[#e2dcd2] shadow-sm">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'User'}
                  className="w-7 h-7 rounded-full object-cover border border-stone-300"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-amber-100 text-stone-800 flex items-center justify-center text-xs font-bold">
                  {(currentUser.displayName || currentUser.email || 'A')[0].toUpperCase()}
                </div>
              )}
              <div className="text-left min-w-0">
                <div className="text-xs font-bold text-stone-900 truncate max-w-[140px]">
                  {currentUser.displayName || currentUser.email?.split('@')[0]}
                </div>
                <div className="text-[10px] text-emerald-700 font-semibold leading-none">
                  Verified Advertiser
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg transition-colors ml-1 cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleGoogleSignIn}
              disabled={isSigningIn}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              {isSigningIn ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <span>Sign in with Google</span>
              )}
            </button>
          )}
        </div>
      </header>

      {/* ================= MAIN CONTAINER ================= */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-6">
        {/* ================= IF NOT SIGNED IN ================= */}
        {!currentUser ? (
          <div className="py-16 sm:py-24 flex items-center justify-center">
            <div className="max-w-md w-full text-center space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-[#e5ded4] shadow-xl">
              <div className="relative mx-auto w-16 h-16 rounded-3xl bg-[#f0eae0] border border-[#e0d6c5] flex items-center justify-center text-stone-800 shadow-sm">
                <Megaphone className="w-8 h-8 text-stone-800" />
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center shadow-md">
                  <Lock className="w-3.5 h-3.5" />
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-bold text-stone-900">
                  Advertiser Studio Login
                </h2>
                <p className="text-xs text-stone-600 mt-2 leading-relaxed">
                  Sign in to launch full-screen wallpaper takeovers, manage campaign flight hours, and track real-time transfer impressions.
                </p>
              </div>

              {/* Unauthorized domain banner if encountered */}
              {authError && authError.code === 'auth/unauthorized-domain' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-left space-y-2.5 text-xs text-stone-800 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>Firebase Authorized Domain Required</span>
                  </div>
                  <p className="text-[11px] text-stone-700 leading-relaxed">
                    Google OAuth requires your custom domains to be added to Authorized Domains in your Firebase Console:
                  </p>
                  <div className="flex flex-col gap-1.5 font-mono text-[11px] text-stone-800">
                    {['shareinair.com', 'www.shareinair.com'].map((dom) => (
                      <div key={dom} className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-amber-200">
                        <span className="truncate font-bold text-amber-950">{dom}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(dom);
                            onShowToast('Copied!', `${dom} copied to clipboard`, 'success');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="pt-1">
                    <a
                      href="https://console.firebase.google.com/project/gen-lang-client-0314158911/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-900 hover:bg-amber-800 text-white font-bold text-[11px] transition-colors"
                    >
                      <span>Open Firebase Console Settings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* Benefits */}
              <div className="p-4 rounded-2xl bg-[#fbf9f5] border border-[#e5ded4] text-left space-y-2.5 text-xs text-stone-700">
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span><strong>100% Share of Voice:</strong> Clean full-screen background visual</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span><strong>Clickable Background:</strong> Users click anywhere to visit your site</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span><strong>Flight Control:</strong> Flexible flight hours & daily budgets</span>
                </div>
              </div>

              <button
                id="btn-google-signin-page"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full py-3.5 px-6 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm shadow-xl shadow-stone-900/15 flex items-center justify-center gap-3 transition-all transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
              >
                {isSigningIn ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                )}
                <span>{isSigningIn ? 'Connecting with Google...' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* ================= IF SIGNED IN ================= */
          <div className="space-y-6">
            {/* TABS */}
            <div className="flex items-center gap-2 border-b border-[#e5dfd5] pb-px overflow-x-auto">
              <button
                onClick={() => setActiveTab('my_campaigns')}
                className={`px-4 py-2.5 rounded-t-2xl font-bold text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x whitespace-nowrap ${
                  activeTab === 'my_campaigns'
                    ? 'bg-white border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                }`}
              >
                <Megaphone className="w-4 h-4 text-emerald-700" />
                <span>My Campaign Flights</span>
                {userCampaigns.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-stone-900 text-white text-xs font-mono">
                    {userCampaigns.length}
                  </span>
                )}
                {userCampaigns.some((c) => c.status === 'active') && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                    LIVE
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('create_campaign')}
                className={`px-4 py-2.5 rounded-t-2xl font-bold text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x whitespace-nowrap ${
                  activeTab === 'create_campaign'
                    ? 'bg-white border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                }`}
              >
                <PlusCircle className="w-4 h-4 text-amber-700" />
                <span>Book New Ad Flight</span>
              </button>

              <button
                onClick={() => setActiveTab('analytics')}
                className={`px-4 py-2.5 rounded-t-2xl font-bold text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x whitespace-nowrap ${
                  activeTab === 'analytics'
                    ? 'bg-white border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-sky-700" />
                <span>Analytics & Performance</span>
              </button>
            </div>

            {/* TAB 1: CREATE FLIGHT */}
            {activeTab === 'create_campaign' && (
              <form noValidate onSubmit={handleCreateCampaign} className="space-y-6">
                <div className="p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm flex items-start gap-4">
                  <div className="p-3 rounded-2xl bg-amber-100 text-amber-900 shrink-0">
                    <Megaphone className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-stone-900">
                      Configure ShareInAir Full-Bleed Wallpaper Flight
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-600 mt-1 leading-relaxed">
                      Deliver your brand visual across 100% of the viewport during file transfers. When users click anywhere on the background wallpaper, they are directed straight to your landing page.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Left Column: Form & Flight Planning */}
                  <div className="lg:col-span-7 space-y-6">
                    {/* Brand & Headline */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1.5">
                          Brand / Advertiser Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          placeholder="e.g. Nike, Figma, Apple, Spotify"
                          className={`w-full px-4 py-3 rounded-2xl bg-white border text-stone-900 placeholder-stone-400 text-sm focus:outline-none shadow-sm ${
                            hasAttemptedSubmit && !brandName.trim()
                              ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/10 focus:border-rose-600'
                              : 'border-[#d6cec0] focus:border-stone-900'
                          }`}
                        />
                        {hasAttemptedSubmit && !brandName.trim() && (
                          <p className="text-[11px] font-bold text-rose-600 mt-1">Brand name is required.</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1.5">
                          Campaign Headline / Title * (Displayed on Left Side)
                        </label>
                        <input
                          type="text"
                          required
                          value={campaignTitle}
                          onChange={(e) => setCampaignTitle(e.target.value)}
                          placeholder="e.g. Polestar 4: Electric SUV Coupé"
                          className={`w-full px-4 py-3 rounded-2xl bg-white border text-stone-900 placeholder-stone-400 text-sm focus:outline-none shadow-sm ${
                            hasAttemptedSubmit && !campaignTitle.trim()
                              ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/10 focus:border-rose-600'
                              : 'border-[#d6cec0] focus:border-stone-900'
                          }`}
                        />
                        {hasAttemptedSubmit && !campaignTitle.trim() && (
                          <p className="text-[11px] font-bold text-rose-600 mt-1">Campaign headline is required.</p>
                        )}
                        <p className="text-[10px] text-stone-500 mt-1">
                          Displayed as the large prominent title on the <strong>Left Side</strong> of the transfer screen.
                        </p>
                      </div>
                    </div>

                    {/* Dedicated Campaign Description & Story Column */}
                    <div className="p-4 rounded-3xl bg-[#fcfbfa] border border-[#e5dfd5] space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-600" />
                          <span>Campaign Description & Tagline Story *</span>
                        </label>
                      </div>
                      <p className="text-[11px] text-stone-600">
                        Write your brand story or message here. This will be showcased directly beneath your headline on the left side of the live screen.
                      </p>
                      <textarea
                        rows={3}
                        value={description || tagline}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          setTagline(e.target.value);
                        }}
                        placeholder="e.g. Discover the untamed majesty of glacial mountain ranges beneath soft golden cloudscapes."
                        className="w-full px-4 py-3 rounded-2xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-xs focus:outline-none focus:border-stone-900 shadow-sm leading-relaxed"
                      />
                      <div className="flex items-center justify-between text-[10px] text-stone-500">
                        <span>Tip: Keep it inspiring and under 25 words for maximum visual appeal.</span>
                        <span className="font-mono">{(description || tagline).length}/250 chars</span>
                      </div>
                    </div>

                    {/* Destination Link & CTA Text */}
                    <div className="p-4 rounded-3xl bg-amber-500/5 border-2 border-amber-500/20 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-xl bg-amber-500/10 text-amber-700 shrink-0">
                            <ExternalLink className="w-4 h-4" />
                          </div>
                          <div>
                            <label className="block text-xs font-black text-stone-900">
                              Promotion Redirect Link (Destination URL) *
                            </label>
                            <p className="text-[11px] text-stone-600">
                              When a user clicks on this wallpaper promotion, they will be redirected directly to this website URL.
                            </p>
                          </div>
                        </div>
                        {ctaLink && ctaLink.includes('.') && (
                          <a
                            href={ctaLink.startsWith('http') ? ctaLink : `https://${ctaLink}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
                          >
                            <span>Test Redirect Link</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            Target Website URL *
                          </label>
                          <input
                            type="text"
                            required
                            value={ctaLink}
                            onChange={(e) => setCtaLink(e.target.value)}
                            placeholder="https://yourbrand.com/offer"
                            className={`w-full px-4 py-2.5 rounded-2xl bg-white border text-stone-900 font-mono text-xs focus:outline-none shadow-sm ${
                              hasAttemptedSubmit && (!ctaLink.trim() || !ctaLink.includes('.'))
                                ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/10 focus:border-rose-600'
                                : 'border-[#d6cec0] focus:border-stone-900'
                            }`}
                          />
                          {hasAttemptedSubmit && (!ctaLink.trim() || !ctaLink.includes('.')) && (
                            <p className="text-[11px] font-bold text-rose-600 mt-1">Valid website URL is required.</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            CTA Button Label
                          </label>
                          <input
                            type="text"
                            value={ctaText}
                            onChange={(e) => setCtaText(e.target.value)}
                            placeholder="Visit Website, Buy Now, Claim Offer"
                            className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 shadow-sm"
                          />
                        </div>
                      </div>

                      {/* Quick CTA Suggestions */}
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className="text-[11px] text-stone-500 font-medium mr-1">Quick CTA:</span>
                        {['Visit Website', 'Explore Offer', 'Buy Now', 'Learn More', 'Download App', 'Book Now'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCtaText(preset)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                              ctaText === preset
                                ? 'bg-stone-900 text-white'
                                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Tagline & Category */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1.5">
                          Sub-tagline (On bottom bar)
                        </label>
                        <input
                          type="text"
                          value={tagline}
                          onChange={(e) => setTagline(e.target.value)}
                          placeholder="e.g. Pure performance meets Scandinavian design."
                          className="w-full px-4 py-3 rounded-2xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-sm focus:outline-none focus:border-stone-900 shadow-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 mb-1.5">
                          Industry Category
                        </label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full px-3.5 py-3 rounded-2xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 shadow-sm"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Wallpaper Visual Upload Section (Strict 1 Creative Per Flight) */}
                    <div className="p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="text-xs font-bold text-stone-900 flex items-center gap-2">
                            <Upload className="w-4 h-4 text-stone-800" />
                            <span>Brand Ad Creative Visual (Fixed 16:9 Screen Fit) *</span>
                          </label>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            Standard Desktop Wallpaper Format: <strong>1920x1080 (16:9 Full HD)</strong> or <strong>2560x1440 (2K) / 3840x2160 (4K)</strong>. Automatically auto-fitted for perfect full-screen display.
                          </p>
                        </div>

                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider border border-emerald-300">
                          Fixed 16:9 Auto-Fit
                        </span>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileUpload}
                        className="hidden"
                      />

                      {/* If Image is Uploaded / Selected */}
                      {imageUrl ? (
                        <div className="relative rounded-2xl overflow-hidden border border-[#d6cec0] bg-stone-950 p-4 space-y-3">
                          <div className="relative aspect-video max-h-56 rounded-xl overflow-hidden border border-white/10 mx-auto bg-stone-900 flex items-center justify-center">
                            <img
                              src={imageUrl}
                              alt="Active Ad Creative"
                              onError={(e) => {
                                const stored = getUserUploadedWallpapers();
                                if (stored.length > 0 && stored[0].imageUrl && stored[0].imageUrl !== imageUrl) {
                                  setImageUrl(stored[0].imageUrl);
                                  (e.target as HTMLImageElement).src = stored[0].imageUrl;
                                }
                              }}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute top-2 left-2 px-2.5 py-1 rounded-md bg-black/75 text-[10px] font-bold text-white backdrop-blur-xs flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Active Flight Wallpaper</span>
                            </div>
                            <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-[9px] font-mono text-stone-300">
                              Full-Bleed 1080p / 4K
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10 text-white">
                            <div className="text-xs font-medium text-stone-300 truncate max-w-sm">
                              Visual locked in for full-screen transfer takeover.
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isUploadingVisual}
                                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5 text-amber-300" />
                                <span>Replace Image</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setImageUrl('');
                                  setSelectedPresetId('');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* Main Drag & Drop Zone when empty */
                        <div
                          onClick={() => !isUploadingVisual && fileInputRef.current?.click()}
                          className={`p-8 rounded-2xl border-2 border-dashed border-[#d6cec0] hover:border-stone-900 bg-[#fbf9f5] hover:bg-amber-50/40 transition-all flex flex-col items-center justify-center gap-2.5 text-center group ${
                            isUploadingVisual ? 'opacity-70 cursor-wait' : 'cursor-pointer'
                          }`}
                        >
                          <div className="p-3.5 rounded-2xl bg-white border border-[#e5dfd5] text-stone-800 shadow-sm group-hover:scale-105 transition-transform">
                            {isUploadingVisual ? (
                              <RefreshCw className="w-6 h-6 text-amber-600 animate-spin" />
                            ) : (
                              <Upload className="w-6 h-6 text-stone-900" />
                            )}
                          </div>
                          <div>
                            <span className="text-sm font-bold text-stone-900 block">
                              {isUploadingVisual
                                ? 'Uploading & Optimizing Wallpaper Visual...'
                                : 'Click to Upload Ad Creative (JPG, PNG, WebP)'}
                            </span>
                            <span className="text-xs text-stone-500 mt-0.5 block">
                              Recommended: 2560x1440 or 1920x1080 &bull; 1 Image per Booking &bull; Up to 25MB
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Direct Image URL input */}
                      <div className="pt-1">
                        <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                          Or Paste Direct High-Res Image URL
                        </label>
                        <input
                          type="text"
                          value={imageUrl}
                          onChange={(e) => {
                            setImageUrl(e.target.value);
                            setSelectedPresetId('url-custom');
                          }}
                          placeholder="https://yourbrand.com/campaign-wallpaper.jpg"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-xs focus:outline-none focus:border-stone-900 shadow-sm font-mono"
                        />
                      </div>
                    </div>

                    {/* Flight Duration & Pricing */}
                    <div className="p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="text-xs font-bold text-stone-900 flex items-center gap-2">
                            <Clock className="w-4 h-4 text-amber-700" />
                            <span>Flight Duration & Runtime Hours</span>
                          </label>
                          <p className="text-[11px] text-stone-500">
                            Based on standard ShareInAir wallpaper CPM flight rates
                          </p>
                        </div>
                      </div>

                      {/* Flight duration cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {FLIGHT_DURATION_OPTIONS.map((opt) => {
                          const isSelected = selectedFlightId === opt.id;
                          return (
                            <div
                              key={opt.id}
                              onClick={() => {
                                setSelectedFlightId(opt.id);
                                if (opt.id !== 'flight_custom') {
                                  setDailyBudget(opt.recommendedDailyBudget);
                                }
                              }}
                              className={`relative p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                                isSelected
                                  ? 'border-stone-900 bg-white ring-2 ring-stone-900/10 shadow-md'
                                  : 'border-[#dcd4c6] bg-[#fbf9f5] hover:bg-white text-stone-700'
                              }`}
                            >
                              {opt.badge && (
                                <span className="absolute -top-2 right-2 px-2 py-0.2 rounded-full bg-amber-400 text-stone-950 text-[9px] font-extrabold uppercase shadow-sm">
                                  {opt.badge}
                                </span>
                              )}

                              <div>
                                <div className="text-xs font-bold text-stone-900">
                                  {opt.shortLabel}
                                </div>
                                <div className="text-[11px] text-stone-500 font-mono mt-0.5">
                                  {opt.hours} Hours Flight
                                </div>
                              </div>

                              <div className="mt-2.5 pt-2 border-t border-stone-200/60 flex items-center justify-between">
                                <span className="text-[10px] text-stone-500">Rate</span>
                                <span className="text-xs font-bold text-stone-900">
                                  ${opt.cpm.toFixed(2)} CPM
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Custom flight input */}
                      {selectedFlightId === 'flight_custom' && (
                        <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-bold text-stone-900">
                              Custom Flight Hours
                            </div>
                            <div className="text-[11px] text-stone-600">
                              Set exact runtime duration for your campaign
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              max={2160}
                              value={customHours}
                              onChange={(e) =>
                                setCustomHours(Math.max(1, parseInt(e.target.value) || 1))
                              }
                              className="w-24 px-3 py-1.5 rounded-xl bg-white border border-stone-300 text-stone-900 font-bold text-sm text-center shadow-sm"
                            />
                            <span className="text-xs font-semibold text-stone-700">Hours ({effectiveDays} days)</span>
                          </div>
                        </div>
                      )}

                      {/* Daily Budget Slider */}
                      {selectedFlightId === 'flight_test' ? (
                        <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 shadow-xs space-y-2 mt-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                                <DollarSign className="w-4 h-4 text-emerald-700" />
                                <span>$1 Test Flight (Verification Mode)</span>
                              </label>
                              <p className="text-[11px] text-stone-600">
                                Special 1-hour trial plan for testing live Cashfree gateway checkout and wallpaper activation.
                              </p>
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold text-sm shadow-xs">
                              $1.00 USD
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-3 border-t border-stone-100 space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                                <DollarSign className="w-4 h-4 text-emerald-700" />
                                <span>Daily Budget Allocation</span>
                              </label>
                              <p className="text-[11px] text-stone-500">
                                Adjust impression volume and flight priority
                              </p>
                            </div>

                            <div className="flex items-center gap-1 bg-[#f5f1e8] px-3.5 py-1.5 rounded-xl border border-[#e0d6c5]">
                              <span className="text-xs font-bold text-stone-500">$</span>
                              <input
                                type="number"
                                min={1}
                                max={5000}
                                step={25}
                                value={dailyBudget}
                                onChange={(e) =>
                                  setDailyBudget(Math.max(1, parseInt(e.target.value) || 1))
                                }
                                className="w-20 bg-transparent text-sm font-bold text-stone-900 text-right focus:outline-none"
                              />
                              <span className="text-xs text-stone-500 font-medium">/ day</span>
                            </div>
                          </div>

                          <input
                            type="range"
                            min={25}
                            max={1000}
                            step={25}
                            value={dailyBudget}
                            onChange={(e) => setDailyBudget(parseInt(e.target.value))}
                            className="w-full h-2 bg-[#e5dfd5] rounded-lg appearance-none cursor-pointer accent-stone-900"
                          />

                          <div className="flex items-center justify-between text-[10px] text-stone-400">
                            <span>$25/day (Starter Flight)</span>
                            <span>$200/day (Recommended Standard)</span>
                            <span>$1,000/day (Full Domination)</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Economics & Live Wallpaper Preview */}
                  <div className="lg:col-span-5 space-y-6">
                    {/* Live Campaign Economics Card */}
                    <div className="p-6 rounded-3xl bg-stone-900 text-white shadow-2xl space-y-5">
                      <div className="flex items-center justify-between pb-4 border-b border-white/10">
                        <div>
                          <span className="text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                            Campaign Economics
                          </span>
                          <h3 className="text-xl font-bold text-white mt-0.5">
                            ${totalBudget.toLocaleString()} USD Total
                          </h3>
                        </div>
                        <span className="px-3 py-1.5 rounded-full bg-white/10 text-stone-200 text-xs font-mono font-semibold">
                          {effectiveHours} Hours Flight
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 text-xs">
                        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                          <div className="text-[10px] text-stone-400">Guaranteed Views</div>
                          <div className="text-lg font-bold text-white mt-0.5 font-mono">
                            {estimatedImpressions.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-stone-400 mt-0.5 font-mono">
                            @ ${cpmRate.toFixed(2)} CPM
                          </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                          <div className="text-[10px] text-stone-400">Est. Click Visits</div>
                          <div className="text-lg font-bold text-emerald-400 mt-0.5 font-mono">
                            ~{estimatedClicks.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-stone-400 mt-0.5 font-mono">
                            ~${estimatedCpc} per click
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between text-stone-300">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-amber-300" />
                            <span>Flight Duration</span>
                          </span>
                          <span className="font-semibold text-white">Instant ➔ {effectiveDays} Days</span>
                        </div>

                        <div className="flex items-center justify-between text-stone-300">
                          <span className="flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                            <span>Share of Voice</span>
                          </span>
                          <span className="font-bold text-white">{currentFlight.shareOfVoice}</span>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Live Wallpaper Simulation & Screen Layout Guide */}
                    <div className="p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold text-stone-900">
                        <span className="flex items-center gap-1.5">
                          <Eye className="w-4 h-4 text-amber-700" />
                          <span>Live Screen Layout Guide (Real-time Preview)</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          100% Live Mockup
                        </span>
                      </div>

                      {/* Informational Visual Guide Bar */}
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 flex items-start gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>Live Screen Display:</strong> Your <strong>Headline & Story Description</strong> will be prominently showcased on the <strong>Left Side</strong>, while the ShareInAir <strong>Room Code Box</strong> is docked on the <strong>Right Side</strong>.
                        </div>
                      </div>

                      <div className="relative w-full h-72 rounded-2xl overflow-hidden border border-[#d6cec0] shadow-xl bg-stone-950 flex flex-col justify-between p-4">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt="Preview"
                            onError={(e) => {
                              const stored = getUserUploadedWallpapers();
                              if (stored.length > 0 && stored[0].imageUrl && stored[0].imageUrl !== imageUrl) {
                                (e.target as HTMLImageElement).src = stored[0].imageUrl;
                              }
                            }}
                            className="absolute inset-0 w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-stone-900 via-stone-950 to-black">
                            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-amber-300 mb-2">
                              <Upload className="w-6 h-6" />
                            </div>
                            <span className="text-xs font-bold text-white">
                              Upload Your 1080p / 4K Brand Visual
                            </span>
                            <span className="text-[10px] text-stone-400 mt-0.5">
                              Live full-bleed takeover preview will appear here
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-b from-stone-950/40 via-transparent to-stone-950/70 pointer-events-none" />

                        {/* Top Bar with Brand & Duration */}
                        <div className="relative z-10 flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-lg bg-black/60 text-[9px] font-bold text-white backdrop-blur-xs">
                              {category}
                            </span>
                          </div>
                          <div className="text-[9px] text-white/90 font-mono bg-black/50 px-2 py-0.5 rounded backdrop-blur-md">
                            {effectiveHours}h Flight · 100% Takeover
                          </div>
                        </div>

                        {/* Middle Dual Section: LEFT (Headline & Description) | RIGHT (Docked Transfer Window) */}
                        <div className="relative z-10 flex items-center justify-between gap-3 my-auto">
                          {/* Left Column: Client's Headline & Description */}
                          <div className="w-1/2 flex flex-col items-start text-left gap-1 pr-1">
                            <h4 className="text-sm sm:text-base font-black text-white leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] line-clamp-2">
                              {campaignTitle || 'Your Campaign Headline'}
                            </h4>
                            <p className="text-[9px] sm:text-[10px] text-slate-100 font-serif italic line-clamp-2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] leading-tight">
                              &ldquo;{description || tagline || 'Your campaign description & story will be showcased here.'}&rdquo;
                            </p>
                          </div>

                          {/* Right Column: Docked File Sharing & Room Code Box */}
                          <div className="w-[125px] shrink-0 p-2.5 rounded-xl bg-slate-900/60 backdrop-blur-md border border-white/20 text-center shadow-xl space-y-1.5">
                            <div className="text-[8px] font-bold text-white/90">ShareInAir Room</div>
                            <div className="p-1 rounded-md bg-black/40 font-mono text-[9px] text-cyan-300 font-bold tracking-wider border border-white/10">
                              PIN: 482937
                            </div>
                            <div className="py-0.5 rounded bg-sky-500/80 text-[8px] font-bold text-white">
                              Enter Room ➔
                            </div>
                          </div>
                        </div>

                        {/* Bottom Bar Mock */}
                        <div className="relative z-10 p-2 rounded-xl bg-stone-950/80 backdrop-blur-md border border-white/10 flex items-center justify-between gap-2 shadow-xl">
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold text-white truncate">
                              {brandName || 'Brand / Advertiser'}
                            </div>
                            <p className="text-[8px] text-stone-300 truncate font-mono">
                              {ctaLink && ctaLink.includes('.') ? ctaLink : 'https://yourbrand.com'}
                            </p>
                          </div>

                          <div className="px-2.5 py-1 rounded-lg text-[9px] font-bold text-stone-950 bg-white shrink-0 flex items-center gap-1 shadow-md">
                            <span>{ctaText || 'Visit Website'}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* PROMINENT SUBMIT & PAYMENT BAR AT THE VERY BOTTOM OF THE ENTIRE FORM */}
                <div className="p-6 rounded-3xl bg-gradient-to-r from-stone-900 via-stone-950 to-stone-900 text-white shadow-2xl flex flex-col md:flex-row items-center justify-between gap-5 border border-stone-800 mt-6">
                  <div className="space-y-1 text-center md:text-left">
                    <div className="flex items-center justify-center md:justify-start gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-400 text-stone-950">
                        Ready for Submission
                      </span>
                      <span className="text-xs text-stone-300 font-mono">
                        ${totalBudget.toLocaleString()} USD &bull; {estimatedImpressions.toLocaleString()} Guaranteed Views
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Proceed to Payment & Submit for Admin Editorial Review
                    </h3>
                    <p className="text-xs text-stone-400">
                      After checkout, our admin team reviews your visual and approves your flight to go live across all screens.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || isUploadingVisual}
                    className="w-full md:w-auto px-8 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-black text-sm shadow-xl flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 transition-all transform hover:scale-[1.02] active:scale-95 shrink-0"
                  >
                    <Lock className="w-4 h-4 text-stone-950" />
                    <span>Pay ${totalBudget.toLocaleString()} & Submit Campaign ➔</span>
                  </button>
                </div>
              </form>
            )}

            {/* TAB: ANALYTICS & PERFORMANCE */}
            {activeTab === 'analytics' && (
              <AdvertiserAnalyticsView
                campaigns={userCampaigns}
                onShowToast={onShowToast}
                onNavigateToCreate={() => setActiveTab('create_campaign')}
              />
            )}

            {/* TAB 2: MY CAMPAIGNS (RECORDS & MANAGEMENT) */}
            {activeTab === 'my_campaigns' && (() => {
              const activeCount = userCampaigns.filter((c) => c.status === 'active').length;
              const pendingCount = userCampaigns.filter((c) => c.status === 'pending_approval').length;
              const pausedCount = userCampaigns.filter((c) => c.status === 'paused').length;
              const rejectedCount = userCampaigns.filter((c) => c.status === 'rejected').length;
              const totalImpressions = userCampaigns.reduce((sum, c) => sum + (c.impressions || 0), 0);
              const totalClicks = userCampaigns.reduce((sum, c) => sum + (c.clicks || 0), 0);
              const totalBudgetSpent = userCampaigns.reduce(
                (sum, c) => sum + (c.schedule?.totalBudget || c.paymentDetails?.amount || 0),
                0
              );
              const overallCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0';

              const filteredCampaigns = userCampaigns.filter((camp) => {
                if (campaignFilter !== 'all' && camp.status !== campaignFilter) return false;
                if (searchQuery.trim()) {
                  const q = searchQuery.toLowerCase();
                  const titleMatch = (camp.title || '').toLowerCase().includes(q);
                  const sponsorMatch = (camp.sponsorOrArtist || '').toLowerCase().includes(q);
                  const catMatch = (camp.category || '').toLowerCase().includes(q);
                  const txnMatch = (camp.paymentDetails?.transactionId || '').toLowerCase().includes(q);
                  const idMatch = (camp.id || '').toLowerCase().includes(q);
                  if (!titleMatch && !sponsorMatch && !catMatch && !txnMatch && !idMatch) return false;
                }
                return true;
              });

              return (
                <div className="space-y-6">
                  {/* Top Header & Intro */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5dfd5]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight">
                          Campaign Records & Live Ad Manager
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-stone-900 text-amber-300 text-xs font-mono font-bold">
                          {userCampaigns.length} Flights
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-stone-600 mt-1">
                        Track your approved live wallpapers, pending admin reviews, delivery impressions, and click-through performance.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => refreshCampaignsFromBackend(true)}
                        disabled={isSyncing}
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-stone-50 border border-[#d6cec0] text-stone-800 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                        title="Sync latest statuses from server"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-stone-600 ${isSyncing ? 'animate-spin text-amber-600' : ''}`} />
                        <span>{isSyncing ? 'Syncing...' : 'Refresh Status'}</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('create_campaign')}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black flex items-center gap-2 shadow-md transition-all cursor-pointer transform hover:scale-[1.02]"
                      >
                        <PlusCircle className="w-4 h-4 text-stone-950" />
                        <span>+ Book New Flight</span>
                      </button>
                    </div>
                  </div>

                  {/* Summary Metric KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {/* Active */}
                    <div
                      onClick={() => setCampaignFilter('active')}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        campaignFilter === 'active'
                          ? 'bg-emerald-500/15 border-emerald-500 shadow-sm ring-2 ring-emerald-400/30'
                          : 'bg-white hover:bg-emerald-50/50 border-[#e5dfd5]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Running Live
                        </span>
                        <span className="text-emerald-600">🟢</span>
                      </div>
                      <div className="text-2xl font-black text-emerald-950 font-mono mt-1">
                        {activeCount}
                      </div>
                      <div className="text-[10px] text-emerald-700 mt-0.5 truncate">
                        {activeCount > 0 ? 'Active in rotation' : 'No live ads'}
                      </div>
                    </div>

                    {/* Pending Review */}
                    <div
                      onClick={() => setCampaignFilter('pending')}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        campaignFilter === 'pending'
                          ? 'bg-amber-500/15 border-amber-500 shadow-sm ring-2 ring-amber-400/30'
                          : 'bg-white hover:bg-amber-50/50 border-[#e5dfd5]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-amber-800">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                          Admin Review
                        </span>
                        <span className="text-amber-600">⏳</span>
                      </div>
                      <div className="text-2xl font-black text-amber-950 font-mono mt-1">
                        {pendingCount}
                      </div>
                      <div className="text-[10px] text-amber-700 mt-0.5 truncate">
                        {pendingCount > 0 ? 'Awaiting approval' : 'None pending'}
                      </div>
                    </div>

                    {/* Paused */}
                    <div
                      onClick={() => setCampaignFilter('paused')}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        campaignFilter === 'paused'
                          ? 'bg-stone-200 border-stone-400 shadow-sm ring-2 ring-stone-400/30'
                          : 'bg-white hover:bg-stone-100/60 border-[#e5dfd5]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-stone-700">
                        <span>Paused</span>
                        <span>⏸️</span>
                      </div>
                      <div className="text-2xl font-black text-stone-900 font-mono mt-1">
                        {pausedCount}
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5 truncate">
                        {pausedCount > 0 ? 'Halted flights' : 'No paused ads'}
                      </div>
                    </div>

                    {/* Total Views */}
                    <div className="p-3.5 rounded-2xl bg-white border border-[#e5dfd5] shadow-xs">
                      <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                        <span>Delivered Views</span>
                        <Eye className="w-3.5 h-3.5 text-stone-500" />
                      </div>
                      <div className="text-2xl font-black text-stone-900 font-mono mt-1">
                        {totalImpressions.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5">Full impressions</div>
                    </div>

                    {/* Direct Clicks */}
                    <div className="p-3.5 rounded-2xl bg-white border border-[#e5dfd5] shadow-xs">
                      <div className="flex items-center justify-between text-[11px] font-bold text-sky-800">
                        <span>Direct Clicks</span>
                        <MousePointerClick className="w-3.5 h-3.5 text-sky-600" />
                      </div>
                      <div className="text-2xl font-black text-sky-950 font-mono mt-1">
                        {totalClicks.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-sky-700 mt-0.5 font-mono">{overallCtr}% CTR</div>
                    </div>

                    {/* Total Spend */}
                    <div className="p-3.5 rounded-2xl bg-white border border-[#e5dfd5] shadow-xs">
                      <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                        <span>Total Budget</span>
                        <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                      </div>
                      <div className="text-2xl font-black text-emerald-950 font-mono mt-1">
                        ${totalBudgetSpent.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5">USD Invested</div>
                    </div>
                  </div>

                  {/* Filter Tabs & Search Controls */}
                  <div className="p-4 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    {/* Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                      <button
                        onClick={() => setCampaignFilter('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          campaignFilter === 'all'
                            ? 'bg-stone-900 text-white shadow-xs'
                            : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                        }`}
                      >
                        <span>All Records</span>
                        <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                          {userCampaigns.length}
                        </span>
                      </button>

                      <button
                        onClick={() => setCampaignFilter('active')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          campaignFilter === 'active'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Live & Active</span>
                        <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                          {activeCount}
                        </span>
                      </button>

                      <button
                        onClick={() => setCampaignFilter('pending')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          campaignFilter === 'pending'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-900'
                        }`}
                      >
                        <span>⏳ Pending Review</span>
                        <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                          {pendingCount}
                        </span>
                      </button>

                      <button
                        onClick={() => setCampaignFilter('paused')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          campaignFilter === 'paused'
                            ? 'bg-stone-700 text-white shadow-xs'
                            : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                        }`}
                      >
                        <span>⏸️ Paused</span>
                        <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                          {pausedCount}
                        </span>
                      </button>

                      {rejectedCount > 0 && (
                        <button
                          onClick={() => setCampaignFilter('rejected')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                            campaignFilter === 'rejected'
                              ? 'bg-rose-700 text-white shadow-xs'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-900'
                          }`}
                        >
                          <span>❌ Rejected</span>
                          <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                            {rejectedCount}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Search Input */}
                    <div className="relative min-w-[220px] sm:min-w-[280px]">
                      <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search flight title, brand, or txn..."
                        className="w-full pl-9 pr-8 py-2 rounded-xl bg-stone-50 hover:bg-stone-100/80 focus:bg-white border border-[#e0d8cc] focus:border-stone-900 text-xs font-medium focus:outline-none transition-all"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Empty States */}
                  {userCampaigns.length === 0 ? (
                    <div className="text-center py-20 px-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm">
                      <div className="w-20 h-20 mx-auto rounded-3xl bg-amber-100 text-amber-900 flex items-center justify-center mb-5 shadow-inner">
                        <Megaphone className="w-10 h-10" />
                      </div>
                      <h3 className="text-xl font-bold text-stone-900">No Wallpaper Flights Yet</h3>
                      <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto mt-1 mb-6 leading-relaxed">
                        You have not booked any wallpaper advertising flights. Launch your first full-bleed ad to showcase your brand across ShareInAir file transfers.
                      </p>
                      <button
                        onClick={() => setActiveTab('create_campaign')}
                        className="px-6 py-3.5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-md cursor-pointer inline-flex items-center gap-2"
                      >
                        <PlusCircle className="w-4 h-4 text-amber-300" />
                        <span>Book Your First Flight ($1.00 USD) 🚀</span>
                      </button>
                    </div>
                  ) : filteredCampaigns.length === 0 ? (
                    <div className="text-center py-16 px-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center mb-3">
                        <Filter className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-stone-900">No Matching Flights Found</h4>
                      <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1 mb-4">
                        No campaigns match the filter "{campaignFilter}"{searchQuery ? ` and search "${searchQuery}"` : ''}.
                      </p>
                      <button
                        onClick={() => {
                          setCampaignFilter('all');
                          setSearchQuery('');
                        }}
                        className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    </div>
                  ) : (
                    /* High-Fidelity Campaign Flight Cards */
                    <div className="space-y-5">
                      {filteredCampaigns.map((camp) => {
                        const isPending = camp.status === 'pending_approval';
                        const isRejected = camp.status === 'rejected';
                        const isPaused = camp.status === 'paused';
                        const isActive = camp.status === 'active';

                        const schedule = camp.schedule;
                        const totalBudgetVal = schedule?.totalBudget || camp.paymentDetails?.amount || 1;
                        const durationHours = schedule?.durationHours || 1;
                        const hoursLeft = schedule?.endDate
                          ? Math.max(0, Math.round((schedule.endDate - Date.now()) / (1000 * 60 * 60)))
                          : durationHours;
                        const targetImpressions = schedule?.targetImpressions || 1000;
                        const deliveredImpressions = camp.impressions || 0;
                        const impressionProgress = Math.min(100, Math.round((deliveredImpressions / Math.max(1, targetImpressions)) * 100));
                        const clicksCount = camp.clicks || 0;
                        const ctrVal = deliveredImpressions > 0 ? ((clicksCount / deliveredImpressions) * 100).toFixed(1) : '0.0';

                        return (
                          <div
                            key={camp.id}
                            className={`rounded-3xl bg-white border transition-all overflow-hidden shadow-sm hover:shadow-md ${
                              isActive
                                ? 'border-emerald-300 ring-1 ring-emerald-500/20'
                                : isPending
                                ? 'border-amber-300 ring-1 ring-amber-500/20'
                                : isRejected
                                ? 'border-rose-300 ring-1 ring-rose-500/20'
                                : 'border-[#e5dfd5]'
                            }`}
                          >
                            {/* Card Top Status Bar Header */}
                            <div
                              className={`px-5 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-3 ${
                                isActive
                                  ? 'bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-transparent text-emerald-950 border-b border-emerald-200/80'
                                  : isPending
                                  ? 'bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent text-amber-950 border-b border-amber-200/80'
                                  : isRejected
                                  ? 'bg-gradient-to-r from-rose-500/15 via-rose-500/5 to-transparent text-rose-950 border-b border-rose-200/80'
                                  : 'bg-gradient-to-r from-stone-200/60 to-transparent text-stone-800 border-b border-stone-200'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                {isActive && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-600 text-white flex items-center gap-1.5 shadow-xs">
                                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                    <span>RUNNING LIVE ON NETWORK</span>
                                  </span>
                                )}
                                {isPending && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500 text-stone-950 flex items-center gap-1.5 shadow-xs">
                                    <span className="w-2 h-2 rounded-full bg-stone-950 animate-ping" />
                                    <span>PENDING ADMIN REVIEW</span>
                                  </span>
                                )}
                                {isPaused && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-stone-700 text-white flex items-center gap-1.5 shadow-xs">
                                    <span className="w-2 h-2 rounded-full bg-stone-300" />
                                    <span>FLIGHT PAUSED</span>
                                  </span>
                                )}
                                {isRejected && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-600 text-white flex items-center gap-1.5 shadow-xs">
                                    <span>REVISION REQUIRED</span>
                                  </span>
                                )}

                                <span className="text-stone-500 font-normal hidden sm:inline">&bull;</span>
                                <span className="text-[11px] font-mono text-stone-600 font-medium">
                                  ID: {camp.id}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-[11px] font-mono">
                                {camp.paymentDetails?.transactionId && (
                                  <span className="px-2 py-0.5 rounded bg-white/80 border border-stone-200 text-stone-700">
                                    TXN: #{camp.paymentDetails.transactionId}
                                  </span>
                                )}
                                <span className="text-stone-500">
                                  Created {new Date(camp.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>

                            {/* Status Explanation Banner */}
                            {isPending && (
                              <div className="px-5 py-2.5 bg-amber-50/90 border-b border-amber-100 text-xs text-amber-900 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                                  <span>
                                    <strong>Payment confirmed (${totalBudgetVal} USD).</strong> Your flight is queued for editorial review. Once approved by the administrator, it starts displaying in full-screen wallpapers immediately!
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded bg-amber-200/80 text-[10px] font-bold shrink-0">
                                  Auto-refreshes live
                                </span>
                              </div>
                            )}

                            {isActive && (
                              <div className="px-5 py-2 bg-emerald-50/80 border-b border-emerald-100 text-xs text-emerald-900 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <span>
                                    <strong>Live in Rotation:</strong> This flight is approved and actively rotating in full-bleed across file transfer screens worldwide.
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded bg-emerald-200/80 text-[10px] font-bold text-emerald-950 shrink-0">
                                  100% Takeover Active
                                </span>
                              </div>
                            )}

                            {isRejected && (
                              <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-100 text-xs text-rose-900 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                <span>
                                  <strong>Declined by Editorial Team:</strong> {camp.reviewNotes || 'Visual did not meet resolution or clarity standards.'}
                                </span>
                              </div>
                            )}

                            {/* Main Card Body */}
                            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                              {/* Left Thumbnail & Category (Col 4) */}
                              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
                                <div className="relative aspect-video rounded-2xl overflow-hidden border border-[#d6cec0] bg-stone-950 group shadow-sm">
                                  <img
                                    src={camp.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                                    alt={camp.title}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                                    }}
                                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent pointer-events-none" />

                                  {/* Badges on Thumbnail */}
                                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded bg-black/70 text-[9px] font-medium text-white backdrop-blur-xs">
                                      {camp.category}
                                    </span>
                                  </div>

                                  {/* Hover Preview Overlay */}
                                  <button
                                    onClick={() => setPreviewModalCampaign(camp)}
                                    className="absolute inset-0 bg-black/40 backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 text-white text-xs font-bold cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4 text-amber-300" />
                                    <span>Preview Wallpaper</span>
                                  </button>

                                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] text-white/90 font-mono pointer-events-none">
                                    <span>Full-Bleed 1080p / 4K</span>
                                    <span>{schedule?.durationLabel || `${durationHours}h Flight`}</span>
                                  </div>
                                </div>

                                <button
                                  onClick={() => setPreviewModalCampaign(camp)}
                                  className="w-full py-2 rounded-xl bg-[#f5f1e8] hover:bg-[#ebe3d5] text-stone-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-stone-700" />
                                  <span>View Live Simulation</span>
                                </button>
                              </div>

                              {/* Center Flight Details & Specs (Col 5) */}
                              <div className="lg:col-span-5 space-y-3">
                                <div>
                                  <div className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                                    <span>{camp.sponsorOrArtist}</span>
                                    {camp.author?.handle && (
                                      <span className="text-stone-400 font-mono">{camp.author.handle}</span>
                                    )}
                                  </div>
                                  <h3 className="text-lg font-bold text-stone-900 mt-0.5 leading-snug">
                                    {camp.title}
                                  </h3>
                                  {camp.tagline && (
                                    <p className="text-xs text-stone-600 line-clamp-2 mt-1">
                                      "{camp.tagline}"
                                    </p>
                                  )}
                                </div>

                                {/* Detailed Parameters Grid */}
                                <div className="p-3 rounded-2xl bg-[#faf7f2] border border-[#e8e2d8] grid grid-cols-2 gap-2.5 text-xs">
                                  <div>
                                    <div className="text-[10px] text-stone-500">Flight Duration</div>
                                    <div className="font-bold text-stone-900 mt-0.5 flex items-center gap-1 font-mono">
                                      <Timer className="w-3 h-3 text-amber-700" />
                                      <span>{schedule?.durationLabel || `${durationHours} Hours Flight`}</span>
                                    </div>
                                  </div>

                                  <div>
                                    <div className="text-[10px] text-stone-500">Total Budget</div>
                                    <div className="font-bold text-emerald-800 mt-0.5 font-mono">
                                      ${totalBudgetVal.toLocaleString()} USD
                                    </div>
                                  </div>

                                  <div>
                                    <div className="text-[10px] text-stone-500">Share of Voice</div>
                                    <div className="font-bold text-stone-900 mt-0.5 flex items-center gap-1">
                                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                                      <span>{schedule?.shareOfVoice || '100% Full Takeover'}</span>
                                    </div>
                                  </div>

                                  <div>
                                    <div className="text-[10px] text-stone-500">Target Impressions</div>
                                    <div className="font-bold text-stone-900 mt-0.5 font-mono">
                                      {targetImpressions.toLocaleString()} views
                                    </div>
                                  </div>
                                </div>

                                {/* Target Link & Destination */}
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="text-stone-500 text-[11px]">Destination URL:</span>
                                  <a
                                    href={camp.ctaLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-bold text-stone-900 hover:text-amber-800 underline truncate max-w-[220px] flex items-center gap-1"
                                  >
                                    <span>{camp.ctaLink.replace(/^https?:\/\//, '')}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              </div>

                              {/* Right Analytics & Flight Controls (Col 3) */}
                              <div className="lg:col-span-3 p-4 rounded-2xl bg-[#faf7f2] border border-[#e8e2d8] flex flex-col justify-between gap-4">
                                <div className="space-y-3">
                                  <div className="text-xs font-bold text-stone-800 border-b border-[#e5dfd5] pb-1.5 flex items-center justify-between">
                                    <span>Live Performance</span>
                                    <BarChart3 className="w-3.5 h-3.5 text-sky-700" />
                                  </div>

                                  <div>
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-stone-500">Delivered Impressions</span>
                                      <span className="font-bold font-mono text-stone-900">
                                        {deliveredImpressions.toLocaleString()}
                                      </span>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-stone-200 mt-1 overflow-hidden">
                                      <div
                                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                                        style={{ width: `${impressionProgress}%` }}
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 pt-1">
                                    <div className="p-2 rounded-xl bg-white border border-[#e5dfd5] text-center">
                                      <div className="text-[10px] text-stone-500">Direct Clicks</div>
                                      <div className="text-base font-black text-sky-700 font-mono mt-0.5">
                                        {clicksCount.toLocaleString()}
                                      </div>
                                    </div>

                                    <div className="p-2 rounded-xl bg-white border border-[#e5dfd5] text-center">
                                      <div className="text-[10px] text-stone-500">Click Rate</div>
                                      <div className="text-base font-black text-emerald-700 font-mono mt-0.5">
                                        {ctrVal}%
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Controls Toolbar */}
                                <div className="space-y-2 pt-2 border-t border-[#e5dfd5]">
                                  {!isPending && !isRejected && (
                                    <button
                                      onClick={() => handleToggleCampaignStatus(camp)}
                                      className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs ${
                                        isPaused
                                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                          : 'bg-stone-800 hover:bg-stone-700 text-white'
                                      }`}
                                    >
                                      {isPaused ? (
                                        <>
                                          <Play className="w-3.5 h-3.5 fill-current" />
                                          <span>Resume Flight 🟢</span>
                                        </>
                                      ) : (
                                        <>
                                          <Pause className="w-3.5 h-3.5 fill-current" />
                                          <span>Pause Flight ⏸️</span>
                                        </>
                                      )}
                                    </button>
                                  )}

                                  <div className="flex items-center gap-2">
                                    <a
                                      href={camp.ctaLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex-1 py-1.5 rounded-xl bg-white hover:bg-stone-100 border border-[#d6cec0] text-stone-700 text-center text-xs font-semibold flex items-center justify-center gap-1"
                                    >
                                      <span>Visit Link</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>

                                    <button
                                      onClick={() => handleDeleteCampaign(camp.id)}
                                      className="p-1.5 rounded-xl bg-white hover:bg-rose-50 border border-[#d6cec0] hover:border-rose-300 text-stone-500 hover:text-rose-700 transition-colors cursor-pointer"
                                      title="Delete Flight Record"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </main>

      {/* Interactive Full-Screen Live Wallpaper Simulation Modal */}
      {previewModalCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-5xl rounded-3xl overflow-hidden border border-white/20 shadow-2xl bg-stone-950 flex flex-col max-h-[90vh]">
            {/* Modal Header Bar */}
            <div className="px-6 py-3.5 bg-stone-900/90 border-b border-white/10 flex items-center justify-between text-white z-10 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-sm font-bold">
                  ShareInAir Full-Screen Wallpaper Simulation
                </span>
                <span className="text-xs text-stone-400">
                  ({previewModalCampaign.title})
                </span>
              </div>

              <button
                onClick={() => setPreviewModalCampaign(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-stone-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Wallpaper Takeover Simulation Area */}
            <div className="relative flex-1 min-h-[420px] sm:min-h-[520px] overflow-hidden flex flex-col justify-between p-6 sm:p-8">
              <img
                src={previewModalCampaign.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                alt={previewModalCampaign.title}
                className="absolute inset-0 w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-black/80 pointer-events-none" />

              {/* Simulation Header */}
              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-black/70 text-xs font-bold text-white backdrop-blur-md">
                    {previewModalCampaign.category}
                  </span>
                </div>

                <div className="px-3 py-1 rounded-lg bg-black/60 text-xs font-mono text-white/90 backdrop-blur-md">
                  Status: {previewModalCampaign.status.toUpperCase()}
                </div>
              </div>

              {/* Simulation Center Floating File Transfer Card */}
              <div className="relative z-10 mx-auto w-64 sm:w-80 p-5 rounded-3xl bg-stone-950/85 backdrop-blur-xl border border-white/20 text-center shadow-2xl space-y-3 pointer-events-none">
                <div className="w-10 h-10 mx-auto rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">ShareInAir Transfer Hub</h4>
                  <p className="text-[11px] text-stone-300 mt-0.5">
                    Clicking anywhere on background opens advertiser link
                  </p>
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/10 text-stone-200 text-xs font-mono">
                  Ready to drop files
                </div>
              </div>

              {/* Simulation Bottom Brand Takeover Bar */}
              <div className="relative z-10 p-4 sm:p-5 rounded-2xl bg-stone-950/90 backdrop-blur-xl border border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xl">
                <div>
                  <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {previewModalCampaign.sponsorOrArtist}
                  </div>
                  <h3 className="text-base font-bold text-white mt-0.5">
                    {previewModalCampaign.title}
                  </h3>
                  {previewModalCampaign.tagline && (
                    <p className="text-xs text-stone-300 mt-0.5 line-clamp-1">
                      {previewModalCampaign.tagline}
                    </p>
                  )}
                </div>

                <a
                  href={previewModalCampaign.ctaLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-950 text-xs font-black flex items-center gap-1.5 shadow-lg shrink-0"
                >
                  <span>{previewModalCampaign.ctaText || 'Visit Website'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cashfree Payment Checkout Modal */}
      <CashfreePaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        customAmount={totalBudget}
        customTitle={campaignTitle || 'Wallpaper Takeover Flight'}
        customDurationLabel={selectedFlightId === 'flight_custom' ? `${effectiveHours} Hours Flight` : currentFlight.label}
        customImpressions={estimatedImpressions}
        customCpm={cpmRate}
        customBrand={brandName || 'Verified Advertiser'}
        currentUser={currentUser}
        onPaymentSuccess={(_planId, orderId) => {
          setIsPaymentModalOpen(false);
          handlePaymentSuccess({
            transactionId: orderId,
            amount: totalBudget,
            currency: 'USD',
            paymentMethod: 'Cashfree PG',
            paidAt: Date.now(),
          });
        }}
        onShowToast={onShowToast}
      />

      {/* Logout Warning Confirmation Modal */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        title="Sign Out of Advertiser Console?"
        description="Are you sure you want to sign out? You will need to sign in again with your Google account to manage your campaigns and analytics."
        confirmText="Yes, Sign Out"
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
