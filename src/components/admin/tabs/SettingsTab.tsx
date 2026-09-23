import React, { useState, useEffect, useRef } from 'react';
import { Settings, Save, AlertTriangle, CheckCircle2, Lock, Upload, Trash2, Image as ImageIcon } from 'lucide-react';
import { AdminAppSettings } from '../../../types/admin';
import { updateAdminSettings } from '../../../services/adminApi';

interface SettingsTabProps {
  settings: AdminAppSettings | null;
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  isLoading,
  onRefresh,
  isSuperAdmin,
}) => {
  const [formData, setFormData] = useState<AdminAppSettings>({
    maxFileSizeMb: 2048,
    defaultRoomDurationDays: 1,
    maxMembersPerRoom: 10,
    allowGuestUploadsDefault: true,
    maintenanceMode: false,
    maintenanceMessage: 'AirShare is undergoing scheduled system maintenance.',
    rateLimitPerMinute: 120,
    autoCleanupDays: 14,
    enablePublicP2P: true,
    allowedFileExtensions: [],
    blockedFileExtensions: ['.exe', '.bat', '.cmd', '.scr', '.vbs'],
    freeStorageQuotaGb: 5,
    uploadRateLimitPerMinute: 30,
    apiRateLimitPerMinute: 120,
    maxConcurrentUploads: 5,
    freeFileRetentionDays: 0,
    abuseThresholdRiskScore: 70,
    blockDurationHours: 24,
    anonymousSessionExpiryDays: 30,
    freePlanPrice: '0',
    proPlanPrice: '9.99',
    enterprisePlanPrice: '49.00',
    proStorageQuotaGb: 50,
    enterpriseStorageQuotaGb: 500,
  });

  // String state for inputs to allow smooth editing, deleting, backspacing without auto-reset
  const [maxFileSizeMbStr, setMaxFileSizeMbStr] = useState<string>('2048');
  const [defaultRoomDurationDaysStr, setDefaultRoomDurationDaysStr] = useState<string>('1');
  const [maxMembersPerRoomStr, setMaxMembersPerRoomStr] = useState<string>('10');

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Logo management state
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/logo')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.logoDataUrl) {
          setLogoPreview(data.logoDataUrl);
        } else {
          setLogoPreview('/logo.png?v=' + Date.now());
        }
      })
      .catch(() => {});
  }, []);

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setLogoPreview(dataUrl);
      setIsUploadingLogo(true);
      try {
        await fetch('/api/save-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logoDataUrl: dataUrl }),
        });
        try {
          localStorage.setItem('airshare_custom_logo', dataUrl);
        } catch {}
        setSuccessMessage('Brand logo updated and deployed successfully.');
        setTimeout(() => setSuccessMessage(null), 4000);
      } catch (err: any) {
        alert('Failed to save brand logo: ' + err.message);
      } finally {
        setIsUploadingLogo(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    if (!confirm('Reset brand logo to the default falcon emblem?')) return;
    try {
      await fetch('/api/logo', { method: 'DELETE' });
      try {
        localStorage.removeItem('airshare_custom_logo');
      } catch {}
      setLogoPreview(null);
      setSuccessMessage('Brand logo reset to default emblem.');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      alert('Failed to reset logo: ' + err.message);
    }
  };

  useEffect(() => {
    if (settings) {
      setFormData(settings);
      setMaxFileSizeMbStr(String(settings.maxFileSizeMb ?? 2048));
      setDefaultRoomDurationDaysStr(String(settings.defaultRoomDurationDays ?? 1));
      setMaxMembersPerRoomStr(String(settings.maxMembersPerRoom ?? 10));
    }
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      alert('Only Super Administrators can update system settings.');
      return;
    }

    const parsedMembers = parseInt(maxMembersPerRoomStr, 10);
    const validMembers = isNaN(parsedMembers) || parsedMembers < 1 ? 50 : parsedMembers;

    const parsedFileSize = parseInt(maxFileSizeMbStr, 10);
    const validFileSize = isNaN(parsedFileSize) || parsedFileSize < 10 ? 2048 : parsedFileSize;

    const parsedDuration = parseInt(defaultRoomDurationDaysStr, 10);
    const validDuration = isNaN(parsedDuration) || parsedDuration < 1 ? 7 : parsedDuration;

    const payload: AdminAppSettings = {
      ...formData,
      maxMembersPerRoom: validMembers,
      maxFileSizeMb: validFileSize,
      defaultRoomDurationDays: validDuration,
    };

    setIsSaving(true);
    setSuccessMessage(null);
    try {
      await updateAdminSettings(payload);
      setFormData(payload);
      setMaxMembersPerRoomStr(String(validMembers));
      setMaxFileSizeMbStr(String(validFileSize));
      setDefaultRoomDurationDaysStr(String(validDuration));
      setSuccessMessage('Application settings updated and synced across all nodes.');
      onRefresh();
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      alert(`Could not save settings: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex items-center justify-between p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Global Application & Security Settings</h2>
          </div>
          <p className="text-xs text-slate-400">
            Configure system storage thresholds, security policies, and maintenance state.
          </p>
        </div>

        {isSuperAdmin ? (
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-900/30 transition-all cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-xl border border-amber-500/20">
            <Lock className="w-3.5 h-3.5" />
            Super Admin Access Required
          </div>
        )}
      </div>

      {successMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2 text-xs text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Brand Logo Configuration Card */}
      <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold text-white">Application Brand Logo</h3>
          </div>
          <span className="text-[11px] text-slate-400">Fixed header brand emblem</span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80">
          <div className="w-16 h-16 rounded-xl bg-white/[0.08] border border-white/20 p-2 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="Brand Logo Preview"
                className="w-full h-full object-contain drop-shadow"
                onError={() => setLogoPreview(null)}
              />
            ) : (
              <span className="text-[10px] text-slate-400 text-center font-medium">Default Falcon Emblem</span>
            )}
          </div>

          <div className="flex-1 space-y-1 text-center sm:text-left">
            <div className="text-xs font-semibold text-slate-200">Custom Brand Image (PNG/JPEG/WebP)</div>
            <p className="text-[11px] text-slate-400">
              Your deployed brand logo. Normal clicks on the logo in the website header navigate Home and will never open the file upload window.
            </p>
          </div>

          {isSuperAdmin && (
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleUploadLogo}
              />
              <button
                type="button"
                disabled={isUploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-sky-900/30 transition-all cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {isUploadingLogo ? 'Uploading...' : 'Upload New Logo'}
              </button>
              {logoPreview && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  title="Reset to default emblem"
                  className="px-3 py-2 bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-200 rounded-xl text-xs font-medium flex items-center gap-1.5 border border-slate-700/60 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  Reset
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Maintenance Mode Box */}
      <div className={`p-5 rounded-2xl border transition-all ${
        formData.maintenanceMode
          ? 'bg-rose-950/20 border-rose-500/30'
          : 'bg-slate-900/70 border-slate-800'
      }`}>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <AlertTriangle className={`w-4 h-4 ${formData.maintenanceMode ? 'text-rose-400' : 'text-slate-400'}`} />
              <h3 className="text-sm font-bold text-slate-200">Maintenance Mode</h3>
            </div>
            <p className="text-xs text-slate-400">
              When active, normal users will see a maintenance notice preventing new room creation.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={formData.maintenanceMode}
              onChange={(e) => setFormData({ ...formData, maintenanceMode: e.target.checked })}
              disabled={!isSuperAdmin}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600" />
          </label>
        </div>

        {formData.maintenanceMode && (
          <div className="mt-4 pt-4 border-t border-rose-500/20">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Maintenance Notice Message
            </label>
            <input
              type="text"
              value={formData.maintenanceMessage || ''}
              onChange={(e) => setFormData({ ...formData, maintenanceMessage: e.target.value })}
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-rose-500"
            />
          </div>
        )}
      </div>

      {/* Quotas & Room Defaults Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
          <h3 className="text-xs font-semibold text-indigo-300 uppercase tracking-wider">
            Room Defaults & Limits
          </h3>

          {/* Max File Upload Size */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-300">
                Max File Upload Size (MB)
              </label>
              <div className="flex items-center gap-1">
                {[512, 1024, 2048, 5120].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => {
                      setMaxFileSizeMbStr(String(size));
                      setFormData((prev) => ({ ...prev, maxFileSizeMb: size }));
                    }}
                    className={`px-1.5 py-0.5 text-[10px] rounded transition-colors ${
                      maxFileSizeMbStr === String(size)
                        ? 'bg-indigo-600 text-white font-medium'
                        : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {size >= 1024 ? `${size / 1024}GB` : `${size}MB`}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              min={10}
              max={10240}
              value={maxFileSizeMbStr}
              onChange={(e) => {
                const val = e.target.value;
                setMaxFileSizeMbStr(val);
                const num = parseInt(val, 10);
                if (!isNaN(num)) {
                  setFormData((prev) => ({ ...prev, maxFileSizeMb: num }));
                }
              }}
              disabled={!isSuperAdmin}
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">Default 2048 MB (2 GB). Multi-part chunk streaming handles up to 5 GB.</p>
          </div>

          {/* Default Room Duration */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-300">
                Default Room Validity Expiration (Days)
              </label>
              <div className="flex items-center gap-1">
                {[1, 3, 7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDefaultRoomDurationDaysStr(String(d));
                      setFormData((prev) => ({ ...prev, defaultRoomDurationDays: d }));
                    }}
                    className={`px-1.5 py-0.5 text-[10px] rounded transition-colors ${
                      defaultRoomDurationDaysStr === String(d)
                        ? 'bg-indigo-600 text-white font-medium'
                        : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              min={1}
              max={90}
              value={defaultRoomDurationDaysStr}
              onChange={(e) => {
                const val = e.target.value;
                setDefaultRoomDurationDaysStr(val);
                const num = parseInt(val, 10);
                if (!isNaN(num)) {
                  setFormData((prev) => ({ ...prev, defaultRoomDurationDays: num }));
                }
              }}
              disabled={!isSuperAdmin}
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">Active rooms automatically expire after this period unless extended.</p>
          </div>

          {/* Max Connected Members Per Room */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-300">
                Max Connected Members Per Room
              </label>
              <div className="flex items-center gap-1">
                {[10, 25, 50, 100, 250].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setMaxMembersPerRoomStr(String(count));
                      setFormData((prev) => ({ ...prev, maxMembersPerRoom: count }));
                    }}
                    className={`px-1.5 py-0.5 text-[10px] rounded transition-colors cursor-pointer ${
                      maxMembersPerRoomStr === String(count)
                        ? 'bg-indigo-600 text-white font-medium'
                        : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              min={1}
              max={1000}
              value={maxMembersPerRoomStr}
              onChange={(e) => {
                const val = e.target.value;
                setMaxMembersPerRoomStr(val);
                const num = parseInt(val, 10);
                if (!isNaN(num)) {
                  setFormData((prev) => ({ ...prev, maxMembersPerRoom: num }));
                }
              }}
              placeholder="e.g. 50"
              disabled={!isSuperAdmin}
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Simultaneous members per room. Quick presets above or type any custom number (e.g. 50).
            </p>
          </div>
        </div>

        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
          <h3 className="text-xs font-semibold text-indigo-300 uppercase tracking-wider">
            Security & File Policies
          </h3>

          <div className="flex items-center justify-between py-2 border-b border-slate-800/60">
            <div>
              <div className="text-xs font-medium text-slate-200">Allow Guest Member Uploads by Default</div>
              <div className="text-[11px] text-slate-500">When enabled, new rooms start with 2-way uploads active.</div>
            </div>
            <input
              type="checkbox"
              checked={formData.allowGuestUploadsDefault}
              onChange={(e) => setFormData({ ...formData, allowGuestUploadsDefault: e.target.checked })}
              disabled={!isSuperAdmin}
              className="w-4 h-4 text-indigo-600 rounded bg-slate-950 border-slate-800 focus:ring-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-b border-slate-800/60">
            <div>
              <div className="text-xs font-medium text-slate-200">Public WebRTC P2P Acceleration</div>
              <div className="text-[11px] text-slate-500">Allow browsers to negotiate local P2P channels where supported.</div>
            </div>
            <input
              type="checkbox"
              checked={formData.enablePublicP2P}
              onChange={(e) => setFormData({ ...formData, enablePublicP2P: e.target.checked })}
              disabled={!isSuperAdmin}
              className="w-4 h-4 text-indigo-600 rounded bg-slate-950 border-slate-800 focus:ring-0 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Blocked Dangerous File Extensions
            </label>
            <input
              type="text"
              value={(formData.blockedFileExtensions || []).join(', ')}
              onChange={(e) => setFormData({
                ...formData,
                blockedFileExtensions: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
              })}
              disabled={!isSuperAdmin}
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">Comma-separated (e.g. .exe, .bat, .cmd, .scr, .vbs)</p>
          </div>
        </div>
      </div>
    </form>
  );
};
