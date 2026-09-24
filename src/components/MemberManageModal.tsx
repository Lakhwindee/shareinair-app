import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, UploadCloud, Ban, HardDrive } from 'lucide-react';
import { getColorById } from '../utils/memberUtils';
import { formatFileSize } from '../utils/fileUtils';

interface MemberManageModalProps {
  isOpen: boolean;
  member: {
    id: string;
    name: string;
    color: string;
    count: number;
    size: number;
    canUpload?: boolean;
  } | null;
  onClose: () => void;
  onToggleUpload: (memberId: string, currentCanUpload: boolean) => void;
  onDeleteMember?: (memberId: string) => void;
}

export const MemberManageModal: React.FC<MemberManageModalProps> = ({
  isOpen,
  member,
  onClose,
  onToggleUpload,
}) => {
  if (!isOpen || !member) return null;

  const colorMeta = getColorById(member.color || 'purple');
  const isUploadAllowed = member.canUpload !== false;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 10 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="relative w-full max-w-sm bg-slate-900/65 sm:bg-slate-900/70 backdrop-blur-3xl border border-white/20 rounded-3xl p-5 sm:p-6 shadow-2xl text-white overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${colorMeta.gradient} flex items-center justify-center text-sm font-black text-white shadow-md shadow-black/40`}
              >
                {member.name[0]?.toUpperCase() || 'M'}
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 leading-tight">
                  <span>{member.name}'s Folder</span>
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">
                  {member.count} {member.count === 1 ? 'file' : 'files'} &bull; {formatFileSize(member.size)}
                </span>
              </div>
            </div>
            <button
              id="btn-close-member-manage-modal"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body Options */}
          <div className="py-4 space-y-4">
            {/* 1. Upload Permission Control */}
            <div className="bg-slate-950/40 border border-white/10 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isUploadAllowed ? (
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                      <UploadCloud className="w-4 h-4" />
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                      <Ban className="w-4 h-4" />
                    </div>
                  )}
                  <div>
                    <span className="text-xs font-bold text-white block">Upload Permission</span>
                    <span className="text-[10px] text-slate-400 block">
                      {isUploadAllowed
                        ? 'Member is allowed to upload files'
                        : 'Upload is disabled for this member'}
                    </span>
                  </div>
                </div>

                <button
                  id="btn-toggle-single-member-upload"
                  type="button"
                  onClick={() => onToggleUpload(member.id, isUploadAllowed)}
                  className={`px-3 py-1.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer shadow-sm active:scale-95 ${
                    isUploadAllowed
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-emerald-500/30'
                      : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {isUploadAllowed ? 'ON (Allowed)' : 'OFF (Blocked)'}
                </button>
              </div>

              <p className="text-[10.5px] text-slate-400 pt-1 border-t border-white/5">
                {isUploadAllowed
                  ? 'Switching OFF will remove the upload button on this member\'s screen.'
                  : 'Member cannot upload files. Click to enable upload for this member.'}
              </p>
            </div>

            {/* 2. Folder Ownership & Protection */}
            <div className="bg-slate-950/40 border border-white/10 rounded-2xl p-3.5 flex items-start gap-2.5">
              <HardDrive className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed text-slate-300">
                <span className="font-bold text-white block mb-0.5">Protected Personal Folder</span>
                Files in this folder belong strictly to <span className="font-semibold text-sky-300">{member.name}</span>. Only {member.name} can delete files from their folder. Host cannot delete member files.
              </div>
            </div>
          </div>

          {/* Footer Close Button */}
          <div className="pt-2 border-t border-white/10 flex justify-end">
            <button
              id="btn-done-member-manage-modal"
              type="button"
              onClick={onClose}
              className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
