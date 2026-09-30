import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { KeyRound, ArrowLeft, Loader2, ArrowRight, AlertCircle, Tag, Cloud, ShieldCheck, HelpCircle, Lock, Sparkles } from 'lucide-react';
import { getStoredMemberProfile, getRandomNickname } from '../utils/memberUtils';

interface GenerateCodeStepProps {
  onGenerateCode: (allowUploads?: boolean, durationDays?: number, storageGb?: number, roomName?: string) => void;
  onJoinWithCode: (code: string, nickname?: string, colorId?: string, allowUploads?: boolean, roomName?: string) => void;
  onBack: () => void;
  isLoading: boolean;
  isGenerating?: boolean;
  joinError?: string | null;
  onClearError?: () => void;
  generatedCode?: string;
  isPro?: boolean;
  onOpenPricing?: () => void;
  onOpenGuide?: () => void;
}

export const GenerateCodeStep: React.FC<GenerateCodeStepProps> = ({
  onGenerateCode,
  onJoinWithCode,
  onBack,
  isLoading,
  isGenerating = false,
  joinError,
  onClearError,
  generatedCode,
  isPro = false,
  onOpenPricing,
  onOpenGuide,
}) => {
  const [existingCode, setExistingCode] = useState('');
  const [roomNameInput, setRoomNameInput] = useState('');
  const [selectedDuration, setSelectedDuration] = useState<number>(1);
  const [isCodeFocused, setIsCodeFocused] = useState<boolean>(false);
  const [userTyped, setUserTyped] = useState<boolean>(false);

  // Only fade room name & duration when user is explicitly typing or focused on joining with a code
  const isJoining = !isGenerating && !isLoading && (
    isCodeFocused ||
    (userTyped && existingCode.trim().length > 0 && (!generatedCode || existingCode.trim() !== generatedCode))
  );

  useEffect(() => {
    if (generatedCode) {
      setExistingCode(generatedCode);
      setUserTyped(false);
    }
  }, [generatedCode]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = existingCode.trim().toUpperCase();
    if (clean.length !== 6) return;

    if (onClearError) onClearError();

    const storedProfile = getStoredMemberProfile();
    const cleanRoomName = roomNameInput.trim() || undefined;

    if (generatedCode && clean === generatedCode) {
      onJoinWithCode(
        clean,
        storedProfile.name || getRandomNickname(),
        storedProfile.color || 'sky',
        false,
        cleanRoomName
      );
      return;
    }

    const fallbackName = storedProfile.name && storedProfile.name !== 'Guest' && storedProfile.name !== 'Host' ? storedProfile.name : getRandomNickname();
    const fallbackColor = storedProfile.color && storedProfile.color !== 'sky' ? storedProfile.color : 'purple';

    // Direct join without any modal or popup interruption
    onJoinWithCode(clean, fallbackName, fallbackColor, false, cleanRoomName);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (joinError && onClearError) {
      onClearError();
    }
    setUserTyped(true);
    setExistingCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
  };

  const handleTriggerGenerate = () => {
    if (!isPro && selectedDuration > 7) {
      onOpenPricing?.();
      return;
    }
    const cleanRoomName = roomNameInput.trim() || undefined;
    onGenerateCode(false, selectedDuration, 5, cleanRoomName);
  };

  return (
    <div
      id="generate-code-step-container"
      data-google-anno-skip="true"
      className="google-anno-skip w-full max-w-[360px] sm:max-w-[420px] mx-auto px-3 pt-1 sm:pt-2 pb-4 flex flex-col items-center justify-start relative max-h-[88vh] overflow-y-auto"
    >
      {/* Smooth Transparent Room Entry Transition Overlay */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="absolute inset-0 z-50 bg-black/40 backdrop-blur-xl rounded-3xl flex flex-col items-center justify-center p-6 text-center border border-white/30 shadow-2xl shadow-black/40"
          >
            <div className="relative flex items-center justify-center mb-3.5">
              {/* Pulsing ambient halo */}
              <div className="absolute w-20 h-20 rounded-full bg-sky-400/25 animate-ping" />
              <div className="w-14 h-14 rounded-2xl bg-sky-500/80 backdrop-blur-md flex items-center justify-center shadow-lg shadow-sky-500/40 text-white relative z-10 border border-sky-300/50">
                <Cloud className="w-7 h-7 text-white animate-pulse" />
              </div>
            </div>

            <h3 className="text-base sm:text-lg font-black text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              Entering Room...
            </h3>
            <p className="text-xs text-sky-200 font-medium mt-1 drop-shadow">
              Establishing secure encrypted tunnel
            </p>

            <div className="flex items-center gap-1.5 mt-3.5 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-[11px] font-semibold backdrop-blur-md shadow-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
              <span>Direct Transfer Ready</span>
            </div>

            <div className="w-28 h-1 bg-white/15 rounded-full mt-4 overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '100%' }}
                transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
                className="w-full h-full bg-gradient-to-r from-transparent via-sky-400 to-transparent"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full bg-white/[0.08] backdrop-blur-xl border border-white/25 rounded-3xl p-4 sm:p-5 shadow-2xl shadow-black/25 text-center flex flex-col items-center relative text-white overflow-y-auto">
        <button
          id="btn-back-to-folder"
          onClick={onBack}
          className="absolute top-3.5 left-3.5 p-2 rounded-xl text-white/80 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-all cursor-pointer backdrop-blur-md"
          title="Back to Sharing Room"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {onOpenGuide && (
          <button
            id="btn-open-guide-step"
            onClick={onOpenGuide}
            className="absolute top-3.5 right-3.5 p-2 rounded-xl text-white/80 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-all cursor-pointer backdrop-blur-md flex items-center gap-1 text-[11px] font-bold"
            title="How It Works Guide"
          >
            <HelpCircle className="w-4 h-4 text-sky-300" />
            <span className="hidden sm:inline">Guide</span>
          </button>
        )}

        <div className="w-10 h-10 rounded-2xl bg-white/[0.12] border border-white/25 flex items-center justify-center text-white shadow-md mb-1.5 mt-0.5 backdrop-blur-md">
          <KeyRound className="w-5 h-5 text-white drop-shadow" />
        </div>

        <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
          Create or Join Room
        </h2>
        <p className="text-[11px] sm:text-xs text-white/90 font-medium mt-1 max-w-[300px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          Enter a 6-digit key to connect, or generate a fresh room instantly.
        </p>

        <div className="w-full mt-3">
          <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2.5 w-full">
            {/* Optional Room Name Input */}
            <div className={`w-full flex flex-col items-start gap-1 transition-all duration-300 ${isJoining ? 'opacity-30 pointer-events-none blur-[0.3px]' : 'opacity-100'}`}>
              <div className="w-full flex items-center justify-between px-1">
                <label
                  htmlFor="input-custom-room-name"
                  className="text-[11px] font-bold text-white flex items-center gap-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
                >
                  <Tag className="w-3 h-3 text-white" />
                  <span className="text-white">Room Name</span>
                  <span className="text-[10px] font-normal text-white/80">(Optional)</span>
                </label>
                <span className="text-[10px] text-white/80 font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  Auto-assigned if empty
                </span>
              </div>
              <div className="relative w-full">
                <input
                  id="input-custom-room-name"
                  type="text"
                  maxLength={50}
                  placeholder="e.g. Rahul's Wedding, Office Files..."
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  className="w-full px-3 py-2 bg-black/30 backdrop-blur-md border border-white/20 focus:border-white/60 focus:bg-black/40 rounded-xl text-left text-xs text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white/20 transition-all shadow-inner font-medium"
                />
              </div>
            </div>

            {/* 6-Digit Room Code Input */}
            <div className="relative w-full">
              <input
                id="input-existing-room-code"
                type="text"
                maxLength={6}
                placeholder="E.G. 482937"
                value={existingCode}
                onChange={handleInputChange}
                onFocus={() => setIsCodeFocused(true)}
                onBlur={() => setIsCodeFocused(false)}
                className={`w-full px-4 py-2.5 bg-black/35 backdrop-blur-md border rounded-xl text-center font-mono font-black text-lg text-white placeholder-white/50 uppercase tracking-widest focus:outline-none transition-all shadow-inner ${
                  joinError
                    ? 'border-rose-400 focus:border-rose-300 bg-rose-950/40 text-white ring-2 ring-rose-500/20'
                    : 'border-white/25 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/30'
                }`}
              />
            </div>

            <button
              id="btn-submit-existing-code"
              type="submit"
              disabled={existingCode.trim().length !== 6 || isLoading}
              className={`w-full py-2.5 px-4 font-extrabold text-xs sm:text-sm rounded-xl shadow-lg transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] ${
                existingCode.trim().length === 6
                  ? 'bg-sky-400 hover:bg-sky-300 active:bg-sky-500 text-white shadow-sky-400/40 hover:shadow-sky-400/60 border border-sky-200'
                  : 'bg-white/[0.08] hover:bg-white/[0.15] active:bg-white/[0.2] border border-white/15 hover:border-white/30 text-white/50 shadow-md backdrop-blur-md'
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span className="text-white">Entering Room...</span>
                </>
              ) : (
                <>
                  <span className="text-white">Enter Room</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>

            <button
              id="btn-generate-code-alone"
              type="button"
              onClick={handleTriggerGenerate}
              disabled={isGenerating || isLoading}
              className="w-full py-2.5 px-4 bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border border-slate-600 rounded-xl font-extrabold text-xs sm:text-sm text-white flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white/80" />
                  <span className="text-white/90 font-medium">Generating Code...</span>
                </>
              ) : (
                <span className="text-white/90 font-medium">Generate Code</span>
              )}
            </button>

            {joinError && (
              <motion.div
                id="msg-code-error"
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="mt-0.5 flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-rose-950/80 border border-rose-500/50 text-white text-xs font-semibold shadow-md text-center backdrop-blur-md"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span className="text-white">{joinError}</span>
              </motion.div>
            )}
          </form>
        </div>

        <div className={`mt-3 pt-3 border-t border-white/15 w-full flex flex-col gap-2 transition-all duration-300 ${isJoining ? 'opacity-30 pointer-events-none blur-[0.3px]' : 'opacity-100'}`}>
          <div className="w-full flex flex-col items-start gap-1">
            <div className="flex items-center justify-between w-full">
              <span className="text-[11px] font-bold text-white flex items-center gap-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                Room Duration / Expiry
              </span>
              <span className="text-[10px] font-extrabold text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                Up to 90 Days (3m)
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 w-full">
              {[
                { days: 1, label: '1 Day', isFree: true },
                { days: 3, label: '3 Days', isFree: true },
                { days: 7, label: '7 Days', isFree: true },
                { days: 14, label: '14 Days', isFree: false },
                { days: 30, label: '30 Days (1m)', isFree: false },
                { days: 60, label: '60 Days (2m)', isFree: false },
                { days: 90, label: '90 Days (3m)', isFree: false, highlight: true },
              ].map((opt) => {
                const isSelected = selectedDuration === opt.days;
                const isPaid = !opt.isFree;
                const requiresUpgrade = !isPro && isPaid;

                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => {
                      if (requiresUpgrade) {
                        onOpenPricing?.();
                      } else {
                        setSelectedDuration(opt.days);
                      }
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer backdrop-blur-md flex items-center justify-center gap-1 ${
                      isSelected
                        ? opt.highlight
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-md border border-amber-300 shadow-amber-500/30'
                          : 'bg-sky-500 text-white shadow-md border border-sky-300 shadow-sky-500/30'
                        : isPaid
                        ? 'bg-amber-950/30 hover:bg-amber-900/50 text-amber-200 border border-amber-500/40 shadow-xs'
                        : 'bg-black/25 hover:bg-black/45 text-white/80 border border-white/15'
                    } ${opt.highlight ? 'col-span-3 sm:col-span-2' : ''}`}
                  >
                    <span>{opt.label}</span>
                    {isPaid && (
                      <Lock className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

