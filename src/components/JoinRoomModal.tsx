import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, ArrowRight, X } from 'lucide-react';
import { MEMBER_COLORS, getRandomNickname } from '../utils/memberUtils';

interface JoinRoomModalProps {
  roomCode: string;
  defaultName?: string;
  defaultColor?: string;
  onConfirmJoin: (nickname: string, colorId: string) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({
  roomCode,
  defaultName = '',
  defaultColor = 'purple',
  onConfirmJoin,
  onCancel,
  isLoading = false,
}) => {
  const [nickname, setNickname] = useState(defaultName || getRandomNickname());
  const [assignedColor] = useState(() => {
    if (defaultColor && defaultColor !== 'cream') return defaultColor;
    const nonCream = MEMBER_COLORS.filter((c) => c.id !== 'cream');
    return nonCream[Math.floor(Math.random() * nonCream.length)].id;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim() || getRandomNickname();
    onConfirmJoin(clean, assignedColor);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        className="w-full max-w-sm bg-slate-900/65 sm:bg-slate-900/70 border border-white/20 rounded-3xl p-6 shadow-2xl text-white relative backdrop-blur-3xl overflow-hidden"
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

          <h2 className="text-xl font-extrabold text-white">Enter Your Name</h2>
          <p className="text-xs text-slate-300 mt-1">
            Your name will be displayed for this room session.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              autoFocus
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || !nickname.trim()}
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
