import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, ArrowRight, X } from 'lucide-react';
import { MEMBER_COLORS, getRandomNickname } from '../utils/memberUtils';

interface JoinRoomModalProps {
  roomCode: string;
  defaultName?: string;
  defaultColor?: string;
  isPasswordProtected?: boolean;
  expectedPassword?: string;
  externalError?: string | null;
  onConfirmJoin: (nickname: string, colorId: string, enteredPassword?: string) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({
  roomCode,
  defaultName = '',
  defaultColor = 'purple',
  isPasswordProtected = false,
  expectedPassword = '',
  externalError = null,
  onConfirmJoin,
  onCancel,
  isLoading = false,
}) => {
  const [nickname, setNickname] = useState(defaultName || getRandomNickname());
  const [enteredPassword, setEnteredPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [assignedColor] = useState(() => {
    if (defaultColor && defaultColor !== 'cream') return defaultColor;
    const nonCream = MEMBER_COLORS.filter((c) => c.id !== 'cream');
    return nonCream[Math.floor(Math.random() * nonCream.length)].id;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    
    if (isPasswordProtected) {
      if (!enteredPassword.trim()) {
        setPasswordError('Please enter the room passcode.');
        return;
      }
      if (expectedPassword && enteredPassword.trim() !== expectedPassword.trim()) {
        setPasswordError('Incorrect room password. Please try again.');
        return;
      }
    }

    const clean = nickname.trim() || getRandomNickname();
    onConfirmJoin(clean, assignedColor, enteredPassword.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/30 backdrop-blur-xl transition-all">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: -10 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="relative w-full max-w-sm bg-white/10 backdrop-blur-2xl backdrop-saturate-200 border border-white/30 rounded-3xl p-6 sm:p-7 shadow-[0_30px_70px_-15px_rgba(0,0,0,0.5),0_0_40px_rgba(56,189,248,0.2)] text-white overflow-hidden my-auto"
      >
        {/* Ambient Glows */}
        <div className="absolute -top-16 -left-16 w-40 h-40 bg-sky-400/30 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -right-16 w-40 h-40 bg-amber-400/30 rounded-full blur-3xl pointer-events-none" />

        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-2 text-slate-200 hover:text-white rounded-2xl bg-white/10 hover:bg-white/25 border border-white/20 transition-all cursor-pointer backdrop-blur-xl shadow-sm z-20"
          title="Cancel"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center mb-6 relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-xl border border-white/25 text-xs text-sky-200 font-mono font-extrabold mb-3 shadow-md">
            <span>Room Code:</span>
            <span className="text-white tracking-widest font-black">{roomCode}</span>
          </div>

          <h2 className="text-xl font-black text-white tracking-tight drop-shadow-md">
            {isPasswordProtected ? 'Password Protected Room' : 'Enter Your Name'}
          </h2>
          <p className="text-xs text-slate-200 mt-1 font-medium drop-shadow-xs">
            {isPasswordProtected
              ? 'This room requires a passcode set by the host'
              : 'Your name will be displayed for this room session.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
          {/* Password Input if Room is Locked */}
          {isPasswordProtected && (
            <div className="p-4 rounded-2xl bg-amber-400/20 backdrop-blur-2xl border border-amber-300/45 space-y-2.5 shadow-xl">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                <span>Enter Room Passcode</span>
              </div>
              <input
                type="password"
                placeholder="Passcode / PIN"
                value={enteredPassword}
                onChange={(e) => {
                  setEnteredPassword(e.target.value);
                  setPasswordError('');
                }}
                className="w-full px-4 py-3 bg-white/15 backdrop-blur-xl border border-white/30 focus:border-amber-300 focus:bg-white/25 rounded-xl text-white placeholder-slate-300 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-300/50 transition-all shadow-inner"
                autoFocus
              />
              {(externalError || passwordError) && (
                <p className="text-[11px] text-rose-100 font-bold mt-1 bg-rose-500/30 px-2.5 py-1 rounded-lg border border-rose-400/40 backdrop-blur-md shadow-sm">
                  {externalError || passwordError}
                </p>
              )}
            </div>
          )}

          {/* Nickname Input */}
          <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/25 space-y-2 shadow-xl">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-white">Your Display Name</label>
              <button
                type="button"
                onClick={() => setNickname(getRandomNickname())}
                className="text-[11px] font-bold text-sky-200 hover:text-white transition-colors flex items-center gap-1 cursor-pointer bg-sky-500/25 hover:bg-sky-500/40 px-2.5 py-0.5 rounded-lg border border-sky-300/40 shadow-xs"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Randomize</span>
              </button>
            </div>
            <input
              type="text"
              maxLength={20}
              placeholder="e.g. Rahul, Alex, Sam..."
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-2.5 bg-white/15 backdrop-blur-xl border border-white/30 rounded-xl text-white placeholder-slate-300 font-semibold text-sm focus:outline-none focus:border-sky-300 focus:bg-white/25 focus:ring-2 focus:ring-sky-300/50 transition-all shadow-inner"
              autoFocus={!isPasswordProtected}
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || !nickname.trim() || (isPasswordProtected && !enteredPassword.trim())}
            className="w-full py-3.5 px-5 rounded-2xl font-black text-sm text-slate-950 flex items-center justify-center gap-2 shadow-[0_4px_25px_rgba(56,189,248,0.5)] transition-all cursor-pointer bg-gradient-to-r from-sky-300 via-sky-200 to-sky-400 hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Enter Room</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </form>
      </motion.div>
    </div>
  );
};
