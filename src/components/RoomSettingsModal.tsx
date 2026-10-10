import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, Eye, EyeOff } from 'lucide-react';

interface RoomSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPasswordProtected?: boolean;
  roomPassword?: string;
  onSaveSecurityAndBranding?: (isPassword: boolean, password: string, branding?: any) => void;
  onSavePassword?: (isPassword: boolean, password: string) => void;
  // Optional legacy props to maintain component signature compatibility
  currentDuration?: number;
  onSelectDuration?: (days: number) => void;
  onOpenPricing?: () => void;
  customBranding?: any;
  isPro?: boolean;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({
  isOpen,
  onClose,
  isPasswordProtected = false,
  roomPassword = '',
  onSaveSecurityAndBranding,
  onSavePassword,
  customBranding = {},
}) => {
  const [passwordInput, setPasswordInput] = useState<string>(roomPassword);
  const [showPasswordText, setShowPasswordText] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPasswordInput(roomPassword || '');
    setErrorMsg(null);
  }, [isOpen, isPasswordProtected, roomPassword]);

  if (!isOpen) return null;

  const handleSave = () => {
    setErrorMsg(null);
    const trimmed = passwordInput.trim();

    if (!trimmed) {
      setErrorMsg('Please enter a room passcode before saving.');
      return;
    }

    if (onSavePassword) {
      onSavePassword(true, trimmed);
    } else if (onSaveSecurityAndBranding) {
      onSaveSecurityAndBranding(true, trimmed, customBranding);
    }

    onClose();
  };

  const handleRemovePassword = () => {
    if (onSavePassword) {
      onSavePassword(false, '');
    } else if (onSaveSecurityAndBranding) {
      onSaveSecurityAndBranding(false, '', customBranding);
    }

    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/30 backdrop-blur-xl transition-all">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: -10 }}
          transition={{ type: 'spring', damping: 25, stiffness: 350 }}
          className="relative w-full max-w-md bg-white/10 backdrop-blur-2xl backdrop-saturate-200 border border-white/30 rounded-3xl p-6 sm:p-7 shadow-[0_30px_70px_-15px_rgba(0,0,0,0.5),0_0_40px_rgba(251,191,36,0.2)] text-white overflow-hidden my-auto"
        >
          {/* Ambient Glass Glows */}
          <div className="absolute -top-20 -left-20 w-48 h-48 bg-amber-400/30 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -right-20 w-48 h-48 bg-sky-400/30 rounded-full blur-3xl pointer-events-none" />

          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-white/20 relative z-10">
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white drop-shadow-md">Room Password Protection</h3>
              <p className="text-xs text-slate-200 font-medium drop-shadow-xs">Set or manage passcode for this room</p>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-200 hover:text-white rounded-2xl bg-white/10 hover:bg-white/25 border border-white/20 transition-all cursor-pointer backdrop-blur-xl shadow-sm"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Status Indicator & Controls */}
          <div className="mt-5 space-y-4 relative z-10">
            {/* Status Pill Card */}
            <div className={`p-3.5 rounded-2xl backdrop-blur-xl border flex items-center justify-between shadow-lg transition-all ${
              isPasswordProtected
                ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                : 'bg-white/15 border-white/25 text-slate-100'
            }`}>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className={`w-4.5 h-4.5 ${isPasswordProtected ? 'text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]' : 'text-slate-300'}`} />
                <span className="text-xs font-bold tracking-wide drop-shadow-xs">
                  {isPasswordProtected ? 'Room Password Active' : 'Protection Disabled'}
                </span>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-md ${
                isPasswordProtected ? 'bg-amber-300 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.6)]' : 'bg-white/20 text-slate-200 border border-white/20'
              }`}>
                {isPasswordProtected ? 'Active' : 'Off'}
              </span>
            </div>

            {/* Passcode Input Field */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/25 space-y-2.5 shadow-xl">
              <label className="text-xs text-white font-extrabold flex items-center gap-2 drop-shadow-xs">
                <span>Set Room Passcode / PIN</span>
              </label>
              <div className="relative">
                <input
                  type={showPasswordText ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter passcode (e.g. 1234)"
                  className="w-full px-4 py-3 pr-11 bg-white/15 backdrop-blur-xl border border-white/30 focus:border-amber-300 focus:bg-white/25 rounded-xl text-white text-sm font-mono tracking-widest placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-300/50 transition-all shadow-inner"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordText(!showPasswordText)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-200 hover:text-white transition-colors cursor-pointer"
                  title={showPasswordText ? 'Hide passcode' : 'Show passcode'}
                >
                  {showPasswordText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-200 leading-relaxed pt-0.5 font-medium drop-shadow-xs">
                Anyone joining this room code will be required to enter this passcode before accessing files.
              </p>

              {errorMsg && (
                <div className="p-2.5 bg-rose-500/25 border border-rose-400/50 backdrop-blur-xl rounded-xl text-white text-xs font-bold mt-2 shadow-md">
                  {errorMsg}
                </div>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-6 pt-4 border-t border-white/20 flex items-center justify-between gap-2 relative z-10">
            {isPasswordProtected ? (
              <button
                type="button"
                onClick={handleRemovePassword}
                className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-200 bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 transition-all cursor-pointer backdrop-blur-xl active:scale-95 shadow-sm"
              >
                Turn Off Password
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-white/15 hover:bg-white/25 border border-white/20 transition-all cursor-pointer backdrop-blur-xl active:scale-95 shadow-sm"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                className="px-6 py-2.5 rounded-xl text-xs font-black text-slate-950 bg-gradient-to-r from-amber-300 via-amber-200 to-amber-400 hover:brightness-110 transition-all shadow-[0_4px_25px_rgba(245,158,11,0.5)] cursor-pointer active:scale-95"
              >
                {isPasswordProtected ? 'Update Password' : 'Save Password'}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
