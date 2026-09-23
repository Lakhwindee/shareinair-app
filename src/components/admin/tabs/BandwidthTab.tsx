import React from 'react';
import { Download, HardDrive, TrendingUp, BarChart3, Clock, FileText } from 'lucide-react';
import { AdminDashboardStats, AdminFileItem } from '../../../types/admin';

interface BandwidthTabProps {
  stats: AdminDashboardStats | null;
  files: AdminFileItem[];
  isLoading: boolean;
}

export const BandwidthTab: React.FC<BandwidthTabProps> = ({
  stats,
  files,
  isLoading,
}) => {
  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const topDownloaded = [...files]
    .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
    .slice(0, 10);

  const ov = stats?.overview || {
    totalDownloads: 0,
    totalBandwidthBytes: 0,
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Total File Downloads</span>
            <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-xl border border-indigo-500/20">
              <Download className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">{ov.totalDownloads}</div>
          <div className="mt-2 text-xs text-slate-400">
            Across all active and historical rooms
          </div>
        </div>

        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Egress Bandwidth Served</span>
            <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/20">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {formatBytes(ov.totalBandwidthBytes)}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Direct streaming & chunked downloads
          </div>
        </div>

        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">24h Download Events</span>
            <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/20">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {stats?.recentActivity.downloadsLast24h || 0}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Recorded in the last 24 hours
          </div>
        </div>
      </div>

      {/* Top Downloaded Files Table */}
      <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-400" />
            Top Downloaded Files
          </h3>
          <span className="text-xs text-slate-400">Ranked by total download count</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Room</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Downloads</th>
                <th className="px-4 py-3">Est. Bandwidth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {topDownloaded.length === 0 || topDownloaded.every(f => !f.downloadCount) ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No download activity recorded yet. Downloads are tracked in real-time as users retrieve files.
                  </td>
                </tr>
              ) : (
                topDownloaded.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-200 truncate max-w-[240px]">
                      {f.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-300 font-bold">
                      #{f.roomCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400">
                      {formatBytes(f.size)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-indigo-400">
                      {f.downloadCount || 0}
                    </td>
                    <td className="px-4 py-3 font-mono text-cyan-400">
                      {formatBytes((f.size || 0) * (f.downloadCount || 0))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
