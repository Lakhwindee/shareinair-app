import React, { useState, useEffect } from 'react';
import { Layers, Check, Zap, Sparkles, Shield, HardDrive, Save, CheckCircle2, DollarSign } from 'lucide-react';
import { AdminAppSettings } from '../../../types/admin';
import { updateAdminSettings } from '../../../services/adminApi';

interface PlansTabProps {
  settings: AdminAppSettings | null;
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
  onNavigateTab: (tab: string) => void;
}

export const PlansTab: React.FC<PlansTabProps> = ({
  settings,
  isLoading,
  onRefresh,
  isSuperAdmin,
  onNavigateTab,
}) => {
  const [freePrice, setFreePrice] = useState(settings?.freePlanPrice || '0');
  const [proPrice, setProPrice] = useState(settings?.proPlanPrice || '9.99');
  const [enterprisePrice, setEnterprisePrice] = useState(settings?.enterprisePlanPrice || '49.00');

  const [freeQuota, setFreeQuota] = useState<string>(String(settings?.freeStorageQuotaGb || 5));
  const [proQuota, setProQuota] = useState<string>(String(settings?.proStorageQuotaGb || 50));
  const [entQuota, setEntQuota] = useState<string>(String(settings?.enterpriseStorageQuotaGb || 500));

  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setFreePrice(settings.freePlanPrice || '0');
      setProPrice(settings.proPlanPrice || '9.99');
      setEnterprisePrice(settings.enterprisePlanPrice || '49.00');
      setFreeQuota(String(settings.freeStorageQuotaGb || 5));
      setProQuota(String(settings.proStorageQuotaGb || 50));
      setEntQuota(String(settings.enterpriseStorageQuotaGb || 500));
    }
  }, [settings]);

  const handleSavePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      alert('Only Super Administrators can modify subscription plans and pricing.');
      return;
    }
    setIsSaving(true);
    setSuccessMsg(null);
    try {
      await updateAdminSettings({
        ...settings,
        freePlanPrice: freePrice,
        proPlanPrice: proPrice,
        enterprisePlanPrice: enterprisePrice,
        freeStorageQuotaGb: parseInt(freeQuota, 10) || 5,
        proStorageQuotaGb: parseInt(proQuota, 10) || 50,
        enterpriseStorageQuotaGb: parseInt(entQuota, 10) || 500,
      } as any);
      setSuccessMsg('Plan pricing and storage quotas updated successfully across all nodes.');
      onRefresh();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(`Failed to save plan pricing: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSavePrices} className="space-y-6 animate-in fade-in duration-150">
      <div className="p-5 bg-white border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-indigo-600" />
            <span>International Subscription Plans & Pricing ($ USD)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Modify global subscription pricing in US Dollars ($), tier storage quotas, and feature limits in real-time.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 cursor-pointer transition-all"
          >
            Global Quotas →
          </button>
          {isSuperAdmin && (
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-200 transition-all cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving Prices...' : 'Save Plan Prices ($)'}
            </button>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-800 font-medium shadow-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Free Tier */}
        <div className="p-6 bg-white border border-slate-200/80 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Public Standard</h3>
              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full">
                DEFAULT
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black text-slate-900">${freePrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ month</span>
            </div>
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Plan Price ($ USD)</label>
                <input
                  type="text"
                  value={freePrice}
                  onChange={(e) => setFreePrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={freeQuota}
                  onChange={(e) => setFreeQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-4 border-t border-slate-150 space-y-2 text-xs text-slate-600 font-medium">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Zero-login instant 6-digit drop</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Automatic room expiry</span>
            </div>
          </div>
        </div>

        {/* Pro Tier */}
        <div className="p-6 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/30 border-2 border-indigo-200 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-indigo-700">CloudDrive Pro</h3>
              <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-full">
                POPULAR
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black text-slate-900">${proPrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ month</span>
            </div>
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[11px] font-bold text-indigo-700 mb-1">Pro Plan Price ($ USD)</label>
                <input
                  type="text"
                  value={proPrice}
                  onChange={(e) => setProPrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-indigo-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={proQuota}
                  onChange={(e) => setProQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-4 border-t border-indigo-100 space-y-2 text-xs text-slate-600 font-medium">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Personal persistent Google account storage</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Active host room dashboard & auto-sync</span>
            </div>
          </div>
        </div>

        {/* Enterprise Tier */}
        <div className="p-6 bg-white border border-slate-200/80 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Enterprise Cluster</h3>
              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full">
                CUSTOM
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-black text-slate-900">${enterprisePrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ month</span>
            </div>
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Enterprise Price ($ USD)</label>
                <input
                  type="text"
                  value={enterprisePrice}
                  onChange={(e) => setEnterprisePrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={entQuota}
                  onChange={(e) => setEntQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-4 border-t border-slate-150 space-y-2 text-xs text-slate-600 font-medium">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>Dedicated bandwidth allocation</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>Priority Direct WebRTC Mesh Delivery</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
