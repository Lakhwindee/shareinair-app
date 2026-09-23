import React, { useState, useEffect } from 'react';
import { HardDrive } from 'lucide-react';
import { getStoredAnonymousUserId } from '../services/firebase';

export const StorageIndicator: React.FC = () => {
  const [usageBytes, setUsageBytes] = useState(0);
  const [quotaBytes, setQuotaBytes] = useState(5 * 1024 * 1024 * 1024);

  const fetchStorageStats = async () => {
    try {
      const anonId = getStoredAnonymousUserId();
      const res = await fetch('/api/anonymous/session', {
        headers: { 'x-anonymous-user-id': anonId }
      });
      const data = await res.json();
      if (data && data.success) {
        setUsageBytes(data.storageUsedBytes || 0);
        setQuotaBytes(data.storageQuotaBytes || (5 * 1024 * 1024 * 1024));
      }
    } catch {}
  };

  useEffect(() => {
    fetchStorageStats();
    const interval = setInterval(fetchStorageStats, 10000);
    return () => clearInterval(interval);
  }, []);

  const usedGb = (usageBytes / (1024 * 1024 * 1024)).toFixed(1);
  const quotaGb = (quotaBytes / (1024 * 1024 * 1024)).toFixed(0);
  const percentage = Math.min(100, Math.max(0, (usageBytes / quotaBytes) * 100));

  let barColor = 'bg-cyan-500';
  if (percentage >= 90) barColor = 'bg-rose-500';
  else if (percentage >= 75) barColor = 'bg-amber-500';

  return (
    <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-300">
      <HardDrive className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-3 font-mono text-[11px]">
          <span className="text-white font-medium">{usedGb} GB / {quotaGb} GB used</span>
          <span className={percentage >= 90 ? 'text-rose-400 font-bold' : 'text-slate-400'}>{percentage.toFixed(0)}%</span>
        </div>
        <div className="w-28 h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div className={`h-full transition-all duration-500 ${barColor}`} style={{ width: `${percentage}%` }} />
        </div>
      </div>
    </div>
  );
};
