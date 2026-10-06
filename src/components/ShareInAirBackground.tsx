import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Crown,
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
  getSavedUserCampaigns,
  saveUserCampaign,
  recordCampaignImpression,
  recordCampaignClick,
  syncCampaignsFromServer,
  FALLBACK_CAMPAIGN_WALLPAPER,
} from '../data/promotions';
import { StoryModal } from './StoryModal';
import { CampaignStudioModal } from './CampaignStudioModal';
import { PromoteInfoModal } from './PromoteInfoModal';
import { PricingModal, AboutModal, ContactModal, TermsModal, HowItWorksModal, FAQModal } from './MarketingModals';

interface ShareInAirBackgroundProps {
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
  onNavigateToContent?: (tab: 'how-it-works' | 'about' | 'privacy' | 'terms' | 'faq') => void;
  isExternalModalOpen?: boolean;
  isRoomActive?: boolean;
}

export const ShareInAirBackground: React.FC<ShareInAirBackgroundProps> = ({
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
  onNavigateToContent,
  isExternalModalOpen,
  isRoomActive,
}) => {
  const [campaignsList, setCampaignsList] = useState<PromotionCampaign[]>(() => getAllActiveCampaigns());

  useEffect(() => {
    syncCampaignsFromServer().then(() => handleUpdate()).catch(() => {});

    const handleUpdate = () => {
      const updated = getAllActiveCampaigns();
      setCampaignsList(updated);
      const userCamps = getSavedUserCampaigns();
      if (userCamps.length > 0) {
        onCampaignChange(0);
        setProgress(0);
      }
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
  const [showFaq, setShowFaq] = useState(false);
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

  const isAnyModalOpen =
    Boolean(isExternalModalOpen) ||
    showPricing ||
    showAbout ||
    showContact ||
    showTerms ||
    showHowItWorks ||
    showFaq ||
    isStoryOpen ||
    isPromoteInfoOpen ||
    isStudioOpen;

  const currentCampaign = campaignsList[activeCampaignIndex] || campaignsList[0];
  const INTERVAL_MS = 14000; // 14s per wallpaper

  // Record impression whenever active campaign changes
  useEffect(() => {
    if (currentCampaign?.id) {
      recordCampaignImpression(currentCampaign.id);
    }
  }, [currentCampaign?.id]);

  // Handle direct link redirection STRICTLY when user clicks empty wallpaper background
  // (NOT inside any buttons, folders, cards, modals, icons, or UI components)
  const handleDirectWallpaperClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // 1. NEVER trigger if clicked element is inside any app UI, cards, folders, buttons, inputs, modals, etc.
    const isInsideAppUI = target.closest(
      'button, a, input, textarea, select, [role], form, footer, nav, header, #app-root-layout, [data-interactive="true"], .interactive-card, .room-folder-card, svg, path, label, [data-google-anno-skip]'
    );
    if (isInsideAppUI) {
      return;
    }

    // 2. Only trigger if user clicked directly on the empty background container or wallpaper backdrop
    const isWallpaperTarget =
      target.id === 'shareinair-background-container' ||
      target.id === 'wallpaper-click-layer' ||
      target.getAttribute('data-wallpaper-backdrop') === 'true';

    if (!isWallpaperTarget) {
      return;
    }

    if (currentCampaign?.ctaLink) {
      recordCampaignClick(currentCampaign.id);
      window.open(currentCampaign.ctaLink, '_blank', 'noopener,noreferrer');
    }
  };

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
      id="shareinair-background-container"
      data-wallpaper-backdrop="true"
      onClick={handleDirectWallpaperClick}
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
      <div
        id="wallpaper-click-layer"
        data-wallpaper-backdrop="true"
        onClick={handleDirectWallpaperClick}
        className="fixed inset-0 z-0 cursor-default overflow-hidden"
      >
        <AnimatePresence mode="sync">
          <motion.div
            key={currentCampaign.id}
            data-wallpaper-backdrop="true"
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeInOut' }}
            className="absolute inset-0 bg-cover bg-center bg-no-repeat pointer-events-none"
            style={{
              backgroundImage: `url(${currentCampaign?.imageUrl || FALLBACK_CAMPAIGN_WALLPAPER})`,
            }}
          />
        </AnimatePresence>

        {/* Natural Wallpaper Layer - pure and vibrant without artificial dark fading */}
        <div data-wallpaper-backdrop="true" className="absolute inset-0 bg-black/5 pointer-events-none" />
        <div data-wallpaper-backdrop="true" className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/20 pointer-events-none" />
      </div>

      {/* Main Foreground Content (Header, Hero card, Room files, etc.) - completely isolated from background ad clicks */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col cursor-default">
        {children}
      </div>

      {/* ==================== CLEAN CENTERED BOTTOM NAVIGATION BAR ==================== */}
      {!isAnyModalOpen && (
        <footer
          id="shareinair-promo-bar"
          className="relative z-20 w-full px-4 sm:px-4 py-2 bg-transparent shrink-0 flex flex-col items-center justify-center pb-[max(12px,env(safe-area-inset-bottom))]"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-center">
            {/* DESKTOP UI ONLY: Clean User Actions Pill (Promote on left, Upgrade in middle, Sign In on right) */}
            <div className="hidden sm:flex items-center px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md shadow-lg border border-slate-100/50 gap-4">
              <button
                onClick={(e) => handleOpenStudio(e)}
                className="text-xs font-bold text-slate-700 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1"
              >
                <Megaphone className="w-3.5 h-3.5 text-indigo-500" />
                <span>Promote / Advertise</span>
              </button>
              <span className="text-slate-300">&bull;</span>
              <button
                onClick={() => setShowPricing(true)}
                className="text-xs font-bold text-amber-600 hover:text-amber-700 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1"
              >
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>Upgrade Plan</span>
              </button>
              <span className="text-slate-300">&bull;</span>
              {currentUser ? (
                <button
                  onClick={onOpenDashboard}
                  className="text-xs font-bold text-sky-600 hover:text-sky-700 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>My Account</span>
                </button>
              ) : (
                <button
                  onClick={onOpenAuth}
                  className="text-xs font-bold text-slate-800 hover:text-sky-600 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                >
                  <User className="w-3.5 h-3.5 text-sky-500" />
                  <span>Sign In / Sign Up</span>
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
                      onClick={(e) => {
                        setShowMobileMenu(false);
                        handleOpenStudio(e);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                    >
                      <Megaphone className="w-4 h-4 text-indigo-600" />
                      <span>Promote / Advertise</span>
                    </button>

                    <a
                      href="/how-it-works"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowMobileMenu(false);
                        if (onNavigateToContent) onNavigateToContent('how-it-works');
                        else setShowHowItWorks(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-slate-400" />
                      <span>How it Works</span>
                    </a>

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

                    <a
                      href="/faq"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowMobileMenu(false);
                        if (onNavigateToContent) onNavigateToContent('faq');
                        else setShowFaq(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-slate-400" />
                      <span>FAQ</span>
                    </a>

                    <a
                      href="/about"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowMobileMenu(false);
                        if (onNavigateToContent) onNavigateToContent('about');
                        else setShowAbout(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                    >
                      <Info className="w-4 h-4 text-slate-400" />
                      <span>About</span>
                    </a>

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

                    <a
                      href="/privacy"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowMobileMenu(false);
                        if (onNavigateToContent) onNavigateToContent('privacy');
                        else setShowTerms(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-slate-400" />
                      <span>Terms & Privacy</span>
                    </a>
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

          {/* ==================== MENU BAR (PLACED RIGHT BELOW THE WHITE MENU) ==================== */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-4 gap-y-1 mt-2 px-4 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-900/90 backdrop-blur-md border border-white/15 text-[11px] sm:text-xs text-slate-200 shadow-lg transition-all">
            <a
              href="/how-it-works"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToContent) onNavigateToContent('how-it-works');
                else setShowHowItWorks(true);
              }}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              How It Works
            </a>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToContent) onNavigateToContent('about');
                else setShowAbout(true);
              }}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              About Us
            </a>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToContent) onNavigateToContent('faq');
                else setShowFaq(true);
              }}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              FAQ
            </a>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <button
              type="button"
              onClick={() => setShowPricing(true)}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              Pricing
            </button>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToContent) onNavigateToContent('privacy');
                else setShowTerms(true);
              }}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              Privacy Policy
            </a>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToContent) onNavigateToContent('terms');
                else setShowTerms(true);
              }}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              Terms of Service
            </a>
            <span className="text-white/30 text-[10px]">&bull;</span>
            <button
              type="button"
              onClick={() => setShowContact(true)}
              className="text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </footer>
      )}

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
      <FAQModal isOpen={showFaq} onClose={() => setShowFaq(false)} />
      <ContactModal isOpen={showContact} onClose={() => setShowContact(false)} />
      <TermsModal isOpen={showTerms} onClose={() => setShowTerms(false)} />
      <HowItWorksModal isOpen={showHowItWorks} onClose={() => setShowHowItWorks(false)} />
    </div>
  );
};
