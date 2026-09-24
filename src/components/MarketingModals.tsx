import React, { useState } from 'react';
import { X, Check, Zap, Shield, Mail, Globe, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PricingModal: React.FC<
  ModalProps & {
    onUpgrade?: () => void;
    onSelectPlan?: (tier: 'pro' | 'business') => void;
  }
> = ({ isOpen, onClose, onUpgrade, onSelectPlan }) => {
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const handlePlanSelect = (tier: 'pro' | 'business') => {
    if (onSelectPlan) {
      onSelectPlan(tier);
    } else if (onUpgrade) {
      onUpgrade();
    }
  };

  // Dynamic pricing calculations
  const prices = {
    INR: {
      pro: billingCycle === 'monthly' ? '₹199' : '₹149',
      proPeriod: billingCycle === 'monthly' ? '/month' : '/mo (₹1,788/yr)',
      business: billingCycle === 'monthly' ? '₹349' : '₹279',
      businessPeriod: billingCycle === 'monthly' ? '/month' : '/mo (₹3,348/yr)',
    },
    USD: {
      pro: billingCycle === 'monthly' ? '$2.99' : '$2.29',
      proPeriod: billingCycle === 'monthly' ? '/month' : '/mo ($27/yr)',
      business: billingCycle === 'monthly' ? '$4.99' : '$3.99',
      businessPeriod: billingCycle === 'monthly' ? '/month' : '/mo ($47/yr)',
    },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/75 backdrop-blur-md" onClick={onClose}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto max-h-[92vh] overflow-y-auto"
          >
            <button
              id="btn-close-pricing-modal"
              onClick={onClose}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors z-20 cursor-pointer shadow-xs"
            >
              <X className="w-5 h-5" />
            </button>
            
            {/* Header with Title & Controls */}
            <div className="pt-8 sm:pt-10 px-6 sm:px-12 text-center pb-6">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-bold uppercase tracking-wider mb-3 border border-sky-100">
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                Affordable & Sustainable Pricing
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Simple plans that pay for themselves
              </h2>
              <p className="text-slate-500 mt-2 max-w-xl mx-auto text-sm sm:text-base">
                Zero hidden fees. Designed with auto-cleanup and high-speed direct transfers so costs stay minimal and you get the best value.
              </p>

              {/* Currency & Billing Toggle */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                {/* Currency Switcher */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCurrency('INR')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      currency === 'INR' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    🇮🇳 INR (₹)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      currency === 'USD' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    🌎 USD ($)
                  </button>
                </div>

                {/* Billing Cycle Switcher */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      billingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                      billingCycle === 'yearly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span>Annual</span>
                    <span className="bg-emerald-100 text-emerald-700 text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase">
                      Save 20%
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Pricing Cards */}
            <div className="px-5 sm:px-10 pb-8 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 items-stretch">
              {/* Free Plan */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 flex flex-col justify-between hover:border-slate-300 transition-colors">
                <div>
                  <div className="mb-3">
                    <h3 className="text-lg font-bold text-slate-900">Basic Free</h3>
                    <p className="text-slate-500 text-xs mt-0.5">For quick everyday file sharing</p>
                  </div>
                  <div className="mb-5 flex items-baseline gap-1">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                      {currency === 'INR' ? '₹0' : '$0'}
                    </span>
                    <span className="text-slate-400 text-xs font-semibold">/ Free forever</span>
                  </div>
                  <button 
                    disabled 
                    className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-slate-600 bg-white border border-slate-200 cursor-default mb-6"
                  >
                    Current Plan
                  </button>
                  <div className="space-y-3">
                    <Feature text="1 Active Room at a time" />
                    <Feature text="Transfer up to 10 GB Free per room" />
                    <Feature text="1, 4, 5, or 7-Day Free room expiry" />
                    <Feature text="Up to 10 connected members per room" />
                    <Feature text="Zero login / 6-digit room code" />
                    <Feature text="WebRTC P2P direct acceleration" />
                  </div>
                </div>
                <p className="mt-6 text-[11px] text-slate-400 text-center font-medium">
                  Ideal for casual file sharing & quick transfers
                </p>
              </div>

              {/* Pro Plan (High Profit & Most Affordable) */}
              <div className="bg-slate-950 rounded-2xl p-6 border-2 border-sky-400 flex flex-col justify-between relative shadow-xl transform md:-translate-y-2 text-white">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-sky-400 to-blue-500 text-slate-950 px-3.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase shadow-md">
                  Most Popular & Best Value
                </div>
                <div>
                  <div className="mb-3">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      Pro Creator <Sparkles className="w-4 h-4 text-sky-400" />
                    </h3>
                    <p className="text-slate-400 text-xs mt-0.5">Freelancers, creators & heavy sharers</p>
                  </div>
                  <div className="mb-5 flex items-baseline gap-1.5">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                      {prices[currency].pro}
                    </span>
                    <span className="text-slate-400 text-xs font-medium">
                      {prices[currency].proPeriod}
                    </span>
                  </div>
                  <button 
                    id="btn-select-pro-plan"
                    onClick={() => handlePlanSelect('pro')}
                    className="w-full py-3 px-4 rounded-xl font-bold text-xs text-slate-950 bg-gradient-to-r from-sky-400 to-cyan-300 hover:from-sky-300 hover:to-cyan-200 transition-all mb-6 shadow-md shadow-sky-950 cursor-pointer"
                  >
                    Upgrade to Pro
                  </button>
                  <div className="space-y-3">
                    <Feature text="Unlimited concurrent active rooms" dark />
                    <Feature text="Transfer up to 50 GB per room" dark />
                    <Feature text="15-Day room session retention" dark />
                    <Feature text="Up to 50 connected members per room" dark />
                    <Feature text="Password-protected rooms & transfers" dark />
                    <Feature text="Direct Cloudflare Edge CDN download" dark />
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Cancel anytime</span>
                  <span className="text-sky-400 font-semibold">Instant activation</span>
                </div>
              </div>

              {/* Business Plan (Teams & Studios) */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 flex flex-col justify-between hover:border-slate-300 transition-colors">
                <div>
                  <div className="mb-3">
                    <h3 className="text-lg font-bold text-slate-900">Studio / Business</h3>
                    <p className="text-slate-500 text-xs mt-0.5">Production houses & teams</p>
                  </div>
                  <div className="mb-5 flex items-baseline gap-1.5">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                      {prices[currency].business}
                    </span>
                    <span className="text-slate-500 text-xs font-medium">
                      {prices[currency].businessPeriod}
                    </span>
                  </div>
                  <button 
                    id="btn-select-business-plan"
                    onClick={() => handlePlanSelect('business')}
                    className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-slate-900 hover:bg-slate-800 transition-colors mb-6 cursor-pointer shadow-xs"
                  >
                    Get Business
                  </button>
                  <div className="space-y-3">
                    <Feature text="Unlimited concurrent active rooms" />
                    <Feature text="Transfer up to 250 GB per room" />
                    <Feature text="30-Day room session retention (Max)" />
                    <Feature text="Up to 250 connected members per room" />
                    <Feature text="Custom branding & team folders" />
                    <Feature text="Priority ultra high-speed CDN streaming" />
                  </div>
                </div>
                <p className="mt-6 text-[11px] text-slate-400 text-center font-medium">
                  Maximum capacity & team collaboration
                </p>
              </div>
            </div>

            {/* Customer Trust & Security Guarantee */}
            <div className="px-5 sm:px-10 pb-8">
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-wrap items-center justify-around gap-3 text-xs text-slate-600 font-medium">
                <div className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span>256-bit AES Transfer Encryption</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Instant High-Speed Delivery</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-sky-600" />
                  <span>Cancel or switch plans anytime</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

const Feature = ({ text, dark = false }: { text: string; dark?: boolean }) => (
  <div className="flex items-start gap-3">
    <div className={`p-1 rounded-full shrink-0 ${dark ? 'bg-sky-400/20 text-sky-400' : 'bg-green-100 text-green-600'}`}>
      <Check className="w-3.5 h-3.5" />
    </div>
    <span className={`text-sm ${dark ? 'text-slate-300' : 'text-slate-600'}`}>{text}</span>
  </div>
);

export const AboutModal: React.FC<ModalProps> = ({ isOpen, onClose }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm" onClick={onClose}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto max-h-[90vh] overflow-y-auto"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="p-8 sm:p-12">
              <div className="w-12 h-12 bg-sky-100 rounded-2xl flex items-center justify-center text-sky-600 mb-6">
                <Globe className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-4">About AirShare</h2>
              <div className="space-y-4 text-slate-600 leading-relaxed">
                <p>
                  AirShare was built on a simple premise: sharing files should be effortless, beautiful, and secure. We believe that technology should fade into the background, allowing your work and creativity to take center stage.
                </p>
                <p>
                  Whether you're a photographer sending high-resolution galleries, a video editor delivering final cuts, or just someone sharing memories with family, AirShare provides a reliable, fast, and gorgeous delivery experience.
                </p>

                {/* Legal Entity Information (For Cashfree / Merchant Verification Compliance) */}
                <div className="mt-6 p-5 bg-slate-50 rounded-2xl border border-slate-200 text-slate-800">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 mb-2">Legal Business Entity Information</h3>
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <p><strong className="text-slate-900">Legal Name / Proprietor:</strong> LAKHWINDER SINGH</p>
                    <p><strong className="text-slate-900">Business / Trade Name:</strong> CloudDrive Online / ShareInAir</p>
                    <p><strong className="text-slate-900">Registered Entity Type:</strong> Sole Proprietorship / Individual Merchant</p>
                    <p><strong className="text-slate-900">Operational Support:</strong> support@shareinair.com</p>
                    <p className="text-[11px] text-slate-500 mt-2">This platform (ShareInAir / CloudDrive Online) is officially owned and operated by <strong>LAKHWINDER SINGH</strong> for secure digital file transfers, cloud storage, and real-time collaboration services.</p>
                  </div>
                </div>

                <div className="pt-6 grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <Zap className="w-6 h-6 text-amber-500 mb-2" />
                    <h4 className="font-bold text-slate-900">Lightning Fast</h4>
                    <p className="text-sm text-slate-500 mt-1">Optimized global delivery networks ensure your files fly.</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <Shield className="w-6 h-6 text-emerald-500 mb-2" />
                    <h4 className="font-bold text-slate-900">Bank-level Security</h4>
                    <p className="text-sm text-slate-500 mt-1">End-to-end encryption keeps your assets strictly private.</p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const ContactModal: React.FC<ModalProps> = ({ isOpen, onClose }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm" onClick={onClose}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto"
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="p-8 sm:p-12">
              <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 mb-6">
                <Mail className="w-6 h-6" />
              </div>
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-2">Get in touch</h2>
              <p className="text-slate-500 mb-8">We'd love to hear from you. Please fill out this form and our team will get back to you shortly.</p>
              
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onClose(); }}>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">First Name</label>
                    <input type="text" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-slate-900" placeholder="Jane" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Last Name</label>
                    <input type="text" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-slate-900" placeholder="Doe" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Email Address</label>
                  <input type="email" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-slate-900" placeholder="jane@example.com" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Message</label>
                  <textarea rows={4} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-slate-900 resize-none" placeholder="How can we help?" />
                </div>
                <div className="pt-2">
                  <button type="submit" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-4 rounded-xl transition-colors shadow-md">
                    Send Message
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export { TermsModal } from './TermsModal';
export { HowItWorksModal } from './HowItWorksModal';

