import React from 'react';
import { Radio, Sparkles, Layers, Info, Wifi, Cloud, Share2 } from 'lucide-react';
import { PromotionCampaign } from '../data/promotions';
import { StorageIndicator } from './StorageIndicator';
import { ShareInAirLogo } from './ShareInAirLogo';

interface HeaderProps {
  onHomeClick?: () => void;
  activeRoomCode?: string | null;
  currentCampaign?: PromotionCampaign;
  onOpenStory?: () => void;
  onOpenPromoteInfo?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onHomeClick,
  activeRoomCode,
  currentCampaign,
  onOpenStory,
  onOpenPromoteInfo,
}) => {
  return (
    <header
      id="main-app-header"
      className="w-full bg-slate-950/40 sm:bg-slate-950/50 backdrop-blur-md border-b border-white/5 px-4 sm:px-8 py-3.5 relative z-20"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <div
          id="brand-logo"
          onClick={onHomeClick}
          className="flex items-center gap-3 cursor-pointer group select-none shrink-0"
        >
          <ShareInAirLogo size="sm" allowUpload={false} />
        </div>

        {/* Center: Featured Campaign Banner (WeTransfer model) */}
        {currentCampaign && (
          <div
            onClick={onOpenStory}
            className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/60 hover:bg-slate-900/90 border border-slate-700/60 text-xs text-slate-300 backdrop-blur-md transition-all cursor-pointer shadow-md group"
            title="Click to view featured campaign story"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="text-slate-400 text-[11px] uppercase font-bold tracking-wider">Spotlight:</span>
            <span className="text-white font-semibold truncate group-hover:text-cyan-300 transition-colors">
              {currentCampaign.title}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 bg-cyan-950/80 text-cyan-300 rounded border border-cyan-800/60">
              Read Story
            </span>
          </div>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <StorageIndicator />
          <button
            id="btn-header-promote-model"
            onClick={onOpenPromoteInfo}
            className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-slate-900/50 hover:bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            title="Learn about the WeTransfer wallpaper & promotion model"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Ad Model</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-1.5 rounded-xl">
            <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-mono font-semibold text-[11px]">Ready</span>
          </div>
        </div>
      </div>
    </header>
  );
};
