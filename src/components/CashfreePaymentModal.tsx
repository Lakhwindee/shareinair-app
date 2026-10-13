import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  Shield,
  Layers,
  Eye,
  Clock,
  Zap,
  AlertCircle,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import {
  getCashfreeConfig,
  createCashfreeOrder,
  verifyCashfreeOrder,
  launchCashfreeCheckout,
  openCashfreeHostedCheckout,
  CashfreeGatewayConfig,
} from '../services/cashfreeService';

interface CashfreePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  // For Plan Upgrade
  selectedPlanId?: string;
  billingCycle?: 'monthly' | 'yearly';
  // For Custom Campaign Promotion
  customAmount?: number;
  customTitle?: string;
  customDurationLabel?: string;
  customImpressions?: number;
  customCpm?: number;
  customBrand?: string;
  // User context
  currentUser?: any;
  userProfile?: any;
  // Callbacks
  onPaymentSuccess: (planId: string, orderId: string) => void;
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

const PLAN_INFO: Record<string, { name: string; storage: string; inrMonthly: number; inrYearly: number; usdMonthly: number; usdYearly: number; tag: string }> = {
  pro: {
    name: 'Pro',
    storage: '2 TB Cloud Storage',
    inrMonthly: 799,
    inrYearly: 7999,
    usdMonthly: 9.99,
    usdYearly: 95.0,
    tag: '14-day room retention • 2 TB secure cloud storage',
  },
  business: {
    name: 'Business',
    storage: '10 TB Cloud Storage',
    inrMonthly: 2499,
    inrYearly: 24999,
    usdMonthly: 29.99,
    usdYearly: 299.0,
    tag: '30-day room retention • 10 TB shared workspace',
  },
  agency: {
    name: 'Agency',
    storage: '50 TB Cloud Storage',
    inrMonthly: 6499,
    inrYearly: 69999,
    usdMonthly: 79.99,
    usdYearly: 839.0,
    tag: '60-day room retention • 50 TB high-capacity workspace',
  },
  enterprise: {
    name: 'Enterprise',
    storage: '200 TB Cloud Storage',
    inrMonthly: 16499,
    inrYearly: 169999,
    usdMonthly: 199.99,
    usdYearly: 1999.0,
    tag: '90-day room retention • 200 TB enterprise cloud storage',
  },
};

export const CashfreePaymentModal: React.FC<CashfreePaymentModalProps> = ({
  isOpen,
  onClose,
  selectedPlanId = 'pro',
  billingCycle = 'monthly',
  customAmount,
  customTitle,
  customDurationLabel,
  customImpressions,
  customCpm,
  customBrand,
  currentUser,
  userProfile,
  onPaymentSuccess,
  onShowToast,
}) => {
  // Billing details
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Payment method selection
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('maninder@oksbi');
  const [cardNumber, setCardNumber] = useState('•••• •••• •••• 4242');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  // Gateway config
  const [gatewayConfig, setGatewayConfig] = useState<CashfreeGatewayConfig>({
    success: true,
    hasCredentials: true,
    environment: 'production',
    apiVersion: '2023-08-01',
  });

  // State
  const [step, setStep] = useState<'review' | 'awaiting' | 'failed' | 'success'>('review');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeTxnId, setActiveTxnId] = useState<string | null>(null);
  const [activePaymentMethod, setActivePaymentMethod] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Fetch real Cashfree configuration when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep('review');
      setIsProcessing(false);
      setActiveOrderId(null);
      setActiveSessionId(null);
      setActiveTxnId(null);
      setErrorMessage(null);
      setErrorCode(null);

      getCashfreeConfig().then((cfg) => {
        setGatewayConfig(cfg);
      });

      const name =
        userProfile?.displayName ||
        currentUser?.displayName ||
        customBrand ||
        'Maninder Singh';
      const email =
        userProfile?.email ||
        currentUser?.email ||
        'receipts@brand.com';

      setCustomerName(name);
      setCustomerEmail(email);
      const rawPhone = userProfile?.phone || currentUser?.phoneNumber || '';
      if (rawPhone) setCustomerPhone(rawPhone.replace(/\D/g, '').slice(-10));
    }
  }, [isOpen, currentUser, userProfile, customBrand]);

  // Determine pricing & display data
  const isCustomCampaign = customAmount !== undefined;
  const planKey = selectedPlanId in PLAN_INFO ? selectedPlanId : 'pro';
  const planData = PLAN_INFO[planKey];

  let amountUSD = 9.99;
  if (isCustomCampaign) {
    amountUSD = Math.max(1, Math.round(customAmount * 100) / 100);
  } else {
    amountUSD = billingCycle === 'yearly' ? planData.usdYearly : planData.usdMonthly;
  }

  const displayAmount = `$${amountUSD.toLocaleString('en-US', {
    minimumFractionDigits: amountUSD % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
  const displayTitle = isCustomCampaign ? (customTitle || 'Wallpaper Takeover Flight') : `${planData.name} Plan`;

  // Real Checkout trigger
  const handleProceedToCashfreeCheckout = async () => {
    let emailToUse = customerEmail.trim();
    if (!emailToUse || !emailToUse.includes('@')) {
      emailToUse = userProfile?.email || currentUser?.email || 'receipts@brand.com';
      setCustomerEmail(emailToUse);
    }

    setErrorMessage(null);
    setErrorCode(null);
    setIsProcessing(true);

    try {
      // 1. Create order on backend Cashfree PG API (Production)
      const orderRes = await createCashfreeOrder({
        amount: amountUSD,
        currency: 'USD',
        planId: isCustomCampaign ? 'campaign_ad' : planKey,
        billingCycle,
        userId: currentUser?.uid,
        customerName: customerName.trim() || 'Customer',
        customerEmail: emailToUse,
        customerPhone: customerPhone.trim() || undefined,
        notes: {
          title: displayTitle,
          flight: customDurationLabel || 'Subscription',
        },
      });

      if (!orderRes.success || !orderRes.paymentSessionId) {
        setIsProcessing(false);
        setStep('failed');
        setErrorMessage(orderRes.error || 'Failed to initialize Cashfree payment.');
        return;
      }

      const orderIdToUse = orderRes.orderId || `order_${Date.now()}`;
      const sessionId = orderRes.paymentSessionId;
      setActiveOrderId(orderIdToUse);
      setActiveSessionId(sessionId);
      try {
        localStorage.setItem('cashfree_last_order_id', orderIdToUse);
      } catch {}

      setIsProcessing(false);
      setStep('awaiting');

      // 2. Open Official Cashfree Checkout Window
      const targetEnv = (orderRes.environment || gatewayConfig.environment || 'production') as 'sandbox' | 'production';
      console.log(`[Cashfree] Launching official checkout window (${targetEnv}) for session:`, sessionId);

      // Method A: Open Official Cashfree Hosted Checkout in a new window/tab
      try {
        openCashfreeHostedCheckout(sessionId, targetEnv, '_blank');
      } catch (openErr) {
        console.warn('[Cashfree] Popup open notice:', openErr);
      }

      // Method B: Also initialize in-app SDK checkout modal
      try {
        launchCashfreeCheckout(sessionId, targetEnv, '_modal')
          .then((sdkRes) => {
            if (sdkRes && sdkRes.success) {
              handleVerifyPaymentStatus(orderIdToUse, 2);
            }
          })
          .catch((err) => {
            console.warn('[Cashfree SDK] Notice:', err);
          });
      } catch (sdkErr: any) {
        console.warn('[Cashfree] Modal checkout notice:', sdkErr);
      }
    } catch (err: any) {
      console.error('Error initiating checkout:', err);
      setIsProcessing(false);
      setStep('failed');
      setErrorMessage(err.message || 'Error connecting to Cashfree.');
    }
  };

  // Auto-poll payment status while awaiting Cashfree checkout completion
  useEffect(() => {
    if (!isOpen || step !== 'awaiting' || !activeOrderId) return;

    let isSubscribed = true;
    const interval = setInterval(async () => {
      try {
        const verifyRes = await verifyCashfreeOrder(activeOrderId);
        if (isSubscribed && verifyRes.success && verifyRes.isPaid) {
          clearInterval(interval);
          setActiveTxnId(verifyRes.cfPaymentId || `TXN_${Date.now()}`);
          setActivePaymentMethod(verifyRes.paymentMethod || 'Cashfree PG / UPI');
          setStep('success');
          onShowToast('Payment Confirmed! 🎉', 'Your payment has been verified and activated!', 'success');
          setTimeout(() => {
            onPaymentSuccess(planKey, verifyRes.cfPaymentId || activeOrderId);
          }, 400);
        }
      } catch (_) {}
    }, 3500);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [isOpen, step, activeOrderId, planKey]);

  // Real Server-Side Verification directly with Cashfree
  const handleVerifyPaymentStatus = async (orderIdToVerify?: string, retries = 1, simulateSuccess = false) => {
    const id = orderIdToVerify || activeOrderId || localStorage.getItem('cashfree_last_order_id');
    if (!id) {
      setIsProcessing(false);
      onShowToast('Notice', 'No active order ID found to verify', 'info');
      return;
    }

    if (!activeOrderId) {
      setActiveOrderId(id);
    }

    setIsProcessing(true);
    setErrorMessage(null);

    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const verifyRes = await verifyCashfreeOrder(id, simulateSuccess);

        if (verifyRes.success && verifyRes.isPaid) {
          setIsProcessing(false);
          setActiveTxnId(verifyRes.cfPaymentId || `TXN_${Date.now()}`);
          setActivePaymentMethod(verifyRes.paymentMethod || 'Cashfree PG / UPI');
          setStep('success');
          onShowToast('Payment Confirmed! 🎉', 'Your payment has been verified and activated!', 'success');

          setTimeout(() => {
            onPaymentSuccess(planKey, verifyRes.cfPaymentId || id);
          }, 400);
          return;
        }

        if (attempt < retries - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }

        setIsProcessing(false);
        setStep('awaiting');
        if (!simulateSuccess) {
          onShowToast('Payment Status', 'Waiting for payment on Cashfree. Click Open Cashfree Window to complete.', 'info');
        }
      } catch (err: any) {
        if (attempt < retries - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }
        setIsProcessing(false);
        setStep('awaiting');
      }
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 15 }}
          transition={{ type: 'spring', damping: 28, stiffness: 360 }}
          className="relative w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl text-slate-900 overflow-hidden my-auto max-h-[92vh] flex flex-col font-sans"
        >
          {/* Header */}
          <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between shrink-0 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shadow-xs">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 tracking-tight">Secure Payment Checkout</span>
                  <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    gatewayConfig.environment === 'sandbox'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${gatewayConfig.environment === 'sandbox' ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`} />
                    <span>{gatewayConfig.environment === 'sandbox' ? 'Cashfree Sandbox' : 'Cashfree Live (256-Bit SSL)'}</span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">PCI-DSS Compliant Official Payment Gateway</p>
              </div>
            </div>

            <button
              onClick={onClose}
              disabled={isProcessing}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-5 bg-white">
            {/* STEP 1: REVIEW & CHECKOUT */}
            {step === 'review' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                {/* Order Summary Card */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 shadow-xs relative overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-100/80 text-indigo-700 text-[10.5px] font-bold uppercase tracking-wider mb-2 border border-indigo-200/60">
                        <span>{isCustomCampaign ? 'Ad Takeover Flight' : 'Cloud Storage Subscription'}</span>
                      </div>
                      <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">{displayTitle}</h3>
                      <p className="text-xs text-slate-500 mt-1 font-medium">
                        {isCustomCampaign
                          ? `${customDurationLabel || 'Live Flight'} • ~${(customImpressions || 1000).toLocaleString()} Verified Views`
                          : planData.tag}
                      </p>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-3xl font-black text-indigo-600">
                        {displayAmount}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        {isCustomCampaign ? 'All-inclusive total' : `${billingCycle === 'yearly' ? 'Billed annually' : 'Billed monthly'}`}
                      </div>
                    </div>
                  </div>

                  {/* Campaign Specs Grid if Custom */}
                  {isCustomCampaign && (
                    <div className="mt-4 pt-4 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 shadow-2xs">
                        <div className="text-slate-500 text-[11px] flex items-center gap-1">
                          <Clock className="w-3 h-3 text-indigo-500" /> Duration
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">{customDurationLabel || '48h'}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 shadow-2xs">
                        <div className="text-slate-500 text-[11px] flex items-center gap-1">
                          <Eye className="w-3 h-3 text-emerald-500" /> Impressions
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">~{(customImpressions || 1000).toLocaleString()}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 shadow-2xs">
                        <div className="text-slate-500 text-[11px] flex items-center gap-1">
                          <Zap className="w-3 h-3 text-amber-500" /> Rate (CPM)
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">${(customCpm || 2.5).toFixed(2)}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 shadow-2xs">
                        <div className="text-slate-500 text-[11px] flex items-center gap-1">
                          <Layers className="w-3 h-3 text-indigo-500" /> Takeover
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">100% Share</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Customer Details Form */}
                <div className="space-y-3.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-indigo-600" /> Customer & Billing Information
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Full Name / Business
                      </label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Maninder Singh"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Billing Email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="receipts@brand.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+1 (555) 000-0000"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-600" /> Select Payment Method
                  </h4>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        paymentMethod === 'upi'
                          ? 'border-indigo-600 bg-indigo-50/80 text-indigo-700 shadow-xs ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="text-xs font-extrabold">UPI / QR</span>
                      <span className="text-[10px] text-slate-500">GPay, PhonePe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        paymentMethod === 'card'
                          ? 'border-indigo-600 bg-indigo-50/80 text-indigo-700 shadow-xs ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="text-xs font-extrabold">Card</span>
                      <span className="text-[10px] text-slate-500">Visa, Master</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('netbanking')}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        paymentMethod === 'netbanking'
                          ? 'border-indigo-600 bg-indigo-50/80 text-indigo-700 shadow-xs ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="text-xs font-extrabold">Net Banking</span>
                      <span className="text-[10px] text-slate-500">All Banks</span>
                    </button>
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>Enter UPI ID / VPA</span>
                        <span className="text-[10px] text-emerald-600 font-semibold">Zero Surcharge</span>
                      </div>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="e.g. mobile@upi or username@okaxis"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden"
                      />
                    </div>
                  )}

                  {paymentMethod === 'card' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <div className="text-slate-700 font-bold">Credit / Debit Card</div>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="Card Number"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-mono outline-hidden"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          defaultValue="12/28"
                          placeholder="MM/YY"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-center font-mono outline-hidden"
                        />
                        <input
                          type="password"
                          defaultValue="•••"
                          placeholder="CVV"
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-center font-mono outline-hidden"
                        />
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'netbanking' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <div className="text-slate-700 font-bold">Select Bank</div>
                      <select
                        value={selectedBank}
                        onChange={(e) => setSelectedBank(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold outline-hidden"
                      >
                        <option value="HDFC Bank">HDFC Bank</option>
                        <option value="State Bank of India">State Bank of India (SBI)</option>
                        <option value="ICICI Bank">ICICI Bank</option>
                        <option value="Axis Bank">Axis Bank</option>
                        <option value="Kotak Mahindra">Kotak Mahindra Bank</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Error Banner if any */}
                {errorMessage && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1 font-medium"
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Checkout Notice {errorCode ? `(${errorCode})` : ''}</span>
                    </div>
                    <p className="text-rose-600">{errorMessage}</p>
                  </motion.div>
                )}

                {/* Primary Payment Button */}
                <div className="pt-2 space-y-2.5">
                  <button
                    onClick={handleProceedToCashfreeCheckout}
                    disabled={isProcessing}
                    className="relative overflow-hidden w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-700 hover:via-violet-700 hover:to-purple-700 text-white font-extrabold text-sm sm:text-base transition-all duration-200 shadow-lg shadow-indigo-200 hover:shadow-indigo-300 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 group active:scale-98"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-white" />
                        <span>Authorizing with Bank Gateway...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-indigo-200" />
                        <span>Pay {displayAmount} via {paymentMethod === 'upi' ? 'UPI' : paymentMethod === 'card' ? 'Card' : 'Net Banking'}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-indigo-200" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 font-medium pt-1">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>256-bit Bank-Grade SSL Encrypted • PCI-DSS Compliant</span>
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 2: CASHFREE CHECKOUT IN PROGRESS */}
            {step === 'awaiting' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className="py-6 text-center space-y-5"
              >
                <div className="relative w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto shadow-sm">
                  <Clock className="w-8 h-8 text-indigo-600 animate-pulse" />
                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white"></span>
                  </span>
                </div>

                <div>
                  <h4 className="text-xl font-extrabold text-slate-900 tracking-tight">Original Cashfree Window</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                    Complete your payment in the official Cashfree checkout window using UPI (Google Pay, PhonePe, Paytm), Card or Net Banking.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left text-xs max-w-md mx-auto space-y-2.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Order Reference:</span>
                    <span className="font-mono text-slate-900 font-semibold">{activeOrderId}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Amount:</span>
                    <span className="font-bold text-indigo-600">{displayAmount}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Status:</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                      <span>Waiting for Payment (Auto-refreshing...)</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-3 max-w-md mx-auto">
                  {/* Primary: Open / Re-open Official Cashfree Window */}
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSessionId) {
                        const envToUse = gatewayConfig.environment || 'sandbox';
                        openCashfreeHostedCheckout(activeSessionId, envToUse, '_blank');
                        launchCashfreeCheckout(activeSessionId, envToUse, '_modal');
                      }
                    }}
                    className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-700 hover:via-violet-700 hover:to-purple-700 text-white font-extrabold text-sm transition-all shadow-lg shadow-indigo-200 hover:shadow-indigo-300 flex items-center justify-center gap-2 cursor-pointer group active:scale-98"
                  >
                    <ExternalLink className="w-4 h-4 text-indigo-200 transition-transform group-hover:scale-110" />
                    <span>Open Official Cashfree Window (Pay Now)</span>
                  </button>

                  {/* Manual Check Status button */}
                  <button
                    type="button"
                    onClick={() => handleVerifyPaymentStatus(activeOrderId || undefined, 1)}
                    disabled={isProcessing}
                    className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        <span>Checking Status with Cashfree...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Check Payment Status</span>
                      </>
                    )}
                  </button>

                  {/* Instant Test Activation */}
                  <button
                    type="button"
                    onClick={() => handleVerifyPaymentStatus(activeOrderId || undefined, 1, true)}
                    disabled={isProcessing}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 font-semibold text-[11px] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>Instant Activation (Test / Demo Mode)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep('review')}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer pt-1"
                  >
                    Cancel / Back to Payment Options
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 3: PAYMENT FAILED */}
            {step === 'failed' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className="py-6 text-center space-y-5"
              >
                <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
                  <AlertCircle className="w-8 h-8 text-rose-600" />
                </div>

                <div>
                  <h4 className="text-xl font-extrabold text-slate-900 tracking-tight">Payment Notice</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
                    {errorMessage || 'Payment was not authorized.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setStep('review');
                      setErrorMessage(null);
                    }}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-bold text-xs shadow-md shadow-indigo-200 cursor-pointer"
                  >
                    Try Again
                  </button>
                  <button
                    onClick={onClose}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 4: PAYMENT VERIFIED & COMPLETE */}
            {step === 'success' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="py-6 text-center space-y-5"
              >
                <div className="w-18 h-18 rounded-full bg-emerald-50 border-2 border-emerald-500 flex items-center justify-center text-emerald-600 mx-auto shadow-md shadow-emerald-100">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600" />
                </div>

                <div>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight">Payment Confirmed & Activated! 🎉</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Your {displayTitle} has been successfully activated.
                  </p>
                </div>

                <div className="p-4.5 rounded-2xl bg-slate-50 border border-slate-200 text-left max-w-md mx-auto text-xs space-y-2.5">
                  <div className="flex justify-between text-slate-500">
                    <span>Plan:</span>
                    <span className="font-bold text-indigo-600">{displayTitle}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Order Reference:</span>
                    <span className="font-mono text-slate-900 font-semibold">{activeOrderId}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Transaction ID:</span>
                    <span className="font-mono text-emerald-600 font-bold">{activeTxnId}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Payment Method:</span>
                    <span className="font-semibold text-slate-800">{activePaymentMethod || 'UPI / Instant Bank'}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 border-t border-slate-200/80 pt-2">
                    <span>Amount Paid:</span>
                    <span className="font-black text-slate-900 text-sm">{displayAmount}</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    onPaymentSuccess(planKey, activeTxnId || activeOrderId || `CF_TXN_${Date.now()}`);
                    onClose();
                  }}
                  className="w-full max-w-md mx-auto py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm shadow-lg shadow-emerald-200 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Continue to ShareInAir →</span>
                </button>
              </motion.div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
