import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ExternalLink, Sparkles, MapPin, Camera, User, Heart, Share2, Eye } from 'lucide-react';
import { PromotionCampaign, recordCampaignClick } from '../data/promotions';

interface StoryModalProps {
  campaign: PromotionCampaign | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectCampaign?: (id: string) => void;
  allCampaigns?: PromotionCampaign[];
}

export const StoryModal: React.FC<StoryModalProps> = ({
  campaign,
  isOpen,
  onClose,
  onSelectCampaign,
  allCampaigns = [],
}) => {
  if (!isOpen || !campaign) return null;

  return (
    <AnimatePresence>
      <div
        id="story-modal-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-2xl bg-slate-900/65 sm:bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl shadow-2xl overflow-hidden text-slate-100 my-auto"
        >
          {/* Top Banner Image with gradient */}
          <div className="relative h-56 sm:h-72 w-full overflow-hidden">
            <img
              src={campaign.imageUrl}
              alt={campaign.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-black/50" />

            {/* Close Button */}
            <button
              id="btn-close-story-modal"
              onClick={onClose}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-950/70 hover:bg-slate-900 text-white backdrop-blur-md border border-white/10 transition-colors cursor-pointer"
              title="Close Story"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Category badge */}
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-black/60 backdrop-blur-md border border-white/20 text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>{campaign.badge}</span>
              </span>
              <span className="hidden sm:inline-block px-3 py-1 rounded-full text-xs font-semibold bg-white/20 backdrop-blur-md text-white border border-white/10">
                {campaign.category}
              </span>
            </div>

            {/* Bottom Title on Image */}
            <div className="absolute bottom-4 left-4 right-4">
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight drop-shadow-md">
                {campaign.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 drop-shadow font-medium">
                {campaign.subtitle}
              </p>
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-5 sm:p-7 space-y-6">
            {/* Tagline quote */}
            <blockquote className="border-l-3 border-cyan-500 pl-4 py-1 italic text-sm sm:text-base text-cyan-100 font-serif">
              &ldquo;{campaign.tagline}&rdquo;
            </blockquote>

            {/* Story Paragraph */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                About this Feature
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {campaign.description}
              </p>
            </div>

            {/* Creator / Sponsor Card */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-md shrink-0">
                  {campaign.author.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">{campaign.author.name}</h4>
                    <span className="text-xs text-cyan-400 font-mono">{campaign.author.handle}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{campaign.author.role}</p>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3" />
                    <span>{campaign.author.location}</span>
                  </p>
                </div>
              </div>

              <a
                id="link-campaign-cta"
                href={campaign.ctaLink}
                target="_blank"
                rel="noreferrer"
                onClick={() => recordCampaignClick(campaign.id)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-cyan-950/50 cursor-pointer"
              >
                <span>{campaign.ctaText}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Production Specifications */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/60">
              <div>
                <span className="text-slate-500 block">Capture Medium</span>
                <span className="text-slate-200 font-medium">{campaign.specs.medium}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Curation</span>
                <span className="text-slate-200 font-medium">{campaign.specs.curatedBy}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Series Edition</span>
                <span className="text-slate-200 font-medium">{campaign.specs.edition}</span>
              </div>
            </div>

            {/* Switch to other curated campaigns */}
            {allCampaigns.length > 1 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                    More Wallpapers in Rotation
                  </span>
                  <span className="text-[11px] text-slate-500">Tap to set background</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {allCampaigns.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onSelectCampaign?.(c.id)}
                      className={`group relative aspect-video rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        c.id === campaign.id
                          ? 'border-cyan-400 ring-2 ring-cyan-500/40 scale-105'
                          : 'border-slate-800 opacity-60 hover:opacity-100 hover:border-slate-600'
                      }`}
                      title={c.title}
                    >
                      <img
                        src={c.imageUrl}
                        alt={c.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-transparent transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
