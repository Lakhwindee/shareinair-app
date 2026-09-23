import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, Check } from 'lucide-react';

interface TermsStepProps {
  onAccept: () => void;
}

export const TermsStep: React.FC<TermsStepProps> = ({ onAccept }) => {
  const [isChecked, setIsChecked] = useState(false);

  return (
    <div
      id="terms-step-container"
      className="w-full max-w-md mx-auto px-4 py-2 flex flex-col items-center justify-center my-auto max-h-full overflow-hidden"
    >
      <div
        className="w-full bg-slate-950/70 sm:bg-slate-900/70 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl shadow-black/50 flex flex-col transition-all text-white max-h-full overflow-hidden"
      >
        {/* Header Icon */}
        <div className="flex items-center gap-3 mb-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-sky-950/70 border border-sky-400/40 flex items-center justify-center text-sky-400 shadow-lg shadow-sky-950/60 shrink-0">
            <ShieldCheck className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-sky-400">
              Welcome to AirShare
            </span>
            <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
              Terms & Conditions
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-300 mb-3 leading-relaxed shrink-0">
          Please review and accept our simple terms before transferring files.
        </p>

        {/* Terms Box (scrollable inside if screen height is constrained) */}
        <div className="space-y-2.5 bg-black/40 border border-white/10 rounded-2xl p-3 sm:p-4 mb-4 text-xs text-slate-300 max-h-36 sm:max-h-44 overflow-y-auto pr-1.5">
          <div className="flex items-start gap-2.5">
            <div className="w-4 h-4 rounded-full bg-sky-950 border border-sky-400/40 text-sky-300 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
              1
            </div>
            <div>
              <strong className="text-white">Temporary Storage:</strong> Files transferred via 6-digit codes are stored temporarily for direct device-to-device delivery and expire automatically.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-4 h-4 rounded-full bg-sky-950 border border-sky-400/40 text-sky-300 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
              2
            </div>
            <div>
              <strong className="text-white">Privacy & Security:</strong> We do not sell or track your personal information. Only people with your 6-digit code can access your files.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-4 h-4 rounded-full bg-sky-950 border border-sky-400/40 text-sky-300 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
              3
            </div>
            <div>
              <strong className="text-white">Lawful Use:</strong> You agree not to upload malicious software, copyrighted materials without authorization, or illegal content.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-4 h-4 rounded-full bg-sky-950 border border-sky-400/40 text-sky-300 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
              4
            </div>
            <div>
              <strong className="text-white">User Responsibility:</strong> You retain ownership and full responsibility for all content you upload and share.
            </div>
          </div>
        </div>

        {/* Agreement Checkbox */}
        <label
          htmlFor="terms-agree-checkbox"
          className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition-colors mb-4 select-none shrink-0"
        >
          <input
            id="terms-agree-checkbox"
            type="checkbox"
            checked={isChecked}
            onChange={(e) => setIsChecked(e.target.checked)}
            className="w-4 h-4 rounded text-sky-500 accent-sky-500 focus:ring-sky-500 cursor-pointer"
          />
          <span className="text-xs font-medium text-slate-200">
            I have read and agree to the Terms & Conditions
          </span>
        </label>

        {/* Accept Button */}
        <button
          id="btn-accept-terms"
          onClick={onAccept}
          disabled={!isChecked}
          className={`w-full py-3 px-5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${
            isChecked
              ? 'bg-sky-500 hover:bg-sky-400 text-white shadow-lg shadow-sky-500/30 active:scale-[0.99]'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
          }`}
        >
          <Check className="w-4 h-4" />
          <span>Accept & Continue</span>
        </button>
      </div>
    </div>
  );
};
