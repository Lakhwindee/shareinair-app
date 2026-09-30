import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { QrCode, Copy, Check, X, Smartphone, Globe, ExternalLink, Mail } from 'lucide-react';

interface QrCodeModalProps {
  isOpen: boolean;
  roomCode: string;
  onClose: () => void;
  onCopySuccess?: () => void;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onOpenGmailShare?: () => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  isOpen,
  roomCode,
  onClose,
  onCopySuccess,
  onShowToast,
  onOpenGmailShare,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = `${origin}?code=${roomCode}`;
  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
    shareUrl
  )}&bgcolor=0f172a&color=38bdf8&margin=10`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {}
    setCopiedLink(true);
    onCopySuccess?.();
    onShowToast?.('Link Copied', 'Room invite link copied to clipboard', 'success');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
    } catch {}
    setCopiedCode(true);
    onCopySuccess?.();
    onShowToast?.('Code Copied', `Room code ${roomCode} copied to clipboard`, 'success');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <AnimatePresence>
      <div
        id="qr-modal-backdrop"
        data-google-anno-skip="true"
        className="google-anno-skip fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          id="qr-modal-card"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-sm p-6 bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl shadow-2xl overflow-hidden text-center text-white"
        >
          <button
            id="btn-close-qr-modal"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="inline-flex items-center justify-center p-3 bg-sky-500/20 border border-sky-400/40 rounded-2xl mb-3 text-sky-400">
            <QrCode className="w-7 h-7" />
          </div>

          <h3 className="text-xl font-extrabold text-white tracking-tight">Scan or Share Room</h3>
          <p className="mt-1 text-xs text-slate-300">
            Scan with your phone's camera to instantly drop and receive files.
          </p>

          <div className="mt-5 p-3.5 bg-slate-950/40 backdrop-blur-md border border-white/10 rounded-2xl flex flex-col items-center justify-center shadow-inner relative group">
            <img
              src={qrApiUrl}
              alt={`QR Code for Room ${roomCode}`}
              className="w-48 h-48 rounded-xl object-contain bg-white p-2"
              loading="lazy"
            />
            <div className="mt-2 text-[11px] font-mono text-sky-400 flex items-center gap-1 font-semibold">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Scan to drop files on mobile</span>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {/* 6 Digit code badge */}
            <div className="flex items-center justify-between p-2.5 bg-slate-950/40 backdrop-blur-md border border-white/10 rounded-xl">
              <div className="text-left pl-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Room Code</span>
                <span className="font-mono text-lg font-black tracking-widest text-sky-300">{roomCode}</span>
              </div>
              <button
                id="btn-qr-copy-code"
                onClick={handleCopyCode}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Direct Link button */}
            <button
              id="btn-qr-copy-link"
              onClick={handleCopyLink}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-white/10 hover:bg-white/15 text-sky-300 hover:text-white border border-white/15 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Share Link Copied to Clipboard</span>
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4 text-sky-400" />
                  <span>Copy Direct Room Link</span>
                </>
              )}
            </button>

            {/* Send via Gmail Button */}
            {onOpenGmailShare && (
              <button
                id="btn-qr-send-gmail"
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGmailShare();
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-red-500/20 via-rose-500/20 to-amber-500/20 hover:from-red-500/30 hover:to-amber-500/30 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <Mail className="w-4 h-4 text-rose-400" />
                <span>Send via Gmail (Email / OTP)</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
