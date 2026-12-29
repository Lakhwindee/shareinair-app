import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Mail, AlertCircle, Eye, EyeOff, KeyRound, ArrowRight } from 'lucide-react';
import { loginAdmin, getAdminAuthStatus, bootstrapAdminPassword } from '../../services/adminApi';
import { AdminUser } from '../../types/admin';
import { auth } from '../../services/firebase';

interface AdminLoginModalProps {
  isOpen: boolean;
  onSuccess: (admin: AdminUser) => void;
  onClose?: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onSuccess,
  onClose,
}) => {
  const currentUser = auth.currentUser;
  const [email, setEmail] = useState<string>(currentUser?.email || 'manindersinghjudge@gmail.com');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    getAdminAuthStatus()
      .then((st) => setNeedsSetup(Boolean(st.needsInitialSetup)))
      .catch(() => setNeedsSetup(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!password.trim()) {
      setError('Please enter the admin password or secret code.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (needsSetup) {
        await bootstrapAdminPassword(email.trim(), password.trim());
        setNeedsSetup(false);
      }
      const res = await loginAdmin(email.trim(), password.trim());
      setPassword('');
      onSuccess(res.admin);
    } catch (err: any) {
      setError(err.message || 'Access denied: Incorrect admin credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Visual Header */}
        <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-7 text-center text-white relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-xl pointer-events-none" />
          <div className="w-14 h-14 bg-white/15 border border-white/25 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-black/10 backdrop-blur-sm">
            <Lock className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">
            {needsSetup ? 'Initialize Admin Password' : 'Admin Console Access'}
          </h2>
          <p className="text-xs text-indigo-100/90 mt-1 max-w-xs mx-auto">
            {needsSetup
              ? 'First-run setup: set a strong master password (12+ characters) to lock the admin console.'
              : 'Protected area. Enter your configured admin secret key to authenticate.'}
          </p>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Password / Access Code Input (Required) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                <span>Admin Password / Secret Key</span>
                <span className="text-[10px] text-indigo-600 font-mono font-bold">ADMIN_SECRET_KEY</span>
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter secret admin password"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 font-mono transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Admin Email Input */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Admin Account Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                />
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700 animate-in fade-in duration-150 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div className="flex-1">{error}</div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl text-sm font-bold transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-98"
            >
              {isLoading ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Unlock Admin Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer Back Link */}
          {onClose && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
              >
                Return to AirShare
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
