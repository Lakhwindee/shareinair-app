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
  Globe,
  Check,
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

const PLAN_DETAILS: Record<
  string,
  {
    name: string;
    tag: string;
    storage: string;
    usdMonthly: number;
    usdYearly: number;
    inrMonthly: number;
    inrYearly: number;
    retention: string;
  }
> = {
  pro: {
    name: 'Pro Creator',
    tag: '2 TB High-Performance Vault',
    storage: '2 TB (2,000 GB)',
    usdMonthly: 9.99,
    usdYearly: 95.0,
    inrMonthly: 799,
    inrYearly: 7999,
    retention: '14 Days Expiry',
  },
  business: {
    name: 'Studio / Business',
    tag: '10 TB Collaborative Workspace',
    storage: '10 TB (10,000 GB)',
    usdMonthly: 29.99,
    usdYearly: 299.0,
    inrMonthly: 2499,
    inrYearly: 24999,
    retention: '30 Days Expiry',
  },
  agency: {
    name: 'Agency Mega',
    tag: '50 TB Master Production Archive',
    storage: '50 TB (50,000 GB)',
    usdMonthly: 79.99,
    usdYearly: 839.0,
    inrMonthly: 6499,
    inrYearly: 69999,
    retention: '60 Days Expiry',
  },
  enterprise: {
    name: 'Enterprise Ultra',
    tag: '200 TB High-Capacity Mega Cluster',
    storage: '200 TB (200,000 GB)',
    usdMonthly: 199.99,
    usdYearly: 2039.0,
    inrMonthly: 16499,
    inrYearly: 169999,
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
  // Default to International USD ($)
  const [paymentMode, setPaymentMode] = useState<'international_cards' | 'india_upi'>('international_cards');

  // Customer contact info
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');

  // International Card Form State
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvv, setCardCvv] = useState<string>('');
  const [cardHolder, setCardHolder] = useState<string>('');

  // Payment flow states
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadCashfreeSDK().catch(() => {});
      setActivePlan(selectedPlanId || 'pro');
      setActiveCycle(billingCycle || 'monthly');
      setIsSuccess(false);
      setErrorMessage(null);
      setActiveOrderId(null);

      // Populate user details
      const name = userProfile?.displayName || currentUser?.displayName || 'AirShare Member';
      const email = userProfile?.email || currentUser?.email || 'client@shareinair.com';
      setCustomerName(name);
      setCardHolder(name);
      setCustomerEmail(email);
      setCustomerPhone(userProfile?.phoneNumber || '');
    }
  }, [isOpen, selectedPlanId, billingCycle, currentUser, userProfile]);

  if (!isOpen) return null;

  const planInfo = PLAN_DETAILS[activePlan] || PLAN_DETAILS['pro'];
  const isUSD = paymentMode === 'international_cards';
  const price = isUSD
    ? activeCycle === 'yearly'
      ? planInfo.usdYearly
      : planInfo.usdMonthly
    : activeCycle === 'yearly'
    ? planInfo.inrYearly
    : planInfo.inrMonthly;

  const formattedPrice = isUSD ? `$${price.toFixed(2)}` : `₹${price.toLocaleString('en-IN')}`;

  // Card formatting helpers
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').substring(0, 16);
    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
    setCardNumber(formatted);
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\D/g, '').substring(0, 4);
    if (raw.length >= 3) {
      raw = raw.substring(0, 2) + '/' + raw.substring(2, 4);
    }
    setCardExpiry(raw);
  };

  // Handle Payment Initiation
  const handleStartPayment = async () => {
    try {
      setIsProcessing(true);
      setErrorMessage(null);
      setProcessingStage('Initiating secure payment session...');

      if (!customerEmail || !customerEmail.includes('@')) {
        throw new Error('Please enter a valid email address for receipt and invoice.');
      }

      if (paymentMode === 'international_cards') {
        const rawCard = cardNumber.replace(/\s/g, '');
        if (rawCard.length < 13) {
          throw new Error('Please enter a valid 16-digit credit/debit card number.');
        }
        if (cardExpiry.length < 4 || !cardExpiry.includes('/')) {
          throw new Error('Please enter a valid card expiry (MM/YY).');
        }
        if (cardCvv.length < 3) {
          throw new Error('Please enter a valid CVV (3 or 4 digits).');
        }
      } else {
        // India UPI
        const phoneDigits = customerPhone.replace(/\D/g, '');
        if (phoneDigits.length < 10) {
          throw new Error('Please enter a valid 10-digit mobile number for Indian UPI checkout.');
        }
      }

      const orderData = await createCashfreeOrder({
        planId: activePlan,
        billingCycle: activeCycle,
        currency: isUSD ? 'USD' : 'INR',
        userId: currentUser?.uid || `client_${Date.now()}`,
        userName: customerName || cardHolder || 'AirShare Member',
        userEmail: customerEmail,
        userPhone: customerPhone.replace(/\D/g, '') || '9999999999',
        notes: {
          plan_name: planInfo.name,
          storage: planInfo.storage,
          payment_type: paymentMode,
        },
      });

      const orderId = orderData.orderId || `order_${Date.now()}`;
      setActiveOrderId(orderId);

      if (orderData.paymentSessionId) {
        setProcessingStage(
          paymentMode === 'international_cards'
            ? 'Authorizing International Card via 256-Bit SSL...'
            : 'Launching Cashfree UPI Gateway (GPay / PhonePe / Paytm)...'
        );

        await launchCashfreeCheckout(orderData.paymentSessionId, orderData.environment || 'production');
      }

      setProcessingStage('Verifying transaction approval...');
      const verification = await verifyCashfreeOrder(orderId);

      if (verification.isPaid || verification.status === 'PAID' || verification.success) {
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
          onPaymentSuccess(activePlan, orderId);
        }
      } else {
        setErrorMessage(`Payment status: ${verification.status || 'Pending'}. If funds were deducted, click 'Check Status'.`);
      }
    } catch (err: any) {
      console.error('Payment processing error:', err);
      setErrorMessage(err.message || 'Payment could not be processed. Please try again.');
      onShowToast('Payment Notice', err.message || 'Payment initiation failed', 'error');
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
        setErrorMessage(`Payment status: ${verification.status || 'Pending'}.`);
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
          <div className="p-6 sm:p-8 flex flex-col space-y-5 overflow-y-auto">
            {/* Header */}
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-sky-600 uppercase tracking-wider mb-1">
                <ShieldCheck className="w-4 h-4 text-sky-500" />
                <span>256-Bit SSL PCI-DSS Compliant Secure Gateway</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                Upgrade Storage Capacity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Instant activation for Global & Domestic Clients.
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

            {/* Payment Method Selector: International Cards (USD $) vs India UPI (INR ₹) */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Select Payment Method
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 1. International Cards */}
                <button
                  type="button"
                  onClick={() => setPaymentMode('international_cards')}
                  className={`p-3 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer text-left ${
                    paymentMode === 'international_cards'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className={`p-2.5 rounded-xl ${paymentMode === 'international_cards' ? 'bg-sky-500 text-white' : 'bg-slate-200 text-slate-700'}`}>
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">International Cards</span>
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">USD ($)</span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">Visa, Mastercard, AMEX, Discover</p>
                  </div>
                </button>

                {/* 2. India UPI & NetBanking */}
                <button
                  type="button"
                  onClick={() => setPaymentMode('india_upi')}
                  className={`p-3 rounded-2xl border flex items-center gap-3 transition-all cursor-pointer text-left ${
                    paymentMode === 'india_upi'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className={`p-2.5 rounded-xl ${paymentMode === 'india_upi' ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">India UPI / NetBanking</span>
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">INR (₹)</span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">GPay, PhonePe, Paytm, QR</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Billing Cycle Switcher */}
            <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-700">Billing Interval:</span>
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveCycle('monthly')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    activeCycle === 'monthly' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCycle('yearly')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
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

            {/* International Card Form (When International Cards is selected) */}
            {paymentMode === 'international_cards' ? (
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/90">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                    <span>Credit / Debit Card Details</span>
                  </span>
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                    <span>VISA</span> &bull; <span>MC</span> &bull; <span>AMEX</span> &bull; <span>DISC</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Card Number</label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={handleCardNumberChange}
                    placeholder="4000 1234 5678 9010"
                    maxLength={19}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Expiry Date</label>
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={handleExpiryChange}
                      placeholder="MM/YY"
                      maxLength={5}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">CVV / CVC</label>
                    <input
                      type="password"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').substring(0, 4))}
                      placeholder="123"
                      maxLength={4}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Cardholder Name</label>
                    <input
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Name on card"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Billing Email (Invoice & Receipt)</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            ) : (
              /* India UPI Details */
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/90">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Indian UPI / Contact Details</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Maninder Singh"
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">10-Digit Mobile / UPI Number</label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="9876543210"
                      maxLength={10}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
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
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            )}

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
                    <span>{processingStage || 'Processing payment securely...'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-emerald-400" />
                    <span>Pay {formattedPrice} & Activate Plan</span>
                  </>
                )}
              </button>

              <p className="text-[10px] text-center text-slate-400">
                🔒 256-Bit SSL Encrypted &bull; PCI-DSS Verified &bull; Instant Cloud Activation
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
