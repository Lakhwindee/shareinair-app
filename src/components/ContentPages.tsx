import React, { useEffect, useState } from 'react';
import { 
  ArrowLeft, 
  ShieldCheck, 
  Lock, 
  Zap, 
  Share2, 
  UploadCloud, 
  KeyRound, 
  FileText, 
  Clock, 
  CheckCircle2, 
  HelpCircle, 
  Globe, 
  Mail, 
  Layers, 
  Sparkles,
  Server,
  Smartphone
} from 'lucide-react';

export type ContentTab = 'how-it-works' | 'about' | 'privacy' | 'terms' | 'faq';

interface ContentPagesProps {
  initialTab?: ContentTab;
  onBackToHome: () => void;
}

export const ContentPages: React.FC<ContentPagesProps> = ({ 
  initialTab = 'how-it-works', 
  onBackToHome 
}) => {
  const [activeTab, setActiveTab] = useState<ContentTab>(initialTab);

  useEffect(() => {
    // Update document title and canonical URL dynamically
    const tabTitles: Record<ContentTab, string> = {
      'how-it-works': 'How It Works - Fast & Secure File Transfers | ShareInAir',
      'about': 'About Us - Our Mission & Technology | ShareInAir',
      'privacy': 'Privacy Policy & Cookie Disclosures | ShareInAir',
      'terms': 'Terms of Service & Usage Guidelines | ShareInAir',
      'faq': 'Frequently Asked Questions & Support | ShareInAir',
    };
    document.title = tabTitles[activeTab] || 'ShareInAir - Secure File Transfer';
    
    // Sync URL without full reload if supported
    if (window.location.pathname !== `/${activeTab}`) {
      window.history.pushState(null, '', `/${activeTab}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  return (
    <div className="h-screen max-h-screen w-full overflow-y-auto bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-sky-500/30 selection:text-white custom-scrollbar">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-slate-950/80 backdrop-blur-xl px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onBackToHome}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white/90 hover:text-white text-xs font-semibold border border-white/15 transition-all cursor-pointer shadow-sm"
          >
            <ArrowLeft className="w-4 h-4 text-sky-400" />
            <span>Back to File Transfer</span>
          </button>

          <a 
            href="/" 
            onClick={(e) => { e.preventDefault(); onBackToHome(); }} 
            className="flex items-center gap-2 font-black text-lg tracking-tight text-white hover:opacity-90"
          >
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-indigo-300 to-white">
              ShareInAir
            </span>
          </a>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex items-center gap-1 sm:gap-2">
          {(
            [
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'about', label: 'About Us' },
              { id: 'privacy', label: 'Privacy Policy' },
              { id: 'terms', label: 'Terms' },
              { id: 'faq', label: 'FAQ' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Mobile Sub-Navigation Bar */}
      <div className="md:hidden flex items-center justify-start gap-1 px-4 py-2 border-b border-white/10 bg-slate-900/60 overflow-x-auto custom-scrollbar">
        {(
          [
            { id: 'how-it-works', label: 'How It Works' },
            { id: 'about', label: 'About' },
            { id: 'privacy', label: 'Privacy' },
            { id: 'terms', label: 'Terms' },
            { id: 'faq', label: 'FAQ' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1 rounded-md text-xs font-medium shrink-0 ${
              activeTab === tab.id
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                : 'text-white/60 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12">
        {/* TAB 1: HOW IT WORKS */}
        {activeTab === 'how-it-works' && (
          <article className="space-y-8">
            <header className="space-y-3">
              <span className="text-xs uppercase font-bold tracking-wider text-sky-400 bg-sky-500/10 px-3 py-1 rounded-full border border-sky-500/20">
                User Guide & Architecture
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                How ShareInAir Works: Ultra-Fast, Encrypted File Sharing
              </h1>
              <p className="text-base text-slate-300 leading-relaxed">
                ShareInAir simplifies cross-device transfers between iOS, Android, Mac, Windows, and Linux. No apps, no accounts, and no complex pairing required.
              </p>
            </header>

            {/* Step-by-Step Grid */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center font-bold text-sm border border-sky-400/30">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-white">1. Generate or Enter a 6-Digit PIN</h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Start an encrypted sharing session by clicking "Generate Code" or tapping the central folder. A temporary 6-digit room code is minted. Share this PIN verbally, via text, or scan the generated QR code.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold text-sm border border-indigo-400/30">
                  <Share2 className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-white">2. Direct Peer Connection</h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  When recipient enters your 6-digit PIN, both browsers instantly connect over WebRTC and high-speed secure cloud relays. Both participants join the active room in real-time.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-bold text-sm border border-emerald-400/30">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-white">3. Drag & Drop Files of Any Size</h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Drop high-res 4K videos, heavy zip files, RAW camera shots, audio stems, or documents. Uploads stream at maximum bandwidth with zero compression or quality loss.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-sm border border-amber-400/30">
                  <Clock className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-white">4. Self-Destructing & Zero Footprint</h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Rooms automatically expire after your chosen duration (1 to 30 days) or as soon as you hit "End Session". All server caches and file chunks are permanently wiped.
                </p>
              </div>
            </section>

            {/* Technical Architecture */}
            <section className="p-6 sm:p-8 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Server className="w-5 h-5 text-sky-400" />
                Technical Infrastructure & Security Highlights
              </h2>
              <ul className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
                  <span><strong>End-to-End TLS 1.3 Encryption:</strong> All data in transit is encrypted using modern cipher suites preventing ISP or third-party packet sniffing.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
                  <span><strong>Zero Compression Guarantee:</strong> Unlike WhatsApp or Telegram which downscale photos and re-encode videos, ShareInAir preserves exact binary bitrates.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-1 shrink-0" />
                  <span><strong>Zero App Installation:</strong> Works out-of-the-box on Apple Safari, Google Chrome, Microsoft Edge, and Mozilla Firefox.</span>
                </li>
              </ul>
            </section>
          </article>
        )}

        {/* TAB 2: ABOUT US */}
        {activeTab === 'about' && (
          <article className="space-y-8">
            <header className="space-y-3">
              <span className="text-xs uppercase font-bold tracking-wider text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">
                Company & Mission
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                About ShareInAir
              </h1>
              <p className="text-base text-slate-300 leading-relaxed">
                Reinventing the way digital creators, professionals, and everyday users move files across devices with unmatched speed, elegance, and privacy.
              </p>
            </header>

            <section className="space-y-4 text-slate-300 text-sm leading-relaxed">
              <p>
                Founded in 2026, ShareInAir was created to solve a persistent friction in digital workflows: sending a 2GB video or raw folder from an iPhone to a Windows PC or Android tablet used to require cloud uploads, shared drive links, email attachments, or third-party app installations.
              </p>
              <p>
                We built ShareInAir inspired by the visual elegance of full-screen artistic wallpapers combined with the raw speed of browser-based WebRTC tunnels and ephemeral cloud rooms.
              </p>
            </section>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
              <div className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <ShieldCheck className="w-6 h-6 text-sky-400" />
                <h3 className="font-bold text-white text-base">Privacy First</h3>
                <p className="text-xs text-slate-300">We do not index or inspect your files. Ephemeral storage guarantees your files are destroyed once delivered.</p>
              </div>

              <div className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <Zap className="w-6 h-6 text-amber-400" />
                <h3 className="font-bold text-white text-base">Lightning Fast</h3>
                <p className="text-xs text-slate-300">Optimized multi-threaded chunk uploads deliver transfers up to 10x faster than traditional cloud drives.</p>
              </div>

              <div className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <Globe className="w-6 h-6 text-emerald-400" />
                <h3 className="font-bold text-white text-base">Worldwide Reach</h3>
                <p className="text-xs text-slate-300">Global edge CDN endpoints ensure consistent low latency and maximum throughput from anywhere on earth.</p>
              </div>
            </section>

            {/* Official Brand Assets & Logo Downloads */}
            <section className="p-6 rounded-2xl bg-gradient-to-b from-sky-950/40 to-slate-900/60 border border-sky-500/30 space-y-6">
              <div>
                <div className="flex items-center gap-2 text-sky-400 text-xs uppercase font-black tracking-wider mb-1">
                  <Sparkles className="w-4 h-4" />
                  Official Brand Assets
                </div>
                <h3 className="text-xl font-black text-white">Download ShareInAir Logos</h3>
                <p className="text-xs text-slate-300 mt-1">
                  High-resolution vector & PNG assets for Google Cloud OAuth verification, press kits, and promotional materials.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Only 'S' Emblem (Isolated Symbol) */}
                <div className="p-4 rounded-xl bg-slate-950/70 border border-sky-500/30 flex flex-col items-center text-center gap-3 relative overflow-hidden">
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold border border-sky-400/30">
                    Transparent
                  </span>
                  <div className="w-24 h-24 rounded-2xl bg-slate-900/90 p-2 flex items-center justify-center border border-white/10 shadow-lg">
                    <img 
                      src="/logo_s.png" 
                      alt="ShareInAir Only S Emblem" 
                      className="w-full h-full object-contain drop-shadow-md"
                    />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Only 'S' Emblem</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">512×512 PNG • Transparent Background</p>
                  </div>
                  <div className="flex items-center gap-2 w-full mt-auto">
                    <a
                      href="/api/download-s-logo"
                      download="ShareInAir-S-Logo-512x512.png"
                      className="flex-1 py-2 px-3 bg-sky-500 hover:bg-sky-400 text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5"
                    >
                      Download PNG
                    </a>
                    <a
                      href="/assets/logo_s_only.svg"
                      download="ShareInAir-S-Logo.svg"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 bg-white/10 hover:bg-white/15 text-white/90 rounded-lg text-xs font-semibold transition-all border border-white/10"
                    >
                      SVG
                    </a>
                  </div>
                </div>

                {/* 2. App Icon / 512x512 Emblem */}
                <div className="p-4 rounded-xl bg-slate-950/70 border border-white/10 flex flex-col items-center text-center gap-3">
                  <div className="w-24 h-24 rounded-2xl bg-slate-900/80 p-2 flex items-center justify-center border border-white/10 shadow-lg">
                    <img 
                      src="/logo.png" 
                      alt="ShareInAir App Icon" 
                      className="w-full h-full object-contain rounded-xl drop-shadow-md"
                    />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">App Icon / Squircle</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">512×512 PNG • Perfect for Google Cloud Console</p>
                  </div>
                  <div className="flex items-center gap-2 w-full mt-auto">
                    <a
                      href="/api/download-logo"
                      download="ShareInAir-App-Icon-512x512.png"
                      className="flex-1 py-2 px-3 bg-sky-500 hover:bg-sky-400 text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5"
                    >
                      Download PNG
                    </a>
                    <a
                      href="/assets/logo_vector.svg"
                      download="ShareInAir-Emblem.svg"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 bg-white/10 hover:bg-white/15 text-white/90 rounded-lg text-xs font-semibold transition-all border border-white/10"
                    >
                      SVG
                    </a>
                  </div>
                </div>

                {/* 3. Full Horizontal Brand Logo */}
                <div className="p-4 rounded-xl bg-slate-950/70 border border-white/10 flex flex-col items-center text-center gap-3">
                  <div className="w-full h-24 rounded-2xl bg-slate-900/80 px-4 py-2 flex items-center justify-center border border-white/10 shadow-lg">
                    <img 
                      src="/logo_full.png" 
                      alt="ShareInAir Full Brand Logo" 
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Full Brand with Text</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">1000×300 PNG • Icon + Typography</p>
                  </div>
                  <div className="flex items-center gap-2 w-full mt-auto">
                    <a
                      href="/api/download-full-logo"
                      download="ShareInAir-Full-Brand-Logo.png"
                      className="flex-1 py-2 px-3 bg-sky-500 hover:bg-sky-400 text-white rounded-lg text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5"
                    >
                      Download PNG
                    </a>
                    <a
                      href="/assets/logo_full_vector.svg"
                      download="ShareInAir-Full-Logo.svg"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 bg-white/10 hover:bg-white/15 text-white/90 rounded-lg text-xs font-semibold transition-all border border-white/10"
                    >
                      SVG
                    </a>
                  </div>
                </div>
              </div>
            </section>

            <section className="p-6 rounded-2xl bg-sky-950/20 border border-sky-500/20 space-y-3">
              <h3 className="font-bold text-white text-base">Contact Our Engineering Team</h3>
              <p className="text-xs text-slate-300">
                For technical inquiries, enterprise partnerships, or security disclosures, reach out directly to our team at:
              </p>
              <div className="flex items-center gap-2 text-sky-400 text-sm font-semibold">
                <Mail className="w-4 h-4" />
                <a href="mailto:support@shareinair.com" className="hover:underline">support@shareinair.com</a>
              </div>
            </section>
          </article>
        )}

        {/* TAB 3: PRIVACY POLICY */}
        {activeTab === 'privacy' && (
          <article className="space-y-8">
            <header className="space-y-3">
              <span className="text-xs uppercase font-bold tracking-wider text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                GDPR, CCPA & AdSense Compliance
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Privacy Policy & Cookie Disclosures
              </h1>
              <p className="text-xs text-slate-400">
                Last updated: September 30, 2026
              </p>
            </header>

            <div className="space-y-6 text-sm text-slate-300 leading-relaxed">
              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  1. Information We Collect
                </h2>
                <p>
                  ShareInAir operates with a strict data-minimization philosophy. When you initiate a transfer without logging in, we collect only anonymous ephemeral session tokens, temporary room identifiers, and metadata (file size, MIME type) necessary to broker the transfer between devices. We do not inspect file contents or sell your data.
                </p>
              </section>

              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Lock className="w-5 h-5 text-sky-400" />
                  2. File Storage, Retention & Deletion
                </h2>
                <p>
                  All uploaded files are temporarily retained on secured cloud servers to allow receiving parties to complete downloads. Files automatically expire and are irreversibly purged according to room retention rules (1, 3, 7, or 30 days) or immediately upon host room closure.
                </p>
              </section>

              <section className="space-y-3 p-5 rounded-2xl bg-sky-950/20 border border-sky-500/30 text-slate-200">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-sky-400" />
                  3. Google AdSense & Third-Party Advertising Cookies
                </h2>
                <p>
                  Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to our website or other websites on the internet.
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
                  <li>Google's use of advertising cookies enables it and its partners to serve ads to users based on their visit to ShareInAir and other sites on the Internet.</li>
                  <li>Users may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">Google Ads Settings</a> or <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">AboutAds.info</a>.</li>
                  <li>We do not serve ads directly on personal file content, inside private download folders, or in ways that disrupt the security of your files.</li>
                </ul>
              </section>

              <section className="space-y-4 p-5 rounded-2xl bg-sky-950/30 border border-sky-500/40 text-slate-200">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-sky-400" />
                  4. Google API Services User Data Policy & Limited Use Disclosure
                </h2>
                <p className="text-sm font-semibold text-sky-300">
                  ShareInAir's use and transfer to any other app of information received from Google APIs will adhere to the{' '}
                  <a 
                    href="https://developers.google.com/terms/api-services-user-data-policy" 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="underline text-sky-400 hover:text-sky-300"
                  >
                    Google API Services User Data Policy
                  </a>
                  , including the Limited Use requirements.
                </p>
                <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
                  <p>
                    <strong>What Google Data We Access:</strong> When you choose to sign in with Google or authenticate Google Workspace integrations, ShareInAir accesses only essential OAuth scopes:
                  </p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li><strong>Basic Profile & Email (openid, email, profile):</strong> Used exclusively to authenticate your identity, display your avatar/name, and manage your account storage quotas.</li>
                    <li><strong>Google Workspace & Gmail Sharing (if initiated by you):</strong> Used strictly on-demand to compose and dispatch download link notifications directly to your designated email recipients.</li>
                  </ul>
                  <p>
                    <strong>How We Protect & Retain Google Data:</strong> Google user data is securely transmitted over TLS 1.3 encryption and stored in secure Google Cloud Firestore databases with strict role-based access rules. We never store raw Google passwords.
                  </p>
                  <p>
                    <strong>No Sale or Third-Party Sharing:</strong> We do NOT sell Google user data, share it with data brokers, or use Google user data to serve targeted advertisements or train artificial intelligence (AI/ML) models.
                  </p>
                  <p>
                    <strong>How to Revoke Access or Delete Data:</strong> You can disconnect ShareInAir from your Google Account at any time by visiting{' '}
                    <a 
                      href="https://myaccount.google.com/permissions" 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-sky-400 underline"
                    >
                      Google Account Security Settings (Third-party apps with account access)
                    </a>
                    . You may also request complete account and data erasure by contacting <a href="mailto:support@shareinair.com" className="text-sky-400 underline">support@shareinair.com</a>.
                  </p>
                </div>
              </section>

              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-400" />
                  5. Your Rights Under GDPR & CCPA
                </h2>
                <p>
                  You have the right to request access to, correction of, or permanent deletion of any personal data associated with your account. Because anonymous transfer rooms self-destruct automatically, no lingering data records exist after expiration.
                </p>
              </section>
            </div>
          </article>
        )}

        {/* TAB 4: TERMS OF SERVICE */}
        {activeTab === 'terms' && (
          <article className="space-y-8">
            <header className="space-y-3">
              <span className="text-xs uppercase font-bold tracking-wider text-sky-400 bg-sky-500/10 px-3 py-1 rounded-full border border-sky-500/20">
                Legal & Usage Agreement
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Terms of Service
              </h1>
              <p className="text-xs text-slate-400">
                Last updated: September 30, 2026
              </p>
            </header>

            <div className="space-y-6 text-sm text-slate-300 leading-relaxed">
              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white">1. Acceptance of Terms</h2>
                <p>
                  By accessing or using the ShareInAir platform, services, or associated software applications, you agree to be bound by these Terms of Service. If you disagree with any part of these terms, you must not access or use the platform.
                </p>
              </section>

              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white">2. Acceptable Use Policy</h2>
                <p>
                  You are solely responsible for the files you upload, transmit, or share using ShareInAir. You agree not to upload or share:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                  <li>Malicious code, viruses, spyware, trojans, or ransomware.</li>
                  <li>Content that infringes copyright, patent, trademark, or intellectual property rights.</li>
                  <li>Unlawful, harassing, defamatory, or abusive material.</li>
                  <li>Automated bot traffic designed to abuse or degrade platform bandwidth.</li>
                </ul>
              </section>

              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white">3. Content Ownership & Intellectual Property</h2>
                <p>
                  You retain full, unrestricted intellectual property rights over all files, assets, and media uploaded to ShareInAir. ShareInAir claims no ownership or control over your digital content.
                </p>
              </section>

              <section className="space-y-2 p-5 rounded-2xl bg-white/[0.04] border border-white/10">
                <h2 className="text-base font-bold text-white">4. Limitation of Liability</h2>
                <p>
                  ShareInAir is provided on an "AS IS" and "AS AVAILABLE" basis. While we maintain 99.9% uptime infrastructure and enterprise redundancy, we are not liable for incidental data loss resulting from network disconnection or room expiration. Always maintain independent backups of critical data.
                </p>
              </section>
            </div>
          </article>
        )}

        {/* TAB 5: FAQ */}
        {activeTab === 'faq' && (
          <article className="space-y-8">
            <header className="space-y-3">
              <span className="text-xs uppercase font-bold tracking-wider text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                Support & Answers
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Frequently Asked Questions
              </h1>
              <p className="text-base text-slate-300 leading-relaxed">
                Everything you need to know about sharing files, room PINs, encryption, and subscriptions.
              </p>
            </header>

            <div className="space-y-4">
              {[
                {
                  q: 'Is ShareInAir free to use?',
                  a: 'Yes! ShareInAir provides free instantaneous transfers with up to 5GB per room session without requiring any account registration or subscription.',
                },
                {
                  q: 'How does the 6-digit PIN system work?',
                  a: 'When you open a room, a unique 6-digit numeric PIN is assigned to your active session. Any other device visiting ShareInAir can enter that code to join your room and instantly download your files.',
                },
                {
                  q: 'Are my files compressed or resized during upload?',
                  a: 'Never. ShareInAir transfers raw binary streams without transcoding or re-encoding. A 4K video or RAW camera capture will arrive at the recipient device in identical bit-for-bit quality.',
                },
                {
                  q: 'How long do shared files remain available?',
                  a: 'You can choose between 1 Day, 3 Days, 7 Days, or 30 Days when creating your room. Once the timer expires or the host terminates the session, all files are permanently purged.',
                },
                {
                  q: 'What is the Pro Creator plan?',
                  a: 'The Pro Creator plan unlocks massive storage limits (up to 2TB - 200TB), custom vanity room codes, multi-member upload rooms, permanent vault storage, and ad-free priority transfer speeds.',
                },
                {
                  q: 'Can I transfer files between iPhone and Windows PC?',
                  a: 'Yes! Because ShareInAir runs directly in modern mobile and desktop web browsers via WebRTC, you can transfer seamlessly between iPhone, Android, Mac, Windows, Linux, and Chromebooks.',
                },
              ].map((item, index) => (
                <div key={index} className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-sky-400 shrink-0" />
                    {item.q}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed pl-6">{item.a}</p>
                </div>
              ))}
            </div>
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-white/10 bg-slate-950 py-6 px-4 sm:px-8 mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/50">
        <div>&copy; {new Date().getFullYear()} ShareInAir Technologies. All rights reserved.</div>
        <div className="flex items-center gap-4">
          <button onClick={() => setActiveTab('how-it-works')} className="hover:text-white transition-colors">How It Works</button>
          <button onClick={() => setActiveTab('about')} className="hover:text-white transition-colors">About Us</button>
          <button onClick={() => setActiveTab('privacy')} className="hover:text-white transition-colors">Privacy Policy</button>
          <button onClick={() => setActiveTab('terms')} className="hover:text-white transition-colors">Terms</button>
          <button onClick={() => setActiveTab('faq')} className="hover:text-white transition-colors">FAQ</button>
        </div>
      </footer>
    </div>
  );
};
