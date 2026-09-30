import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ShieldCheck,
  Zap,
  Lock,
  CreditCard,
  Smartphone,
  Building,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ArrowRight,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import {
  createCashfreeOrder,
  verifyCashfreeOrder,
  launchCashfreeCheckout,
  loadCashfreeSDK,
} from '../services/cashfreeService';
import { updateUserProfileDoc } from '../services/firebase';
import { getPlanStorageLimitBytes } from '../services/firebase';
import { formatFileSize } from '../utils/fileUtils';

interface CashfreePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPlanId?: 'pro' | 'business' | 'agency' | 'enterprise' | string;
  billingCycle?: 'monthly' | 'yearly';
  currentUser?: any;
  userProfile?: any;
  onPaymentSuccess?: (planId: string, orderId: string) => void;
  onShowToast: (title: string, message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

const PLAN_DETAILS: Record<string, { name: string; tag: string; storage: string; inrMonthly: number; inrYearly: number; usdMonthly: number; usdYearly: number; retention: string }> = {
  pro: {
    name: 'Pro Creator',
    tag: '2 TB High-Performance Vault',
    storage: '2 TB (2,000 GB)',
    inrMonthly: 799,
    inrYearly: 7999,
    usdMonthly: 9.99,
    usdYearly: 95.00,
    retention: '14 Days Expiry',
  },
  business: {
    name: 'Studio / Business',
    tag: '10 TB Collaborative Workspace',
    storage: '10 TB (10,000 GB)',
    inrMonthly: 2499,
    inrYearly: 24999,
    usdMonthly: 29.99,
    usdYearly: 299.00,
    retention: '30 Days Expiry',
  },
  agency: {
    name: 'Agency Mega',
    tag: '50 TB Master Production Archive',
    storage: '50 TB (50,000 GB)',
    inrMonthly: 6499,
    inrYearly: 69999,
    usdMonthly: 79.99,
    usdYearly: 839.00,
    retention: '60 Days Expiry',
  },
  enterprise: {
    name: 'Enterprise Ultra',
    tag: '200 TB High-Capacity Mega Cluster',
    storage: '200 TB (200,000 GB)',
    inrMonthly: 16499,
    inrYearly: 169999,
    usdMonthly: 199.99,
    usdYearly: 2039.00,
    retention: '90 Days (3 Months) Expiry',
  },
};

export const CashfreePaymentModal: React.FC<CashfreePaymentModalProps> = ({
  isOpen,
  onClose,
  selectedPlanId = 'pro',
  billingCycle = 'monthly',
  currentUser,
  userProfile,
  onPaymentSuccess,
  onShowToast,
}) => {
  const [activePlan, setActivePlan] = useState<string>(selectedPlanId || 'pro');
  const [activeCycle, setActiveCycle] = useState<'monthly' | 'yearly'>(billingCycle || 'monthly');
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');

  // Customer checkout contact state
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('9876543210');

  // Payment flow states
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadCashfreeSDK();
      setActivePlan(selectedPlanId || 'pro');
      setActiveCycle(billingCycle || 'monthly');
      setIsSuccess(false);
      setErrorMessage(null);
      setActiveOrderId(null);

      // Populate user info
      const name = userProfile?.displayName || currentUser?.displayName || 'AirShare Member';
      const email = userProfile?.email || currentUser?.email || 'member@shareinair.com';
      setCustomerName(name);
      setCustomerEmail(email);
    }
  }, [isOpen, selectedPlanId, billingCycle, currentUser, userProfile]);

  if (!isOpen) return null;

  const planInfo = PLAN_DETAILS[activePlan] || PLAN_DETAILS['pro'];
  const price = currency === 'INR'
    ? (activeCycle === 'yearly' ? planInfo.inrYearly : planInfo.inrMonthly)
    : (activeCycle === 'yearly' ? planInfo.usdYearly : planInfo.usdMonthly);

  const formattedPrice = currency === 'INR' ? `₹${price.toLocaleString('en-IN')}` : `$${price.toFixed(2)}`;

  // Handle Payment Initiation
  const handleStartPayment = async () => {
    try {
      setIsProcessing(true);
      setErrorMessage(null);
      setProcessingStage('Creating secure Cashfree PG session...');

      // Validate inputs
      const phoneDigits = customerPhone.replace(/[^0-9]/g, '');
      if (currency === 'INR' && phoneDigits.length < 10) {
        throw new Error('Please enter a valid 10-digit mobile number for UPI/Card verification');
      }

      const orderData = await createCashfreeOrder({
        planId: activePlan,
        billingCycle: activeCycle,
        currency,
        userId: currentUser?.uid || `guest_${Date.now()}`,
        userName: customerName || 'AirShare Member',
        userEmail: customerEmail || 'member@shareinair.com',
        userPhone: phoneDigits || '9999999999',
        notes: {
          plan_name: planInfo.name,
          storage: planInfo.storage,
        },
      });

      if (!orderData.paymentSessionId || !orderData.orderId) {
        throw new Error('Could not obtain payment session from Cashfree');
      }

      setActiveOrderId(orderData.orderId);
      setProcessingStage('Launching Cashfree Gateway (UPI / Cards / NetBanking)...');

      // Launch Cashfree Checkout Drop-in Modal
      const checkoutResult = await launchCashfreeCheckout(orderData.paymentSessionId, orderData.environment || 'production');

      setProcessingStage('Verifying payment confirmation...');

      // Poll & Verify Payment with Server
      const verification = await verifyCashfreeOrder(orderData.orderId);

      if (verification.isPaid || verification.status === 'PAID') {
        setIsSuccess(true);
        onShowToast('Payment Successful!', `Your ${planInfo.name} plan is now active!`, 'success');

        // Update User Profile in Firebase Firestore
        if (currentUser?.uid) {
          try {
            const storageLimit = getPlanStorageLimitBytes(activePlan as any);
            await updateUserProfileDoc(currentUser.uid, {
              plan: activePlan as any,
              storageLimitBytes: storageLimit,
            });
          } catch (e) {
            console.warn('Could not sync user profile immediately:', e);
          }
        }

        // Save local state
        try {
          localStorage.setItem('airshare_is_pro', 'true');
          localStorage.setItem('airshare_plan', activePlan);
        } catch {}

        if (onPaymentSuccess) {
          onPaymentSuccess(activePlan, orderData.orderId);
        }
      } else {
        // In case modal was closed or pending
        setErrorMessage(`Payment status: ${verification.status || 'Incomplete'}. If money was deducted, click 'Check Status'.`);
      }
    } catch (err: any) {
      console.error('Cashfree payment error:', err);
      setErrorMessage(err.message || 'Payment could not be processed. Please try again.');
      onShowToast('Payment Notice', err.message || 'Payment could not be initiated', 'error');
    } finally {
      setIsProcessing(false);
      setProcessingStage('');
    }
  };

  const handleManualVerify = async () => {
    if (!activeOrderId) return;
    try {
      setIsProcessing(true);
      setProcessingStage('Verifying transaction status...');
      const verification = await verifyCashfreeOrder(activeOrderId);
      if (verification.isPaid || verification.status === 'PAID') {
        setIsSuccess(true);
        onShowToast('Payment Verified!', `Your ${planInfo.name} plan is active!`, 'success');
        if (currentUser?.uid) {
          const storageLimit = getPlanStorageLimitBytes(activePlan as any);
          await updateUserProfileDoc(currentUser.uid, {
            plan: activePlan as any,
            storageLimitBytes: storageLimit,
          });
        }
        if (onPaymentSuccess) {
          onPaymentSuccess(activePlan, activeOrderId);
        }
      } else {
        setErrorMessage(`Current payment status: ${verification.status || 'Pending'}. Please complete payment in the Cashfree portal.`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to verify transaction');
    } finally {
      setIsProcessing(false);
      setProcessingStage('');
    }
  };

  return (
    <div
      data-google-anno-skip="true"
      className="google-anno-skip fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-slate-950/80 backdrop-blur-xl animate-in fade-in duration-200"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        className="bg-white rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden text-slate-900 border border-slate-200 flex flex-col relative my-auto max-h-[94vh]"
      >
        {/* Modal Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors z-20 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {isSuccess ? (
          /* ========================================================================= */
          /* SUCCESS SCREEN */
          /* ========================================================================= */
          <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center space-y-5">
            <div className="w-20 h-20 rounded-3xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shadow-sm animate-bounce">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div>
              <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
                Transaction Verified & Approved
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                Welcome to {planInfo.name}!
              </h2>
              <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
                Your high-speed storage quota of <strong className="text-slate-900">{planInfo.storage}</strong> has been instantly unlocked in your account.
              </p>
            </div>

            <div className="w-full bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Order ID:</span>
                <span className="font-mono font-bold text-slate-900">{activeOrderId}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Plan Tier:</span>
                <span className="font-bold text-slate-900">{planInfo.name} ({activeCycle})</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Amount Paid:</span>
                <span className="font-bold text-emerald-600">{formattedPrice}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Room Expiry Retention:</span>
                <span className="font-bold text-slate-900">{planInfo.retention}</span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Go to Dashboard & File Transfer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* ========================================================================= */
          /* CHECKOUT / PAYMENT FORM */
          /* ========================================================================= */
          <div className="p-6 sm:p-8 flex flex-col space-y-6 overflow-y-auto">
            {/* Header */}
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-sky-600 uppercase tracking-wider mb-1">
                <ShieldCheck className="w-4 h-4 text-sky-500" />
                <span>Cashfree Official 256-Bit Secure Payment Gateway</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                Upgrade Storage Capacity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Instant activation with UPI (Google Pay, PhonePe, Paytm), NetBanking, Debit & Credit Cards.
              </p>
            </div>

            {/* Plan Switcher Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['pro', 'business', 'agency', 'enterprise'] as const).map((pid) => {
                const p = PLAN_DETAILS[pid];
                const isSelected = activePlan === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setActivePlan(pid)}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">{p.name}</div>
                    <div className={`text-[10px] font-medium ${isSelected ? 'text-sky-300' : 'text-slate-500'}`}>
                      {p.storage.split(' ')[0]} {p.storage.split(' ')[1]}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Currency & Billing Cycle Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-600">Currency:</span>
                <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCurrency('INR')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      currency === 'INR' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    INR (₹)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                      currency === 'USD' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    USD ($)
                  </button>
                </div>
              </div>

              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveCycle('monthly')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    activeCycle === 'monthly' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCycle('yearly')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                    activeCycle === 'yearly' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Yearly</span>
                  <span className="bg-emerald-100 text-emerald-800 text-[9px] px-1 py-0.2 rounded font-extrabold">
                    SAVE 20%
                  </span>
                </button>
              </div>
            </div>

            {/* Plan Summary Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    Selected Tier
                  </span>
                  <h3 className="text-lg font-black text-white mt-1">{planInfo.name}</h3>
                  <p className="text-xs text-slate-300 mt-0.5">{planInfo.tag}</p>
                </div>

                <div className="text-right">
                  <div className="text-2xl font-black text-white">{formattedPrice}</div>
                  <span className="text-[10px] text-slate-400">/ {activeCycle}</span>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span>Vault: <strong className="text-sky-300 font-bold">{planInfo.storage}</strong></span>
                <span>Lifespan: <strong className="text-emerald-300 font-bold">{planInfo.retention}</strong></span>
              </div>
            </div>

            {/* Customer Details Form */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Billing Contact Details
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Maninder Singh"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile / UPI Phone</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Email for Receipt & Invoice</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {/* Error banner if any */}
            {errorMessage && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <div className="flex-1">
                  <span>{errorMessage}</span>
                  {activeOrderId && (
                    <button
                      type="button"
                      onClick={handleManualVerify}
                      className="block mt-1 font-bold text-rose-900 underline cursor-pointer"
                    >
                      Check Payment Status Again
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Payment Supported Badges */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 pt-3">
              <span className="font-semibold text-slate-700">Supported Methods:</span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-600" /> UPI
                </span>
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <CreditCard className="w-3.5 h-3.5 text-sky-600" /> Cards
                </span>
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <Building className="w-3.5 h-3.5 text-emerald-600" /> NetBanking
                </span>
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <Wallet className="w-3.5 h-3.5 text-amber-600" /> Wallets
                </span>
              </div>
            </div>

            {/* Checkout Action Button */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleStartPayment}
                disabled={isProcessing}
                className="w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{processingStage || 'Connecting to Cashfree...'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-emerald-400" />
                    <span>Pay {formattedPrice} via Cashfree</span>
                  </>
                )}
              </button>

              <p className="text-[10px] text-center text-slate-400">
                🔒 Protected by 256-Bit SSL Encryption & Cashfree PG Verified Gateway.
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
