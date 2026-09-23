import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      id="toast-container"
      className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 pointer-events-none max-w-sm w-full"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const isSuccess = toast.type === 'success';
          const isError = toast.type === 'error';
          const isWarning = toast.type === 'warning';

          let bgClass = 'bg-slate-900 border-slate-700 text-slate-100 shadow-xl shadow-black/40';
          let iconColor = 'text-cyan-400';
          let Icon = Info;

          if (isSuccess) {
            bgClass = 'bg-slate-900 border-emerald-500/40 text-emerald-100 shadow-xl shadow-emerald-950/30';
            iconColor = 'text-emerald-400';
            Icon = CheckCircle2;
          } else if (isError) {
            bgClass = 'bg-slate-900 border-rose-500/40 text-rose-100 shadow-xl shadow-rose-950/30';
            iconColor = 'text-rose-400';
            Icon = AlertCircle;
          } else if (isWarning) {
            bgClass = 'bg-slate-900 border-amber-500/40 text-amber-100 shadow-xl shadow-amber-950/30';
            iconColor = 'text-amber-400';
            Icon = AlertTriangle;
          }

          return (
            <motion.div
              key={toast.id}
              id={`toast-${toast.id}`}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 50, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border ${bgClass} backdrop-blur-md`}
            >
              <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold tracking-tight text-white">{toast.title}</p>
                {toast.message && (
                  <p className="text-xs text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                id={`toast-dismiss-${toast.id}`}
                onClick={() => onDismiss(toast.id)}
                className="shrink-0 p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
