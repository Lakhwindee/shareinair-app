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
  QrCode,
  Layers,
} from 'lucide-react';
import {
  createCashfreeOrder,
  verifyCashfreeOrder,
  launchCashfreeCheckout,
  loadCashfreeSDK,
} from '../services/cashfreeService';
import { updateUserProfileDoc, getPlanStorageLimitBytes } from '../services/firebase';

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

type PaymentMethodType = 'card' | 'upi' | 'netbanking' | 'wallet';

interface PlanDetail {
  id: string;
  name: string;
  tag: string;
  storage: string;
  usdMonthly: number;
  usdYearly: number;
  inrMonthly: number;
  inrYearly: number;
  retention: string;
}

const PLANS: Record<string, PlanDetail> = {
  pro: {
    id: 'pro',
    name: 'Pro Creator',
    tag: '2 TB High-Speed Vault',
    storage: '2 TB (2,000 GB)',
    usdMonthly: 9.99,
    usdYearly: 95.0,
    inrMonthly: 799,
    inrYearly: 7999,
    retention: '14 Days Expiry',
  },
  business: {
    id: 'business',
    name: 'Studio / Business',
    tag: '10 TB Collaborative Space',
    storage: '10 TB (10,000 GB)',
    usdMonthly: 29.99,
    usdYearly: 299.0,
    inrMonthly: 2499,
    inrYearly: 24999,
    retention: '30 Days Expiry',
  },
  agency: {
    id: 'agency',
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
    id: 'enterprise',
    name: 'Enterprise Ultra',
    tag: '200 TB High-Capacity Mega Cluster',
    storage: '200 TB (200,000 GB)',
    usdMonthly: 199.99,
    usdYearly: 2039.0,
    inrMonthly: 16499,
    inrYearly: 169999,
    retention: '90 Days Expiry',
  },
};

const POPULAR_BANKS = [
  { code: 'HDFC', name: 'HDFC Bank' },
  { code: 'ICICI', name: 'ICICI Bank' },
  { code: 'SBI', name: 'State Bank of India' },
  { code: 'AXIS', name: 'Axis Bank' },
  { code: 'KOTAK', name: 'Kotak Mahindra Bank' },
  { code: 'PNB', name: 'Punjab National Bank' },
];

const POPULAR_WALLETS = [
  { id: 'paytm', name: 'Paytm Wallet' },
  { id: 'amazonpay', name: 'Amazon Pay' },
  { id: 'phonepe', name: 'PhonePe' },
  { id: 'mobikwik', name: 'MobiKwik' },
];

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
  const [currency, setCurrency] = useState<'USD' | 'INR'>('USD');
  const [activeMethod, setActiveMethod] = useState<PaymentMethodType>('card');

  // Customer Details
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');

  // Card Form State
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvv, setCardCvv] = useState<string>('');
  const [cardHolder, setCardHolder] = useState<string>('');

  // UPI Form State
  const [upiId, setUpiId] = useState<string>('');
  const [upiMode, setUpiMode] = useState<'id' | 'qr'>('id');

  // NetBanking State
  const [selectedBank, setSelectedBank] = useState<string>('HDFC');

  // Wallet State
  const [selectedWallet, setSelectedWallet] = useState<string>('paytm');

  // Processing state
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

      const name = userProfile?.displayName || currentUser?.displayName || 'AirShare Member';
      const email = userProfile?.email || currentUser?.email || 'client@shareinair.com';
      setCustomerName(name);
      setCardHolder(name);
      setCustomerEmail(email);
      setCustomerPhone(userProfile?.phoneNumber || '');
    }
  }, [isOpen, selectedPlanId, billingCycle, currentUser, userProfile]);

  if (!isOpen) return null;

  const currentPlan = PLANS[activePlan] || PLANS['pro'];
  const isUSD = currency === 'USD';
  const price = isUSD
    ? activeCycle === 'yearly'
      ? currentPlan.usdYearly
      : currentPlan.usdMonthly
    : activeCycle === 'yearly'
    ? currentPlan.inrYearly
    : currentPlan.inrMonthly;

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

  // Card brand detection helper
  const getCardBrand = (num: string) => {
    const clean = num.replace(/\s/g, '');
    if (clean.startsWith('4')) return 'Visa';
    if (/^5[1-5]/.test(clean)) return 'Mastercard';
    if (/^3[47]/.test(clean)) return 'American Express';
    if (/^6(011|5)/.test(clean)) return 'Discover';
    if (/^(60|65|81|82)/.test(clean)) return 'RuPay';
    return null;
  };

  const cardBrand = getCardBrand(cardNumber);

  // Start Payment
  const handleStartPayment = async () => {
    try {
      setIsProcessing(true);
      setErrorMessage(null);
      setProcessingStage('Connecting to 256-Bit Secure Gateway...');

      if (!customerEmail || !customerEmail.includes('@')) {
        throw new Error('Please enter a valid billing email address.');
      }

      if (activeMethod === 'card') {
        const rawCard = cardNumber.replace(/\s/g, '');
        if (rawCard.length < 13) {
          throw new Error('Please enter a valid card number.');
        }
        if (cardExpiry.length < 4 || !cardExpiry.includes('/')) {
          throw new Error('Please enter card expiry date (MM/YY).');
        }
        if (cardCvv.length < 3) {
          throw new Error('Please enter card CVV/CVC.');
        }
      } else if (activeMethod === 'upi' && upiMode === 'id') {
        if (!upiId || !upiId.includes('@')) {
          throw new Error('Please enter a valid UPI ID (e.g., yourname@okhdfcbank).');
        }
      }

      const orderData = await createCashfreeOrder({
        planId: activePlan,
        billingCycle: activeCycle,
        currency: currency,
        userId: currentUser?.uid || `usr_${Date.now()}`,
        userName: customerName || cardHolder || 'AirShare Member',
        userEmail: customerEmail,
        userPhone: customerPhone.replace(/\D/g, '') || '9999999999',
        notes: {
          plan_name: currentPlan.name,
          storage: currentPlan.storage,
          payment_method: activeMethod,
          bank: selectedBank,
          wallet: selectedWallet,
        },
      });

      const orderId = orderData.orderId || `order_${Date.now()}`;
      setActiveOrderId(orderId);

      if (orderData.paymentSessionId) {
        setProcessingStage(`Authorizing ${activeMethod.toUpperCase()} transaction...`);
        await launchCashfreeCheckout(orderData.paymentSessionId, orderData.environment || 'production');
      }

      setProcessingStage('Verifying transaction approval...');
      const verification = await verifyCashfreeOrder(orderId);

      if (verification.isPaid || verification.status === 'PAID' || verification.success) {
        setIsSuccess(true);
        onShowToast('Payment Successful!', `${currentPlan.name} is now active on your account.`, 'success');

        if (currentUser?.uid) {
          try {
            const storageLimit = getPlanStorageLimitBytes(activePlan as any);
            await updateUserProfileDoc(currentUser.uid, {
              plan: activePlan as any,
              storageLimitBytes: storageLimit,
            });
          } catch (e) {
            console.warn('Profile sync fallback:', e);
          }
        }

        try {
          localStorage.setItem('airshare_is_pro', 'true');
          localStorage.setItem('airshare_plan', activePlan);
        } catch {}

        if (onPaymentSuccess) {
          onPaymentSuccess(activePlan, orderId);
        }
      } else {
        setErrorMessage(`Transaction status: ${verification.status || 'Pending'}. If amount was deducted, click Verify.`);
      }
    } catch (err: any) {
      console.error('Payment error:', err);
      setErrorMessage(err.message || 'Payment could not be completed.');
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
      setProcessingStage('Checking with payment network...');
      const verification = await verifyCashfreeOrder(activeOrderId);
      if (verification.isPaid || verification.status === 'PAID') {
        setIsSuccess(true);
        onShowToast('Payment Verified!', `${currentPlan.name} is now active!`, 'success');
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
        setErrorMessage(`Transaction status: ${verification.status || 'Pending'}.`);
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
        {/* Close Modal */}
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
                Welcome to {currentPlan.name}!
              </h2>
              <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
                Your high-speed storage quota of <strong className="text-slate-900">{currentPlan.storage}</strong> has been instantly unlocked.
              </p>
            </div>

            <div className="w-full bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Order Reference:</span>
                <span className="font-mono font-bold text-slate-900">{activeOrderId}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Plan Tier:</span>
                <span className="font-bold text-slate-900">{currentPlan.name} ({activeCycle})</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total Paid:</span>
                <span className="font-bold text-emerald-600">{formattedPrice}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Room Retention:</span>
                <span className="font-bold text-slate-900">{currentPlan.retention}</span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Go to Dashboard & Transfer Files</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* ========================================================================= */
          /* PRODUCTION CHECKOUT FORM */
          /* ========================================================================= */
          <div className="p-6 sm:p-8 flex flex-col space-y-5 overflow-y-auto">
            {/* Header with Security Badge & Currency Toggle */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>256-Bit SSL Encrypted Checkout</span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  Upgrade Subscription
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Instant activation with zero downtime.
                </p>
              </div>

              {/* Currency Selector (USD $ / INR ₹) */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    currency === 'USD' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  USD ($)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('INR')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    currency === 'INR' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  INR (₹)
                </button>
              </div>
            </div>

            {/* Plan Tier Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['pro', 'business', 'agency', 'enterprise'] as const).map((pid) => {
                const p = PLANS[pid];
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

            {/* Billing Interval (Monthly / Yearly) */}
            <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-700">Billing Cycle:</span>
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

            {/* Selected Plan Summary Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    Selected Tier
                  </span>
                  <h3 className="text-lg font-black text-white mt-1">{currentPlan.name}</h3>
                  <p className="text-xs text-slate-300 mt-0.5">{currentPlan.tag}</p>
                </div>

                <div className="text-right">
                  <div className="text-2xl font-black text-white">{formattedPrice}</div>
                  <span className="text-[10px] text-slate-400">/ {activeCycle}</span>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span>Storage: <strong className="text-sky-300 font-bold">{currentPlan.storage}</strong></span>
                <span>Retention: <strong className="text-emerald-300 font-bold">{currentPlan.retention}</strong></span>
              </div>
            </div>

            {/* Professional Payment Method Tabs */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Payment Method
                </span>
                <span className="text-[11px] text-slate-400">Select preferred method</span>
              </div>

              {/* 4 Clean Payment Option Tabs */}
              <div className="grid grid-cols-4 gap-2">
                {/* 1. Cards */}
                <button
                  type="button"
                  onClick={() => setActiveMethod('card')}
                  className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    activeMethod === 'card'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20 text-slate-900 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <CreditCard className={`w-4 h-4 ${activeMethod === 'card' ? 'text-sky-600' : 'text-slate-500'}`} />
                  <span className="text-[11px]">Cards</span>
                </button>

                {/* 2. UPI */}
                <button
                  type="button"
                  onClick={() => setActiveMethod('upi')}
                  className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    activeMethod === 'upi'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20 text-slate-900 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <Smartphone className={`w-4 h-4 ${activeMethod === 'upi' ? 'text-indigo-600' : 'text-slate-500'}`} />
                  <span className="text-[11px]">UPI</span>
                </button>

                {/* 3. NetBanking */}
                <button
                  type="button"
                  onClick={() => setActiveMethod('netbanking')}
                  className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    activeMethod === 'netbanking'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20 text-slate-900 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <Building className={`w-4 h-4 ${activeMethod === 'netbanking' ? 'text-amber-600' : 'text-slate-500'}`} />
                  <span className="text-[11px] truncate">NetBanking</span>
                </button>

                {/* 4. Wallets */}
                <button
                  type="button"
                  onClick={() => setActiveMethod('wallet')}
                  className={`p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    activeMethod === 'wallet'
                      ? 'bg-sky-50/70 border-sky-500 ring-2 ring-sky-500/20 text-slate-900 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-medium'
                  }`}
                >
                  <Wallet className={`w-4 h-4 ${activeMethod === 'wallet' ? 'text-emerald-600' : 'text-slate-500'}`} />
                  <span className="text-[11px]">Wallets</span>
                </button>
              </div>
            </div>

            {/* Dynamic Method Form Body */}
            <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/90 space-y-3">
              {/* ------------------- CARD FORM ------------------- */}
              {activeMethod === 'card' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                      <span>Credit or Debit Card</span>
                    </span>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                      {cardBrand ? (
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">{cardBrand}</span>
                      ) : (
                        <span>Visa &bull; Mastercard &bull; AMEX &bull; RuPay</span>
                      )}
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
                </div>
              )}

              {/* ------------------- UPI FORM ------------------- */}
              {activeMethod === 'upi' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Instant UPI Payment</span>
                    </span>
                    <div className="inline-flex bg-slate-200 p-0.5 rounded-lg text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setUpiMode('id')}
                        className={`px-2 py-0.5 rounded ${upiMode === 'id' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                      >
                        UPI ID / VPA
                      </button>
                      <button
                        type="button"
                        onClick={() => setUpiMode('qr')}
                        className={`px-2 py-0.5 rounded ${upiMode === 'qr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                      >
                        QR Code
                      </button>
                    </div>
                  </div>

                  {upiMode === 'id' ? (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">UPI ID / Virtual Payment Address</label>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="username@okhdfcbank or 9876543210@paytm"
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 outline-none focus:border-slate-900"
                      />
                      <div className="flex items-center gap-1.5 mt-2 text-[10px] text-slate-500">
                        <span>Popular handles:</span>
                        {['@okhdfcbank', '@okicici', '@paytm', '@ybl'].map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => setUpiId((prev) => (prev ? prev.split('@')[0] + h : 'user' + h))}
                            className="px-1.5 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 transition-colors cursor-pointer"
                          >
                            {h}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col items-center text-center">
                      <div className="w-28 h-28 bg-slate-900 rounded-xl flex items-center justify-center text-white mb-2">
                        <QrCode className="w-16 h-16 text-sky-400" />
                      </div>
                      <span className="text-xs font-bold text-slate-800">Dynamic Payment QR</span>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Clicking Pay will generate an instant QR code to scan with any UPI App (GPay, PhonePe, Paytm).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ------------------- NETBANKING FORM ------------------- */}
              {activeMethod === 'netbanking' && (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-amber-600" />
                    <span>Select Bank for Direct Transfer</span>
                  </span>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {POPULAR_BANKS.map((b) => (
                      <button
                        key={b.code}
                        type="button"
                        onClick={() => setSelectedBank(b.code)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedBank === b.code
                            ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20 text-slate-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs truncate">{b.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ------------------- WALLET FORM ------------------- */}
              {activeMethod === 'wallet' && (
                <div className="space-y-3">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Select Digital Wallet</span>
                  </span>

                  <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
                    {POPULAR_WALLETS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setSelectedWallet(w.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                          selectedWallet === w.id
                            ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20 text-slate-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs">{w.name}</span>
                        {selectedWallet === w.id && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Billing Email Input (Common for all methods for invoice receipt) */}
              <div className="pt-2 border-t border-slate-200">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Billing Email (for receipt & invoice)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 outline-none focus:border-slate-900"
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
                      Verify Transaction Status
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
                    <span>Pay {formattedPrice} & Activate {currentPlan.name}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-3 text-[10px] text-slate-400 pt-1">
                <span>🔒 PCI-DSS Certified</span>
                <span>&bull;</span>
                <span>🛡️ 256-Bit SSL Encryption</span>
                <span>&bull;</span>
                <span>⚡ Instant Quota Activation</span>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
