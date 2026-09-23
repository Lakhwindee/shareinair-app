import React, { useState } from 'react';
import { Cpu, HardDrive, Server, Sparkles, RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { flushAdminCache } from '../../../services/adminApi';

interface SystemTabProps {
  systemHealth: any;
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

export const SystemTab: React.FC<SystemTabProps> = ({
  systemHealth,
  isLoading,
  onRefresh,
  isSuperAdmin,
}) => {
  const [isFlushing, setIsFlushing] = useState<boolean>(false);
  const [flushResult, setFlushResult] = useState<string | null>(null);

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatUptime = (seconds: number): string => {
    if (!seconds) return '0s';
    const days = Math.floor(seconds / (3600 * 24));
    const hours = Math.floor((seconds % (3600 * 24)) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days} days, ${hours} hours, ${mins} mins`;
    if (hours > 0) return `${hours} hours, ${mins} mins`;
    return `${mins} mins, ${Math.round(seconds % 60)} secs`;
  };

  const handleFlush = async () => {
    setIsFlushing(true);
    setFlushResult(null);
    try {
      const res = await flushAdminCache();
      setFlushResult(res.message);
      onRefresh();
      setTimeout(() => setFlushResult(null), 5000);
    } catch (err: any) {
      alert(`Flush failed: ${err.message}`);
    } finally {
      setIsFlushing(false);
    }
  };

  const mem = systemHealth?.memory || {};
  const disk = systemHealth?.uploadsStorage || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex items-center justify-between p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-emerald-400" />
            <h2 className="text-sm font-bold text-white">Node.js Engine & Host Diagnostics</h2>
          </div>
          <p className="text-xs text-slate-400">
            Hardware resource allocation, process memory heap, and disk space usage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 text-slate-300 hover:text-white bg-slate-800 border border-slate-700/60 rounded-xl transition-colors shadow-sm"
            title="Refresh diagnostics"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleFlush}
              disabled={isFlushing}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-all shadow-md shadow-indigo-900/30 flex items-center gap-1.5"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isFlushing ? 'animate-spin' : ''}`} />
              {isFlushing ? 'Flushing...' : 'Flush Temp Buffer'}
            </button>
          )}
        </div>
      </div>

      {flushResult && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2 text-xs text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{flushResult}</span>
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Memory & Uptime */}
        <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
          <h3 className="text-xs font-semibold text-indigo-300 uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-400" />
            Runtime Performance
          </h3>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Process Uptime:</span>
              <span className="font-semibold text-white">{formatUptime(systemHealth?.uptimeSeconds || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Heap Used:</span>
              <span className="font-mono text-indigo-300">{formatBytes(mem.heapUsedBytes || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Heap Total:</span>
              <span className="font-mono text-slate-300">{formatBytes(mem.heapTotalBytes || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Process Resident Set (RSS):</span>
              <span className="font-mono text-slate-300">{formatBytes(mem.rssBytes || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Host Free Physical RAM:</span>
              <span className="font-mono text-emerald-400">{formatBytes(mem.systemFreeBytes || 0)}</span>
            </div>
          </div>
        </div>

        {/* Disk & File Storage */}
        <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
          <h3 className="text-xs font-semibold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-400" />
            Uploads Storage Volume
          </h3>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Storage Directory:</span>
              <span className="font-mono text-slate-300 text-[11px] truncate max-w-[200px]" title={disk.path}>
                {disk.path || './uploads'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Total Binary Files on Disk:</span>
              <span className="font-semibold text-white">{disk.fileCount || 0} items</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Total Disk Size Used:</span>
              <span className="font-mono text-cyan-400 font-bold">{formatBytes(disk.totalBytes || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-800/60">
              <span className="text-slate-400">Node Engine Version:</span>
              <span className="font-mono text-slate-300">{systemHealth?.nodeVersion || process.version}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Host Platform / Architecture:</span>
              <span className="font-mono text-slate-300">{systemHealth?.platform} ({systemHealth?.arch})</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
