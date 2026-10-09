import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, Unlock, Eye, EyeOff, ShieldCheck, X, KeyRound, FolderLock } from 'lucide-react';

interface FolderLockModalProps {
  isOpen: boolean;
  mode: 'manage' | 'unlock'; // 'manage' = folder owner setting lock; 'unlock' = guest unlocking folder
  folderName: string;
  isCurrentlyLocked?: boolean;
  onClose: () => void;
  onSaveLock?: (isLocked: boolean, password?: string) => Promise<boolean | void>;
  onVerifyPassword?: (password: string) => Promise<{ success: boolean; error?: string }>;
}

export const FolderLockModal: React.FC<FolderLockModalProps> = ({
  isOpen,
  mode,
  folderName,
  isCurrentlyLocked = false,
  onClose,
  onSaveLock,
  onVerifyPassword,
}) => {
  const [isLockedToggle, setIsLockedToggle] = useState(isCurrentlyLocked);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync state when props update
  React.useEffect(() => {
    setIsLockedToggle(isCurrentlyLocked);
    setPassword('');
    setErrorMsg(null);
  }, [isCurrentlyLocked, isOpen, mode]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'manage') {
      if (isLockedToggle && !password.trim() && !isCurrentlyLocked) {
        setErrorMsg('Please enter a password or PIN to lock your folder.');
        return;
      }

      try {
        setIsSubmitting(true);
        if (onSaveLock) {
          await onSaveLock(isLockedToggle, password.trim());
        }
        onClose();
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to update folder lock settings.');
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // mode === 'unlock'
      if (!password.trim()) {
        setErrorMsg('Please enter the folder password.');
        return;
      }

      try {
        setIsSubmitting(true);
        if (onVerifyPassword) {
          const res = await onVerifyPassword(password.trim());
          if (res.success) {
            onClose();
          } else {
            setErrorMsg(res.error || 'Incorrect password. Please try again.');
          }
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Verification failed. Please try again.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-slate-900/95 border border-white/20 rounded-3xl p-6 shadow-2xl text-white relative overflow-hidden backdrop-blur-3xl"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Header Badge */}
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">
            <FolderLock className="w-3 h-3 text-amber-400" />
            {mode === 'manage' ? 'Personal Folder Security' : 'Locked Folder'}
          </span>
        </div>

        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          {mode === 'manage' ? (
            <>
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Lock "{folderName}" Folder</span>
            </>
          ) : (
            <>
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Enter Folder Password</span>
            </>
          )}
        </h2>

        <p className="text-xs text-slate-300 mt-1 mb-5 leading-relaxed">
          {mode === 'manage'
            ? 'Set a PIN or password for your personal folder. Only people who have this password can view or download files from your folder.'
            : `Folder "${folderName}" is locked by its owner. Enter password to view & download files.`}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'manage' && (
            <div className="bg-black/40 border border-white/10 rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">Enable Folder Password</span>
                <span className="text-[11px] text-slate-400 block">Protect folder from unauthorized viewers</span>
              </div>
              <button
                type="button"
                onClick={() => setIsLockedToggle(!isLockedToggle)}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  isLockedToggle ? 'bg-amber-500' : 'bg-slate-700'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    isLockedToggle ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          {(mode === 'unlock' || isLockedToggle) && (
            <div>
              <label className="text-xs font-bold text-slate-300 mb-1.5 block">
                {mode === 'manage' ? 'Folder Lock Password / PIN' : 'Password / PIN'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter passcode..."
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  autoFocus
                  className="w-full pl-10 pr-10 py-3 bg-black/50 border border-white/20 rounded-xl text-white placeholder-slate-500 font-semibold text-sm focus:outline-none focus:border-amber-400 focus:bg-black/70 transition-all shadow-inner"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-300 text-xs font-semibold animate-in fade-in duration-150">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl font-bold text-xs text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (mode === 'manage' && isLockedToggle && !password.trim() && !isCurrentlyLocked)}
              className="flex-1 py-3 px-4 rounded-xl font-bold text-xs text-slate-900 transition-all cursor-pointer bg-amber-400 hover:bg-amber-300 active:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-amber-500/20 flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <span>Processing...</span>
              ) : mode === 'manage' ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-slate-950" />
                  <span>Save Folder Lock</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4 text-slate-950" />
                  <span>Unlock Folder</span>
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
