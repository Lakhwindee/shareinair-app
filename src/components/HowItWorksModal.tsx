import React from 'react';
import {
  X,
  KeyRound,
  UploadCloud,
  ShieldCheck,
  Smartphone,
  Laptop,
  Zap,
  Sparkles,
  ArrowRight,
  Share2,
  Lock,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface HowItWorksModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCreate?: () => void;
}

export const HowItWorksModal: React.FC<HowItWorksModalProps> = ({
  isOpen,
  onClose,
  onOpenCreate,
}) => {
  const steps = [
    {
      step: '01',
      title: 'Generate or Enter 6-Digit PIN',
      desc: 'Host clicks "Generate Code" to get a unique 6-digit room PIN (or set a custom room name). Receivers just type that 6-digit code.',
      icon: KeyRound,
      color: 'from-sky-500 to-blue-600',
      badge: 'Zero Login Needed',
    },
    {
      step: '02',
      title: 'Instant Cross-Device Connection',
      desc: 'Connect iPhones, Androids, Macs, Windows PCs, and tablets instantly in real-time over secure cloud tunnel & P2P WebRTC.',
      icon: Share2,
      color: 'from-indigo-500 to-purple-600',
      badge: 'All Platforms Supported',
    },
    {
      step: '03',
      title: 'Drag, Drop & Share Anything',
      desc: 'Transfer full-resolution 4K videos, heavy zip archives, RAW photos, audio, and documents at lightning speed without quality loss.',
      icon: UploadCloud,
      color: 'from-emerald-500 to-teal-600',
      badge: 'Zero Compression',
    },
    {
      step: '04',
      title: 'Auto-Clean & Maximum Privacy',
      desc: 'Everything is encrypted end-to-end. Rooms and files auto-expire according to your chosen duration (1 to 30 days) or as soon as you finish.',
      icon: ShieldCheck,
      color: 'from-amber-500 to-rose-600',
      badge: 'Self-Destructs Safely',
    },
  ];

  const highlights = [
    {
      icon: Zap,
      title: 'Ultra-Fast P2P Direct Tunnel',
      desc: 'Direct browser-to-browser WebRTC file streams whenever on the same Wi-Fi or network.',
    },
    {
      icon: Lock,
      title: 'End-to-End Encrypted',
      desc: 'Direct client-side transfers ensure private and secure data delivery.',
    },
    {
      icon: Clock,
      title: 'Custom Expiry Control',
      desc: 'Set temporary room lifetimes: 1 Day, 3 Days, 7 Days, or 30 Days.',
    },
    {
      icon: Smartphone,
      title: 'Universal Browser Compatibility',
      desc: 'Works seamlessly on Safari, Chrome, Edge, Firefox without installing any app.',
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/30 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="bg-black/35 backdrop-blur-2xl rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden text-white border border-white/30 flex flex-col relative my-auto max-h-[92vh] overflow-y-auto custom-scrollbar"
          >
            {/* Top Close Button */}
            <button
              id="btn-close-how-it-works"
              onClick={onClose}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white/90 hover:bg-white/25 hover:text-white border border-white/25 backdrop-blur-md transition-colors z-20 cursor-pointer shadow-lg active:scale-95"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header Section */}
            <div className="pt-7 sm:pt-8 px-6 sm:px-12 text-center pb-5 border-b border-white/15 bg-white/[0.04]">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
                How ShareInAir Works
              </h2>
            </div>

            {/* Step-by-Step Cards Grid */}
            <div className="p-6 sm:p-10 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {steps.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className="p-5 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/20 backdrop-blur-md transition-all hover:border-white/35 hover:shadow-xl flex flex-col justify-between relative group text-white"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3.5">
                          <div
                            className={`w-11 h-11 rounded-xl bg-gradient-to-tr ${item.color} text-white flex items-center justify-center shadow-lg shadow-black/40 group-hover:scale-105 transition-transform`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white shadow-xs backdrop-blur-md">
                            {item.badge}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-2 mb-1.5">
                          <span className="text-xs font-black text-sky-300 font-mono drop-shadow">
                            STEP {item.step}
                          </span>
                          <h3 className="text-base font-bold text-white tracking-tight drop-shadow-sm">
                            {item.title}
                          </h3>
                        </div>

                        <p className="text-xs sm:text-sm text-white/85 leading-relaxed font-normal">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Supported Platforms Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-500/30 via-blue-600/30 to-indigo-600/30 border border-white/25 backdrop-blur-lg text-white flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                <div className="flex items-center gap-3.5 text-center sm:text-left">
                  <div className="w-12 h-12 rounded-xl bg-white/20 border border-white/30 backdrop-blur-md flex items-center justify-center shrink-0 shadow-md">
                    <Laptop className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-white tracking-tight drop-shadow-sm">
                      Works on Every Device Seamlessly
                    </h4>
                    <p className="text-xs text-sky-100 mt-0.5 font-medium">
                      iOS iPhone &bull; Android &bull; Mac &bull; Windows &bull; Linux &bull; Chromebook
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold border border-white/25 backdrop-blur-md">
                    No App Install
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold border border-white/25 backdrop-blur-md">
                    No Sign Up
                  </span>
                </div>
              </div>

              {/* Key Features Highlights */}
              <div>
                <h4 className="text-xs font-bold text-white/80 uppercase tracking-wider mb-4 text-center sm:text-left drop-shadow-sm">
                  Key Advantages & Security
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {highlights.map((h, i) => {
                    const Icon = h.icon;
                    return (
                      <div
                        key={i}
                        className="flex items-start gap-3 p-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/20 backdrop-blur-md shadow-sm transition-colors"
                      >
                        <div className="w-8 h-8 rounded-lg bg-sky-500/25 text-sky-200 flex items-center justify-center shrink-0 mt-0.5 border border-sky-300/40">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="text-xs font-bold text-white drop-shadow-sm">
                            {h.title}
                          </h5>
                          <p className="text-[11px] text-white/80 leading-snug mt-0.5">
                            {h.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Footer Actions */}
            <div className="p-6 bg-white/[0.04] border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <div className="flex items-center gap-2 text-xs text-white/90 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>Ready to start? Generate a code and begin sharing now.</span>
              </div>
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs transition-colors cursor-pointer backdrop-blur-md shadow-md"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCreate?.();
                  }}
                  className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-sky-500/40 transition-all cursor-pointer"
                >
                  <span>Start Sharing</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
