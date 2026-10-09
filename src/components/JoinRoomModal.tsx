import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, ArrowRight, X, Lock, KeyRound } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        className="w-full max-w-sm bg-slate-900/85 border border-white/20 rounded-3xl p-6 shadow-2xl text-white relative backdrop-blur-3xl overflow-hidden"
      >
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          title="Cancel"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-sky-300 font-mono font-bold mb-2">
            <span>Room Code:</span>
            <span className="text-white tracking-widest">{roomCode}</span>
          </div>

          <h2 className="text-xl font-extrabold text-white">
            {isPasswordProtected ? 'Password Protected Room' : 'Enter Your Name'}
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            {isPasswordProtected
              ? 'This room requires a passcode set by the host'
              : 'Your name will be displayed for this room session.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Password Input if Room is Locked */}
          {isPasswordProtected && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <KeyRound className="w-4 h-4 shrink-0" />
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
                className="w-full px-3.5 py-2.5 bg-black/50 border border-emerald-400/40 rounded-xl text-white placeholder-slate-500 text-sm font-mono focus:outline-none focus:border-emerald-300"
                autoFocus
              />
              {(externalError || passwordError) && (
                <p className="text-[11px] text-rose-400 font-semibold mt-1">{externalError || passwordError}</p>
              )}
            </div>
          )}

          {/* Nickname Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300">Your Display Name</label>
              <button
                type="button"
                onClick={() => setNickname(getRandomNickname())}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Randomize
              </button>
            </div>
            <input
              type="text"
              maxLength={20}
              placeholder="e.g. Rahul, Alex, Sam..."
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 bg-black/35 backdrop-blur-md border border-white/20 rounded-xl text-white placeholder-slate-500 font-semibold text-sm focus:outline-none focus:border-sky-400 transition-colors shadow-inner"
              autoFocus={!isPasswordProtected}
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || !nickname.trim() || (isPasswordProtected && !enteredPassword.trim())}
            className="w-full py-3.5 px-5 rounded-xl font-extrabold text-sm text-white flex items-center justify-center gap-2 shadow-lg shadow-sky-500/30 transition-all cursor-pointer bg-sky-500 hover:bg-sky-400 active:bg-sky-600 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Enter Room</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </motion.div>
    </div>
  );
};
