import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles, Megaphone, ShieldCheck, HeartHandshake, Eye, CheckCircle2 } from 'lucide-react';

interface PromoteInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PromoteInfoModal: React.FC<PromoteInfoModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="promote-info-modal-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-xl bg-slate-900/65 sm:bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl shadow-2xl p-6 sm:p-8 text-slate-100 my-auto"
        >
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/40 rounded-2xl text-cyan-400">
                <Megaphone className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                  The WeTransfer Wallpaper Model
                </span>
                <h2 className="text-xl font-bold text-white">Full-Screen Editorial Sponsorship</h2>
              </div>
            </div>
            <button
              id="btn-close-promote-info"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Description */}
          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            Instead of cluttering the transfer experience with invasive tracking scripts, popups, or noisy banners,
            AirShare adopts the iconic <strong>WeTransfer full-bleed wallpaper model</strong>: turning every file transfer into an immersive exhibition of curated art, design, and brand storytelling.
          </p>

          {/* Value Props */}
          <div className="mt-6 space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
              <Eye className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  100% Uncluttered Viewability
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  High-resolution editorial photography or brand storytelling fills the viewport behind the floating transfer module.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
              <HeartHandshake className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Creator First &middot; 30% Giveback Fund
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  A significant portion of all campaign slots are donated for free to emerging independent artists, photographers, and climate initiatives.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  Zero Privacy Compromise
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  No tracking cookies, no cross-site surveillance, no personal data sales. Safe, clean, and respectful.
                </p>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-6 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Interested in featuring your photography or brand?
            </span>
            <button
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md shadow-cyan-950/50"
            >
              Close & Enjoy Wallpapers
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
