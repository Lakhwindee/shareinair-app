import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Send, ArrowRight, Download, FileUp } from 'lucide-react';

interface SendFilesStepProps {
  onSendClick: () => void;
  onReceiveClick: (code: string) => void;
}

export const SendFilesStep: React.FC<SendFilesStepProps> = ({
  onSendClick,
  onReceiveClick,
}) => {
  const [receiveCode, setReceiveCode] = useState('');
  const [showReceiveBox, setShowReceiveBox] = useState(false);

  const handleReceiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = receiveCode.trim().toUpperCase();
    if (clean.length === 6) {
      onReceiveClick(clean);
    }
  };

  return (
    <div
      id="send-files-step-container"
      className="w-full max-w-md mx-auto px-4 py-12 flex flex-col items-center justify-center min-h-[75vh]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full bg-white border border-pink-200/90 rounded-3xl p-8 sm:p-10 shadow-xl shadow-pink-100/70 text-center flex flex-col items-center"
      >
        {/* Soft Baby Pink Logo/Icon */}
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-pink-200 to-pink-100 border border-pink-300/60 flex items-center justify-center text-pink-500 shadow-inner mb-5">
          <FileUp className="w-8 h-8 text-pink-500" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">
          AirShare
        </h1>
        <p className="text-xs uppercase font-bold tracking-widest text-pink-400 mt-1 mb-8">
          Simple File Transfer
        </p>

        {/* The requested standalone "Send Files" button */}
        <button
          id="btn-send-files-alone"
          onClick={onSendClick}
          className="w-full py-4 px-8 bg-pink-400 hover:bg-pink-500 active:bg-pink-600 text-white font-extrabold text-base sm:text-lg rounded-2xl shadow-lg shadow-pink-200 hover:shadow-xl hover:shadow-pink-300 transition-all duration-200 flex items-center justify-center gap-3 cursor-pointer active:scale-[0.98]"
        >
          <Send className="w-5 h-5" />
          <span>Send Files</span>
        </button>

        {/* Subtle Receive Files Link */}
        <div className="mt-8 pt-6 border-t border-pink-100 w-full">
          {!showReceiveBox ? (
            <button
              id="btn-toggle-receive"
              onClick={() => setShowReceiveBox(true)}
              className="text-xs font-semibold text-pink-400 hover:text-pink-600 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Or receive files with a 6-digit code</span>
            </button>
          ) : (
            <form onSubmit={handleReceiveSubmit} className="flex flex-col gap-2 w-full">
              <span className="text-xs font-semibold text-slate-500">Enter 6-digit room code:</span>
              <div className="flex gap-2">
                <input
                  id="input-receive-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="e.g. 981935"
                  value={receiveCode}
                  onChange={(e) =>
                    setReceiveCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                  }
                  className="flex-1 px-4 py-2.5 bg-pink-50/50 border border-pink-200 rounded-xl text-center font-mono font-bold text-slate-800 uppercase tracking-widest text-sm focus:outline-none focus:border-pink-400 focus:bg-white"
                  autoFocus
                />
                <button
                  id="btn-submit-receive-code"
                  type="submit"
                  disabled={receiveCode.trim().length !== 6}
                  className="px-4 py-2.5 bg-pink-400 hover:bg-pink-500 disabled:bg-pink-100 disabled:text-pink-300 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};
