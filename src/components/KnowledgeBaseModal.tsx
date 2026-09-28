import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, BookOpen, Shield, Zap, HardDrive, FileText, CheckCircle, HelpCircle } from 'lucide-react';

interface KnowledgeBaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KnowledgeBaseModal: React.FC<KnowledgeBaseModalProps> = ({ isOpen, onClose }) => {
  const [activeArticle, setActiveArticle] = useState<number>(0);

  const articles = [
    {
      title: "The Ultimate Guide to Secure P2P File Transfers in 2026",
      category: "Security & Encryption",
      readTime: "6 min read",
      content: `
        <h3 class="text-xl font-bold text-slate-900 mb-3">Understanding Peer-to-Peer (P2P) File Transfer Security</h3>
        <p class="text-slate-600 mb-4 leading-relaxed">
          In today's digital landscape, transferring large files securely without exposing sensitive data to third-party cloud servers is paramount. Peer-to-peer (P2P) file transfer establishes direct encrypted tunnels between sender and receiver devices, ensuring maximum privacy and zero interception risks.
        </p>
        <h4 class="text-lg font-semibold text-slate-800 mb-2">Key Advantages of Encrypted Room Transfers:</h4>
        <ul class="list-disc pl-5 space-y-2 text-slate-600 mb-4">
          <li><strong>End-to-End Encryption:</strong> All data packets are cryptographically secured using robust TLS and WebRTC data channel protocols.</li>
          <li><strong>Ephemeral Storage:</strong> Rooms expire automatically after scheduled durations, leaving no permanent footprint on public servers.</li>
          <li><strong>Granular Permissions:</strong> Senders retain complete control over who can download or upload within active sharing rooms.</li>
        </ul>
        <p class="text-slate-600 leading-relaxed">
          Whether you are sharing high-resolution RAW video footage, 4K design assets, or confidential enterprise documents, utilizing direct room codes guarantees speed and confidentiality.
        </p>
      `
    },
    {
      title: "How Cloud Storage Quotas & Pro Creator Plans Work",
      category: "Storage & Cloud",
      readTime: "5 min read",
      content: `
        <h3 class="text-xl font-bold text-slate-900 mb-3">Optimizing Your Digital Storage and Active Rooms</h3>
        <p class="text-slate-600 mb-4 leading-relaxed">
          Managing large file archives requires scalable cloud infrastructure coupled with high-speed caching. ShareInAir provides tiered storage models ranging from free 5GB allocations up to 200TB Enterprise Ultra configurations.
        </p>
        <h4 class="text-lg font-semibold text-slate-800 mb-2">Understanding Storage Tiers:</h4>
        <ul class="list-disc pl-5 space-y-2 text-slate-600 mb-4">
          <li><strong>Free Tier:</strong> Ideal for quick daily file sharing with 1 active room and generous bandwidth.</li>
          <li><strong>Pro Creator (2TB):</strong> Designed for photographers, videographers, and independent creators handling massive media files.</li>
          <li><strong>Studio & Enterprise (10TB - 200TB):</strong> Enterprise-grade redundancy, lightning-fast CDN acceleration, and multi-user collaboration folders.</li>
        </ul>
        <p class="text-slate-600 leading-relaxed">
          All storage allocations are monitored in real-time via intuitive storage meters, ensuring you never run out of space when delivering deliverables to clients.
        </p>
      `
    },
    {
      title: "Best Practices for Collaborative Folder Sharing",
      category: "Productivity",
      readTime: "4 min read",
      content: `
        <h3 class="text-xl font-bold text-slate-900 mb-3">Streamlining Team Workflows with Shared Rooms</h3>
        <p class="text-slate-600 mb-4 leading-relaxed">
          Collaboration thrives on seamless file accessibility. Instead of scattering documents across multiple email threads and chat applications, centralized rooms allow teams to sync folders instantly.
        </p>
        <h4 class="text-lg font-semibold text-slate-800 mb-2">Productivity Tips for Power Users:</h4>
        <ul class="list-disc pl-5 space-y-2 text-slate-600 mb-4">
          <li>Use 6-digit alphanumeric room codes for quick verbal or text handshakes.</li>
          <li>Enable member upload permissions when working with external contractors or clients.</li>
          <li>Monitor active transfer speeds and download counts directly from your dashboard.</li>
        </ul>
      `
    },
    {
      title: "Frequently Asked Questions (FAQ)",
      category: "Support & Help",
      readTime: "5 min read",
      content: `
        <h3 class="text-xl font-bold text-slate-900 mb-3">Frequently Asked Questions</h3>
        <div class="space-y-4">
          <div>
            <h5 class="font-bold text-slate-800">Q: Are there any file size limits?</h5>
            <p class="text-slate-600 text-sm">A: ShareInAir supports transferring massive files up to 50GB+ per transfer session depending on your plan.</p>
          </div>
          <div>
            <h5 class="font-bold text-slate-800">Q: How long do shared files remain active?</h5>
            <p class="text-slate-600 text-sm">A: Rooms remain active for the duration selected during creation (ranging from 24 hours up to 30 days or permanent storage for Pro users).</p>
          </div>
          <div>
            <h5 class="font-bold text-slate-800">Q: Is my data secure during transmission?</h5>
            <p class="text-slate-600 text-sm">A: Yes, all transmissions use secure HTTPS protocols and encrypted cloud buckets.</p>
          </div>
        </div>
      `
    }
  ];

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-white rounded-3xl w-full max-w-4xl max-h-[85vh] shadow-2xl overflow-hidden flex flex-col border border-slate-100"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">Knowledge Base & Guides</h2>
                <p className="text-slate-500 text-xs">Official documentation, security insights & user guides</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full bg-slate-200/70 text-slate-600 hover:bg-slate-300 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
            {/* Sidebar Article List */}
            <div className="w-full md:w-80 bg-slate-50/70 border-r border-slate-100 p-4 overflow-y-auto space-y-2">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">Articles & Topics</p>
              {articles.map((art, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveArticle(idx)}
                  className={`w-full text-left p-3.5 rounded-2xl transition-all cursor-pointer flex flex-col gap-1 ${
                    activeArticle === idx
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs opacity-80 mb-0.5">
                    <span className="font-semibold uppercase tracking-wider">{art.category}</span>
                    <span>{art.readTime}</span>
                  </div>
                  <h4 className="font-bold text-sm leading-snug">{art.title}</h4>
                </button>
              ))}
            </div>

            {/* Main Article Reader */}
            <div className="flex-1 p-6 md:p-8 overflow-y-auto bg-white">
              <div className="max-w-2xl mx-auto">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-3">
                  <span>{articles[activeArticle].category}</span>
                  <span>&bull;</span>
                  <span>{articles[activeArticle].readTime}</span>
                </div>
                <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 mb-6 tracking-tight">
                  {articles[activeArticle].title}
                </h1>
                <div
                  className="prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-4"
                  dangerouslySetInnerHTML={{ __html: articles[activeArticle].content }}
                />

                <div className="mt-10 pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                  <span>Published by ShareInAir Editorial Team</span>
                  <span>Last Updated: September 2026</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
