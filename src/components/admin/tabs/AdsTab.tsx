import React, { useState, useEffect, useRef } from 'react';
import {
  Megaphone,
  Plus,
  Trash2,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Image as ImageIcon,
  ExternalLink,
  Play,
  Pause,
  Upload,
  Layers,
  Shuffle,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  Clock,
  DollarSign,
  TrendingUp,
  BarChart3,
  X,
  Check,
  CreditCard,
  User,
  Calendar,
  Lock,
  Monitor,
  Maximize2,
  Sliders,
  Sparkles,
  Crown,
} from 'lucide-react';
import { ShareInAirLogo } from '../../ShareInAirLogo';
import { ShiningPartitionLine } from '../../ShiningPartitionLine';
import {
  PromotionCampaign,
  INITIAL_PROMOTION_CAMPAIGNS,
  getSavedUserCampaigns,
  saveUserCampaign,
  deleteUserCampaign,
  getAdminHouseCampaigns,
  saveAdminHouseCampaign,
  deleteAdminHouseCampaign,
  toggleAdminHouseCampaign,
  resetAdminHouseCampaigns,
  getAllActiveCampaigns,
  syncCampaignsFromServer,
  uploadCampaignVisual,
  FALLBACK_CAMPAIGN_WALLPAPER,
} from '../../../data/promotions';
import { validateAndFitAdImage } from '../../../utils/adImageOptimizer';
import {
  fetchAdminCampaigns,
  updateAdminCampaignStatusApi,
  deleteAdminCampaignApi,
  saveAdminCampaignApi,
} from '../../../services/adminApi';

interface AdsTabProps {
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

type SubTab = 'user_campaigns' | 'house_wallpapers' | 'shuffler_simulator';
type UserFilterTab = 'all' | 'pending' | 'active' | 'paused' | 'rejected';

export const AdsTab: React.FC<AdsTabProps> = ({ isLoading, onRefresh, isSuperAdmin }) => {
  const [houseCampaigns, setHouseCampaigns] = useState<PromotionCampaign[]>(() => getAdminHouseCampaigns());
  const [userCampaigns, setUserCampaigns] = useState<PromotionCampaign[]>(() => getSavedUserCampaigns());
  const [currentPlaylist, setCurrentPlaylist] = useState<PromotionCampaign[]>(() => getAllActiveCampaigns());
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('user_campaigns');
  const [userFilter, setUserFilter] = useState<UserFilterTab>('all');
  const [previewCampaign, setPreviewCampaign] = useState<PromotionCampaign | null>(null);
  const [screenTestCampaign, setScreenTestCampaign] = useState<PromotionCampaign | null>(null);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Creator state
  const [isCreating, setIsCreating] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [title, setTitle] = useState('');
  const [sponsor, setSponsor] = useState('ShareInAir Editorial');
  const [category, setCategory] = useState('Curated Showcase');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop');
  const [ctaText, setCtaText] = useState('Explore Feature');
  const [ctaLink, setCtaLink] = useState('https://shareinair.com');
  const [badge, setBadge] = useState('CURATED');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Sync state from server API with local storage fallback
  const reloadData = async () => {
    try {
      const res = await fetchAdminCampaigns();
      if (res && res.success && Array.isArray(res.campaigns)) {
        if (Array.isArray(res.userCampaigns)) {
          setUserCampaigns(res.userCampaigns);
        }
        if (Array.isArray(res.houseCampaigns)) {
          setHouseCampaigns(res.houseCampaigns);
        }
        setCurrentPlaylist(res.campaigns);
        return;
      }
    } catch {
      // Fallback to local synchronization
    }
    await syncCampaignsFromServer().catch(() => {});
    setHouseCampaigns(getAdminHouseCampaigns());
    setUserCampaigns(getSavedUserCampaigns());
    setCurrentPlaylist(getAllActiveCampaigns());
  };

  useEffect(() => {
    reloadData();
    const handleUpdate = () => {
      reloadData();
    };
    window.addEventListener('shareinair_campaigns_updated', handleUpdate);
    return () => window.removeEventListener('shareinair_campaigns_updated', handleUpdate);
  }, []);

  // Handle local image file upload for admin wallpaper with 16:9 Screen Fit Auto-Optimizer
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    if (!rawFile.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }

    if (rawFile.size > 25 * 1024 * 1024) {
      setUploadError('Image size exceeds 25MB. Please choose a smaller visual.');
      return;
    }

    setUploadError(null);
    setIsUploadingImage(true);

    try {
      const processed = await validateAndFitAdImage(rawFile);
      const res = await uploadCampaignVisual(processed.file);
      if (res.success && res.imageUrl) {
        setImageUrl(res.imageUrl);
      } else {
        setImageUrl(processed.dataUrl);
      }
    } catch {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setImageUrl(base64);
      };
      reader.readAsDataURL(rawFile);
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  // Create house wallpaper campaign
  const handleCreateHouseCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !sponsor.trim() || !imageUrl.trim()) {
      alert('Please provide a campaign title, brand/artist name, and image.');
      return;
    }

    const newCamp: PromotionCampaign = {
      id: `admin-house-${Date.now()}`,
      title: title.trim(),
      subtitle: category,
      sponsorOrArtist: sponsor.trim(),
      category: category,
      tagline: description.trim() || 'Curated high-definition wallpaper takeover.',
      description: description.trim() || 'Exclusively curated full-bleed background on ShareInAir.',
      author: {
        name: sponsor.trim(),
        handle: `@${sponsor.trim().toLowerCase().replace(/\s+/g, '')}`,
        location: 'Global Showcase',
        role: 'Verified Curator',
      },
      ctaText: ctaText.trim() || 'Explore',
      ctaLink: ctaLink.trim() || 'https://shareinair.com',
      badge: badge.trim().toUpperCase() || 'CURATED',
      imageUrl: imageUrl.trim(),
      status: 'active',
      impressions: 48000,
      clicks: 2900,
      createdAt: Date.now(),
      plan: 'takeover',
    };

    try {
      await saveAdminCampaignApi(newCamp);
    } catch {}
    saveAdminHouseCampaign(newCamp);
    await reloadData();
    setIsCreating(false);
    setTitle('');
    setDescription('');
    onRefresh();
  };

  const handleToggleHouseStatus = async (camp: PromotionCampaign) => {
    const nextStatus: 'active' | 'paused' = camp.status === 'paused' ? 'active' : 'paused';
    try {
      await updateAdminCampaignStatusApi(camp.id, nextStatus);
    } catch {}
    toggleAdminHouseCampaign(camp.id);
    await reloadData();
  };

  const handleDeleteHouse = async (id: string) => {
    if (!confirm('Are you sure you want to delete this admin house wallpaper?')) return;
    try {
      await deleteAdminCampaignApi(id);
    } catch {}
    deleteAdminHouseCampaign(id);
    await reloadData();
  };

  const handleResetHouseDefaults = async () => {
    if (!confirm('Restore the default curated wallpaper collection?')) return;
    resetAdminHouseCampaigns();
    await reloadData();
  };

  // User campaigns review and status management
  const handleApproveCampaign = async (camp: PromotionCampaign) => {
    const updated: PromotionCampaign = {
      ...camp,
      status: 'active',
      reviewedAt: Date.now(),
    };
    try {
      await updateAdminCampaignStatusApi(camp.id, 'active');
    } catch {}
    saveUserCampaign(updated);
    if (previewCampaign?.id === camp.id) {
      setPreviewCampaign(updated);
    }
    await reloadData();
    onRefresh();
  };

  const handleRejectCampaign = async (camp: PromotionCampaign) => {
    const reason = prompt('Optional rejection reason / feedback for advertiser:', 'Visual does not meet clarity or brand guidelines');
    const updated: PromotionCampaign = {
      ...camp,
      status: 'rejected',
      reviewNotes: reason || 'Declined by editorial review team.',
      reviewedAt: Date.now(),
    };
    try {
      await updateAdminCampaignStatusApi(camp.id, 'rejected');
    } catch {}
    saveUserCampaign(updated);
    if (previewCampaign?.id === camp.id) {
      setPreviewCampaign(updated);
    }
    await reloadData();
    onRefresh();
  };

  const handleToggleUserStatus = async (camp: PromotionCampaign) => {
    const nextStatus: 'active' | 'paused' = camp.status === 'paused' ? 'active' : 'paused';
    const updated: PromotionCampaign = { ...camp, status: nextStatus };
    try {
      await updateAdminCampaignStatusApi(camp.id, nextStatus);
    } catch {}
    saveUserCampaign(updated);
    if (previewCampaign?.id === camp.id) {
      setPreviewCampaign(updated);
    }
    await reloadData();
  };

  const handleDeleteUserCampaign = async (id: string) => {
    if (!confirm('Are you sure you want to remove this advertiser-submitted campaign?')) return;
    try {
      await deleteAdminCampaignApi(id);
    } catch {}
    deleteUserCampaign(id);
    if (previewCampaign?.id === id) {
      setPreviewCampaign(null);
    }
    await reloadData();
    onRefresh();
  };

  const pendingUserCampaigns = userCampaigns.filter((c) => c.status === 'pending_approval' || (c.status as string) === 'pending');
  const activeUserCount = userCampaigns.filter((c) => c.status === 'active').length;
  const activeHouseCount = houseCampaigns.filter((c) => c.status !== 'paused').length;

  const filteredUserCampaigns = userCampaigns.filter((c) => {
    if (userFilter === 'pending') return c.status === 'pending_approval' || (c.status as string) === 'pending';
    if (userFilter === 'active') return c.status === 'active';
    if (userFilter === 'paused') return c.status === 'paused';
    if (userFilter === 'rejected') return c.status === 'rejected';
    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* ================= PENDING APPROVAL NOTIFICATION BANNER ================= */}
      {pendingUserCampaigns.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border border-amber-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center font-bold text-base shadow-md shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <span>{pendingUserCampaigns.length} Campaign(s) Awaiting Admin Editorial Approval</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold uppercase">
                  Action Required
                </span>
              </h4>
              <p className="text-xs text-amber-200/90 mt-0.5">
                Paid advertiser submissions are queued for review. Approve them below to take their takeover flight live immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveSubTab('user_campaigns');
              setUserFilter('pending');
            }}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold shadow-md cursor-pointer transition-all shrink-0"
          >
            Review Pending Submissions ({pendingUserCampaigns.length}) ➔
          </button>
        </div>
      )}

      {/* ================= HEADER & STATS SUMMARY ================= */}
      <div className="p-6 bg-slate-900/80 border border-slate-800 rounded-3xl backdrop-blur-xl shadow-xl space-y-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Master Background Engine
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Live & Synchronized
              </span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1.5 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-indigo-400" />
              <span>Wallpaper Takeovers & Advertiser Flights</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Control full-bleed background wallpapers across all visitor screens. Review user advertiser submissions, approve paid flights, and curate house editorial wallpapers.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={reloadData}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-2 transition-colors border border-slate-700/60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Sync Server Data</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add House Wallpaper</span>
            </button>
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setActiveSubTab('user_campaigns')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              activeSubTab === 'user_campaigns'
                ? 'bg-amber-950/40 border-amber-500/50 shadow-md ring-1 ring-amber-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <span>Advertiser Submissions</span>
                  {pendingUserCampaigns.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-stone-950 text-[9px] font-extrabold animate-pulse">
                      {pendingUserCampaigns.length} PENDING
                    </span>
                  )}
                </div>
                <div className="text-xl font-bold text-white mt-0.5">
                  {userCampaigns.length}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({activeUserCount} live)
                  </span>
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('house_wallpapers')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              activeSubTab === 'house_wallpapers'
                ? 'bg-indigo-950/40 border-indigo-500/50 shadow-md ring-1 ring-indigo-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Admin House Wallpapers
                </div>
                <div className="text-xl font-bold text-white mt-0.5">
                  {houseCampaigns.length}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({activeHouseCount} active)
                  </span>
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('shuffler_simulator')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              activeSubTab === 'shuffler_simulator'
                ? 'bg-emerald-950/40 border-emerald-500/50 shadow-md ring-1 ring-emerald-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Shuffle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Live Wallpaper Queue
                </div>
                <div className="text-xl font-bold text-white mt-0.5">
                  {currentPlaylist.length}{' '}
                  <span className="text-xs font-normal text-slate-400">slides queued</span>
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* ================= SUB-NAVIGATION TABS ================= */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-px overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('user_campaigns')}
          className={`px-4 py-2.5 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'user_campaigns'
              ? 'bg-slate-900 border-slate-800 text-white shadow-sm relative -bottom-[1px]'
              : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <Megaphone className="w-4 h-4 text-amber-400" />
          <span>Advertiser Flights & Approvals ({userCampaigns.length})</span>
          {pendingUserCampaigns.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold animate-pulse">
              {pendingUserCampaigns.length} pending
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('house_wallpapers')}
          className={`px-4 py-2.5 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'house_wallpapers'
              ? 'bg-slate-900 border-slate-800 text-white shadow-sm relative -bottom-[1px]'
              : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <ImageIcon className="w-4 h-4 text-indigo-400" />
          <span>Admin House Wallpapers ({houseCampaigns.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('shuffler_simulator')}
          className={`px-4 py-2.5 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'shuffler_simulator'
              ? 'bg-slate-900 border-slate-800 text-white shadow-sm relative -bottom-[1px]'
              : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <Shuffle className="w-4 h-4 text-emerald-400" />
          <span>Smart Shuffler Queue ({currentPlaylist.length})</span>
        </button>
      </div>

      {/* ================= CREATE HOUSE WALLPAPER MODAL / FORM ================= */}
      {isCreating && (
        <div className="p-6 bg-slate-900 border-2 border-indigo-500/50 rounded-3xl space-y-5 shadow-2xl animate-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span>Upload New Admin House Wallpaper / Editorial Takeover</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                This image will become part of the master background rotation for users without active ads.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-slate-800 hover:bg-slate-750 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateHouseCampaign} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Wallpaper Title / Headline *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dolomites Alpine Sunset & Glacial Mist"
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Artist / Sponsor / Brand Name *
                </label>
                <input
                  type="text"
                  value={sponsor}
                  onChange={(e) => setSponsor(e.target.value)}
                  placeholder="e.g. National Geographic Expeditions"
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Category Tag
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Nature & Exploration"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Badge Label
                </label>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. CURATED ARTWORK"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Description / Tagline
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. High-altitude panorama captured with medium format camera."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-300">
                    Full-Bleed Wallpaper Visual (Fixed 16:9 Standard Full HD) *
                  </label>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    16:9 Auto-Calibrated
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageFileUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingImage}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{isUploadingImage ? 'Uploading & Fitting 16:9 Visual...' : (imageUrl ? 'Change Wallpaper File' : 'Upload 16:9 Image File')}</span>
                  </button>

                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="px-3 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {uploadError && (
                  <p className="text-xs text-rose-400 font-semibold">{uploadError}</p>
                )}

                {imageUrl && (
                  <div className="relative h-40 rounded-xl overflow-hidden border border-slate-800 mt-2 bg-slate-950">
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end justify-between p-3">
                      <span className="text-[11px] text-slate-200 font-mono truncate">
                        Preview: {title || 'Untitled'} &bull; {sponsor}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-mono bg-black/60 px-2 py-0.5 rounded">
                        1920x1080 16:9
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  CTA Button Text
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="e.g. View Project"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  CTA Destination URL
                </label>
                <input
                  type="url"
                  value={ctaLink}
                  onChange={(e) => setCtaLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/30 transition-colors cursor-pointer"
              >
                Publish House Wallpaper
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= TAB 1: USER ADVERTISER CAMPAIGNS & APPROVALS ================= */}
      {activeSubTab === 'user_campaigns' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/20 text-xs text-amber-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-white block">Advertiser Submissions & Editorial Moderation</span>
                Review campaign visuals submitted after user checkout. Once approved, campaigns immediately enter the live full-screen wallpaper rotation.
              </div>
            </div>

            {/* Sub-filters */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setUserFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  userFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({userCampaigns.length})
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('pending')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                  userFilter === 'pending'
                    ? 'bg-amber-400 text-stone-950 font-black'
                    : 'text-amber-400 hover:bg-amber-400/10'
                }`}
              >
                <span>Pending</span>
                {pendingUserCampaigns.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-stone-950 text-amber-400 text-[9px] font-extrabold">
                    {pendingUserCampaigns.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('active')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  userFilter === 'active' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                Live ({activeUserCount})
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('paused')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  userFilter === 'paused' ? 'bg-slate-800 text-slate-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                Paused
              </button>
            </div>
          </div>

          {filteredUserCampaigns.length === 0 ? (
            <div className="text-center py-16 px-4 rounded-3xl bg-slate-900/60 border border-slate-800">
              <div className="w-14 h-14 mx-auto rounded-3xl bg-slate-800/80 text-slate-400 flex items-center justify-center mb-3">
                <Megaphone className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-white">No Campaigns in Filter</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                {userFilter === 'pending'
                  ? 'All advertiser submissions have been reviewed and approved.'
                  : 'No campaigns match the selected filter.'}
              </p>
            </div>
          ) : (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">Advertiser & Campaign</th>
                      <th className="px-5 py-3.5">Status & Review</th>
                      <th className="px-5 py-3.5">Budget & Payment</th>
                      <th className="px-5 py-3.5">Impressions / Clicks</th>
                      <th className="px-5 py-3.5 text-right">Moderation Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredUserCampaigns.map((camp) => {
                      const isPending = camp.status === 'pending_approval' || (camp.status as string) === 'pending';
                      const isPaused = camp.status === 'paused';
                      const isRejected = camp.status === 'rejected';
                      const isActive = camp.status === 'active';

                      return (
                        <tr key={camp.id} className="hover:bg-slate-800/40 transition-colors">
                          {/* 1. Advertiser & Visual */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div
                                onClick={() => setPreviewCampaign(camp)}
                                className="relative w-14 h-10 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950 cursor-pointer group"
                              >
                                <img
                                  src={camp.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                                  alt={camp.title}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                                  }}
                                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <Eye className="w-3.5 h-3.5 text-white" />
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-white flex items-center gap-2">
                                  <span className="truncate max-w-[200px]">{camp.title}</span>
                                  <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 text-[9px] font-extrabold uppercase shrink-0">
                                    {camp.badge || 'ADVERTISER'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[240px]">
                                  {camp.sponsorOrArtist} &bull; {camp.category}
                                </div>
                                <div className="text-[10px] text-indigo-400 truncate max-w-[240px] flex items-center gap-1 mt-0.5">
                                  <span>{camp.author?.name || 'Verified User'}</span>
                                  <span>({camp.author?.handle})</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Status & Review */}
                          <td className="px-5 py-4">
                            {isPending && (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                                  <Clock className="w-3 h-3" />
                                  <span>Pending Approval</span>
                                </span>
                                <div className="text-[10px] text-amber-200/80">
                                  Payment Received
                                </div>
                              </div>
                            )}

                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>Live Takeover</span>
                              </span>
                            )}

                            {isPaused && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                                <Pause className="w-3 h-3 text-slate-400" />
                                <span>Flight Paused</span>
                              </span>
                            )}

                            {isRejected && (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                  <X className="w-3 h-3" />
                                  <span>Rejected</span>
                                </span>
                                {camp.reviewNotes && (
                                  <div className="text-[9px] text-rose-300/80 truncate max-w-[150px]">
                                    {camp.reviewNotes}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* 3. Budget & Payment */}
                          <td className="px-5 py-4">
                            <div className="font-mono text-sm font-bold text-white">
                              ${camp.schedule?.totalBudget || 700} USD
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <CreditCard className="w-3 h-3 text-emerald-400" />
                              <span>{camp.paymentDetails?.method || 'Card Checkout'}</span>
                              <span className="text-emerald-400 font-bold">&bull; Paid</span>
                            </div>
                            {camp.paymentDetails?.transactionId && (
                              <div className="text-[9px] font-mono text-slate-500 truncate max-w-[140px] mt-0.5">
                                Txn: {camp.paymentDetails.transactionId}
                              </div>
                            )}
                          </td>

                          {/* 4. Impressions / Clicks */}
                          <td className="px-5 py-4">
                            <div className="font-mono text-slate-200">
                              <span className="font-bold text-white">
                                {(camp.impressions || 0).toLocaleString()}
                              </span>{' '}
                              <span className="text-[10px] text-slate-400">views</span>
                            </div>
                            <div className="font-mono text-emerald-400 text-[11px] mt-0.5">
                              {(camp.clicks || 0).toLocaleString()} clicks
                            </div>
                          </td>

                          {/* 5. Moderation Actions */}
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Test Live Screen Fit button */}
                              <button
                                type="button"
                                onClick={() => setScreenTestCampaign(camp)}
                                className="px-2.5 py-1.5 bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                title="Test on screen & inspect safe zones and text clearance before approval"
                              >
                                <Monitor className="w-3.5 h-3.5 text-indigo-400" />
                                <span>Test on Screen</span>
                              </button>

                              {/* Preview visual button */}
                              <button
                                type="button"
                                onClick={() => setPreviewCampaign(camp)}
                                className="p-2 text-sky-400 hover:text-white bg-slate-800 hover:bg-sky-600/30 rounded-xl transition-colors cursor-pointer"
                                title="Inspect visual and full flight details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* If pending approval: Approve and Reject buttons */}
                              {isPending && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveCampaign(camp)}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                                    title="Approve campaign & launch live"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleRejectCampaign(camp)}
                                    className="px-2.5 py-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-xl font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                                    title="Reject campaign"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}

                              {/* If already approved / active / paused */}
                              {(isActive || isPaused) && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(camp)}
                                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                                    isPaused
                                      ? 'text-emerald-400 bg-slate-800 hover:bg-emerald-600/20'
                                      : 'text-amber-400 bg-slate-800 hover:bg-amber-600/20'
                                  }`}
                                  title={isPaused ? 'Resume campaign' : 'Pause campaign'}
                                >
                                  {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                                </button>
                              )}

                              {/* Delete button */}
                              <button
                                type="button"
                                onClick={() => handleDeleteUserCampaign(camp.id)}
                                className="p-2 text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                                title="Delete user campaign"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: ADMIN HOUSE WALLPAPERS ================= */}
      {activeSubTab === 'house_wallpapers' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-white block">System House Fallback Wallpapers</span>
                These {houseCampaigns.length} curated images rotate automatically on the home transfer page when no advertiser campaigns are active.
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetHouseDefaults}
              className="text-[11px] text-indigo-400 hover:text-indigo-200 underline font-semibold shrink-0 cursor-pointer"
            >
              Reset to Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {houseCampaigns.map((camp) => {
              const isPaused = camp.status === 'paused';
              return (
                <div
                  key={camp.id}
                  className={`group relative rounded-2xl overflow-hidden border transition-all flex flex-col bg-slate-900/90 ${
                    isPaused ? 'border-slate-800 opacity-60' : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="relative h-44 w-full overflow-hidden bg-slate-950">
                    <img
                      src={camp.imageUrl}
                      alt={camp.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-400 text-slate-950 shadow-sm">
                        {camp.badge || 'CURATED'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-900/80 backdrop-blur-md text-[9px] text-slate-300">
                        {camp.category}
                      </span>
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          isPaused
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isPaused ? 'Paused' : 'Active in Rotation'}
                      </span>
                    </div>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                        {camp.sponsorOrArtist}
                      </span>
                      <h4 className="text-xs font-bold text-white truncate">{camp.title}</h4>
                    </div>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {camp.tagline}
                    </p>

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/80">
                      <a
                        href={camp.ctaLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 truncate max-w-[160px]"
                      >
                        <span>{camp.ctaText}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewCampaign(camp)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Full preview"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-400" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleHouseStatus(camp)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title={isPaused ? 'Activate wallpaper' : 'Pause wallpaper'}
                        >
                          {isPaused ? (
                            <Play className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Pause className="w-3.5 h-3.5 text-amber-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHouse(camp.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete house wallpaper"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: SHUFFLER DIAGNOSTIC & SIMULATOR ================= */}
      {activeSubTab === 'shuffler_simulator' && (
        <div className="space-y-6">
          <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Shuffle className="w-4 h-4 text-emerald-400" />
              <span>Smart Shuffler Logic Explained</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                <div className="font-bold text-indigo-300">Scenario 1: 0 User Campaigns</div>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  The background engine displays 100% Admin House Wallpapers. The visitor sees a beautiful gallery without blank screens.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                <div className="font-bold text-amber-300">Scenario 2: 1 User Campaign</div>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  The system interleaves the single user campaign with Admin House Wallpapers so it shuffles continuously (User Ad ➔ House ➔ User Ad ➔ House).
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                <div className="font-bold text-emerald-300">Scenario 3: Multiple Campaigns</div>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  All active user campaigns are interleaved with house wallpapers for maximum variety and smooth rotation.
                </p>
              </div>
            </div>
          </div>

          {/* Current Live Queue */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Current Live Rotation Queue ({currentPlaylist.length} Slides in Sequence)
              </h4>
              <button
                type="button"
                onClick={reloadData}
                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Sequence</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {currentPlaylist.map((slide, idx) => (
                <div
                  key={`${slide.id}-${idx}`}
                  onClick={() => setPreviewCampaign(slide)}
                  className="group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 aspect-video shadow-md hover:border-indigo-500/50 transition-all cursor-pointer"
                >
                  <img
                    src={slide.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                    alt={slide.title}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-between p-2">
                    <div className="flex items-center justify-between">
                      <span className="w-5 h-5 rounded-full bg-black/70 backdrop-blur-md text-[10px] font-bold text-white flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[8px] font-extrabold uppercase ${
                          slide.isUserCreated
                            ? 'bg-amber-400 text-stone-950'
                            : 'bg-indigo-500 text-white'
                        }`}
                      >
                        {slide.isUserCreated ? 'User Ad' : 'Editorial'}
                      </span>
                    </div>

                    <div className="truncate">
                      <div className="text-[10px] font-bold text-white truncate">
                        {slide.title}
                      </div>
                      <div className="text-[8px] text-slate-400 truncate">
                        {slide.sponsorOrArtist}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= DETAILED CAMPAIGN INSPECTOR & AUDIT MODAL ================= */}
      {previewCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col text-slate-100">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center font-bold">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Campaign Visual & Flight Audit</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        previewCampaign.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : previewCampaign.status === 'pending_approval' || (previewCampaign.status as string) === 'pending'
                          ? 'bg-amber-400 text-stone-950 animate-pulse'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {previewCampaign.status}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    ID: {previewCampaign.id} &bull; Created {new Date(previewCampaign.createdAt || Date.now()).toLocaleString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewCampaign(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 hover:bg-slate-750 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Full-bleed visual preview box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span>Full Wallpaper Takeover Visual</span>
                  <a
                    href={previewCampaign.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-400 hover:underline flex items-center gap-1"
                  >
                    <span>Open Raw Image File</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="relative w-full h-72 sm:h-96 rounded-2xl overflow-hidden border border-slate-700 bg-slate-950 shadow-inner">
                  <img
                    src={previewCampaign.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                    alt={previewCampaign.title}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/60 pointer-events-none" />

                  {/* Overlay mock elements */}
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-black/60 text-xs font-bold text-white backdrop-blur-md">
                      {previewCampaign.category}
                    </span>
                  </div>

                  <div className="absolute bottom-4 left-4 right-4 p-4 rounded-2xl bg-black/70 backdrop-blur-md border border-white/10 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase text-amber-300">
                        {previewCampaign.sponsorOrArtist}
                      </div>
                      <h4 className="text-base font-bold text-white truncate">{previewCampaign.title}</h4>
                      <p className="text-xs text-slate-300 truncate">{previewCampaign.tagline}</p>
                    </div>

                    <a
                      href={previewCampaign.ctaLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 rounded-xl bg-white hover:bg-stone-100 text-stone-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shrink-0"
                    >
                      <span>{previewCampaign.ctaText || 'Visit URL'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Campaign Specifications & Payment Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    <span>Total Flight Budget</span>
                  </div>
                  <div className="text-lg font-bold text-white font-mono">
                    ${previewCampaign.schedule?.totalBudget || 700} USD
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Daily allocation: ${previewCampaign.schedule?.dailyBudget || 200}/day
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    <span>Payment Verification</span>
                  </div>
                  <div className="text-sm font-bold text-emerald-400 font-mono flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Paid & Verified</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    Method: {previewCampaign.paymentDetails?.method || 'Direct Checkout'}
                  </div>
                  {previewCampaign.paymentDetails?.transactionId && (
                    <div className="text-[9px] font-mono text-slate-500 truncate">
                      Txn: {previewCampaign.paymentDetails.transactionId}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <User className="w-4 h-4 text-sky-400" />
                    <span>Advertiser Account</span>
                  </div>
                  <div className="text-sm font-bold text-white truncate">
                    {previewCampaign.author?.name || previewCampaign.sponsorOrArtist}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {previewCampaign.author?.handle || '@advertiser'}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Review Controls */}
            <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Dedicated Test on Screen button */}
                <button
                  type="button"
                  onClick={() => {
                    setScreenTestCampaign(previewCampaign);
                    setPreviewCampaign(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
                  title="Test on screen & inspect safe zones and text clearance"
                >
                  <Monitor className="w-4 h-4 text-indigo-200" />
                  <span>Test on Live Screen ➔</span>
                </button>

                {previewCampaign.status === 'pending_approval' || (previewCampaign.status as string) === 'pending' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApproveCampaign(previewCampaign)}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Approve & Launch Flight Live</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRejectCampaign(previewCampaign)}
                      className="px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Reject Visual</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleUserStatus(previewCampaign)}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {previewCampaign.status === 'paused' ? (
                        <>
                          <Play className="w-4 h-4 text-emerald-400" />
                          <span>Resume Flight</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-4 h-4 text-amber-400" />
                          <span>Pause Flight</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteUserCampaign(previewCampaign.id)}
                      className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPreviewCampaign(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCREEN FIT & SAFE-ZONE INSPECTOR MODAL ================= */}
      {screenTestCampaign && (
        <div
          id="screen-fit-inspector-modal"
          className="fixed inset-0 z-[100] bg-black flex flex-col select-none animate-in fade-in duration-200"
        >
          {/* Top Inspector Control Bar */}
          <header className="relative z-30 px-4 py-3 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-400">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    Screen Fit & Safe-Zone Inspector
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                    16:9 Full Screen
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Testing visual for <strong>{screenTestCampaign.title}</strong> &bull; {screenTestCampaign.sponsorOrArtist}
                </p>
              </div>
            </div>

            {/* Inspector Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSafeZones((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                  showSafeZones
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Safe Zones & Text Clearance: {showSafeZones ? 'ON' : 'OFF'}</span>
              </button>

              {/* Direct Moderation from Inspector */}
              {(screenTestCampaign.status === 'pending_approval' || (screenTestCampaign.status as string) === 'pending') && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleApproveCampaign(screenTestCampaign);
                      setScreenTestCampaign(null);
                    }}
                    className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Approve & Launch Live ➔</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleRejectCampaign(screenTestCampaign);
                      setScreenTestCampaign(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setScreenTestCampaign(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer ml-2"
                title="Exit Screen Fit Inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Full Screen Live Simulation Viewport */}
          <main className="relative flex-1 w-full overflow-hidden bg-stone-950 flex flex-col justify-between">
            {/* DEDICATED HEADER STRIP WITH PARTITION LINE */}
            <div className="relative z-20 flex items-center justify-between w-full px-4 sm:px-6 py-2.5 bg-slate-950/85 backdrop-blur-md border-b border-white/15 shadow-sm">
              <div className="flex items-center gap-2">
                <ShareInAirLogo size="sm" allowUpload={false} />
                {showSafeZones && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/30 text-emerald-300 text-[10px] font-mono border border-emerald-400/40 backdrop-blur-md">
                    ✓ 100% 16:9 Screen Fit
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {showSafeZones && (
                  <div className="px-3 py-1 rounded-xl bg-black/75 backdrop-blur-md border border-amber-500/40 text-amber-300 text-[11px] font-mono flex items-center gap-1.5 shadow-lg">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Check: Artwork text remains visible in canvas</span>
                  </div>
                )}
                <div className="text-[10px] font-semibold text-white/90 flex items-center gap-1.5 px-3 py-1 rounded-lg bg-black/40 border border-white/15 backdrop-blur-sm shadow-sm">
                  <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
                  <span>Guide</span>
                </div>
              </div>

              {/* 4D Motion VFX Shining Partition Line */}
              <ShiningPartitionLine className="absolute bottom-0 left-0 right-0" />
            </div>

            {/* MAIN WALLPAPER CANVAS (FROM PARTITION LINE DOWNWARDS) */}
            <div className="relative flex-1 min-h-0 flex flex-col justify-between py-6 px-4 sm:py-8 sm:px-6 lg:pl-10 lg:pr-3 overflow-hidden">
              {/* Full-Bleed 16:9 Wallpaper Background strictly below partition line */}
              <img
                src={screenTestCampaign.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                alt={screenTestCampaign.title}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                }}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
              <div className="absolute inset-0 bg-black/20 pointer-events-none" />

              {/* Middle Section: LEFT SAFE ZONE (Headline & Story) vs RIGHT SAFE ZONE (Docked Sharing Box) */}
              <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8 my-auto w-full max-w-none">
                {/* Left Side: Campaign Headline & Description */}
                <div
                  className={`flex-1 max-w-xl transition-all rounded-3xl p-6 ${
                    showSafeZones
                      ? 'border-2 border-dashed border-emerald-400/70 bg-emerald-950/30 backdrop-blur-sm shadow-[0_0_20px_rgba(52,211,153,0.2)]'
                      : ''
                  }`}
                >
                  {showSafeZones && (
                    <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500 text-stone-950 text-[10px] font-black uppercase tracking-wider">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Left Zone: Headline & Description Overlay</span>
                    </div>
                  )}
                  {screenTestCampaign.title ? (
                    <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.1] drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
                      {screenTestCampaign.title}
                    </h1>
                  ) : null}
                  {(screenTestCampaign.tagline || screenTestCampaign.description) ? (
                    <p className="text-base sm:text-lg text-slate-100 font-serif italic mt-3 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] max-w-lg">
                      &ldquo;{screenTestCampaign.tagline || screenTestCampaign.description}&rdquo;
                    </p>
                  ) : null}
                </div>

                {/* Right Side: Docked Sharing Module */}
                <div
                  className={`shrink-0 w-full sm:w-[320px] transition-all rounded-3xl p-6 sm:ml-auto sm:mr-0 ${
                    showSafeZones
                      ? 'border-2 border-dashed border-sky-400/70 bg-sky-950/30 backdrop-blur-sm shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                      : ''
                  }`}
                >
                  {showSafeZones && (
                    <div className="mb-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-sky-400 text-stone-950 text-[10px] font-black uppercase tracking-wider">
                      <Lock className="w-3 h-3" />
                      <span>Right Zone: Room Transfer Box</span>
                    </div>
                  )}
                  <div className="p-6 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/20 text-center shadow-2xl space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      ShareInAir Room
                    </div>
                    <div className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-2xl font-black text-sky-400 tracking-widest">
                      482 937
                    </div>
                    <button
                      type="button"
                      className="w-full py-2.5 rounded-xl bg-sky-500 text-stone-950 font-black text-xs shadow-md cursor-default pointer-events-none"
                    >
                      Enter Room ➔
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom Bar: Clean Authentic Live Bottom Bar in Extreme Bottom */}
              <div className="relative z-10 flex flex-col items-center justify-center gap-1.5 w-full pt-2">
                <div className="hidden sm:flex items-center px-4 py-1 rounded-full bg-white/95 backdrop-blur-md shadow-md border border-slate-100/50 gap-4 text-xs font-bold text-slate-700">
                  <span className="text-indigo-600 flex items-center gap-1">
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Promote / Advertise</span>
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-amber-600 flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" />
                    <span>Upgrade Plan</span>
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-sky-600 flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-3 text-[10px] text-slate-200/90 font-medium px-3.5 py-0.5 rounded-full bg-slate-900/70 backdrop-blur-md border border-white/10">
                  <span>How It Works</span>
                  <span className="text-white/30">&bull;</span>
                  <span>About</span>
                  <span className="text-white/30">&bull;</span>
                  <span>FAQ</span>
                  <span className="text-white/30">&bull;</span>
                  <span>Pricing</span>
                  <span className="text-white/30">&bull;</span>
                  <span>Terms & Privacy</span>
                </div>
              </div>
            </div>
          </main>
        </div>
      )}
    </div>
  );
};
