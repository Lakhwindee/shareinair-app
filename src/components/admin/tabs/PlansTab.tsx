import React, { useState, useEffect } from 'react';
import { Check, Sparkles, Shield, HardDrive, Save, CheckCircle2, DollarSign, Clock } from 'lucide-react';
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
  // Prices
  const [freePrice, setFreePrice] = useState(settings?.freePlanPrice || '0');
  const [proPrice, setProPrice] = useState(settings?.proPlanPrice || '9.99');
  const [businessPrice, setBusinessPrice] = useState(settings?.businessPlanPrice || '29.99');
  const [agencyPrice, setAgencyPrice] = useState(settings?.agencyPlanPrice || '79.99');
  const [enterprisePrice, setEnterprisePrice] = useState(settings?.enterprisePlanPrice || '199.99');

  // Quotas (GB)
  const [freeQuota, setFreeQuota] = useState<string>(String(settings?.freeStorageQuotaGb || 10));
  const [proQuota, setProQuota] = useState<string>(String(settings?.proStorageQuotaGb || 2000));
  const [businessQuota, setBusinessQuota] = useState<string>(String(settings?.businessStorageQuotaGb || 10000));
  const [agencyQuota, setAgencyQuota] = useState<string>(String(settings?.agencyStorageQuotaGb || 50000));
  const [entQuota, setEntQuota] = useState<string>(String(settings?.enterpriseStorageQuotaGb || 200000));

  // Max Room Durations (Days)
  const [freeDuration, setFreeDuration] = useState<string>(String(settings?.freeMaxRoomDurationDays || 3));
  const [proDuration, setProDuration] = useState<string>(String(settings?.proMaxRoomDurationDays || 14));
  const [businessDuration, setBusinessDuration] = useState<string>(String(settings?.businessMaxRoomDurationDays || 30));
  const [agencyDuration, setAgencyDuration] = useState<string>(String(settings?.agencyMaxRoomDurationDays || 60));
  const [enterpriseDuration, setEnterpriseDuration] = useState<string>(String(settings?.enterpriseMaxRoomDurationDays || 90));

  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setFreePrice(settings.freePlanPrice || '0');
      setProPrice(settings.proPlanPrice || '9.99');
      setBusinessPrice(settings.businessPlanPrice || '29.99');
      setAgencyPrice(settings.agencyPlanPrice || '79.99');
      setEnterprisePrice(settings.enterprisePlanPrice || '199.99');

      setFreeQuota(String(settings.freeStorageQuotaGb || 10));
      setProQuota(String(settings.proStorageQuotaGb || 2000));
      setBusinessQuota(String(settings.businessStorageQuotaGb || 10000));
      setAgencyQuota(String(settings.agencyStorageQuotaGb || 50000));
      setEntQuota(String(settings.enterpriseStorageQuotaGb || 200000));

      setFreeDuration(String(settings.freeMaxRoomDurationDays || 3));
      setProDuration(String(settings.proMaxRoomDurationDays || 14));
      setBusinessDuration(String(settings.businessMaxRoomDurationDays || 30));
      setAgencyDuration(String(settings.agencyMaxRoomDurationDays || 60));
      setEnterpriseDuration(String(settings.enterpriseMaxRoomDurationDays || 90));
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
        businessPlanPrice: businessPrice,
        agencyPlanPrice: agencyPrice,
        enterprisePlanPrice: enterprisePrice,
        freeStorageQuotaGb: parseInt(freeQuota, 10) || 10,
        proStorageQuotaGb: parseInt(proQuota, 10) || 2000,
        businessStorageQuotaGb: parseInt(businessQuota, 10) || 10000,
        agencyStorageQuotaGb: parseInt(agencyQuota, 10) || 50000,
        enterpriseStorageQuotaGb: parseInt(entQuota, 10) || 200000,
        freeMaxRoomDurationDays: parseInt(freeDuration, 10) || 3,
        proMaxRoomDurationDays: parseInt(proDuration, 10) || 14,
        businessMaxRoomDurationDays: parseInt(businessDuration, 10) || 30,
        agencyMaxRoomDurationDays: parseInt(agencyDuration, 10) || 60,
        enterpriseMaxRoomDurationDays: parseInt(enterpriseDuration, 10) || 90,
      } as any);
      setSuccessMsg('All 5 Subscription Plans, Room Expiry Durations, and Storage Quotas updated successfully.');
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
            <span>International Storage Tiers & Room Durations ($ USD)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage global plans from 10 GB (3 days) up to 200 TB (90 days / 3 months) with live pricing.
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
              {isSaving ? 'Saving Plans...' : 'Save Plan Tiers ($)'}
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Tier 1: Free Starter */}
        <div className="p-5 bg-white border border-slate-200/80 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Free Starter</h3>
              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                DEFAULT
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-slate-900">${freePrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ mo</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Price ($ USD)</label>
                <input
                  type="text"
                  value={freePrice}
                  onChange={(e) => setFreePrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={freeQuota}
                  onChange={(e) => setFreeQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Room Expiry (Days)</label>
                <input
                  type="number"
                  value={freeDuration}
                  onChange={(e) => setFreeDuration(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-150 space-y-1 text-[11px] text-slate-600 font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>10 GB quick transfers</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>3-Day room retention</span>
            </div>
          </div>
        </div>

        {/* Tier 2: Pro Creator (2 TB) */}
        <div className="p-5 bg-gradient-to-br from-indigo-50/40 via-white to-sky-50/30 border-2 border-indigo-200 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-indigo-700">Pro Creator (2TB)</h3>
              <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                POPULAR
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-slate-900">${proPrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ mo</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-indigo-700 mb-1">Price ($ USD)</label>
                <input
                  type="text"
                  value={proPrice}
                  onChange={(e) => setProPrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-indigo-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={proQuota}
                  onChange={(e) => setProQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-indigo-700 mb-1">Room Expiry (Days)</label>
                <input
                  type="number"
                  value={proDuration}
                  onChange={(e) => setProDuration(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-3 border-t border-indigo-100 space-y-1 text-[11px] text-slate-600 font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>2,000 GB persistent vault</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>14-Day room retention</span>
            </div>
          </div>
        </div>

        {/* Tier 3: Studio / Business (10 TB) */}
        <div className="p-5 bg-white border border-slate-200/80 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Studio (10TB)</h3>
              <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                TEAMS
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-slate-900">${businessPrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ mo</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Price ($ USD)</label>
                <input
                  type="text"
                  value={businessPrice}
                  onChange={(e) => setBusinessPrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={businessQuota}
                  onChange={(e) => setBusinessQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Room Expiry (Days)</label>
                <input
                  type="number"
                  value={businessDuration}
                  onChange={(e) => setBusinessDuration(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-150 space-y-1 text-[11px] text-slate-600 font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>10,000 GB workspace</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>30-Day (1 Mo) retention</span>
            </div>
          </div>
        </div>

        {/* Tier 4: Agency Mega (50 TB) */}
        <div className="p-5 bg-white border border-slate-200/80 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Agency (50TB)</h3>
              <span className="text-[10px] font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                HIGH VOL
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-slate-900">${agencyPrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ mo</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Price ($ USD)</label>
                <input
                  type="text"
                  value={agencyPrice}
                  onChange={(e) => setAgencyPrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={agencyQuota}
                  onChange={(e) => setAgencyQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Room Expiry (Days)</label>
                <input
                  type="number"
                  value={agencyDuration}
                  onChange={(e) => setAgencyDuration(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-150 space-y-1 text-[11px] text-slate-600 font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-purple-600 shrink-0" />
              <span>50,000 GB enterprise vault</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-600 shrink-0" />
              <span>60-Day (2 Mos) retention</span>
            </div>
          </div>
        </div>

        {/* Tier 5: Enterprise Ultra (200 TB / 3 Months) */}
        <div className="p-5 bg-gradient-to-br from-amber-500/10 via-white to-orange-500/10 border-2 border-amber-400 rounded-2xl space-y-4 relative flex flex-col justify-between shadow-md">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-amber-800">Ultra (200TB)</h3>
              <span className="text-[10px] font-black bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 px-2 py-0.5 rounded-full">
                🏆 3 MONTHS
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-slate-900">${enterprisePrice}</span>
              <span className="text-xs text-slate-400 font-medium">/ mo</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-amber-800 mb-1">Price ($ USD)</label>
                <input
                  type="text"
                  value={enterprisePrice}
                  onChange={(e) => setEnterprisePrice(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-amber-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-800 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={entQuota}
                  onChange={(e) => setEntQuota(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-amber-500 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-800 mb-1">Room Expiry (Days)</label>
                <input
                  type="number"
                  value={enterpriseDuration}
                  onChange={(e) => setEnterpriseDuration(e.target.value)}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-amber-500 font-mono font-bold"
                />
              </div>
            </div>
          </div>
          <div className="pt-3 border-t border-amber-200 space-y-1 text-[11px] text-amber-900 font-bold">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>200,000 GB mega cluster</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>90-Day (3 Full Mos) duration</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
