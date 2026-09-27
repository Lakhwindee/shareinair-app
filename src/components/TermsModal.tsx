import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, X, FileText, Lock, Clock, CheckCircle2 } from 'lucide-react';

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TermsModal: React.FC<TermsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/55 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-slate-950/80 sm:bg-slate-900/80 backdrop-blur-2xl rounded-3xl w-full max-w-2xl shadow-2xl shadow-black/80 overflow-hidden text-white border border-white/25 flex flex-col relative my-auto max-h-[90vh]"
        >
          {/* Top Bar with Close Button */}
          <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-white/10 bg-white/[0.03]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shadow-md backdrop-blur-md">
                <ShieldCheck className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <span className="text-[11px] uppercase font-bold tracking-wider text-sky-300 block">
                  Legal & Trust
                </span>
                <h2 className="text-xl font-extrabold text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                  Terms of Service & Privacy
                </h2>
              </div>
            </div>

            <button
              id="btn-close-terms-modal"
              onClick={onClose}
              className="p-2.5 rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Terms Content */}
          <div className="p-6 sm:p-8 space-y-6 overflow-y-auto text-sm text-white/80 leading-relaxed max-h-[65vh] pr-4 custom-scrollbar">
            {/* Section 1 */}
            <div className="space-y-2 p-4 rounded-2xl bg-white/[0.05] border border-white/10">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <FileText className="w-4 h-4 text-sky-400" />
                <h3>1. Service Overview & File Transfers</h3>
              </div>
              <p className="text-xs sm:text-sm text-white/75 pl-6">
                ShareInAir provides fast, secure, direct digital file delivery and sharing rooms using 6-digit access PINs and QR codes. By accessing or using our services, you agree to comply with these terms.
              </p>
            </div>

            {/* Section 2 */}
            <div className="space-y-2 p-4 rounded-2xl bg-white/[0.05] border border-white/10">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <Clock className="w-4 h-4 text-amber-400" />
                <h3>2. Temporary Storage & Auto-Expiration</h3>
              </div>
              <p className="text-xs sm:text-sm text-white/75 pl-6">
                Files transferred via rooms are held temporarily in secure, optimized cloud storage to enable rapid multi-device downloading. Rooms automatically expire and are purged after their retention period (1 to 30 days depending on your selected plan).
              </p>
            </div>

            {/* Section 3 */}
            <div className="space-y-2 p-4 rounded-2xl bg-white/[0.05] border border-white/10">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <Lock className="w-4 h-4 text-emerald-400" />
                <h3>3. Privacy, Encryption & Data Security</h3>
              </div>
              <p className="text-xs sm:text-sm text-white/75 pl-6">
                We respect your confidentiality. All file transfers are secured with TLS encryption in transit and AES encryption at rest. We never sell, rent, or index your personal information or shared files. Only individuals holding your 6-digit room PIN or direct link can access shared files.
              </p>
            </div>

            {/* Section 4 */}
            <div className="space-y-2 p-4 rounded-2xl bg-white/[0.05] border border-white/10">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                <h3>4. Acceptable Use Policy & Content Ownership</h3>
              </div>
              <p className="text-xs sm:text-sm text-white/75 pl-6">
                You retain complete ownership and intellectual property rights over all files you upload. You agree not to upload malware, unauthorized copyrighted works, or illegal content. We reserve the right to remove rooms that violate safety and abuse standards.
              </p>
            </div>

            {/* Section 5: Google AdSense, Cookies & Advertising Disclosure */}
            <div className="space-y-2 p-4 rounded-2xl bg-sky-950/30 border border-sky-500/20">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <h3>5. Advertising, Google AdSense & Cookies Policy</h3>
              </div>
              <p className="text-xs sm:text-sm text-white/80 pl-6 leading-relaxed">
                ShareInAir uses Google AdSense to display advertisements. Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites. Google's use of advertising cookies enables it and its partners to serve ads to users based on their visit to our site and/or other sites on the Internet.
              </p>
              <p className="text-xs sm:text-sm text-white/80 pl-6 leading-relaxed">
                Users may opt out of personalized advertising by visiting Google's <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" className="text-sky-300 underline font-semibold hover:text-sky-200">Ads Settings</a>. Alternatively, you can opt out of third-party vendors' use of cookies for personalized advertising by visiting <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="text-sky-300 underline font-semibold hover:text-sky-200">aboutads.info</a>.
              </p>
            </div>

            {/* Legal Entity Information */}
            <div className="p-4 bg-white/[0.04] rounded-2xl border border-white/15 text-xs space-y-1 text-white/80">
              <p className="font-bold text-white uppercase tracking-wider text-[11px] mb-1">
                Legal Entity & Contact
              </p>
              <p><strong className="text-white">Legal Name / Proprietor:</strong> LAKHWINDER SINGH</p>
              <p><strong className="text-white">Trade Name:</strong> ShareInAir / CloudDrive Online</p>
              <p><strong className="text-white">Support & Compliance:</strong> support@shareinair.com</p>
              <p className="text-white/60 text-[11px] pt-1">
                Last updated: 2026. Applicable to all users across web and mobile platforms.
              </p>
            </div>
          </div>

          {/* Footer Action */}
          <div className="px-6 py-4 bg-white/[0.03] border-t border-white/10 flex items-center justify-end gap-3">
            <button
              id="btn-understand-terms"
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-sky-500 hover:bg-sky-400 active:bg-sky-600 transition-all cursor-pointer shadow-lg shadow-sky-500/30 active:scale-98"
            >
              I Understand & Agree
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
