import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { KeyRound, ArrowLeft, Loader2, ArrowRight, AlertCircle, Tag, Cloud, ShieldCheck, HelpCircle, Crown } from 'lucide-react';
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

  const handleHostTypedCode = () => {
    const clean = existingCode.trim().toUpperCase();
    if (clean.length !== 6) return;

    if (onClearError) onClearError();

    const storedProfile = getStoredMemberProfile();
    const cleanRoomName = roomNameInput.trim() || undefined;
    const fallbackName = storedProfile.name && storedProfile.name !== 'Guest' ? storedProfile.name : 'Host';
    const fallbackColor = storedProfile.color || 'cream';

    onJoinWithCode(clean, fallbackName, fallbackColor, true, cleanRoomName);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (joinError && onClearError) {
      onClearError();
    }
    setUserTyped(true);
    setExistingCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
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
      className="google-anno-skip w-full max-w-[310px] sm:max-w-[335px] mx-auto px-1 pt-1 pb-2 flex flex-col items-center justify-start relative max-h-[85vh] overflow-y-auto"
    >
      {/* Smooth Transparent Room Entry Transition Overlay */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="absolute inset-0 z-50 bg-black/50 backdrop-blur-xl rounded-2xl flex flex-col items-center justify-center p-4 text-center border border-white/30 shadow-2xl shadow-black/50"
          >
            <div className="relative flex items-center justify-center mb-2.5">
              <div className="absolute w-14 h-14 rounded-full bg-sky-400/25 animate-ping" />
              <div className="w-11 h-11 rounded-xl bg-sky-500/90 backdrop-blur-md flex items-center justify-center shadow-lg shadow-sky-500/40 text-white relative z-10 border border-sky-300/50">
                <Cloud className="w-5 h-5 text-white animate-pulse" />
              </div>
            </div>

            <h3 className="text-sm font-black text-white tracking-tight drop-shadow">
              Entering Room...
            </h3>
            <p className="text-[11px] text-sky-200 font-medium mt-0.5 drop-shadow">
              Securing transfer tunnel
            </p>

            <div className="w-20 h-1 bg-white/15 rounded-full mt-3 overflow-hidden">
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

      <div className="w-full bg-white/[0.08] backdrop-blur-xl border border-white/25 rounded-2xl p-3.5 sm:p-4 shadow-xl shadow-black/25 text-center flex flex-col items-center relative text-white overflow-y-auto">
        <button
          id="btn-back-to-folder"
          onClick={onBack}
          className="absolute top-2.5 left-2.5 p-1.5 rounded-lg text-white/80 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-all cursor-pointer backdrop-blur-md"
          title="Back to Sharing Room"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>

        {onOpenGuide && (
          <button
            id="btn-open-guide-step"
            onClick={onOpenGuide}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg text-white/80 hover:text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-all cursor-pointer backdrop-blur-md flex items-center gap-1 text-[10px] font-bold"
            title="How It Works Guide"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-300" />
            <span className="hidden sm:inline">Guide</span>
          </button>
        )}

        <div className="w-8 h-8 rounded-xl bg-white/[0.12] border border-white/25 flex items-center justify-center text-white shadow-sm mb-1 mt-0.5 backdrop-blur-md">
          <KeyRound className="w-4 h-4 text-white drop-shadow" />
        </div>

        <h2 className="text-sm sm:text-base font-bold text-white tracking-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          Create or Join Room
        </h2>
        <p className="text-[10px] sm:text-[11px] text-white/85 font-medium mt-0.5 max-w-[260px] drop-shadow">
          Enter 6-digit PIN or generate fresh room.
        </p>

        <div className="w-full mt-2.5">
          <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2 w-full">
            {/* Optional Room Name Input */}
            <div className={`w-full flex flex-col items-start gap-0.5 transition-all duration-300 ${isJoining ? 'opacity-30 pointer-events-none blur-[0.3px]' : 'opacity-100'}`}>
              <div className="w-full flex items-center justify-between px-0.5">
                <label
                  htmlFor="input-custom-room-name"
                  className="text-[10px] font-bold text-white flex items-center gap-1"
                >
                  <Tag className="w-2.5 h-2.5 text-white" />
                  <span>Room Name</span>
                  <span className="text-[9px] font-normal text-white/70">(Optional)</span>
                </label>
              </div>
              <div className="relative w-full">
                <input
                  id="input-custom-room-name"
                  type="text"
                  maxLength={50}
                  placeholder="e.g. Vacation Photos, Project..."
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-black/30 backdrop-blur-md border border-white/20 focus:border-white/60 focus:bg-black/40 rounded-lg text-left text-xs text-white placeholder-white/50 focus:outline-none transition-all shadow-inner font-medium"
                />
              </div>
            </div>

            {/* Room Code Input */}
            <div className="relative w-full">
              <input
                id="input-existing-room-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="CODE: E.G. 981935"
                value={existingCode}
                onChange={handleInputChange}
                onFocus={() => setIsCodeFocused(true)}
                onBlur={() => setIsCodeFocused(false)}
                className={`w-full px-3 py-2 bg-black/35 backdrop-blur-md border rounded-xl text-center font-mono font-black text-base sm:text-lg text-white placeholder-white/40 uppercase tracking-[0.2em] focus:outline-none transition-all shadow-inner ${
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
              className={`w-full py-2 px-3 font-bold text-xs rounded-xl shadow-md transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] ${
                existingCode.trim().length === 6
                  ? 'bg-sky-400 hover:bg-sky-300 active:bg-sky-500 text-white shadow-sky-400/40 border border-sky-200'
                  : 'bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white/50 backdrop-blur-md'
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  <span>Entering...</span>
                </>
              ) : (
                <>
                  <span>Enter Room</span>
                  <ArrowRight className="w-3.5 h-3.5 text-white" />
                </>
              )}
            </button>

            {existingCode.trim().length === 6 ? (
              <button
                id="btn-host-typed-code"
                type="button"
                onClick={handleHostTypedCode}
                disabled={isLoading}
                className="w-full py-2 px-3 bg-emerald-600/90 hover:bg-emerald-500 active:bg-emerald-700 border border-emerald-400/50 rounded-xl font-bold text-xs text-white flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer active:scale-[0.98] backdrop-blur-md"
              >
                <span>Host Room #{existingCode.trim().toUpperCase()}</span>
                <Crown className="w-3.5 h-3.5 text-amber-300" />
              </button>
            ) : (
              <button
                id="btn-generate-code-alone"
                type="button"
                onClick={handleTriggerGenerate}
                disabled={isGenerating || isLoading}
                className="w-full py-2 px-3 bg-slate-700/90 hover:bg-slate-600 active:bg-slate-800 border border-slate-600 rounded-xl font-bold text-xs text-white flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white/80" />
                    <span className="text-white/90">Generating...</span>
                  </>
                ) : (
                  <span className="text-white/90">Generate Code</span>
                )}
              </button>
            )}

            {joinError && (
              <motion.div
                id="msg-code-error"
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="mt-0.5 flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/50 text-white text-[11px] font-semibold shadow-sm text-center backdrop-blur-md w-full"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                  <span>{joinError}</span>
                </div>
                {existingCode.trim().length === 6 && (
                  <button
                    type="button"
                    onClick={handleHostTypedCode}
                    className="mt-1 px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shadow-sm transition-all cursor-pointer flex items-center gap-1"
                  >
                    <span>Host Room #{existingCode.trim().toUpperCase()} Instead</span>
                    <Crown className="w-3 h-3 text-amber-300" />
                  </button>
                )}
              </motion.div>
            )}
          </form>
        </div>

        <div className={`mt-2.5 pt-2.5 border-t border-white/15 w-full flex flex-col gap-1.5 transition-all duration-300 ${isJoining ? 'opacity-30 pointer-events-none blur-[0.3px]' : 'opacity-100'}`}>
          <div className="w-full flex flex-col items-start gap-1">
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[10px] font-bold text-white flex items-center gap-1">
                Room Expiry
              </span>
              <span className="text-[9px] font-bold text-amber-300">
                Up to 90 Days
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 w-full">
              {[
                { days: 1, label: '1 Day', isFree: true },
                { days: 3, label: '3 Days', isFree: true },
                { days: 7, label: '7 Days', isFree: true },
                { days: 14, label: '14 Days', isFree: false },
                { days: 30, label: '30d (1m)', isFree: false },
                { days: 60, label: '60d (2m)', isFree: false },
                { days: 90, label: '90d (3m)', isFree: false, highlight: true },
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
                    className={`py-1 px-1 rounded-md text-[9px] font-bold transition-all cursor-pointer backdrop-blur-md flex items-center justify-center gap-0.5 ${
                      isSelected
                        ? opt.highlight
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-xs border border-amber-300'
                          : 'bg-sky-500 text-white shadow-xs border border-sky-300'
                        : isPaid
                        ? 'bg-amber-950/30 hover:bg-amber-900/50 text-amber-200 border border-amber-500/40'
                        : 'bg-black/25 hover:bg-black/45 text-white/80 border border-white/15'
                    } ${opt.highlight ? 'col-span-3 sm:col-span-2' : ''}`}
                  >
                    <span>{opt.label}</span>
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

