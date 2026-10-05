import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  ExternalLink,
  Shield,
  Layers,
  Eye,
  Clock,
  Zap,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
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
    name: 'Pro Creator',
    storage: '2 TB High-Speed Storage',
    inrMonthly: 799,
    inrYearly: 7999,
    usdMonthly: 9.99,
    usdYearly: 95.0,
    tag: '30-Day Room Persistence • 2TB Vault',
  },
  business: {
    name: 'Studio / Business',
    storage: '10 TB Ultra Cloud',
    inrMonthly: 2499,
    inrYearly: 24999,
    usdMonthly: 29.99,
    usdYearly: 299.0,
    tag: '60-Day Persistence • Multi-Creator Access',
  },
  agency: {
    name: 'Agency Mega',
    storage: '50 TB Scalable Storage',
    inrMonthly: 6499,
    inrYearly: 69999,
    usdMonthly: 79.99,
    usdYearly: 839.0,
    tag: '90-Day Persistence • Dedicated Endpoints',
  },
  enterprise: {
    name: 'Enterprise Ultra',
    storage: '200 TB Max Capacity',
    inrMonthly: 16499,
    inrYearly: 169999,
    usdMonthly: 199.99,
    usdYearly: 1999.0,
    tag: 'Unlimited Duration • Dedicated Cloud CDN',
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
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://shareinair.com';

  const handleCopyDomain = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(currentOrigin);
      setCopiedDomain(true);
      onShowToast('Domain Copied', `${currentOrigin} copied to clipboard!`, 'info');
      setTimeout(() => setCopiedDomain(false), 3000);
    }
  };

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
        '';
      const email =
        userProfile?.email ||
        currentUser?.email ||
        '';

      if (name) setCustomerName(name);
      if (email) setCustomerEmail(email);
      const rawPhone = userProfile?.phone || currentUser?.phoneNumber || '';
      if (rawPhone) setCustomerPhone(rawPhone.replace(/\D/g, '').slice(-10));
    }
  }, [isOpen, currentUser, userProfile, customBrand]);

  if (!isOpen) return null;

  // Determine pricing & display data
  const isCustomCampaign = customAmount !== undefined;
  const planKey = selectedPlanId in PLAN_INFO ? selectedPlanId : 'pro';
  const planData = PLAN_INFO[planKey];

  let amountINR = 799;
  if (isCustomCampaign) {
    amountINR = Math.max(1, Math.round(customAmount));
  } else {
    amountINR = billingCycle === 'yearly' ? planData.inrYearly : planData.inrMonthly;
  }

  const displayAmount = `₹${amountINR.toLocaleString('en-IN')}`;
  const displayTitle = isCustomCampaign ? (customTitle || 'Wallpaper Takeover Flight') : `${planData.name} Plan`;

  // Real Cashfree Checkout trigger
  const handleProceedToCashfreeCheckout = async (target: '_modal' | '_blank' = '_modal') => {
    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      onShowToast('Missing Email', 'Please enter a valid billing email address', 'error');
      return;
    }

    setErrorMessage(null);
    setErrorCode(null);
    setIsProcessing(true);

    try {
      // 1. Create real order on Cashfree server API
      const orderRes = await createCashfreeOrder({
        amount: amountINR,
        currency: 'INR',
        planId: isCustomCampaign ? 'campaign_ad' : planKey,
        billingCycle,
        userId: currentUser?.uid,
        customerName: customerName.trim() || 'Customer',
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim() || undefined,
        notes: {
          title: displayTitle,
          flight: customDurationLabel || 'Subscription',
        },
      });

      if (!orderRes.success || !orderRes.orderId || !orderRes.paymentSessionId) {
        setIsProcessing(false);
        setStep('failed');
        setErrorMessage(orderRes.error || 'Failed to initialize Cashfree payment order.');
        setErrorCode(orderRes.code || 'ORDER_INIT_FAILED');
        return;
      }

      setActiveOrderId(orderRes.orderId);
      setActiveSessionId(orderRes.paymentSessionId);

      // If user chose to open in a new tab:
      if (target === '_blank') {
        openCashfreeHostedCheckout(orderRes.paymentSessionId, gatewayConfig.environment, '_blank');
        setIsProcessing(false);
        setStep('awaiting');
        onShowToast('Cashfree Checkout Opened', 'Complete payment in the new Cashfree tab. When done, click "Verify Payment".', 'info');
        return;
      }

      // 2. Open Cashfree Official JS SDK Checkout Modal
      const checkoutResult = await launchCashfreeCheckout(
        orderRes.paymentSessionId,
        gatewayConfig.environment,
        '_modal'
      );

      // 3. User completed or closed the modal: verify with server API
      if (checkoutResult.success) {
        await handleVerifyPaymentStatus(orderRes.orderId);
      } else if (checkoutResult.cancelled) {
        setIsProcessing(false);
        setStep('awaiting');
        onShowToast('Checkout Closed', 'You can finish payment in Cashfree or verify status when done.', 'info');
      } else {
        setIsProcessing(false);
        // Show real Cashfree SDK error
        setErrorMessage(checkoutResult.error || 'Cashfree checkout encountered an issue.');
        setStep('awaiting');
      }
    } catch (err: any) {
      console.error('Error initiating Cashfree checkout:', err);
      setIsProcessing(false);
      setStep('failed');
      setErrorMessage(err.message || 'Error connecting to Cashfree API');
    }
  };

  // Real Server-Side Verification directly with Cashfree
  const handleVerifyPaymentStatus = async (orderIdToVerify?: string) => {
    const id = orderIdToVerify || activeOrderId;
    if (!id) {
      onShowToast('Error', 'No active order ID found to verify', 'error');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const verifyRes = await verifyCashfreeOrder(id);

      if (verifyRes.success && verifyRes.isPaid) {
        setIsProcessing(false);
        setActiveTxnId(verifyRes.cfPaymentId || `CF_${Date.now()}`);
        setActivePaymentMethod(verifyRes.paymentMethod || 'Cashfree PG');
        setStep('success');
        onShowToast('Payment Confirmed! 🎉', 'Your Cashfree transaction has been verified by the server.', 'success');

        // Apply plan upgrade callback
        setTimeout(() => {
          onPaymentSuccess(planKey, verifyRes.cfPaymentId || id);
        }, 500);
      } else {
        setIsProcessing(false);
        // Show actual Cashfree state
        if (verifyRes.status === 'FAILED') {
          setStep('failed');
          setErrorMessage(verifyRes.error || 'Cashfree reported payment failure.');
        } else if (verifyRes.status === 'CANCELLED') {
          setStep('failed');
          setErrorMessage('Payment was cancelled or dropped by user.');
        } else {
          // Still pending
          setStep('awaiting');
          onShowToast('Payment Pending', verifyRes.error || 'Payment not completed yet on Cashfree.', 'info');
        }
      }
    } catch (err: any) {
      setIsProcessing(false);
      setStep('failed');
      setErrorMessage(err.message || 'Error verifying order status with server');
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl text-white overflow-hidden my-auto max-h-[92vh] flex flex-col font-sans"
        >
          {/* Top Brand Bar */}
          <div className="px-6 py-4 bg-slate-950/90 border-b border-slate-800/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-md">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tracking-wide text-white">CASHFREE PAYMENTS</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      gatewayConfig.environment === 'production'
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {gatewayConfig.environment.toUpperCase()}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">Official Server-Verified Payment Gateway</p>
              </div>
            </div>

            <button
              onClick={onClose}
              disabled={isProcessing}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Content Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-5">
            {/* STEP 1: REVIEW & CHECKOUT */}
            {step === 'review' && (
              <div className="space-y-5">
                {/* Order Summary Card */}
                <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800/90 relative overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-sky-500/10 text-sky-400 text-[11px] font-bold uppercase tracking-wider mb-2 border border-sky-500/20">
                        {isCustomCampaign ? 'Ad Takeover Flight' : 'Cloud Storage Subscription'}
                      </div>
                      <h3 className="text-xl font-black text-white">{displayTitle}</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        {isCustomCampaign
                          ? `${customDurationLabel || 'Live Flight'} • ~${(customImpressions || 1000).toLocaleString()} Verified Views`
                          : planData.tag}
                      </p>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-3xl font-black text-emerald-400 tracking-tight">{displayAmount}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {isCustomCampaign ? 'All-inclusive total' : `${billingCycle === 'yearly' ? 'Billed annually' : 'Billed monthly'}`}
                      </div>
                    </div>
                  </div>

                  {/* Campaign Specs Grid */}
                  {isCustomCampaign && (
                    <div className="mt-4 pt-4 border-t border-slate-800/60 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/50">
                        <div className="text-slate-400 text-[11px] flex items-center gap-1">
                          <Clock className="w-3 h-3 text-sky-400" /> Duration
                        </div>
                        <div className="font-bold text-white mt-0.5">{customDurationLabel || '48h'}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/50">
                        <div className="text-slate-400 text-[11px] flex items-center gap-1">
                          <Eye className="w-3 h-3 text-emerald-400" /> Impressions
                        </div>
                        <div className="font-bold text-white mt-0.5">~{(customImpressions || 1000).toLocaleString()}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/50">
                        <div className="text-slate-400 text-[11px] flex items-center gap-1">
                          <Zap className="w-3 h-3 text-amber-400" /> Rate (CPM)
                        </div>
                        <div className="font-bold text-white mt-0.5">${(customCpm || 2.5).toFixed(2)}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/50">
                        <div className="text-slate-400 text-[11px] flex items-center gap-1">
                          <Layers className="w-3 h-3 text-indigo-400" /> Takeover
                        </div>
                        <div className="font-bold text-white mt-0.5">100% Share</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Customer Details Form */}
                <div className="space-y-3.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-sky-400" /> Customer & Billing Information
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Full Name / Business
                      </label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Maninder Singh"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-hidden focus:border-sky-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Billing Email <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="receipts@brand.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-hidden focus:border-sky-500 transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Mobile Number
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">+91</span>
                        <input
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="9876543210"
                          maxLength={10}
                          className="w-full pl-11 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-hidden focus:border-sky-500 transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Domain Whitelisting Guidance (for Cashfree Production) */}
                {gatewayConfig.environment === 'production' && (
                  <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-amber-300 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Cashfree Production Whitelisting</span>
                      </div>
                      <a
                        href="https://merchant.cashfree.com/merchants/developers/whitelisting"
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-400 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <span>Cashfree Dashboard</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed">
                      Cashfree Production requires caller domains to be whitelisted under <em>Developers &gt; Whitelisting</em>.
                    </p>
                    <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="font-mono text-sky-300 truncate max-w-xs text-[11px]">{currentOrigin}</span>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Error Banner if any */}
                {errorMessage && (
                  <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-300 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                      <span>Cashfree Error {errorCode ? `(${errorCode})` : ''}</span>
                    </div>
                    <p className="text-rose-200">{errorMessage}</p>
                  </div>
                )}

                {/* Primary Payment Trigger */}
                <div className="space-y-2.5 pt-1">
                  <button
                    onClick={() => handleProceedToCashfreeCheckout('_modal')}
                    disabled={isProcessing}
                    className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-600 to-sky-600 hover:from-sky-400 hover:to-indigo-500 text-white font-extrabold text-sm sm:text-base transition-all shadow-lg shadow-sky-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Connecting to Cashfree Gateway...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Pay {displayAmount} via Cashfree</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleProceedToCashfreeCheckout('_blank')}
                    disabled={isProcessing}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                    <span>Open Cashfree Checkout in New Window</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: AWAITING PAYMENT VERIFICATION */}
            {step === 'awaiting' && (
              <div className="py-6 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto animate-pulse">
                  <Clock className="w-7 h-7" />
                </div>

                <div>
                  <h4 className="text-xl font-black text-white">Cashfree Payment in Progress</h4>
                  <p className="text-xs text-slate-300 mt-1 max-w-sm mx-auto">
                    Please complete payment in the Cashfree checkout window. Once done, verify payment below.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left text-xs max-w-md mx-auto space-y-2">
                  <div className="flex justify-between text-slate-400">
                    <span>Order Reference:</span>
                    <span className="font-mono text-white">{activeOrderId}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Amount:</span>
                    <span className="font-bold text-white">{displayAmount}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Environment:</span>
                    <span className="font-mono uppercase text-sky-400">{gatewayConfig.environment}</span>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-300 text-left max-w-md mx-auto">
                    <strong>Cashfree Notice:</strong> {errorMessage}
                  </div>
                )}

                <div className="space-y-2.5 max-w-md mx-auto">
                  <button
                    onClick={() => handleVerifyPaymentStatus()}
                    disabled={isProcessing}
                    className="w-full py-3.5 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying with Cashfree Server...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Verify Payment Status</span>
                      </>
                    )}
                  </button>

                  {activeSessionId && (
                    <button
                      type="button"
                      onClick={() => openCashfreeHostedCheckout(activeSessionId, gatewayConfig.environment, '_blank')}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                      <span>Re-open Cashfree Checkout Page</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setStep('review')}
                    className="text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer pt-1"
                  >
                    Cancel / Back to Order Details
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: PAYMENT FAILED / CANCELLED */}
            {step === 'failed' && (
              <div className="py-6 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-7 h-7" />
                </div>

                <div>
                  <h4 className="text-xl font-black text-white">Payment Unsuccessful</h4>
                  <p className="text-xs text-slate-300 mt-1 max-w-sm mx-auto">
                    Cashfree reported that the payment was not completed or failed.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30 text-left text-xs max-w-md mx-auto space-y-2">
                  <div className="flex justify-between text-slate-400">
                    <span>Order ID:</span>
                    <span className="font-mono text-white">{activeOrderId || 'N/A'}</span>
                  </div>
                  <div className="text-rose-300 pt-1 border-t border-rose-500/20">
                    <span className="font-bold block mb-0.5">Cashfree Reason:</span>
                    <span>{errorMessage || 'Payment was not authorized.'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setStep('review');
                      setErrorMessage(null);
                      getCashfreeConfig().then((cfg) => setGatewayConfig(cfg));
                    }}
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors cursor-pointer"
                  >
                    Try Again
                  </button>
                  <button
                    onClick={onClose}
                    className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: PAYMENT VERIFIED & COMPLETE */}
            {step === 'success' && (
              <div className="py-6 text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-400 mx-auto shadow-xl shadow-emerald-500/10">
                  <CheckCircle2 className="w-10 h-10" />
                </div>

                <div>
                  <h3 className="text-2xl font-black text-white">Payment Verified & Activated!</h3>
                  <p className="text-sm text-slate-300 mt-1">
                    Your Cashfree payment was confirmed directly by the server.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left max-w-md mx-auto text-xs space-y-2.5">
                  <div className="flex justify-between text-slate-400">
                    <span>Order ID:</span>
                    <span className="font-mono text-white">{activeOrderId}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Cashfree Txn Ref:</span>
                    <span className="font-mono text-emerald-400">{activeTxnId}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Payment Method:</span>
                    <span className="font-bold text-white">{activePaymentMethod || 'CASHFREE'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Amount Paid:</span>
                    <span className="font-bold text-white">{displayAmount}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Status:</span>
                    <span className="font-bold text-emerald-400">SUCCESS (VERIFIED)</span>
                  </div>
                </div>

                <button
                  onClick={onClose}
                  className="px-8 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm transition-all shadow-lg shadow-emerald-600/20 cursor-pointer"
                >
                  Continue to ShareInAir
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
