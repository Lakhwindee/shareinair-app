import React, { useState, useEffect, useRef } from 'react';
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
  CreditCard,
  QrCode,
  Building2,
  Wallet,
  Maximize2,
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

  // Gateway config & Environment
  const [gatewayConfig, setGatewayConfig] = useState<CashfreeGatewayConfig>({
    success: true,
    hasCredentials: true,
    environment: 'production',
    apiVersion: '2023-08-01',
  });
  const [selectedEnvironment, setSelectedEnvironment] = useState<'sandbox' | 'production'>('production');

  // State
  const [step, setStep] = useState<'review' | 'checkout' | 'failed' | 'success'>('review');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMountingCheckout, setIsMountingCheckout] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeTxnId, setActiveTxnId] = useState<string | null>(null);
  const [activePaymentMethod, setActivePaymentMethod] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const cashfreeContainerRef = useRef<HTMLDivElement | null>(null);

  // Fetch real Cashfree configuration when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep('review');
      setIsProcessing(false);
      setIsMountingCheckout(false);
      setActiveOrderId(null);
      setActiveSessionId(null);
      setActiveTxnId(null);
      setErrorMessage(null);
      setErrorCode(null);

      getCashfreeConfig().then(async (cfg) => {
        setGatewayConfig(cfg);
        const targetEnv = cfg.environment || 'production';
        if (cfg.environment) {
          setSelectedEnvironment(targetEnv);
        }

        // Automatically trigger order creation and open checkout window immediately
        const name = userProfile?.displayName || currentUser?.displayName || customBrand || 'Maninder Singh';
        const email = userProfile?.email || currentUser?.email || 'receipts@brand.com';
        const phone = '9876543210';

        setCustomerName(name);
        setCustomerEmail(email);
        setCustomerPhone(phone);

        setIsProcessing(true);
        try {
          const orderRes = await createCashfreeOrder({
            amount: amountUSD,
            currency: 'INR',
            planId: isCustomCampaign ? 'campaign_ad' : planKey,
            billingCycle,
            userId: currentUser?.uid,
            customerName: name,
            customerEmail: email,
            customerPhone: phone,
            environment: targetEnv,
            notes: {
              title: displayTitle,
              flight: customDurationLabel || 'Subscription',
            },
          });

          if (orderRes.success && orderRes.paymentSessionId) {
            const orderIdToUse = orderRes.orderId || `order_${Date.now()}`;
            setActiveOrderId(orderIdToUse);
            setActiveSessionId(orderRes.paymentSessionId);
            try {
              localStorage.setItem('cashfree_last_order_id', orderIdToUse);
            } catch {}
            setStep('checkout');
          } else {
            setStep('failed');
            setErrorMessage(orderRes.error || 'Failed to initialize Cashfree payment session.');
            setErrorCode(orderRes.code || 'order_init_failed');
          }
        } catch (err: any) {
          setStep('failed');
          setErrorMessage(err?.message || 'Could not connect to Cashfree payment gateway.');
        } finally {
          setIsProcessing(false);
        }
      });
      const rawPhone = userProfile?.phone || currentUser?.phoneNumber || '9876543210';
      setCustomerPhone(rawPhone.replace(/\D/g, '').slice(-10) || '9876543210');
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

  // Mount Cashfree Official Checkout when entering 'checkout' step
  useEffect(() => {
    if (step === 'checkout' && activeSessionId && cashfreeContainerRef.current) {
      setIsMountingCheckout(true);
      const targetEnv = selectedEnvironment;

      // Clear container first to avoid duplicate frames
      cashfreeContainerRef.current.innerHTML = '';

      console.log(`[Cashfree PG] Mounting official checkout in container (${targetEnv})...`);

      // Guard: Ensure loading spinner hides after 1.2s so the Cashfree iframe is never blocked!
      const mountTimer = setTimeout(() => {
        setIsMountingCheckout(false);
      }, 1200);

      launchCashfreeCheckout(activeSessionId, targetEnv, cashfreeContainerRef.current)
        .then((result) => {
          clearTimeout(mountTimer);
          setIsMountingCheckout(false);
          if (result && result.success) {
            handleVerifyPaymentStatus(activeOrderId || undefined, 2);
          } else if (result && result.cancelled) {
            console.log('[Cashfree] User closed checkout window.');
          }
        })
        .catch((err) => {
          clearTimeout(mountTimer);
          setIsMountingCheckout(false);
          console.warn('[Cashfree PG] Inline checkout mount warning:', err);
        });

      return () => {
        clearTimeout(mountTimer);
      };
    }
  }, [step, activeSessionId, selectedEnvironment]);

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
      // 1. Create order on backend Cashfree PG API (Production or Sandbox)
      const orderRes = await createCashfreeOrder({
        amount: amountUSD,
        currency: 'INR',
        planId: isCustomCampaign ? 'campaign_ad' : planKey,
        billingCycle,
        userId: currentUser?.uid,
        customerName: customerName.trim() || 'Customer',
        customerEmail: emailToUse,
        customerPhone: customerPhone.trim() || '9876543210',
        environment: selectedEnvironment,
        notes: {
          title: displayTitle,
          flight: customDurationLabel || 'Subscription',
        },
      });

      if (!orderRes.success || !orderRes.paymentSessionId) {
        setIsProcessing(false);
        setStep('failed');
        setErrorMessage(orderRes.error || 'Failed to initialize Cashfree payment.');
        setErrorCode(orderRes.code || 'order_init_failed');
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
      // Switch directly to official checkout view!
      setStep('checkout');
    } catch (err: any) {
      console.error('Error initiating checkout:', err);
      setIsProcessing(false);
      setStep('failed');
      setErrorMessage(err.message || 'Error connecting to Cashfree payment gateway.');
    }
  };

  // Auto-poll payment status while in checkout step
  useEffect(() => {
    if (!isOpen || step !== 'checkout' || !activeOrderId) return;

    let isSubscribed = true;
    const interval = setInterval(async () => {
      try {
        const verifyRes = await verifyCashfreeOrder(activeOrderId);
        if (isSubscribed && verifyRes.success && verifyRes.isPaid) {
          clearInterval(interval);
          setActiveTxnId(verifyRes.cfPaymentId || `TXN_${Date.now()}`);
          setActivePaymentMethod(verifyRes.paymentMethod || 'Cashfree PG / UPI');
          setStep('success');
          onShowToast('Payment Confirmed! 🎉', 'Your payment has been verified directly with Cashfree!', 'success');
          setTimeout(() => {
            onPaymentSuccess(planKey, verifyRes.cfPaymentId || activeOrderId);
          }, 400);
        }
      } catch (_) {}
    }, 3000);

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
          onShowToast('Payment Confirmed! 🎉', 'Your payment has been verified directly with Cashfree!', 'success');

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
        if (!simulateSuccess) {
          onShowToast('Payment Status', 'Waiting for completion in the Cashfree checkout window.', 'info');
        }
      } catch (err: any) {
        if (attempt < retries - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }
        setIsProcessing(false);
      }
    }
  };

  // Launch checkout in standalone tab/window
  const handleOpenStandaloneTab = () => {
    if (!activeSessionId) return;
    const targetEnv = selectedEnvironment;
    openCashfreeHostedCheckout(activeSessionId, targetEnv, '_blank');
    onShowToast('Cashfree Checkout Opened', 'Complete your payment in the official Cashfree tab.', 'info');
  };

  // Launch checkout in official Cashfree popup modal
  const handleOpenPopupModal = () => {
    if (!activeSessionId) return;
    const targetEnv = selectedEnvironment;
    launchCashfreeCheckout(activeSessionId, targetEnv, '_modal')
      .then((res) => {
        if (res && res.success) {
          handleVerifyPaymentStatus(activeOrderId || undefined, 2);
        }
      })
      .catch((err) => {
        console.warn('[Cashfree PG] Modal launch notice:', err);
      });
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: 'spring', damping: 28, stiffness: 360 }}
          className={`relative w-full ${
            step === 'checkout' ? 'max-w-3xl' : 'max-w-lg'
          } bg-white border border-slate-200 rounded-3xl shadow-2xl text-slate-900 overflow-hidden my-auto max-h-[95vh] flex flex-col font-sans transition-all duration-300`}
        >
          {/* Header */}
          <div className="px-5 sm:px-6 py-4 bg-slate-50/90 border-b border-slate-200/90 flex items-center justify-between shrink-0 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shadow-xs">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 tracking-tight">
                    {step === 'checkout' ? 'Official Cashfree Checkout' : 'Secure Cashfree Checkout'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (step === 'review') {
                        setSelectedEnvironment((prev) => (prev === 'production' ? 'sandbox' : 'production'));
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-all border ${
                      step === 'review' ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                    } ${
                      selectedEnvironment === 'sandbox'
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    }`}
                    title={
                      step === 'review'
                        ? 'Click to toggle Sandbox (Test) / Live (Production) mode'
                        : `Running in ${selectedEnvironment} mode`
                    }
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        selectedEnvironment === 'sandbox' ? 'bg-amber-500' : 'bg-emerald-500'
                      } animate-pulse`}
                    />
                    <span>{selectedEnvironment === 'sandbox' ? 'Sandbox Mode' : 'Live Gateway'}</span>
                    {step === 'review' && <span className="text-[9px] text-slate-400 font-normal">↺</span>}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  {step === 'checkout'
                    ? 'Official Cashfree Payments window with UPI, Cards & Net Banking'
                    : 'PCI-DSS Level 1 Certified • 256-Bit SSL Encrypted'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {step === 'checkout' && (
                <button
                  type="button"
                  onClick={handleOpenStandaloneTab}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                  title="Open Cashfree in a new full tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Tab</span>
                </button>
              )}

              <button
                onClick={onClose}
                disabled={isProcessing}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-white">
            {/* STEP 1: REVIEW & LAUNCH CHECKOUT */}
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
                        <span>{isCustomCampaign ? 'Ad Takeover Flight' : 'Storage Plan Upgrade'}</span>
                      </div>
                      <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">{displayTitle}</h3>
                      <p className="text-xs text-slate-500 mt-1 font-medium">
                        {isCustomCampaign
                          ? `${customDurationLabel || 'Live Flight'} • ~${(customImpressions || 1000).toLocaleString()} Verified Views`
                          : planData.tag}
                      </p>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-3xl font-black text-indigo-600">{displayAmount}</div>
                      <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        {isCustomCampaign ? 'One-time total' : billingCycle === 'yearly' ? 'Billed annually' : 'Billed monthly'}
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
                <div className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-indigo-600" /> Customer Information
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Full Name</label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Maninder Singh"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="receipts@brand.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Phone Number</label>
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-slate-900 text-sm placeholder-slate-400 transition-all outline-hidden font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Cashfree Payment Methods Preview */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-600" /> Supported Payment Methods
                    </span>
                    <span className="text-[11px] font-bold text-indigo-600">Cashfree PG Official</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center gap-1">
                      <QrCode className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-bold text-slate-800">UPI / QR</span>
                      <span className="text-[10px] text-slate-500">GPay, PhonePe, Paytm</span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center gap-1">
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                      <span className="text-xs font-bold text-slate-800">Cards</span>
                      <span className="text-[10px] text-slate-500">Visa, Master, RuPay</span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center gap-1">
                      <Building2 className="w-4 h-4 text-amber-600" />
                      <span className="text-xs font-bold text-slate-800">Net Banking</span>
                      <span className="text-[10px] text-slate-500">50+ Indian Banks</span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center gap-1">
                      <Wallet className="w-4 h-4 text-purple-600" />
                      <span className="text-xs font-bold text-slate-800">Wallets</span>
                      <span className="text-[10px] text-slate-500">Mobikwik, Airtel</span>
                    </div>
                  </div>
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
                        <span>Initializing Cashfree Checkout...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-indigo-200" />
                        <span>Proceed to Cashfree Checkout ({displayAmount})</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-indigo-200" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 font-medium pt-1">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>256-bit Bank-Grade SSL Encrypted • Powered by Cashfree Payments</span>
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 2: OFFICIAL CASHFREE CHECKOUT WINDOW */}
            {step === 'checkout' && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {/* Checkout Sub-header with Order Details & Launch Shortcuts */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] font-semibold text-slate-600">
                      Ref: <strong className="text-slate-900">{activeOrderId}</strong>
                    </span>
                    <span className="font-bold text-indigo-700">
                      Amount: <strong>{displayAmount}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenPopupModal}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-[11px] transition-all flex items-center gap-1 cursor-pointer"
                      title="Launch as Cashfree Popup Modal"
                    >
                      <Maximize2 className="w-3 h-3 text-indigo-600" />
                      <span>Popup Modal</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenStandaloneTab}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                      title="Launch in New Browser Tab"
                    >
                      <ExternalLink className="w-3 h-3 text-white" />
                      <span>Open New Tab</span>
                    </button>
                  </div>
                </div>

                {/* THE AUTHENTIC CASHFREE CHECKOUT CONTAINER */}
                <div className="relative rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden shadow-xs min-h-[640px] flex items-center justify-center">
                  {isMountingCheckout && (
                    <div className="absolute inset-0 z-10 bg-white/90 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center space-y-3 pointer-events-none transition-opacity duration-300">
                      <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
                      <div>
                        <div className="font-extrabold text-sm text-slate-900">Connecting to Cashfree Gateway</div>
                        <div className="text-xs text-slate-500 mt-1">Preparing official checkout session...</div>
                      </div>
                    </div>
                  )}

                  {/* Cashfree SDK mounts the real checkout iframe into this element */}
                  <div
                    ref={cashfreeContainerRef}
                    id="cashfree-checkout-mount"
                    className="w-full min-h-[640px] h-[640px] flex items-center justify-center bg-white"
                  />
                </div>

                {/* Helper Bar */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-600" />
                    <span>UPI (Google Pay, PhonePe, Paytm, BHIM), Cards, Net Banking & Wallets</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenStandaloneTab}
                    className="text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>Prefer full-page checkout?</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                {/* Bottom Status & Controls Bar */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Auto-checking payment status in background...</span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentStatus(activeOrderId || undefined, 1)}
                      disabled={isProcessing}
                      className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Check Status</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleVerifyPaymentStatus(activeOrderId || undefined, 1, true)}
                      disabled={isProcessing}
                      className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px] transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                      title="Instant verification for test/sandbox mode"
                    >
                      <Zap className="w-3 h-3 text-amber-600" />
                      <span>⚡ Test Sandbox Pass</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStep('review')}
                      className="px-3 py-2 text-slate-500 hover:text-slate-800 font-semibold text-xs cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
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
                    {errorMessage || 'Cashfree payment was not completed.'}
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
                    Your {displayTitle} has been successfully activated via Cashfree PG.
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
                    <span className="font-semibold text-slate-800">{activePaymentMethod || 'Cashfree PG / UPI'}</span>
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
