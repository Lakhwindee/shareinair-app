import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Trash2, PowerOff, X, LogOut } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'default';
  icon?: 'trash' | 'power' | 'warning' | 'leave';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  icon = 'warning',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const getIcon = () => {
    switch (icon) {
      case 'trash':
        return <Trash2 className="w-5 h-5 text-rose-500" />;
      case 'power':
        return <PowerOff className="w-5 h-5 text-rose-500" />;
      case 'leave':
        return <LogOut className="w-5 h-5 text-amber-400" />;
      default:
        return <AlertTriangle className="w-5 h-5 text-amber-500" />;
    }
  };

  const getButtonStyles = () => {
    if (variant === 'danger') {
      return 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-200 focus:ring-rose-500';
    }
    if (variant === 'warning') {
      return 'bg-amber-600 hover:bg-amber-700 text-white shadow-md shadow-amber-200 focus:ring-amber-500';
    }
    return 'bg-sky-500 hover:bg-sky-600 text-white shadow-md shadow-sky-200 focus:ring-sky-500';
  };

  return (
    <AnimatePresence>
      <div
        id="confirm-modal-backdrop"
        data-google-anno-skip="true"
        className="google-anno-skip fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-md"
        onClick={onCancel}
      >
        <motion.div
          id="confirm-modal-card"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md p-6 bg-slate-900/70 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl overflow-hidden text-white"
        >
          <button
            id="btn-close-confirm-modal"
            onClick={onCancel}
            className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-2xl shrink-0 border ${
              variant === 'danger'
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                : variant === 'warning'
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-sky-500/20 border-sky-500/40 text-sky-300'
            }`}>
              {getIcon()}
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-extrabold text-white tracking-tight">{title}</h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">{description}</p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              id="btn-confirm-cancel"
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors cursor-pointer"
            >
              {cancelText}
            </button>
            <button
              id="btn-confirm-accept"
              type="button"
              onClick={onConfirm}
              className={`px-5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 ${getButtonStyles()}`}
            >
              {confirmText}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
