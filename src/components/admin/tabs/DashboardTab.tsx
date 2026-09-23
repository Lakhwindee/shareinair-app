import React from 'react';
import {
  Layers,
  FileText,
  HardDrive,
  Users,
  Download,
  Activity,
  ArrowUpRight,
  Clock,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AdminDashboardStats } from '../../../types/admin';

interface DashboardTabProps {
  stats: AdminDashboardStats | null;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  stats,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / (3600 * 24));
    const hours = Math.floor((seconds % (3600 * 24)) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m ${seconds % 60}s`;
  };

  if (!stats && isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Loading real-time AirShare telemetry...</span>
        </div>
      </div>
    );
  }

  const ov = stats?.overview || {
    activeRooms: 0,
    endedRooms: 0,
    totalRooms: 0,
    totalFiles: 0,
    totalStorageBytes: 0,
    activeMembers: 0,
    totalMembers: 0,
    totalDownloads: 0,
    totalBandwidthBytes: 0,
  };

  const sh = stats?.systemHealth;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Banner with Real-time Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/40 border border-slate-800 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              Live Real-Time Cluster
            </span>
            <span className="text-xs text-slate-500">•</span>
            <span className="text-xs text-slate-400">
              Uptime: {sh ? formatUptime(sh.uptimeSeconds) : 'Active'}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            AirShare System & Node Overview
          </h2>
          <p className="text-xs text-slate-400">
            Real telemetry directly from in-memory engine, disk storage, and client event streams.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 rounded-xl transition-all flex items-center gap-2 shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh Metrics
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('rooms')}
            className="px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-all shadow-md shadow-indigo-900/30 flex items-center gap-1.5"
          >
            <Zap className="w-3.5 h-3.5" />
            Manage Active Rooms
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Rooms */}
        <div 
          onClick={() => onNavigateTab('rooms')}
          className="p-5 bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Active Rooms</span>
            <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-xl border border-indigo-500/20 group-hover:bg-indigo-500/20 transition-colors">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">{ov.activeRooms}</span>
            <span className="text-xs text-slate-500">/ {ov.totalRooms} total</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center gap-1">
            <span className="text-indigo-400 font-semibold">{ov.endedRooms}</span> expired or closed
          </div>
        </div>

        {/* Total Files Stored */}
        <div 
          onClick={() => onNavigateTab('files')}
          className="p-5 bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Live Files</span>
            <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/20 group-hover:bg-cyan-500/20 transition-colors">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">{ov.totalFiles}</span>
            <span className="text-xs text-emerald-400">active items</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            {stats?.recentActivity.filesLast24h || 0} added in last 24h
          </div>
        </div>

        {/* Storage Consumed */}
        <div 
          onClick={() => onNavigateTab('system')}
          className="p-5 bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Storage In Rooms</span>
            <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl border border-purple-500/20 group-hover:bg-purple-500/20 transition-colors">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">
              {formatBytes(ov.totalStorageBytes)}
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            Disk buffer: {formatBytes(sh?.uploadsDiskUsageBytes || 0)}
          </div>
        </div>

        {/* Connected Members */}
        <div 
          onClick={() => onNavigateTab('members')}
          className="p-5 bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Connected Members</span>
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 group-hover:bg-emerald-500/20 transition-colors">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">{ov.activeMembers}</span>
            <span className="text-xs text-slate-500">live sockets</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            {ov.totalMembers} all-time room peers
          </div>
        </div>
      </div>

      {/* Second Row: Storage by Category & Node Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Breakdown (2 columns) */}
        <div className="lg:col-span-2 p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-400" />
              Files & Storage Distribution by Category
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('files')}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1"
            >
              Explore all files <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3 pt-2">
            {stats?.storageByCategory && stats.storageByCategory.length > 0 ? (
              stats.storageByCategory.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300 capitalize flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${
                        cat.category === 'image' ? 'bg-indigo-400' :
                        cat.category === 'video' ? 'bg-purple-400' :
                        cat.category === 'audio' ? 'bg-emerald-400' :
                        cat.category === 'document' ? 'bg-cyan-400' :
                        cat.category === 'code' ? 'bg-amber-400' :
                        'bg-slate-400'
                      }`} />
                      {cat.category}
                    </span>
                    <span className="text-slate-400">
                      <span className="text-slate-200 font-semibold">{cat.count} files</span> ({formatBytes(cat.bytes)}) • {cat.percentage}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        cat.category === 'image' ? 'bg-indigo-500' :
                        cat.category === 'video' ? 'bg-purple-500' :
                        cat.category === 'audio' ? 'bg-emerald-500' :
                        cat.category === 'document' ? 'bg-cyan-500' :
                        cat.category === 'code' ? 'bg-amber-500' :
                        'bg-slate-500'
                      }`}
                      style={{ width: `${Math.max(cat.percentage, cat.count > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-6 text-xs text-slate-500">
                No files uploaded yet in any active rooms.
              </div>
            )}
          </div>
        </div>

        {/* Node Health Gauge */}
        <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Container Health
              </h3>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                sh?.status === 'healthy' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
              }`}>
                {sh?.status?.toUpperCase() || 'HEALTHY'}
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
                <div className="flex justify-between text-slate-400 mb-1.5">
                  <span>Process Heap Memory</span>
                  <span className="text-slate-200 font-medium">
                    {sh?.memoryUsedMb || 0} MB / {sh?.memoryTotalMb || 0} MB ({sh?.memoryPercentage || 0}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full"
                    style={{ width: `${Math.min(sh?.memoryPercentage || 0, 100)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 text-slate-400">
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span>Port Binding:</span>
                  <span className="text-slate-200 font-mono">0.0.0.0:3000 (Protected)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span>Maintenance Mode:</span>
                  <span className={sh?.maintenanceMode ? 'text-amber-400 font-semibold' : 'text-emerald-400'}>
                    {sh?.maintenanceMode ? 'ACTIVE' : 'OFFLINE (Normal)'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800/60">
                  <span>Total Served Bandwidth:</span>
                  <span className="text-indigo-400 font-semibold">{formatBytes(ov.totalBandwidthBytes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Total File Downloads:</span>
                  <span className="text-slate-200 font-semibold">{ov.totalDownloads} downloads</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('system')}
            className="w-full py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-xl text-xs font-medium border border-slate-700/60 transition-colors"
          >
            View Full Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
};
