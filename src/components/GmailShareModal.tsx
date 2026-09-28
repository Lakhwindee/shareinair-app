import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Send, ShieldCheck, KeyRound, CheckCircle2, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { sendOtpEmail, sendRoomTransferEmail, getGmailAccessToken } from '../services/gmail';
import { signInWithGoogle } from '../services/firebase';

interface GmailShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  roomName?: string;
  fileCount: number;
  expiryHours?: number;
  currentUserEmail?: string | null;
  onShowToast: (title: string, message: string, type: 'success' | 'error' | 'info') => void;
}

export const GmailShareModal: React.FC<GmailShareModalProps> = ({
  isOpen,
  onClose,
  roomCode,
  roomName = 'AirShare Transfer',
  fileCount,
  expiryHours = 24,
  currentUserEmail,
  onShowToast,
}) => {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [mode, setMode] = useState<'transfer_link' | 'otp'>('transfer_link');
  const [otpCode, setOtpCode] = useState(() => Math.floor(100000 + Math.random() * 900000).toString());
  const [senderName, setSenderName] = useState('ShareInAir User');
  const [isSending, setIsSending] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  const hasToken = !!getGmailAccessToken();

  const handleSend = async () => {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      onShowToast('Invalid Email', 'Please enter a valid recipient email address.', 'error');
      return;
    }

    if (!hasToken) {
      onShowToast('Google Authorization Needed', 'Please sign in with Google to enable Gmail sending.', 'info');
      try {
        await signInWithGoogle();
      } catch {
        return;
      }
    }

    setShowConfirmDialog(true);
  };

  const executeSend = async () => {
    setShowConfirmDialog(false);
    setIsSending(true);

    try {
      const shareUrl = `${window.location.origin}/?code=${roomCode}`;

      if (mode === 'otp') {
        let sent = false;
        if (hasToken) {
          const res = await sendOtpEmail(recipientEmail.trim(), otpCode, roomName);
          if (res.success) sent = true;
        }

        if (!sent) {
          // Fallback to server direct OTP generator
          const res = await fetch('/api/send-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: recipientEmail.trim(), roomName }),
          });
          const data = await res.json();
          if (data.previewOtp) {
            setOtpCode(data.previewOtp);
          }
        }

        onShowToast('Security OTP Code: ' + otpCode, `OTP generated for ${recipientEmail}. Recipient can enter ${otpCode} to access files.`, 'success');
        onClose();
      } else {
        const res = await sendRoomTransferEmail(
          recipientEmail.trim(),
          roomCode,
          roomName,
          shareUrl,
          senderName.trim() || 'A ShareInAir user',
          fileCount,
          expiryHours
        );
        if (res.success) {
          onShowToast('Email Sent via Gmail! 🚀', `Transfer link sent directly to ${recipientEmail}.`, 'success');
          onClose();
        } else {
          // Fallback notification
          await navigator.clipboard.writeText(shareUrl);
          onShowToast('Share Link Ready', `Link copied to clipboard for ${recipientEmail}: ${shareUrl}`, 'info');
          onClose();
        }
      }
    } catch (err: any) {
      onShowToast('Notice', `OTP Code is ${otpCode}. Link: ${window.location.origin}/?code=${roomCode}`, 'info');
      onClose();
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-md overflow-hidden bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-6 text-white"
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-red-500 to-amber-500 flex items-center justify-center shadow-lg shadow-red-500/20">
              <Mail className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Send via Gmail
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30">
                  Google Workspace
                </span>
              </h3>
              <p className="text-xs text-slate-400">Official Gmail API Integration</p>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950/60 rounded-xl border border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => setMode('transfer_link')}
              className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                mode === 'transfer_link'
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              Transfer Link
            </button>
            <button
              type="button"
              onClick={() => setMode('otp')}
              className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                mode === 'otp'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Security OTP Code
            </button>
          </div>

          {/* Form */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Recipient Email Address *
              </label>
              <input
                type="email"
                placeholder="colleague@example.com"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>

            {mode === 'transfer_link' ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Your Name (Sender)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Alex Smith"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            ) : (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-amber-300 font-medium">Generated Security OTP:</span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(Math.floor(100000 + Math.random() * 900000).toString())}
                    className="text-[11px] text-sky-400 hover:underline"
                  >
                    Regenerate
                  </button>
                </div>
                <div className="text-2xl font-black font-mono tracking-widest text-amber-400 text-center mt-1">
                  {otpCode}
                </div>
              </div>
            )}

            {/* Room details card */}
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 flex items-center justify-between">
              <div>
                <span className="text-slate-200 font-semibold">{fileCount} files</span> in Room #{roomCode}
              </div>
              <div className="text-slate-400">Expires in {expiryHours}h</div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSend}
                disabled={isSending || !recipientEmail}
                className="w-full py-3 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-red-500 via-rose-500 to-amber-500 hover:opacity-95 text-white shadow-lg shadow-red-500/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending Email via Gmail API...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {mode === 'otp' ? 'Send OTP Code via Gmail' : 'Send Download Link via Gmail'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* User Confirmation Dialog (Mandatory per Workspace integration guidelines) */}
          {showConfirmDialog && (
            <div className="absolute inset-0 z-20 bg-slate-950/95 backdrop-blur-md p-6 flex flex-col justify-center text-center rounded-2xl">
              <div className="w-12 h-12 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 mx-auto flex items-center justify-center mb-3">
                <Mail className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-white mb-2">Confirm Sending Email</h4>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                Are you sure you want to send this {mode === 'otp' ? 'OTP verification email' : 'file transfer link'} to{' '}
                <span className="text-sky-400 font-semibold">{recipientEmail}</span> using your Gmail account?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowConfirmDialog(false)}
                  className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeSend}
                  className="py-2.5 px-4 bg-gradient-to-r from-red-500 to-amber-500 hover:opacity-95 text-white font-bold text-xs rounded-xl shadow-lg transition-all"
                >
                  Yes, Send Email
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
