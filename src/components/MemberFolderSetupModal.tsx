import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, ArrowRight, User } from 'lucide-react';
import { MEMBER_COLORS, getRandomNickname } from '../utils/memberUtils';

interface MemberFolderSetupModalProps {
  roomCode: string;
  defaultName?: string;
  defaultColor?: string;
  onSaveProfile: (name: string, color: string) => void;
  onClose?: () => void;
  isMandatory?: boolean;
}

export const MemberFolderSetupModal: React.FC<MemberFolderSetupModalProps> = ({
  roomCode,
  defaultName = '',
  defaultColor = 'purple',
  onSaveProfile,
  onClose,
  isMandatory = false,
}) => {
  const [nickname, setNickname] = useState(() => {
    if (defaultName && defaultName !== 'Guest' && defaultName !== 'Anonymous') {
      return defaultName;
    }
    return getRandomNickname();
  });

  // Automatically assign a vibrant color in the background
  const [assignedColor, setAssignedColor] = useState(() => {
    if (defaultColor && defaultColor !== 'cream') {
      return defaultColor;
    }
    const nonCreamColors = MEMBER_COLORS.filter((c) => c.id !== 'cream');
    return nonCreamColors[Math.floor(Math.random() * nonCreamColors.length)].id;
  });

  useEffect(() => {
    if (defaultColor && defaultColor !== 'cream') {
      setAssignedColor(defaultColor);
    }
  }, [defaultColor]);

  useEffect(() => {
    if (defaultName && defaultName !== 'Guest' && defaultName !== 'Anonymous') {
      setNickname(defaultName);
    }
  }, [defaultName]);

  const handleSubmit = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const finalName = nickname.trim() || getRandomNickname();
    onSaveProfile(finalName, assignedColor);
    onClose?.();
  };

  const handleClose = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const finalName = nickname.trim() || getRandomNickname();
    onSaveProfile(finalName, assignedColor);
    onClose?.();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => e.stopPropagation()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-slate-900/90 sm:bg-slate-900/95 border border-white/20 rounded-3xl p-6 shadow-2xl text-white relative overflow-hidden backdrop-blur-3xl"
      >
        {!isMandatory && onClose && (
          <button
            type="button"
            onClick={handleClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white text-xs font-semibold px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        )}

        {/* Top Header Badge */}
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2.5 py-1 rounded-full">
            <User className="w-3 h-3 text-sky-400" />
            Room #{roomCode} Member
          </span>
        </div>

        <h2 className="text-xl font-extrabold text-white tracking-tight">
          Enter Your Name
        </h2>
        <p className="text-xs text-slate-300 mt-1 mb-5">
          Your personal folder and uploaded files will appear under this name.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300">
                Your Display Name
              </label>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNickname(getRandomNickname());
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Randomize</span>
              </button>
            </div>
            <input
              id="input-member-nickname"
              type="text"
              maxLength={22}
              placeholder="e.g. Alex, Rahul, Sam..."
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 bg-black/45 border border-white/25 rounded-xl text-white placeholder-slate-500 font-semibold text-sm focus:outline-none focus:border-sky-400 focus:bg-black/60 transition-all shadow-inner"
              autoFocus
            />
          </div>

          {/* Continue Button */}
          <button
            id="btn-continue-member-folder"
            type="submit"
            onClick={handleSubmit}
            disabled={!nickname.trim()}
            className="w-full py-3.5 px-5 rounded-xl font-bold text-sm text-white transition-all cursor-pointer bg-sky-500 hover:bg-sky-400 active:bg-sky-600 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-sky-500/30 flex items-center justify-center gap-2"
          >
            <span>Continue to Room</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </motion.div>
    </div>
  );
};

