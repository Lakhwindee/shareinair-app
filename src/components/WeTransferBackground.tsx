import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Layers,
  Info,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Megaphone,
  MoreHorizontal,
  X,
  User,
  CreditCard,
  HelpCircle,
  Mail,
  FileText,
} from 'lucide-react';
import {
  PromotionCampaign,
  getAllActiveCampaigns,
  saveUserCampaign,
} from '../data/promotions';
import { StoryModal } from './StoryModal';
import { CampaignStudioModal } from './CampaignStudioModal';
import { PromoteInfoModal } from './PromoteInfoModal';
import { PricingModal, AboutModal, ContactModal, TermsModal, HowItWorksModal } from './MarketingModals';

interface WeTransferBackgroundProps {
  children?: React.ReactNode;
  activeCampaignIndex: number;
  onCampaignChange: (index: number) => void;
  isPausedCampaigns: boolean;
  onTogglePauseCampaigns: () => void;
  isStoryOpen?: boolean;
  onOpenStory?: () => void;
  onCloseStory?: () => void;
  isPromoteInfoOpen?: boolean;
  onOpenPromoteInfo?: () => void;
  onClosePromoteInfo?: () => void;
  isCampaignStudioOpen?: boolean;
  onOpenCampaignStudio?: () => void;
  onCloseCampaignStudio?: () => void;
  onShowToast?: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
  onRequestUpgrade?: () => void;
  currentUser?: any;
  onOpenAuth?: () => void;
  onOpenDashboard?: () => void;
  onSelectPlan?: (tier: 'pro' | 'business' | 'agency' | 'enterprise', cycle?: 'monthly' | 'yearly') => void;
}

export const WeTransferBackground: React.FC<WeTransferBackgroundProps> = ({
  children,
  activeCampaignIndex,
  onCampaignChange,
  isPausedCampaigns,
  onTogglePauseCampaigns,
  isStoryOpen: externalIsStoryOpen,
  onOpenStory,
  onCloseStory,
  isPromoteInfoOpen: externalIsPromoteInfoOpen,
  onOpenPromoteInfo,
  onClosePromoteInfo,
  isCampaignStudioOpen: externalIsStudioOpen,
  onOpenCampaignStudio,
  onCloseCampaignStudio,
  onShowToast = (_title: string, _message: string, _type?: 'success' | 'error' | 'info') => {},
  onRequestUpgrade,
  currentUser,
  onOpenAuth,
  onOpenDashboard,
  onSelectPlan,
}) => {
  const [campaignsList, setCampaignsList] = useState<PromotionCampaign[]>(getAllActiveCampaigns());
  const [internalStoryOpen, setInternalStoryOpen] = useState(false);
  const [internalPromoteOpen, setInternalPromoteOpen] = useState(false);
  const [internalStudioOpen, setInternalStudioOpen] = useState(false);
  const [isPromoCardMinimized, setIsPromoCardMinimized] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showPricing, setShowPricing] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const isStoryOpen = externalIsStoryOpen !== undefined ? externalIsStoryOpen : internalStoryOpen;
  const handleOpenStory = onOpenStory || (() => setInternalStoryOpen(true));
  const handleCloseStory = onCloseStory || (() => setInternalStoryOpen(false));

  const isPromoteInfoOpen =
    externalIsPromoteInfoOpen !== undefined ? externalIsPromoteInfoOpen : internalPromoteOpen;
  const handleOpenPromote = onOpenPromoteInfo || (() => setInternalPromoteOpen(true));
  const handleClosePromote = onClosePromoteInfo || (() => setInternalPromoteOpen(false));

  const isStudioOpen =
    externalIsStudioOpen !== undefined ? externalIsStudioOpen : internalStudioOpen;
  const handleOpenStudio = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (onOpenCampaignStudio) {
      onOpenCampaignStudio();
    } else {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'advertiser-studio');
        window.history.pushState(null, '', url.toString());
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch {
        setInternalStudioOpen(true);
      }
    }
  };
  const handleCloseStudio = onCloseCampaignStudio || (() => setInternalStudioOpen(false));

  const currentCampaign = campaignsList[activeCampaignIndex] || campaignsList[0];
  const INTERVAL_MS = 14000; // 14s per wallpaper

  // Auto cycle timer using elapsed time
  useEffect(() => {
    if (isPausedCampaigns) {
      setProgress(0);
      return;
    }

    const startTime = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed >= INTERVAL_MS) {
        setProgress(0);
        onCampaignChange((activeCampaignIndex + 1) % campaignsList.length);
      } else {
        setProgress(Math.min(100, (elapsed / INTERVAL_MS) * 100));
      }
    }, 100);

    return () => clearInterval(timer);
  }, [activeCampaignIndex, isPausedCampaigns, onCampaignChange, campaignsList.length]);

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setProgress(0);
    onCampaignChange((activeCampaignIndex + 1) % campaignsList.length);
  };

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setProgress(0);
    onCampaignChange(
      (activeCampaignIndex - 1 + campaignsList.length) % campaignsList.length
    );
  };

  const handleSelectById = (id: string) => {
    const idx = campaignsList.findIndex((c) => c.id === id);
    if (idx !== -1) {
      setProgress(0);
      onCampaignChange(idx);
    }
  };

  // When a user creates a new campaign in Campaign Studio
  const handleCampaignCreated = (newCamp: PromotionCampaign) => {
    setCampaignsList((prev) => {
      const filtered = prev.filter((c) => c.id !== newCamp.id);
      return [newCamp, ...filtered];
    });
    setProgress(0);
    onCampaignChange(0); // Immediately display user's campaign
  };

  return (
    <div
      id="wetransfer-background-container"
      className="relative min-h-screen min-h-[100dvh] w-full bg-slate-950 flex flex-col select-none cursor-default text-white"
    >
      {/* Top Ambient Picture Duration Indicator */}
      <div
        id="wallpaper-duration-progress-bar"
        className="fixed top-0 left-0 right-0 z-50 h-[2px] bg-white/10 overflow-hidden pointer-events-none"
        title={`${Math.round((INTERVAL_MS - (progress / 100) * INTERVAL_MS) / 1000)}s until next wallpaper`}
      >
        <div
          className="h-full bg-sky-400/80 transition-all duration-100 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Background Image Layer with Smooth Crossfade */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <AnimatePresence mode="sync">
          <motion.div
            key={currentCampaign.id}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeInOut' }}
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage: `url(${currentCampaign.imageUrl})`,
            }}
          />
        </AnimatePresence>

        {/* Natural Wallpaper Layer - pure and vibrant without artificial dark fading */}
        <div className="absolute inset-0 bg-black/5 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/20 pointer-events-none" />
      </div>

      {/* Main Foreground Content (Header, Hero card, Room files, etc.) */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col cursor-default">
        {children}
      </div>

      {/* ==================== CLEAN CENTERED BOTTOM NAVIGATION BAR ==================== */}
      <footer
        id="wetransfer-promo-bar"
        className="relative z-20 w-full px-4 sm:px-4 py-1.5 sm:py-2 bg-transparent shrink-0 flex flex-col items-center justify-center pb-[max(10px,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-center">
          {/* DESKTOP UI ONLY: Side-by-side in one line */}
          <div className="hidden sm:flex items-center px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-lg border border-slate-100/50 gap-4">
            <button
              onClick={() => setShowHowItWorks(true)}
              className="text-xs font-bold text-sky-600 hover:text-sky-700 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1"
            >
              <span>How it works</span>
            </button>
            <span className="text-slate-300">&bull;</span>
            <button
              onClick={() => setShowPricing(true)}
              className="text-xs font-bold text-slate-700 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              Pricing
            </button>
            <span className="text-slate-300">&bull;</span>
            <button
              onClick={() => setShowAbout(true)}
              className="text-xs font-bold text-slate-700 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              About
            </button>
            <span className="text-slate-300">&bull;</span>
            <button
              onClick={() => setShowContact(true)}
              className="text-xs font-bold text-slate-700 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              Contacts
            </button>
            <span className="text-slate-300">&bull;</span>
            <button
              onClick={() => setShowTerms(true)}
              className="text-xs font-bold text-slate-700 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              Terms & Privacy
            </button>
            <span className="text-slate-300">&bull;</span>
            {currentUser ? (
              <button
                onClick={onOpenDashboard}
                className="text-xs font-bold text-sky-600 hover:text-sky-700 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1"
              >
                <span>My Account</span>
              </button>
            ) : (
              <button
                onClick={onOpenAuth}
                className="text-xs font-bold text-slate-800 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer"
              >
                Sign In / Sign Up
              </button>
            )}
          </div>

          {/* MOBILE UI ONLY: Sleek mobile explore 3-dots menu button */}
          <div className="sm:hidden relative flex flex-col items-center">
            {/* Backdrop overlay for closing menu */}
            {showMobileMenu && (
              <div
                className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150"
                onClick={() => setShowMobileMenu(false)}
              />
            )}

            <AnimatePresence>
              {showMobileMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 10 }}
                  transition={{ duration: 0.15 }}
                  className="fixed bottom-14 left-4 right-4 max-w-xs mx-auto flex flex-col gap-1 p-2.5 rounded-2xl bg-white/95 text-slate-900 backdrop-blur-2xl shadow-2xl border border-slate-200/90 z-50 text-left"
                >
                  <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 mb-1">
                    <span className="text-[11px] font-black tracking-wider text-slate-500 uppercase">
                      Quick Menu
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMobileMenu(false)}
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {currentUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDashboard?.();
                        setShowMobileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 text-sky-600" />
                      <span>My Account & Dashboard</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAuth?.();
                        setShowMobileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 text-sky-600" />
                      <span>Sign In / Sign Up</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowHowItWorks(true);
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4 text-slate-400" />
                    <span>How it Works</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowPricing(true);
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4 text-slate-400" />
                    <span>Pricing</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowAbout(true);
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <Info className="w-4 h-4 text-slate-400" />
                    <span>About</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowContact(true);
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-slate-400" />
                    <span>Contacts</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowTerms(true);
                      setShowMobileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Terms & Privacy</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              id="btn-explore-menu-mobile"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMobileMenu((prev) => !prev);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 text-slate-800 backdrop-blur-md shadow-lg border border-slate-200/80 text-xs font-bold active:scale-95 transition-all cursor-pointer z-30 touch-manipulation hover:bg-white"
            >
              <span>Explore Menu</span>
              <MoreHorizontal className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
        <div className="text-center text-[9.5px] text-slate-300 font-medium mt-1 drop-shadow">
          LAKHWINDER SINGH (Operating as ShareInAir / CloudDrive Online) &bull; Legal Business Entity
        </div>
      </footer>

      {/* Story Narrative Modal */}
      <StoryModal
        campaign={currentCampaign}
        isOpen={isStoryOpen}
        onClose={handleCloseStory}
        onSelectCampaign={handleSelectById}
        allCampaigns={campaignsList}
      />

      {/* Campaign Studio Modal (Manage & Run Ad Campaigns) */}
      <CampaignStudioModal
        isOpen={isStudioOpen}
        onClose={handleCloseStudio}
        allCampaigns={campaignsList}
        activeCampaignIndex={activeCampaignIndex}
        onSelectCampaign={(idx) => {
          setProgress(0);
          onCampaignChange(idx);
        }}
        onCampaignCreated={handleCampaignCreated}
        onShowToast={onShowToast}
      />

      {/* Wallpaper Model Explanation Modal */}
      <PromoteInfoModal
        isOpen={isPromoteInfoOpen}
        onClose={handleClosePromote}
      />
      <PricingModal 
        isOpen={showPricing} 
        onClose={() => setShowPricing(false)} 
        onSelectPlan={(tier, cycle) => {
          setShowPricing(false);
          if (onSelectPlan) {
            onSelectPlan(tier, cycle);
          } else {
            onRequestUpgrade?.();
          }
        }}
        onUpgrade={() => {
          setShowPricing(false);
          if (onSelectPlan) {
            onSelectPlan('pro', 'monthly');
          } else {
            onRequestUpgrade?.();
          }
        }}
      />
      <AboutModal isOpen={showAbout} onClose={() => setShowAbout(false)} />
      <ContactModal isOpen={showContact} onClose={() => setShowContact(false)} />
      <TermsModal isOpen={showTerms} onClose={() => setShowTerms(false)} />
      <HowItWorksModal isOpen={showHowItWorks} onClose={() => setShowHowItWorks(false)} />
    </div>
  );
};
