import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Megaphone,
  Sparkles,
  TrendingUp,
  Eye,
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
  ArrowRight,
  Info,
  Radio,
  RefreshCw,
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
  getUserUploadedWallpapers,
  saveUserUploadedWallpapers,
  deleteUserUploadedWallpaper,
  addUserUploadedWallpaper,
  clearUserUploadedWallpapers,
  uploadCampaignVisual,
  syncCampaignsFromServer,
  FALLBACK_CAMPAIGN_WALLPAPER,
} from '../data/promotions';
import { auth, signInWithGoogle, logoutUser } from '../services/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ConfirmModal } from './ConfirmModal';
import { AdvertiserAnalyticsView } from './AdvertiserAnalyticsView';

interface CampaignStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  allCampaigns: PromotionCampaign[];
  activeCampaignIndex: number;
  onSelectCampaign: (index: number) => void;
  onCampaignCreated: (campaign: PromotionCampaign) => void;
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

type TabType = 'create_campaign' | 'analytics' | 'my_campaigns' | 'ad_model';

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

export const CampaignStudioModal: React.FC<CampaignStudioModalProps> = ({
  isOpen,
  onClose,
  allCampaigns,
  activeCampaignIndex,
  onSelectCampaign,
  onCampaignCreated,
  onShowToast,
}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [authError, setAuthError] = useState<{
    code: string;
    message: string;
    hostname: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<TabType>('create_campaign');
  const [userCampaigns, setUserCampaigns] = useState<PromotionCampaign[]>(() => getSavedUserCampaigns());

  // Listen to campaign updates and storage events
  useEffect(() => {
    const handleCampaignsUpdate = () => {
      setUserCampaigns(getSavedUserCampaigns());
    };

    window.addEventListener('shareinair_campaigns_updated', handleCampaignsUpdate);
    window.addEventListener('storage', handleCampaignsUpdate);
    window.addEventListener('focus', handleCampaignsUpdate);

    return () => {
      window.removeEventListener('shareinair_campaigns_updated', handleCampaignsUpdate);
      window.removeEventListener('storage', handleCampaignsUpdate);
      window.removeEventListener('focus', handleCampaignsUpdate);
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Form State for creating a campaign
  const [brandName, setBrandName] = useState('');
  const [campaignTitle, setCampaignTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [ctaText, setCtaText] = useState('Explore Drop');
  const [ctaLink, setCtaLink] = useState('https://');
  const [badgeText, setBadgeText] = useState('SPONSORED');
  const [wallpapers, setWallpapers] = useState<WallpaperPreset[]>(() => getUserUploadedWallpapers());
  const [imageUrl, setImageUrl] = useState<string>(() => {
    const stored = getUserUploadedWallpapers();
    return stored.length > 0 ? stored[0].imageUrl : '';
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    const stored = getUserUploadedWallpapers();
    return stored.length > 0 ? stored[0].id : '';
  });

  // ShareInAir Flight & Budget State
  const [selectedFlightId, setSelectedFlightId] = useState<string>('flight_7d');
  const [customHours, setCustomHours] = useState<number>(48);
  const [dailyBudget, setDailyBudget] = useState<number>(200);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Selected Flight Calculation
  const currentFlight =
    FLIGHT_DURATION_OPTIONS.find((f) => f.id === selectedFlightId) || FLIGHT_DURATION_OPTIONS[2];
  const effectiveHours = selectedFlightId === 'flight_custom' ? customHours : currentFlight.hours;
  const effectiveDays = Math.max(1, Math.round((effectiveHours / 24) * 10) / 10);
  const totalBudget = Math.round(dailyBudget * (effectiveHours / 24));
  const cpmRate = currentFlight.cpm;
  const estimatedImpressions = Math.max(
    1000,
    Math.round((totalBudget / cpmRate) * 1000)
  );
  // High CTR is ~4.8% to 5.8% for full-screen wallpaper takeovers
  const estimatedClicks = Math.round(estimatedImpressions * 0.052);
  const estimatedCpc = totalBudget > 0 && estimatedClicks > 0 ? (totalBudget / estimatedClicks).toFixed(2) : '0.25';

  // Handle Google Sign In
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogle();
      if (user) {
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
      const hostname = window.location.hostname;

      setAuthError({
        code: error?.code || 'auth/error',
        message: error?.message || 'Authentication error',
        hostname,
      });

      if (isUnauthorizedDomain) {
        onShowToast(
          'Domain Authorization Needed',
          `Add ${hostname} to Firebase Console Authorized Domains to enable Google Sign In.`,
          'info'
        );
      } else {
        onShowToast(
          'Sign In Error',
          error?.message || 'Could not complete Google Sign-in',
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
      setCurrentUser(null);
      onShowToast('Signed Out', 'You have been signed out of Campaign Studio', 'info');
    } catch (err: any) {
      console.error('Sign out error:', err);
    }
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
    onShowToast('Visual Removed', 'Ad visual removed from your studio', 'info');
  };

  // Clear all uploaded visuals
  const handleClearAllWallpapers = () => {
    clearUserUploadedWallpapers();
    setWallpapers([]);
    setSelectedPresetId('');
    setImageUrl('');
    onShowToast('Cleared Library', 'Uploaded visuals cleared', 'info');
  };

  const [isUploadingVisual, setIsUploadingVisual] = useState(false);

  // Custom File Upload for Wallpaper
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onShowToast('Invalid File', 'Please upload a valid image file (JPG, PNG, WEBP)', 'error');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      onShowToast('File Too Large', 'Maximum image size is 25MB', 'error');
      return;
    }

    setIsUploadingVisual(true);
    onShowToast('Uploading Visual...', 'Optimizing brand wallpaper visual', 'info');

    try {
      const uploadRes = await uploadCampaignVisual(file);
      if (uploadRes.success && uploadRes.imageUrl) {
        const customId = 'custom-' + Date.now();
        const newPreset: WallpaperPreset = {
          id: customId,
          name: brandName.trim() ? `${brandName.trim()} Ad` : file.name.replace(/\.[^/.]+$/, ''),
          category: category || 'Custom Ad',
          imageUrl: uploadRes.imageUrl,
          previewUrl: uploadRes.imageUrl,
          recommendedColor: '#0ea5e9',
        };
        const updated = addUserUploadedWallpaper(newPreset);
        setWallpapers(updated);
        setSelectedPresetId(customId);
        setImageUrl(uploadRes.imageUrl);
        onShowToast(
          'Artwork Uploaded & Selected! 🎨',
          'Your brand visual is locked for the wallpaper flight',
          'success'
        );
      }
    } catch (err: any) {
      console.warn('Direct upload failed, falling back to local encoding:', err);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          const dataUrl = event.target.result;
          const customId = 'custom-' + Date.now();
          const newPreset: WallpaperPreset = {
            id: customId,
            name: brandName.trim() ? `${brandName.trim()} Ad` : 'My Custom Ad',
            category: category || 'Custom Ad',
            imageUrl: dataUrl,
            previewUrl: dataUrl,
            recommendedColor: '#0ea5e9',
          };
          const updated = addUserUploadedWallpaper(newPreset);
          setWallpapers(updated);
          setSelectedPresetId(customId);
          setImageUrl(dataUrl);
          onShowToast('Visual Selected', 'Visual ready for flight', 'success');
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingVisual(false);
      e.target.value = '';
    }
  };

  // Campaign Form Submission
  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();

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

    if (!finalImageUrl) {
      setIsSubmitting(false);
      onShowToast('Visual Artwork Required', 'Please upload or choose a high-resolution wallpaper visual for your flight.', 'error');
      return;
    }

    const newCampaign: PromotionCampaign = {
      id: `campaign-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      title: campaignTitle.trim(),
      subtitle: `${effectiveDays} Day Full-Screen Takeover (${currentFlight.shareOfVoice})`,
      sponsorOrArtist: brandName.trim(),
      category,
      tagline: tagline.trim() || `Official brand presentation by ${brandName.trim()}.`,
      description: `Premium full-screen takeover flight running for ${effectiveHours} hours on AirShare. Target: ${estimatedImpressions.toLocaleString()} views.`,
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
      isUserCreated: true,
      status: 'active',
      impressions: 1,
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

    // Notify parent to add to rotation & set active
    onCampaignCreated(newCampaign);

    setIsSubmitting(false);
    onShowToast(
      'Campaign Launched! 🚀',
      `"${newCampaign.title}" is now active on the background!`,
      'success'
    );
    setActiveTab('my_campaigns');
  };

  const handleDeleteCampaign = (id: string) => {
    const updated = deleteUserCampaign(id);
    setUserCampaigns(updated);
    onShowToast('Campaign Removed', 'Campaign removed from your advertiser dashboard', 'info');
  };

  const handleToggleCampaignStatus = (camp: PromotionCampaign) => {
    const nextStatus = camp.status === 'paused' ? 'active' : 'paused';
    const updatedCamp: PromotionCampaign = {
      ...camp,
      status: nextStatus,
    };
    const updated = saveUserCampaign(updatedCamp);
    setUserCampaigns(updated);
    onShowToast(
      nextStatus === 'active' ? 'Flight Resumed' : 'Flight Paused',
      `"${camp.title}" is now ${nextStatus}`,
      'info'
    );
  };

  return (
    <AnimatePresence>
      <div
        id="campaign-studio-modal-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-stone-950/75 backdrop-blur-md overflow-y-auto select-none"
      >
        <motion.div
          id="campaign-studio-modal-card"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-[#fbf9f5] border border-[#e5ded4] shadow-2xl text-stone-900 overflow-hidden font-sans"
        >
          {/* ================= HEADER BAR ================= */}
          <div className="px-5 sm:px-8 py-4 bg-[#f5f1e8] border-b border-[#e5dfd5] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-stone-900 text-white flex items-center justify-center shadow-md">
                <Megaphone className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-stone-900 tracking-tight">
                    ShareInAir Wallpaper Advertising
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-bold uppercase tracking-wider">
                    Full Takeover
                  </span>
                </div>
                <p className="text-xs text-stone-600 hidden sm:block">
                  Run high-impact full-screen background ads with 100% share of voice & direct click redirection
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {currentUser && (
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white border border-[#e2dcd2] shadow-sm">
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName || 'User'}
                      className="w-6 h-6 rounded-full object-cover border border-stone-300"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-amber-100 text-stone-800 flex items-center justify-center text-xs font-bold">
                      {(currentUser.displayName || currentUser.email || 'A')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold text-stone-900 truncate max-w-[120px]">
                      {currentUser.displayName || currentUser.email?.split('@')[0]}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLogoutConfirm(true)}
                    className="p-1 text-stone-400 hover:text-rose-600 rounded-lg transition-colors ml-1 cursor-pointer"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.set('view', 'advertiser-studio');
                    window.history.pushState(null, '', url.toString());
                    window.dispatchEvent(new PopStateEvent('popstate'));
                    onClose();
                  } catch {
                    onClose();
                  }
                }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 border border-[#d6cec0] text-stone-800 text-xs font-bold transition-colors cursor-pointer shadow-sm"
                title="Open Fullscreen Advertiser Studio"
              >
                <span>Full Page Studio</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              </button>

              <button
                id="btn-close-campaign-studio"
                onClick={onClose}
                className="p-2 text-stone-500 hover:text-stone-900 rounded-xl hover:bg-[#eae3d5] transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* ================= IF NOT SIGNED IN WITH GOOGLE ================= */}
          {!currentUser ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-10 flex items-center justify-center bg-[#fbf9f5]">
              <div className="max-w-md w-full mx-auto text-center space-y-6">
                <div className="relative mx-auto w-16 h-16 rounded-3xl bg-[#f0eae0] border border-[#e0d6c5] flex items-center justify-center text-stone-800 shadow-sm">
                  <Megaphone className="w-8 h-8 text-stone-800" />
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center shadow-md">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div>
                  <h3 className="text-xl font-bold text-stone-900">
                    Sign in to Launch & Manage Ads
                  </h3>
                  <p className="text-xs text-stone-600 mt-2 leading-relaxed max-w-sm mx-auto">
                    To book wallpaper flights, configure custom budgets & hours, and track real-time impressions, please authenticate with your Google account.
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

                {/* Advertiser Value Props */}
                <div className="p-4 rounded-2xl bg-white border border-[#e5ded4] shadow-sm text-left space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs text-stone-700">
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </div>
                    <span>
                      <strong>100% Share of Voice:</strong> Clean full-screen brand background takeover
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 text-xs text-stone-700">
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </div>
                    <span>
                      <strong>Clickable Wallpaper:</strong> Users click anywhere to visit your website
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 text-xs text-stone-700">
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </div>
                    <span>
                      <strong>Flight & Budget Control:</strong> Set flight hours, CPM, and daily budgets
                    </span>
                  </div>
                </div>

                {/* Sign In With Google Button */}
                <div>
                  <button
                    id="btn-google-signin-ads"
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

                  <p className="text-[11px] text-stone-500 mt-3">
                    Secure authentication powered by Google Identity
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* ================= SIGNED IN: CAMPAIGN STUDIO DASHBOARD ================= */
            <>
              {/* TAB NAVIGATION */}
              <div className="px-5 sm:px-8 pt-3 pb-0 bg-[#f5f1e8] border-b border-[#e5dfd5] flex items-center justify-between gap-2 overflow-x-auto shrink-0">
                <div className="flex items-center gap-1 sm:gap-2">
                  <button
                    id="tab-create-campaign"
                    onClick={() => setActiveTab('create_campaign')}
                    className={`px-3 sm:px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
                      activeTab === 'create_campaign'
                        ? 'bg-[#fbf9f5] border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                        : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                    }`}
                  >
                    <PlusCircle className="w-4 h-4 text-amber-700" />
                    <span>Create & Book Ad</span>
                  </button>

                  <button
                    id="tab-my-campaigns"
                    onClick={() => setActiveTab('my_campaigns')}
                    className={`px-3 sm:px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x whitespace-nowrap ${
                      activeTab === 'my_campaigns'
                        ? 'bg-[#fbf9f5] border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                        : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                    }`}
                  >
                    <Megaphone className="w-4 h-4 text-emerald-700" />
                    <span>My Campaigns</span>
                    {userCampaigns.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-stone-900 text-white text-[10px]">
                        {userCampaigns.length}
                      </span>
                    )}
                  </button>

                  <button
                    id="tab-analytics"
                    onClick={() => setActiveTab('analytics')}
                    className={`px-3 sm:px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x whitespace-nowrap ${
                      activeTab === 'analytics'
                        ? 'bg-[#fbf9f5] border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                        : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-sky-700" />
                    <span>Analytics & Clicks</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  </button>

                  <button
                    id="tab-ad-model"
                    onClick={() => setActiveTab('ad_model')}
                    className={`px-3 sm:px-4 py-2.5 rounded-t-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
                      activeTab === 'ad_model'
                        ? 'bg-[#fbf9f5] border-[#e5dfd5] text-stone-900 shadow-sm relative -bottom-[1px]'
                        : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-[#ece5d8]'
                    }`}
                  >
                    <Info className="w-4 h-4 text-amber-700" />
                    <span>How Wallpaper Ads Work</span>
                  </button>
                </div>
              </div>

              {/* MODAL MAIN CONTENT */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-6 bg-[#fbf9f5]">
                {/* ----------------- TAB 1: CREATE & LAUNCH NEW CAMPAIGN ----------------- */}
                {activeTab === 'create_campaign' && (
                  <form noValidate onSubmit={handleCreateCampaign} className="space-y-6">
                    {/* Intro Banner */}
                    <div className="p-4 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm flex items-start gap-3.5">
                      <div className="p-2.5 rounded-xl bg-amber-100 text-amber-900 shrink-0 mt-0.5">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">
                          Configure ShareInAir Full-Bleed Wallpaper Takeover
                        </h4>
                        <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                          Your brand visual and headline take over the full background behind the transfer box. When users click anywhere on the background wallpaper, they are redirected straight to your website.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Left Column: Form Fields & Flight Planning */}
                      <div className="lg:col-span-7 space-y-5">
                        {/* 1. Brand & Headline */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-stone-700 mb-1.5">
                              Brand / Advertiser Name *
                            </label>
                            <input
                              id="input-campaign-brand"
                              type="text"
                              required
                              value={brandName}
                              onChange={(e) => setBrandName(e.target.value)}
                              placeholder="e.g. Nike, Figma, Polestar, Apple"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-sm focus:outline-none focus:border-stone-900 focus:ring-1 focus:ring-stone-900 shadow-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-stone-700 mb-1.5">
                              Campaign Title / Headline *
                            </label>
                            <input
                              id="input-campaign-title"
                              type="text"
                              required
                              value={campaignTitle}
                              onChange={(e) => setCampaignTitle(e.target.value)}
                              placeholder="e.g. Pure Electric Performance: Polestar 4"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-sm focus:outline-none focus:border-stone-900 focus:ring-1 focus:ring-stone-900 shadow-sm"
                            />
                          </div>
                        </div>

                        {/* 2. Destination Redirect URL & CTA Button */}
                        <div className="p-3.5 rounded-2xl bg-amber-500/5 border-2 border-amber-500/20 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-700 shrink-0">
                                <ExternalLink className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <label className="block text-xs font-black text-stone-900">
                                  Promotion Redirect Link (Destination Website URL) *
                                </label>
                                <p className="text-[11px] text-stone-600">
                                  जब कोई यूजर आपकी पिक्चर/प्रमोशन पर क्लिक करेगा, तो वो इस वेबसाइट पर सीधा रिडायरेक्ट होगा।
                                </p>
                              </div>
                            </div>
                            {ctaLink && ctaLink.includes('.') && (
                              <a
                                href={ctaLink.startsWith('http') ? ctaLink : `https://${ctaLink}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer shrink-0"
                              >
                                <span>Test Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Target Website URL *
                              </label>
                              <input
                                id="input-campaign-cta-link"
                                type="text"
                                required
                                value={ctaLink}
                                onChange={(e) => setCtaLink(e.target.value)}
                                placeholder="https://yourbrand.com/offer"
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 shadow-xs font-mono"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                CTA Button Text (बटन का नाम)
                              </label>
                              <input
                                id="input-campaign-cta-text"
                                type="text"
                                value={ctaText}
                                onChange={(e) => setCtaText(e.target.value)}
                                placeholder="Visit Website, Buy Now, Claim Offer"
                                className="w-full px-3 py-2 rounded-xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 shadow-xs"
                              />
                            </div>
                          </div>

                          {/* Quick CTA Suggestions */}
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <span className="text-[10px] text-stone-500 font-medium mr-1">Quick CTA:</span>
                            {['Visit Website', 'Explore Offer', 'Buy Now', 'Learn More', 'Download App', 'Book Now'].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setCtaText(preset)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all cursor-pointer ${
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

                        {/* Tagline & Industry Category */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-stone-700 mb-1.5">
                              Sub-tagline (On bottom bar)
                            </label>
                            <input
                              id="input-campaign-tagline"
                              type="text"
                              value={tagline}
                              onChange={(e) => setTagline(e.target.value)}
                              placeholder="e.g. Zero-emission aerodynamics engineered for speed."
                              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-sm focus:outline-none focus:border-stone-900 shadow-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-stone-700 mb-1.5">
                              Industry Category & Badge
                            </label>
                            <div className="flex gap-2">
                              <select
                                id="select-campaign-category"
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="flex-1 px-3 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 shadow-sm"
                              >
                                {CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={badgeText}
                                onChange={(e) => setBadgeText(e.target.value)}
                                placeholder="SPONSORED"
                                className="w-28 px-2.5 py-2.5 rounded-xl bg-white border border-[#d6cec0] text-stone-900 text-xs focus:outline-none focus:border-stone-900 uppercase font-bold shadow-sm"
                              />
                            </div>
                          </div>
                        </div>

                        {/* 3. Wallpaper Artwork Upload Section (No stock presets) */}
                        <div className="pt-2 border-t border-[#f0eae0] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                                <Upload className="w-4 h-4 text-stone-800" />
                                <span>Upload Brand Ad Visual / Wallpaper (1080p / 4K) *</span>
                              </label>
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                Upload your high-res artwork to display during file transfers.
                              </p>
                            </div>

                            {wallpapers.length > 0 && (
                              <button
                                type="button"
                                onClick={handleClearAllWallpapers}
                                className="text-stone-500 hover:text-red-600 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                title="Clear uploaded visuals"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Clear Library</span>
                              </button>
                            )}
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleImageFileUpload}
                            className="hidden"
                          />

                          {/* Drag & Drop Upload Zone */}
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            className="p-5 rounded-2xl border-2 border-dashed border-[#d6cec0] hover:border-stone-900 bg-[#fbf9f5] hover:bg-amber-50/40 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 text-center group"
                          >
                            <div className="p-2.5 rounded-2xl bg-white border border-[#e5dfd5] text-stone-800 shadow-sm group-hover:scale-105 transition-transform">
                              <Upload className="w-5 h-5 text-stone-900" />
                            </div>
                            <div>
                              <span className="text-xs font-bold text-stone-900 block">
                                Click to Browse or Drag & Drop Brand Image (JPG, PNG, WebP)
                              </span>
                              <span className="text-[11px] text-stone-500">
                                Recommended: 2560x1440 or 1920x1080 &bull; Up to 15MB
                              </span>
                            </div>
                          </div>

                          {/* Direct URL Input */}
                          <div className="pt-0.5">
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                              Or Enter Direct Image URL
                            </label>
                            <input
                              type="text"
                              value={imageUrl}
                              onChange={(e) => {
                                setImageUrl(e.target.value);
                                setSelectedPresetId('url-custom');
                              }}
                              placeholder="https://yourbrand.com/campaign-wallpaper.jpg or /uploads/..."
                              className="w-full px-3 py-2 rounded-xl bg-white border border-[#d6cec0] text-stone-900 placeholder-stone-400 text-xs focus:outline-none focus:border-stone-900 shadow-sm font-mono"
                            />
                          </div>

                          {/* Uploaded Library Grid */}
                          {wallpapers.length > 0 && (
                            <div className="pt-2 border-t border-stone-100 space-y-2">
                              <div className="text-[11px] font-bold text-stone-700 uppercase tracking-wider">
                                Your Uploaded Brand Visuals ({wallpapers.length})
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                {wallpapers.map((preset) => {
                                  const isSelected = selectedPresetId === preset.id || imageUrl === preset.imageUrl;
                                  return (
                                    <div
                                      key={preset.id}
                                      onClick={() => handleSelectPreset(preset)}
                                      className={`relative h-20 rounded-xl overflow-hidden border transition-all cursor-pointer group shadow-sm ${
                                        isSelected
                                          ? 'border-stone-900 ring-2 ring-stone-900 scale-98 shadow-md'
                                          : 'border-[#d6cec0] hover:border-stone-500'
                                      }`}
                                    >
                                      <img
                                        src={preset.previewUrl || preset.imageUrl}
                                        alt={preset.name}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        referrerPolicy="no-referrer"
                                      />

                                      {/* Delete Button */}
                                      <button
                                        type="button"
                                        onClick={(e) => handleDeleteWallpaper(preset.id, e)}
                                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center transition-all cursor-pointer shadow-md opacity-75 group-hover:opacity-100 z-10"
                                        title="Delete this visual"
                                      >
                                        <Trash2 className="w-2.5 h-2.5" />
                                      </button>

                                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-1.5 pointer-events-none">
                                        <span className="text-[10px] font-medium text-white truncate">
                                          {preset.name}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 4. Flight Duration & Pricing Model */}
                        <div className="pt-3 border-t border-[#f0eae0] space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                              <Clock className="w-4 h-4 text-amber-700" />
                              <span>Campaign Flight Duration & Scheduling</span>
                            </label>
                            <span className="text-[11px] text-stone-500">
                              Standard ShareInAir CPM Flight Rates
                            </span>
                          </div>

                          {/* Duration Cards */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                                  className={`relative p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                                    isSelected
                                      ? 'border-stone-900 bg-white ring-2 ring-stone-900/10 shadow-md'
                                      : 'border-[#dcd4c6] bg-white/60 hover:bg-white text-stone-700'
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

                                  <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between">
                                    <span className="text-[10px] text-stone-500">CPM</span>
                                    <span className="text-xs font-bold text-stone-900">
                                      ${opt.cpm.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Custom Hours Input if selected */}
                          {selectedFlightId === 'flight_custom' && (
                            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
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

                          {/* Budget Controls */}
                          <div className="p-4 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                                  <DollarSign className="w-4 h-4 text-emerald-700" />
                                  <span>Daily Budget Allocation</span>
                                </label>
                                <p className="text-[11px] text-stone-500">
                                  Adjust how aggressively your wallpaper is served to active users
                                </p>
                              </div>

                              <div className="flex items-center gap-1 bg-[#f5f1e8] px-3 py-1.5 rounded-xl border border-[#e0d6c5]">
                                <span className="text-xs font-bold text-stone-500">$</span>
                                <input
                                  type="number"
                                  min={25}
                                  max={5000}
                                  step={25}
                                  value={dailyBudget}
                                  onChange={(e) =>
                                    setDailyBudget(Math.max(25, parseInt(e.target.value) || 25))
                                  }
                                  className="w-20 bg-transparent text-sm font-bold text-stone-900 text-right focus:outline-none"
                                />
                                <span className="text-xs text-stone-500 font-medium">/ day</span>
                              </div>
                            </div>

                            {/* Slider */}
                            <input
                              type="range"
                              min={25}
                              max={1000}
                              step={25}
                              value={dailyBudget}
                              onChange={(e) => setDailyBudget(parseInt(e.target.value))}
                              className="w-full h-1.5 bg-[#e5dfd5] rounded-lg appearance-none cursor-pointer accent-stone-900"
                            />

                            <div className="flex items-center justify-between text-[10px] text-stone-400">
                              <span>$25/day (Starter)</span>
                              <span>$200/day (Standard Flight)</span>
                              <span>$1,000/day (Maximum Domination)</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Dynamic Flight Summary & Live Wallpaper Preview */}
                      <div className="lg:col-span-5 flex flex-col space-y-4">
                        {/* Live Campaign Economics Card */}
                        <div className="p-4 sm:p-5 rounded-3xl bg-stone-900 text-white shadow-xl space-y-4">
                          <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div>
                              <span className="text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                                Flight Summary
                              </span>
                              <h4 className="text-base font-bold text-white mt-0.5">
                                ${totalBudget.toLocaleString()} USD Total
                              </h4>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-white/10 text-stone-200 text-xs font-mono font-semibold">
                              {effectiveHours} Hours Flight
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                              <div className="text-[10px] text-stone-400">Est. Full Views</div>
                              <div className="text-base font-bold text-white mt-0.5">
                                {estimatedImpressions.toLocaleString()}
                              </div>
                              <div className="text-[10px] text-stone-400 mt-0.5 font-mono">
                                @ ${cpmRate.toFixed(2)} CPM
                              </div>
                            </div>

                            <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10">
                              <div className="text-[10px] text-stone-400">Est. Click Visits</div>
                              <div className="text-base font-bold text-emerald-400 mt-0.5">
                                ~{estimatedClicks.toLocaleString()}
                              </div>
                              <div className="text-[10px] text-stone-400 mt-0.5 font-mono">
                                ~${estimatedCpc} per click
                              </div>
                            </div>
                          </div>

                          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2 text-xs">
                            <div className="flex items-center justify-between text-stone-300">
                              <span className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-amber-300" />
                                <span>Schedule</span>
                              </span>
                              <span className="font-medium text-white">Instant ➔ {effectiveDays} Days Flight</span>
                            </div>

                            <div className="flex items-center justify-between text-stone-300">
                              <span className="flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Share of Voice</span>
                              </span>
                              <span className="font-bold text-white">{currentFlight.shareOfVoice}</span>
                            </div>
                          </div>
                        </div>

                        {/* Interactive Live Wallpaper Mockup */}
                        <div>
                          <div className="text-xs font-bold text-stone-700 mb-2 flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Eye className="w-3.5 h-3.5 text-amber-700" />
                              <span>Live Wallpaper Preview</span>
                            </span>
                            <span className="text-[10px] text-stone-500">Full-Screen Simulation</span>
                          </div>

                          <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-[#d6cec0] shadow-xl bg-stone-950 flex flex-col justify-between p-3.5">
                            {/* Wallpaper Image Background */}
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt="Preview"
                                className="absolute inset-0 w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-stone-900 via-stone-950 to-black">
                                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-amber-300 mb-2">
                                  <Upload className="w-6 h-6" />
                                </div>
                                <span className="text-xs font-bold text-white">
                                  Upload Brand Ad Visual (1080p / 4K)
                                </span>
                                <span className="text-[10px] text-stone-400 mt-0.5">
                                  Live full-bleed takeover preview will appear here
                                </span>
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-b from-stone-950/70 via-stone-950/20 to-stone-950/80 pointer-events-none" />

                            {/* Mockup Header */}
                            <div className="relative z-10 flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold text-stone-950 bg-amber-400 uppercase tracking-wider shadow-sm">
                                  {badgeText || 'SPONSORED'}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-black/60 text-[9px] text-stone-200">
                                  {category}
                                </span>
                              </div>
                              <div className="text-[9px] text-white/80 font-mono bg-black/40 px-2 py-0.5 rounded backdrop-blur-md">
                                {effectiveHours}h Flight · 100% Takeover
                              </div>
                            </div>

                            {/* Mock Floating Transfer Box */}
                            <div className="relative z-10 mx-auto w-36 p-2 rounded-xl bg-stone-950/80 backdrop-blur-md border border-white/10 text-center shadow-lg pointer-events-none">
                              <div className="text-[10px] font-bold text-white">Send Files</div>
                              <div className="text-[8px] text-stone-400 mt-0.5">
                                Click wallpaper to visit URL
                              </div>
                            </div>

                            {/* Mock Bottom Promo Bar */}
                            <div className="relative z-10 p-2.5 rounded-xl bg-stone-950/90 backdrop-blur-md border border-white/10 flex items-center justify-between gap-2 shadow-xl">
                              <div className="min-w-0">
                                <div className="text-[9px] font-bold text-white truncate">
                                  {brandName || 'Brand / Sponsor'}
                                </div>
                                <p className="text-[8px] text-stone-300 truncate mt-0.5">
                                  {campaignTitle || 'Campaign Headline'} &bull;{' '}
                                  {tagline || 'Experience the vision.'}
                                </p>
                              </div>

                              <div className="px-2.5 py-1 rounded-lg text-[9px] font-bold text-stone-950 bg-white shrink-0 flex items-center gap-1 shadow-md">
                                <span>{ctaText || 'Visit Website'}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Launch Button */}
                        <div>
                          <button
                            id="btn-publish-campaign"
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full py-3.5 px-5 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm shadow-xl shadow-stone-900/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all transform hover:-translate-y-0.5"
                          >
                            <Sparkles className="w-4 h-4 text-amber-300" />
                            <span>Launch Campaign Flight Now</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}

                {/* ----------------- TAB 2: MY CAMPAIGNS & LIVE STATS ----------------- */}
                {activeTab === 'my_campaigns' && (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-[#e5dfd5]">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">Your Active Wallpaper Flights</h3>
                        <p className="text-xs text-stone-600">
                          Monitor flight hours, spent budget, delivered impressions, and CTR analytics.
                        </p>
                      </div>

                      <button
                        id="btn-new-campaign-from-list"
                        onClick={() => setActiveTab('create_campaign')}
                        className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4 text-amber-300" />
                        <span>+ Book New Flight</span>
                      </button>
                    </div>

                    {userCampaigns.length === 0 ? (
                      <div className="text-center py-16 px-4 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm">
                        <div className="w-14 h-14 mx-auto rounded-3xl bg-amber-100 text-amber-900 flex items-center justify-center mb-3">
                          <Megaphone className="w-7 h-7" />
                        </div>
                        <h4 className="text-base font-bold text-stone-900">No Custom Campaigns Yet</h4>
                        <p className="text-xs text-stone-600 max-w-sm mx-auto mt-1 mb-5">
                          Launch your first full-screen wallpaper advertisement to showcase your brand with 100% share of voice.
                        </p>
                        <button
                          id="btn-empty-create-campaign"
                          onClick={() => setActiveTab('create_campaign')}
                          className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-md cursor-pointer"
                        >
                          Create First Campaign 🚀
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {userCampaigns.map((camp) => {
                          const isPaused = camp.status === 'paused';
                          const schedule = camp.schedule;
                          const totalBudgetVal = schedule?.totalBudget || 700;
                          const hoursLeft = schedule?.endDate
                            ? Math.max(0, Math.round((schedule.endDate - Date.now()) / (1000 * 60 * 60)))
                            : 120;

                          return (
                            <div
                              key={camp.id}
                              className={`p-4 sm:p-5 rounded-2xl bg-white border transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm ${
                                isPaused ? 'border-[#e0d6c5] opacity-75' : 'border-[#e5dfd5]'
                              }`}
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                <div className="relative w-24 h-18 rounded-xl overflow-hidden border border-[#d6cec0] shrink-0 bg-stone-900 shadow-sm flex items-center justify-center">
                                  <img
                                    src={camp.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                                    alt={camp.title}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                                    }}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold text-stone-950 bg-amber-400 uppercase">
                                      {camp.badge || 'SPONSORED'}
                                    </span>
                                    <span className="text-xs font-bold text-stone-700">
                                      {camp.sponsorOrArtist}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 ${
                                        isPaused
                                          ? 'bg-stone-200 text-stone-700'
                                          : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                          isPaused ? 'bg-stone-500' : 'bg-emerald-600 animate-pulse'
                                        }`}
                                      />
                                      <span>{isPaused ? 'Paused' : 'Running Live'}</span>
                                    </span>
                                  </div>

                                  <h4 className="text-sm font-bold text-stone-900 truncate mt-1">
                                    {camp.title}
                                  </h4>

                                  <div className="flex items-center gap-3 text-[11px] text-stone-500 mt-1">
                                    <span className="flex items-center gap-1 font-mono">
                                      <Timer className="w-3 h-3 text-amber-700" />
                                      <span>{hoursLeft > 0 ? `${hoursLeft} hrs remaining` : 'Completed Flight'}</span>
                                    </span>
                                    <span>&bull;</span>
                                    <span className="font-mono">${totalBudgetVal} Budget</span>
                                    <span>&bull;</span>
                                    <a
                                      href={camp.ctaLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-stone-700 hover:text-stone-900 underline flex items-center gap-0.5"
                                    >
                                      <span>{camp.ctaLink.replace(/^https?:\/\//, '')}</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  </div>
                                </div>
                              </div>

                              {/* Analytics & Control Buttons */}
                              <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-[#f0eae0]">
                                <div className="flex items-center gap-4 text-center">
                                  <div>
                                    <div className="text-sm font-bold text-stone-900 font-mono">
                                      {(camp.impressions || 15000).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-stone-500">Impressions</div>
                                  </div>

                                  <div>
                                    <div className="text-sm font-bold text-sky-700 font-mono">
                                      {(camp.clicks || 1200).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-stone-500">Clicks</div>
                                  </div>

                                  <div>
                                    <div className="text-sm font-bold text-emerald-700 font-mono">
                                      {Math.round(
                                        ((camp.clicks || 1200) / (camp.impressions || 15000)) *
                                          100 *
                                          10
                                      ) / 10}
                                      %
                                    </div>
                                    <div className="text-[10px] text-stone-500">CTR</div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    id={`btn-toggle-status-${camp.id}`}
                                    onClick={() => handleToggleCampaignStatus(camp)}
                                    className="p-2 rounded-xl bg-[#f5f1e8] hover:bg-[#ebe3d5] text-stone-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    title={isPaused ? 'Resume Flight' : 'Pause Flight'}
                                  >
                                    {isPaused ? (
                                      <Play className="w-3.5 h-3.5 text-emerald-700 fill-current" />
                                    ) : (
                                      <Pause className="w-3.5 h-3.5 text-stone-700 fill-current" />
                                    )}
                                  </button>

                                  <button
                                    id={`btn-apply-custom-${camp.id}`}
                                    onClick={() => {
                                      const idx = allCampaigns.findIndex((c) => c.id === camp.id);
                                      if (idx !== -1) {
                                        onSelectCampaign(idx);
                                      } else {
                                        onCampaignCreated(camp);
                                      }
                                      onShowToast(
                                        'Wallpaper Applied',
                                        `Now displaying "${camp.title}" on active background`,
                                        'success'
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-amber-300" />
                                    <span>Show on Screen</span>
                                  </button>

                                  <button
                                    id={`btn-delete-campaign-${camp.id}`}
                                    onClick={() => handleDeleteCampaign(camp.id)}
                                    className="p-2 rounded-xl bg-[#f5f1e8] hover:bg-rose-100 text-stone-500 hover:text-rose-700 transition-colors cursor-pointer"
                                    title="Delete Campaign"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* ----------------- TAB: ANALYTICS & LIVE METRICS ----------------- */}
                {activeTab === 'analytics' && (
                  <AdvertiserAnalyticsView
                    campaigns={userCampaigns}
                    onShowToast={onShowToast}
                    onNavigateToCreate={() => setActiveTab('create_campaign')}
                  />
                )}

                {/* ----------------- TAB 4: THE SHAREINAIR ADVERTISING MODEL ----------------- */}
                {activeTab === 'ad_model' && (
                  <div className="space-y-6">
                    <div className="p-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                        Advertising Business Model
                      </span>
                      <h3 className="text-xl font-bold text-stone-900 mt-1">
                        How ShareInAir Full-Bleed Wallpaper Advertising Generates 4x Higher ROI
                      </h3>
                      <p className="text-sm text-stone-600 mt-2 leading-relaxed">
                        ShareInAir provides a dedicated full-screen wallpaper advertising format. Instead of annoying banner ads and pop-ups, users see stunning full-bleed brand visuals while uploading or downloading files.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-5 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm">
                        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center mb-3">
                          <Eye className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-stone-900">100% Share of Voice</h4>
                        <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                          Zero competing ads on screen. Your high-res visual and campaign message own the entire background behind the transfer box.
                        </p>
                      </div>

                      <div className="p-5 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-3">
                          <Zap className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-stone-900">High Dwell Time (~90s)</h4>
                        <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                          Users look at the screen while files upload and download, generating 4x to 8x higher brand recall than 2-second social media feeds.
                        </p>
                      </div>

                      <div className="p-5 rounded-2xl bg-white border border-[#e5dfd5] shadow-sm">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mb-3">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-stone-900">Interactive Click-Through</h4>
                        <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                          The entire background wallpaper is clickable. Clicking anywhere redirects high-intent users directly to your destination page.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* MODAL FOOTER */}
              <div className="px-5 sm:px-7 py-3 bg-[#f5f1e8] border-t border-[#e5dfd5] flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  <span>ShareInAir Ad Engine Live &bull; Google OAuth Verified</span>
                </div>

                <button
                  id="btn-footer-close-studio"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold transition-colors cursor-pointer"
                >
                  Close Studio
                </button>
              </div>

              {/* Logout Warning Confirmation Modal */}
              <ConfirmModal
                isOpen={showLogoutConfirm}
                title="Sign Out of Campaign Studio?"
                description="Are you sure you want to sign out? You will need to sign in again with your Google account to manage your campaigns."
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
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
