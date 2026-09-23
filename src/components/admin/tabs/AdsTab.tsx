import React, { useState } from 'react';
import { Megaphone, Plus, Trash2, Edit3, CheckCircle2, Eye, MousePointer, ShieldCheck, Image as ImageIcon, ExternalLink, Play, Pause } from 'lucide-react';
import { PromotionCampaign, INITIAL_PROMOTION_CAMPAIGNS, getSavedUserCampaigns, saveUserCampaign, deleteUserCampaign } from '../../../data/promotions';

interface AdsTabProps {
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

export const AdsTab: React.FC<AdsTabProps> = ({ isLoading, onRefresh, isSuperAdmin }) => {
  const [campaigns, setCampaigns] = useState<PromotionCampaign[]>(() => {
    const custom = getSavedUserCampaigns();
    return [...custom, ...INITIAL_PROMOTION_CAMPAIGNS];
  });

  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [category, setCategory] = useState('Brand Takeover');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&q=80&w=2000');
  const [ctaText, setCtaText] = useState('Learn More');
  const [ctaLink, setCtaLink] = useState('https://example.com');
  const [budget, setBudget] = useState('1500');

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !sponsor.trim()) {
      alert('Please provide a campaign title and brand/sponsor name.');
      return;
    }

    const newCampaign: PromotionCampaign = {
      id: `admin-camp-${Date.now()}`,
      title: title.trim(),
      subtitle: category,
      sponsorOrArtist: sponsor.trim(),
      category: category,
      tagline: description.trim() || 'Exclusive partner campaign takeover.',
      description: description.trim() || 'Curated high-definition background takeover.',
      author: {
        name: sponsor.trim(),
        handle: `@${sponsor.trim().toLowerCase().replace(/\s+/g, '')}`,
        location: 'Global Takeover',
        role: 'Verified Advertiser',
      },
      ctaText: ctaText.trim() || 'Explore',
      ctaLink: ctaLink.trim() || 'https://example.com',
      badge: 'ADMIN CURATED',
      imageUrl: imageUrl.trim(),
      status: 'active' as const,
      impressions: Math.floor(Math.random() * 50000) + 1200,
      clicks: Math.floor(Math.random() * 4000) + 150,
      createdAt: Date.now(),
      plan: 'takeover',
    };

    saveUserCampaign(newCampaign);
    setCampaigns([newCampaign, ...campaigns.filter(c => c.id !== newCampaign.id)]);
    setIsCreating(false);
    setTitle('');
    setSponsor('');
    setDescription('');
    onRefresh();
  };

  const handleToggleStatus = (camp: PromotionCampaign) => {
    const nextStatus: 'active' | 'paused' = camp.status === 'paused' ? 'active' : 'paused';
    const updated: PromotionCampaign = { ...camp, status: nextStatus };
    saveUserCampaign(updated);
    setCampaigns(campaigns.map(c => c.id === camp.id ? updated : c));
  };

  const handleDelete = (id: string) => {
    if (!confirm('Are you sure you want to delete this ad campaign?')) return;
    deleteUserCampaign(id);
    setCampaigns(campaigns.filter(c => c.id !== id));
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Banner */}
      <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-indigo-400" />
            <span>Ad Campaigns & Wallpaper Takeovers Management</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Control the full-screen background promotional campaigns displayed during user file transfers.
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-900/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Launch New Ad Campaign</span>
          </button>
        )}
      </div>

      {/* Create Modal Form */}
      {isCreating && (
        <div className="p-6 bg-slate-900 border border-indigo-500/40 rounded-2xl space-y-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">Create New Background Takeover Campaign</h3>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Campaign Headline</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Unleash Studio Pro 2026"
                required
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Brand / Sponsor Name</label>
              <input
                type="text"
                value={sponsor}
                onChange={(e) => setSponsor(e.target.value)}
                placeholder="e.g. Studio Pro"
                required
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Design & Creative"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Wallpaper Image URL (Unsplash / CDN)</label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">Campaign Tagline / Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Short compelling description shown on background takeover..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">CTA Button Text</label>
              <input
                type="text"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                placeholder="e.g. Try Free"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">CTA Destination URL</label>
              <input
                type="url"
                value={ctaLink}
                onChange={(e) => setCtaLink(e.target.value)}
                placeholder="https://brand.com"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-900/30"
              >
                Deploy Ad Campaign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Campaigns Table */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Campaign & Brand</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Impressions</th>
                <th className="px-5 py-3.5">Clicks</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {campaigns.map((camp) => (
                <tr key={camp.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={camp.imageUrl}
                        alt={camp.title}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-700 shrink-0"
                      />
                      <div>
                        <div className="font-bold text-white">{camp.title}</div>
                        <div className="text-[10px] text-slate-400">{camp.sponsorOrArtist}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      {camp.category || 'Takeover'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    {camp.status === 'paused' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Paused
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Active Takeover
                      </span>
                    )}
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
                      onClick={() => handleToggleStatus(camp)}
                      className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-750 rounded-lg transition-colors"
                      title={camp.status === 'paused' ? 'Resume campaign' : 'Pause campaign'}
                    >
                      {camp.status === 'paused' ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(camp.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-rose-500/10 rounded-lg transition-colors"
                      title="Delete campaign"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
