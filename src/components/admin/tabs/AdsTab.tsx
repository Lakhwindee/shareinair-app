import React, { useState, useEffect, useRef } from 'react';
import {
  Megaphone,
  Plus,
  Trash2,
  CheckCircle2,
  Eye,
  MousePointer,
  ShieldCheck,
  Image as ImageIcon,
  ExternalLink,
  Play,
  Pause,
  Upload,
  Layers,
  Sparkles,
  Shuffle,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  Clock,
  DollarSign,
  TrendingUp,
  BarChart3,
  X,
} from 'lucide-react';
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

type SubTab = 'house_wallpapers' | 'user_campaigns' | 'shuffler_simulator';

export const AdsTab: React.FC<AdsTabProps> = ({ isLoading, onRefresh, isSuperAdmin }) => {
  const [houseCampaigns, setHouseCampaigns] = useState<PromotionCampaign[]>(() => getAdminHouseCampaigns());
  const [userCampaigns, setUserCampaigns] = useState<PromotionCampaign[]>(() => getSavedUserCampaigns());
  const [currentPlaylist, setCurrentPlaylist] = useState<PromotionCampaign[]>(() => getAllActiveCampaigns());
  const [activeSubTab, setActiveSubTab] = useState<SubTab>(() => {
    const saved = getSavedUserCampaigns();
    return saved.length > 0 ? 'user_campaigns' : 'house_wallpapers';
  });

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

  // Handle local image file upload for admin wallpaper
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setUploadError('Image size exceeds 25MB. Please choose a smaller visual.');
      return;
    }

    setUploadError(null);
    setIsUploadingImage(true);

    try {
      const res = await uploadCampaignVisual(file);
      if (res.success && res.imageUrl) {
        setImageUrl(res.imageUrl);
      }
    } catch {
      // Fallback to reader
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setImageUrl(base64);
      };
      reader.readAsDataURL(file);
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

  // User campaigns management
  const handleToggleUserStatus = async (camp: PromotionCampaign) => {
    const nextStatus: 'active' | 'paused' = camp.status === 'paused' ? 'active' : 'paused';
    const updated: PromotionCampaign = { ...camp, status: nextStatus };
    try {
      await updateAdminCampaignStatusApi(camp.id, nextStatus);
    } catch {}
    saveUserCampaign(updated);
    await reloadData();
  };

  const handleDeleteUserCampaign = async (id: string) => {
    if (!confirm('Are you sure you want to remove this advertiser-submitted campaign?')) return;
    try {
      await deleteAdminCampaignApi(id);
    } catch {}
    deleteUserCampaign(id);
    await reloadData();
  };

  const activeUserCount = userCampaigns.filter((c) => c.status !== 'paused').length;
  const activeHouseCount = houseCampaigns.filter((c) => c.status !== 'paused').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* ================= HEADER & STATS SUMMARY ================= */}
      <div className="p-6 bg-slate-900/80 border border-slate-800 rounded-3xl backdrop-blur-xl shadow-xl space-y-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Master Background Engine
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Shuffler Active
              </span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1.5 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-indigo-400" />
              <span>Wallpaper Takeovers & Ad Shuffler Console</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              When no user has an active campaign, the system automatically displays these Admin Panel house pictures without exposing promotional banners. When users launch campaigns, the shuffler smoothly interleaves them.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-900/40 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add House Wallpaper</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetHouseDefaults}
                  className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700/60 transition-colors cursor-pointer"
                  title="Reset to original curated wallpaper pack"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Restore Defaults</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setActiveSubTab('house_wallpapers')}
            className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
              activeSubTab === 'house_wallpapers'
                ? 'bg-slate-900 border-indigo-500/60 shadow-md shadow-indigo-950/50'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-lg font-bold text-white font-mono">{activeHouseCount} Active</div>
              <div className="text-[11px] text-slate-400">Admin House Wallpapers</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('user_campaigns')}
            className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
              activeSubTab === 'user_campaigns'
                ? 'bg-slate-900 border-amber-500/60 shadow-md shadow-amber-950/50'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-lg font-bold text-amber-300 font-mono">{activeUserCount} Live</div>
              <div className="text-[11px] text-slate-400">User-Submitted Ads ({userCampaigns.length})</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('shuffler_simulator')}
            className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
              activeSubTab === 'shuffler_simulator'
                ? 'bg-slate-900 border-emerald-500/60 shadow-md shadow-emerald-950/50'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <Shuffle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-emerald-300 truncate">
                {activeUserCount === 0
                  ? '100% House Fallback'
                  : activeUserCount === 1
                  ? 'Smart Interleaved (50/50)'
                  : `${activeUserCount} Flights Rotation`}
              </div>
              <div className="text-[11px] text-slate-400">Current Shuffler Mode</div>
            </div>
          </button>
        </div>
      </div>

      {/* ================= SUB-TABS NAVIGATION ================= */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-px overflow-x-auto">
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
          onClick={() => setActiveSubTab('user_campaigns')}
          className={`px-4 py-2.5 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'user_campaigns'
              ? 'bg-slate-900 border-slate-800 text-white shadow-sm relative -bottom-[1px]'
              : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <Megaphone className="w-4 h-4 text-amber-400" />
          <span>Advertiser-Submitted Flights ({userCampaigns.length})</span>
          {userCampaigns.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
              {userCampaigns.length}
            </span>
          )}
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
                <Sparkles className="w-4 h-4 text-indigo-400" />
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
                  Wallpaper Image Source (Direct URL or Upload File) *
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    required
                    className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border border-slate-700 cursor-pointer shrink-0"
                  >
                    <Upload className="w-4 h-4 text-indigo-400" />
                    <span>Upload Image File</span>
                  </button>
                </div>
                {uploadError && (
                  <p className="text-[11px] text-rose-400 mt-1">{uploadError}</p>
                )}
              </div>

              {/* Image Live Preview */}
              {imageUrl && (
                <div className="md:col-span-2 relative h-40 rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
                  <img
                    src={imageUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                    onError={() => setUploadError('Image failed to load. Please check the URL.')}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {sponsor || 'Sponsor Preview'}
                      </span>
                      <h4 className="text-sm font-bold text-white">{title || 'Headline Preview'}</h4>
                    </div>
                  </div>
                </div>
              )}

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Short Tagline & Story Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Pure untamed wilderness captured in breathtaking morning light..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="e.g. Explore Gallery"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  CTA Destination Landing Page
                </label>
                <input
                  type="url"
                  value={ctaLink}
                  onChange={(e) => setCtaLink(e.target.value)}
                  placeholder="https://brand.com"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-900/40"
              >
                Save & Add to System Shuffler
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= TAB 1: ADMIN HOUSE WALLPAPERS ================= */}
      {activeSubTab === 'house_wallpapers' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white block">System House Fallback Wallpapers</span>
              These {houseCampaigns.length} curated images rotate automatically on the home transfer page when no advertiser campaigns are active. To public visitors, they look like authentic high-end full-bleed art takeovers.
            </div>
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
                          onClick={() => handleToggleHouseStatus(camp)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white transition-colors"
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
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors"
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

      {/* ================= TAB 2: USER CAMPAIGNS ================= */}
      {activeSubTab === 'user_campaigns' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white block">Real Advertiser Submissions</span>
              These campaigns were booked by real users through the Advertiser Studio console. When active, the system automatically shuffles them with the Admin House Wallpapers.
            </div>
          </div>

          {userCampaigns.length === 0 ? (
            <div className="text-center py-16 px-4 rounded-3xl bg-slate-900/60 border border-slate-800">
              <div className="w-14 h-14 mx-auto rounded-3xl bg-slate-800/80 text-slate-400 flex items-center justify-center mb-3">
                <Megaphone className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-white">0 User Campaigns Active</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                Currently, no regular users have booked an active advertising flight. The background rotation is running 100% on your Admin House Wallpapers.
              </p>
            </div>
          ) : (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">Advertiser & Campaign</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Budget</th>
                      <th className="px-5 py-3.5">Impressions</th>
                      <th className="px-5 py-3.5">Clicks</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {userCampaigns.map((camp) => {
                      const isPaused = camp.status === 'paused';
                      return (
                        <tr key={camp.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={camp.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER}
                                alt={camp.title}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = FALLBACK_CAMPAIGN_WALLPAPER;
                                }}
                                className="w-12 h-9 rounded-lg object-cover border border-slate-700 shrink-0 bg-slate-950"
                              />
                              <div>
                                <div className="font-bold text-white flex items-center gap-2">
                                  <span>{camp.title}</span>
                                  <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 text-[9px] font-extrabold uppercase">
                                    {camp.badge || 'ADVERTISER'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  {camp.sponsorOrArtist} &bull; {camp.category}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            {isPaused ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                Paused
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Live on Screen
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 font-mono text-slate-200">
                            ${camp.schedule?.totalBudget || 700}
                          </td>
                          <td className="px-5 py-4 font-mono text-slate-200">
                            {(camp.impressions || 15400).toLocaleString()}
                          </td>
                          <td className="px-5 py-4 font-mono text-slate-200">
                            {(camp.clicks || 820).toLocaleString()}
                          </td>
                          <td className="px-5 py-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(camp)}
                              className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-750 rounded-lg transition-colors"
                              title={isPaused ? 'Resume campaign' : 'Pause campaign'}
                            >
                              {isPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUserCampaign(camp.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-rose-500/10 rounded-lg transition-colors"
                              title="Delete user campaign"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
                onClick={() => reloadData()}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh Sequence</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {currentPlaylist.map((camp, idx) => {
                const isUserCamp = userCampaigns.some((u) => u.id === camp.id);
                return (
                  <div
                    key={`${camp.id}-${idx}`}
                    className="group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex flex-col shadow-sm"
                  >
                    <div className="relative h-28 w-full overflow-hidden">
                      <img
                        src={camp.imageUrl}
                        alt={camp.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                        <span className="px-1.5 py-0.2 rounded text-[8px] font-extrabold bg-black/70 text-white">
                          #{idx + 1}
                        </span>
                        {isUserCamp ? (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-bold bg-amber-400 text-stone-950 uppercase">
                            USER AD
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-bold bg-indigo-600 text-white uppercase">
                            HOUSE
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="text-[11px] font-bold text-white truncate">{camp.title}</div>
                      <div className="text-[9px] text-slate-400 truncate">{camp.sponsorOrArtist}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
