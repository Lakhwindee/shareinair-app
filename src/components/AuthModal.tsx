import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Lock, AlertCircle, ArrowRight, Loader2, User, CheckCircle2, KeyRound } from 'lucide-react';
import { signInWithGoogle, signInWithEmail, signUpWithEmail, resetUserPassword } from '../services/firebase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  pendingPlan?: 'pro' | 'business' | 'agency' | 'enterprise' | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess, pendingPlan }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [isResetMode, setIsResetMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const formatAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password. Please check your credentials or create a new account.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password is too weak. Please use at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing.';
    }
    return err?.message || 'Authentication failed. Please try again.';
  };

  const handleGoogleSignIn = async () => {
    try {
      setIsLoading(true);
      setErrorMsg('');
      setSuccessMsg('');
      await signInWithGoogle(pendingPlan || undefined);
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (isResetMode) {
      if (!email.trim()) {
        setErrorMsg('Please enter your email address to reset password.');
        return;
      }
      try {
        setIsLoading(true);
        await resetUserPassword(email.trim());
        setSuccessMsg('Password reset link sent to your email! Please check your inbox.');
      } catch (err: any) {
        setErrorMsg(formatAuthError(err));
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }

    try {
      setIsLoading(true);
      if (isLogin) {
        await signInWithEmail(email.trim(), password);
      } else {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters long.');
          setIsLoading(false);
          return;
        }
        await signUpWithEmail(
          email.trim(),
          password,
          fullName.trim() || email.split('@')[0],
          pendingPlan || undefined
        );
      }
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const resetFormState = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsResetMode(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors z-10 cursor-pointer"
              disabled={isLoading}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-8 sm:p-10">
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-1">
                {isResetMode
                  ? 'Reset Password'
                  : isLogin
                  ? 'Welcome back'
                  : 'Create an account'}
              </h2>

              {pendingPlan && !isResetMode && (
                <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold">
                  <span>
                    Sign in to activate{' '}
                    {pendingPlan === 'enterprise'
                      ? 'Enterprise Ultra (200TB)'
                      : pendingPlan === 'agency'
                      ? 'Agency (50TB)'
                      : pendingPlan === 'business'
                      ? 'Studio / Business (10TB)'
                      : 'Pro Creator (2TB)'}{' '}
                    Plan
                  </span>
                </div>
              )}

              <p className="text-slate-500 text-sm mb-6">
                {isResetMode
                  ? 'Enter your registered email address to receive password reset instructions.'
                  : isLogin
                  ? 'Sign in to access your file transfers, active rooms, and storage dashboard.'
                  : 'Create an account to manage your rooms, storage, and transfers.'}
              </p>

              {errorMsg && (
                <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {successMsg && (
                <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>{successMsg}</p>
                </div>
              )}

              {/* Google Sign-in Option (Hidden in Reset Mode) */}
              {!isResetMode && (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isLoading}
                    className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold py-3 px-4 rounded-xl transition-colors shadow-xs flex items-center justify-center gap-3 mb-5 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                    ) : (
                      <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                    )}
                    <span>Continue with Google</span>
                  </button>

                  <div className="relative mb-5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200"></div>
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="px-3 bg-white text-slate-500 font-semibold uppercase tracking-wider">
                        Or continue with email
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* Email/Password Form */}
              <form className="space-y-3.5" onSubmit={handleSubmit}>
                {!isLogin && !isResetMode && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-5 h-5 absolute left-3.5 top-3 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-2.5 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all text-slate-900 text-sm"
                        placeholder="John Doe"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-5 h-5 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-2.5 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all text-slate-900 text-sm"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                {!isResetMode && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        Password
                      </label>
                      {isLogin && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsResetMode(true);
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className="text-xs text-sky-600 hover:text-sky-700 font-semibold cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-5 h-5 absolute left-3.5 top-3 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-2.5 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all text-slate-900 text-sm"
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white font-bold py-3 px-4 rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isResetMode ? (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>Send Reset Link</span>
                      </>
                    ) : isLogin ? (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <span>Create Account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Mode Switching */}
              <div className="mt-6 text-center">
                {isResetMode ? (
                  <button
                    onClick={resetFormState}
                    className="text-sm font-bold text-sky-600 hover:text-sky-700 cursor-pointer"
                  >
                    &larr; Back to Sign In
                  </button>
                ) : (
                  <p className="text-sm text-slate-600">
                    {isLogin ? "Don't have an account? " : 'Already have an account? '}
                    <button
                      onClick={() => {
                        setIsLogin(!isLogin);
                        resetFormState();
                      }}
                      className="font-bold text-sky-600 hover:text-sky-700 transition-colors cursor-pointer"
                    >
                      {isLogin ? 'Sign up' : 'Sign in'}
                    </button>
                  </p>
                )}
              </div>
            </div>

            <div className="bg-slate-50 p-5 flex items-start gap-3 border-t border-slate-100">
              <AlertCircle className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600 leading-relaxed">
                By using ShareInAir, you agree to our Terms of Service & Privacy Policy. Uploaded files expire automatically after your chosen room session duration.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

