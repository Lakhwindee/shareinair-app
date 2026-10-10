import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, X, ShieldCheck, Eye, EyeOff, KeyRound } from 'lucide-react';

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
      setErrorMsg('Please enter a room password/PIN before saving.');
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-md bg-slate-900 border border-white/20 rounded-2xl p-5 shadow-2xl text-white relative overflow-hidden my-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Room Password Protection</h3>
                <p className="text-xs text-slate-400">Set or manage passcode for this room</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status Indicator */}
          <div className="mt-4 space-y-3">
            <div className={`p-3 rounded-xl border flex items-center justify-between ${
              isPasswordProtected
                ? 'bg-amber-500/10 border-amber-400/40 text-amber-200'
                : 'bg-slate-800/80 border-white/10 text-slate-300'
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className={`w-4 h-4 ${isPasswordProtected ? 'text-amber-400' : 'text-slate-400'}`} />
                <span className="text-xs font-bold">
                  {isPasswordProtected ? '🔒 Password Active' : '🔓 Password Protection Disabled'}
                </span>
              </div>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                isPasswordProtected ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-400'
              }`}>
                {isPasswordProtected ? 'Active' : 'Off'}
              </span>
            </div>

            {/* Input Field */}
            <div className="p-4 rounded-xl bg-slate-800/80 border border-white/10 space-y-2">
              <label className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                Room Passcode / PIN
              </label>
              <div className="relative">
                <input
                  type={showPasswordText ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter Passcode (e.g. 1234)"
                  className="w-full px-3.5 py-2.5 pr-10 bg-black/50 border border-amber-500/40 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-amber-400 transition-colors"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordText(!showPasswordText)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  title={showPasswordText ? 'Hide password' : 'Show password'}
                >
                  {showPasswordText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight pt-1">
                🔒 Receivers joining this room code will be required to type this password before entering.
              </p>

              {errorMsg && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs font-semibold mt-2">
                  {errorMsg}
                </div>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            {isPasswordProtected ? (
              <button
                type="button"
                onClick={handleRemovePassword}
                className="px-3 py-2 rounded-xl text-xs font-bold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-all cursor-pointer"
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
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-all shadow-lg shadow-amber-400/20 cursor-pointer"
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
