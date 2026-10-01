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
    onSelectPlan?: (tier: 'pro' | 'business' | 'agency' | 'enterprise', cycle?: 'monthly' | 'yearly') => void;
  }
> = ({ isOpen, onClose, onUpgrade, onSelectPlan }) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const handlePlanSelect = (tier: 'pro' | 'business' | 'agency' | 'enterprise') => {
    if (onSelectPlan) {
      onSelectPlan(tier, billingCycle);
    } else if (onUpgrade) {
      onUpgrade();
    }
  };

  // International USD Pricing & Capacity configurations
  const plans = [
    {
      id: 'free',
      name: 'Free Starter',
      badge: 'STARTER',
      badgeColor: 'bg-slate-100 text-slate-700',
      price: '$0',
      period: '/ Free forever',
      storage: '10 GB Cloud Vault',
      duration: '1 – 3 Days Room Expiry',
      features: [
        '10 GB storage per room session',
        '1 to 3-Day active room retention',
        'Direct WebRTC P2P mesh transfer',
        'Zero sign-up / Instant 6-digit drop',
        'Up to 10 connected members per room',
      ],
      cta: 'Current Plan',
      isCurrent: true,
      highlight: false,
    },
    {
      id: 'pro',
      name: 'Pro Creator',
      badge: 'POPULAR',
      badgeColor: 'bg-sky-500/20 text-sky-400 border border-sky-400/30',
      price: billingCycle === 'monthly' ? '$9.99' : '$7.99',
      period: billingCycle === 'monthly' ? '/month' : '/mo ($95/yr)',
      storage: '2 TB (2,000 GB) Vault',
      duration: '14 Days (2 Weeks) Expiry',
      features: [
        '2 TB total persistent cloud storage',
        '14-Day room retention period',
        '50 GB uncapped single file streams',
        'Password-protected custom rooms',
        'Up to 50 active room collaborators',
        'Global CDN direct edge download',
      ],
      cta: 'Upgrade to Pro ($)',
      isCurrent: false,
      highlight: true,
    },
    {
      id: 'business',
      name: 'Studio / Business',
      badge: 'HIGH CAPACITY',
      badgeColor: 'bg-indigo-100 text-indigo-700',
      price: billingCycle === 'monthly' ? '$29.99' : '$24.99',
      period: billingCycle === 'monthly' ? '/month' : '/mo ($299/yr)',
      storage: '10 TB (10,000 GB) Vault',
      duration: '30 Days (1 Month) Expiry',
      features: [
        '10 TB massive cloud workspace',
        '30-Day (1 Month) room lifespan',
        '100 GB+ single file transfer limit',
        'Team folder management & branding',
        'Up to 250 connected members per room',
        'Priority high-speed multi-lane CDN',
      ],
      cta: 'Get Business ($)',
      isCurrent: false,
      highlight: false,
    },
    {
      id: 'agency',
      name: 'Agency Mega',
      badge: 'PRODUCTION READY',
      badgeColor: 'bg-purple-100 text-purple-700',
      price: billingCycle === 'monthly' ? '$79.99' : '$69.99',
      period: billingCycle === 'monthly' ? '/month' : '/mo ($839/yr)',
      storage: '50 TB (50,000 GB) Vault',
      duration: '60 Days (2 Months) Expiry',
      features: [
        '50 TB high-volume enterprise archive',
        '60-Day (2 Months) long-term room retention',
        '250 GB+ uncompressed master uploads',
        'Custom subdomains & white-label links',
        'Unlimited concurrent active rooms',
        'Dedicated 10 Gbps network bandwidth',
      ],
      cta: 'Get Agency 50TB ($)',
      isCurrent: false,
      highlight: false,
    },
    {
      id: 'enterprise',
      name: 'Enterprise Ultra',
      badge: '🏆 200 TB HIGHEST TIER',
      badgeColor: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black',
      price: billingCycle === 'monthly' ? '$199.99' : '$169.99',
      period: billingCycle === 'monthly' ? '/month' : '/mo ($2,039/yr)',
      storage: '200 TB (200,000 GB) Vault',
      duration: '90 Days (3 Months / Quarter) Expiry',
      features: [
        '200 TB mega cloud cluster capacity',
        '90-Day (3 Full Months) Room Duration',
        'Unlimited raw file size direct stream',
        'Quarterly project client rooms & archives',
        'Enterprise SLA & 24/7 dedicated support',
        'Custom encryption keys & audit trail',
      ],
      cta: 'Get Enterprise 200TB ($)',
      isCurrent: false,
      highlight: false,
      ultra: true,
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          data-google-anno-skip="true"
          className="google-anno-skip fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl w-full max-w-6xl shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto max-h-[94vh] overflow-y-auto"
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
                <Globe className="w-3.5 h-3.5 text-sky-500" />
                Global International Storage Plans ($ USD)
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                High-Volume Storage & Extended Room Durations
              </h2>
              <p className="text-slate-500 mt-2 max-w-2xl mx-auto text-sm sm:text-base">
                From fast 10 GB daily sharing to massive 200 TB enterprise clusters with up to 3 Months (90 Days) room retention.
              </p>

              {/* Currency Badge & Billing Toggle */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                {/* Global Currency Pill */}
                <div className="inline-flex items-center gap-1.5 bg-slate-100 px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700">
                  <span>🌎 Currency:</span>
                  <span className="text-indigo-600 font-extrabold">USD ($)</span>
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
                    Monthly Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                      billingCycle === 'yearly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span>Annual Billing</span>
                    <span className="bg-emerald-100 text-emerald-700 text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase">
                      Save 20%
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Pricing Cards Grid */}
            <div className="px-5 sm:px-8 pb-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5 items-stretch">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 flex flex-col justify-between transition-all relative ${
                    plan.ultra
                      ? 'bg-slate-900 text-white border-2 border-amber-400 shadow-xl'
                      : plan.highlight
                      ? 'bg-slate-950 text-white border-2 border-sky-400 shadow-xl transform md:-translate-y-1'
                      : 'bg-slate-50 border border-slate-200 text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {plan.badge && (
                    <div className="mb-2">
                      <span className={`inline-block text-[10px] font-extrabold tracking-wider px-2.5 py-0.5 rounded-full ${plan.badgeColor}`}>
                        {plan.badge}
                      </span>
                    </div>
                  )}

                  <div>
                    <div className="mb-3">
                      <h3 className={`text-base font-extrabold flex items-center gap-1.5 ${plan.highlight ? 'text-white' : plan.ultra ? 'text-amber-300' : 'text-slate-900'}`}>
                        {plan.name}
                        {plan.highlight && <Sparkles className="w-3.5 h-3.5 text-sky-400" />}
                      </h3>
                      <div className="mt-1 flex flex-col gap-0.5">
                        <span className={`text-xs font-bold ${plan.highlight || plan.ultra ? 'text-sky-300' : 'text-indigo-600'}`}>
                          {plan.storage}
                        </span>
                        <span className={`text-[11px] font-semibold ${plan.highlight || plan.ultra ? 'text-emerald-400' : 'text-emerald-600'}`}>
                          ⏳ {plan.duration}
                        </span>
                      </div>
                    </div>

                    <div className="mb-4 flex items-baseline gap-1">
                      <span className={`text-2xl sm:text-3xl font-black tracking-tight ${plan.highlight || plan.ultra ? 'text-white' : 'text-slate-900'}`}>
                        {plan.price}
                      </span>
                      <span className={`text-[11px] font-medium ${plan.highlight || plan.ultra ? 'text-slate-400' : 'text-slate-500'}`}>
                        {plan.period}
                      </span>
                    </div>

                    {plan.isCurrent ? (
                      <button
                        disabled
                        className="w-full py-2 px-3 rounded-xl font-bold text-xs text-slate-600 bg-white border border-slate-200 cursor-default mb-4"
                      >
                        {plan.cta}
                      </button>
                    ) : (
                      <button
                        onClick={() => handlePlanSelect(plan.id as any)}
                        className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs transition-all mb-4 cursor-pointer shadow-xs ${
                          plan.ultra
                            ? 'bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 shadow-amber-900/30'
                            : plan.highlight
                            ? 'bg-gradient-to-r from-sky-400 to-cyan-300 hover:from-sky-300 hover:to-cyan-200 text-slate-950 shadow-sky-950/40'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {plan.cta}
                      </button>
                    )}

                    <div className="space-y-2 text-xs">
                      {plan.features.map((feat, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${plan.ultra ? 'text-amber-400' : plan.highlight ? 'text-sky-400' : 'text-emerald-600'}`} />
                          <span className={`text-[11px] leading-snug ${plan.highlight || plan.ultra ? 'text-slate-300' : 'text-slate-600'}`}>
                            {feat}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className={`mt-4 pt-3 border-t text-[10px] text-center font-medium ${
                    plan.ultra 
                      ? 'border-slate-800 text-amber-200/70' 
                      : plan.highlight 
                      ? 'border-slate-800 text-slate-400' 
                      : 'border-slate-200 text-slate-400'
                  }`}>
                    {plan.ultra ? '3 Months quarterly retention' : 'Instant activation & auto-sync'}
                  </p>
                </div>
              ))}
            </div>

            {/* Customer Trust & Security Guarantee */}
            <div className="px-5 sm:px-8 pb-8 space-y-3">
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-wrap items-center justify-around gap-3 text-xs text-slate-600 font-medium">
                <div className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span>256-bit AES Transfer Encryption</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Multi-Gigabit CDN & Direct P2P Acceleration</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-sky-600" />
                  <span>Instant Activation via Cashfree PG (UPI & Cards)</span>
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
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors z-10 cursor-pointer"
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
                  <button type="submit" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-4 rounded-xl transition-colors shadow-md cursor-pointer">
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

export const FAQModal: React.FC<ModalProps> = ({ isOpen, onClose }) => {
  const faqs = [
    {
      q: 'Is ShareInAir free to use?',
      a: 'Yes! ShareInAir provides instant direct transfers with up to 10GB per room session without requiring any account or subscription.',
    },
    {
      q: 'How does the 6-digit PIN system work?',
      a: 'When you open a room, a unique 6-digit numeric PIN is assigned to your active session. Any other device visiting ShareInAir can enter that code to join your room and instantly download your files.',
    },
    {
      q: 'Are my files compressed or resized during transfer?',
      a: 'Never. ShareInAir transfers raw binary streams without transcoding or re-encoding. 4K videos, RAW photos, zip files, and documents retain 100% bit-for-bit original quality.',
    },
    {
      q: 'How long do shared files stay available?',
      a: 'You can choose between 1 Day, 3 Days, 7 Days, 14 Days, or 30 Days when sharing. Once the timer expires, room files auto-purge safely.',
    },
    {
      q: 'Can I transfer files between iPhone, Android, and Windows PC?',
      a: 'Yes! ShareInAir runs directly in any modern mobile and desktop web browser (Safari, Chrome, Firefox, Edge) without requiring any app install.',
    },
    {
      q: 'Is my data secure and private?',
      a: 'Absolutely. We use direct WebRTC peer-to-peer tunnels and TLS 1.3 end-to-end encrypted storage pipelines with zero permanent retention on public servers.',
    },
  ];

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
            className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-900 border border-slate-100 flex flex-col relative my-auto max-h-[90vh]"
          >
            <div className="sticky top-0 bg-white/90 backdrop-blur-md px-6 py-5 border-b border-slate-100 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Frequently Asked Questions</h2>
                  <p className="text-xs text-slate-500">Quick answers to common questions about ShareInAir</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4">
              {faqs.map((faq, index) => (
                <div key={index} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <h3 className="font-bold text-slate-900 text-sm mb-1.5 flex items-start gap-2">
                    <span className="text-sky-600 font-extrabold">Q.</span>
                    <span>{faq.q}</span>
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed pl-4">
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export { TermsModal } from './TermsModal';
export { HowItWorksModal } from './HowItWorksModal';

