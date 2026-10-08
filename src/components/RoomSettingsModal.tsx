import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Clock, Lock, X, Check, HardDrive } from 'lucide-react';

interface RoomSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDuration: number;
  onSelectDuration: (days: number) => void;
  onOpenPricing: () => void;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({
  isOpen,
  onClose,
  currentDuration,
  onSelectDuration,
  onOpenPricing,
}) => {
  if (!isOpen) return null;

  const options = [
    { days: 1, label: '1 Day (Default)', desc: 'Standard 24-hour transfer session' },
    { days: 3, label: '3 Days', desc: 'Extended 3-day Free room retention' },
    { days: 7, label: '7 Days', desc: 'Full Week Free room retention' },
    { days: 14, label: '14 Days', desc: 'Pro Plan (14-day retention)', pro: true },
    { days: 30, label: '30 Days', desc: 'Business Plan (30-day retention)', pro: true },
    { days: 90, label: '90 Days', desc: 'Enterprise Plan (90-day retention)', pro: true },
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-md bg-slate-900/65 sm:bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl p-6 shadow-2xl text-white relative overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">Room Session Duration</h3>
                <p className="text-xs text-slate-400">Set how long this room stays active</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Info Banner */}
          <div className="mt-4 p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-3">
            <HardDrive className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="text-xs text-sky-200">
              <span className="font-bold">Free Plan Limit:</span> Rooms can be set up to 7 days with up to 10 GB free storage. For 15–30 days and larger storage, upgrade to Pro/Ultimate.
            </div>
          </div>

          {/* Options Grid */}
          <div className="mt-4 flex flex-col gap-2.5">
            {options.map((opt) => {
              const isSelected = currentDuration === opt.days;
              return (
                <button
                  key={opt.days}
                  onClick={() => {
                    if (opt.pro) {
                      onClose();
                      onOpenPricing();
                    } else {
                      onSelectDuration(opt.days);
                      onClose();
                    }
                  }}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                    opt.pro
                      ? 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20 text-amber-200'
                      : isSelected
                      ? 'bg-sky-500/20 border-sky-400 text-white shadow-md shadow-sky-500/20'
                      : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm">{opt.label}</span>
                      {opt.pro && (
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Pro Plan
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">{opt.desc}</span>
                  </div>

                  {isSelected && !opt.pro && (
                    <div className="w-6 h-6 rounded-full bg-sky-500 flex items-center justify-center text-white shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
