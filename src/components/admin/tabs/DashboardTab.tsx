import React from 'react';
import {
  Layers,
  FileText,
  HardDrive,
  Users,
  UserCheck,
  Download,
  Activity,
  ArrowUpRight,
  Clock,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Zap,
  BarChart3,
  Database,
  PieChart,
} from 'lucide-react';
import { AdminDashboardStats } from '../../../types/admin';

interface DashboardTabProps {
  stats: AdminDashboardStats | null;
  registeredUsersCount?: number;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string, filter?: string) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  stats,
  registeredUsersCount = 0,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0.00 MB';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const toGB = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0.00 GB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(3) + ' GB';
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
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium text-slate-500">Loading real-time AirShare telemetry...</span>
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
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. TOP BANNER: VIBRANT COLORFUL GRADIENT HERO */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 text-white rounded-3xl shadow-lg shadow-indigo-200/50 border border-indigo-500/30 relative overflow-hidden">
        {/* Soft background light */}
        <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-64 h-64 rounded-full bg-cyan-400/20 blur-2xl pointer-events-none" />

        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shadow-sm" />
            <span className="text-xs font-bold text-cyan-200 uppercase tracking-wider">
              Live Real-Time Cluster
            </span>
            <span className="text-xs text-white/50">•</span>
            <span className="text-xs text-white/90 font-mono">
              Uptime: {sh ? formatUptime(sh.uptimeSeconds) : 'Active'}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
            AirShare System & Cluster Overview
          </h1>
          <p className="text-xs md:text-sm text-indigo-100/90">
            Real-time telemetry directly from in-memory engine, disk storage, and active room pipelines.
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative z-10">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all flex items-center gap-2 shadow-xs active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : 'text-slate-600'}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('statistics')}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-600 hover:to-pink-600 rounded-xl transition-all shadow-md shadow-fuchsia-900/20 flex items-center gap-1.5 active:scale-95"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>View Storage Statistics</span>
          </button>
        </div>
      </div>

      {/* 2. SPECIAL STORAGE CALLOUT CARD: KITNI GB BHARI HAI SAB USERS KA DATA MILAKR */}
      <div 
        onClick={() => onNavigateTab('statistics')}
        className="p-6 bg-gradient-to-br from-indigo-50/90 via-white to-purple-50/60 border-2 border-indigo-200/80 hover:border-indigo-400 rounded-3xl shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="flex items-center gap-4">
          <div className="p-4 bg-gradient-to-tr from-indigo-600 to-violet-600 text-white rounded-2xl shadow-md shadow-indigo-200 group-hover:scale-105 transition-transform shrink-0">
            <Database className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider bg-indigo-100/80 px-2.5 py-0.5 rounded-full">
                Combined Storage Load
              </span>
              <span className="text-xs text-slate-500">All Rooms & Users Mixed</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-slate-900 mt-1 tracking-tight">
              {toGB(ov.totalStorageBytes)} <span className="text-sm font-semibold text-slate-500">({formatBytes(ov.totalStorageBytes)})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click to view complete breakdown by categories, heaviest rooms, and user contributions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-slate-700">{ov.totalFiles} Total Files</p>
            <p className="text-[11px] text-slate-500">Across {ov.activeRooms} Active Rooms</p>
          </div>
          <button
            type="button"
            className="px-4 py-2 bg-indigo-600 group-hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <span>Open GB Statistics</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3. FIVE KPI CARDS (CLEAN WHITE CARDS WITH VIBRANT COLOR ACCENTS) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Registered Users & Signups */}
        <div 
          onClick={() => onNavigateTab('users')}
          className="p-5 bg-gradient-to-br from-amber-50/60 to-white hover:bg-amber-50/80 border-2 border-amber-200/90 hover:border-amber-400 rounded-2xl transition-all cursor-pointer group shadow-xs hover:shadow-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-amber-900">Signed-Up Users</span>
            <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl group-hover:scale-110 transition-transform">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">{registeredUsersCount}</span>
            <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">accounts</span>
          </div>
          <div className="mt-2 text-[11px] text-amber-700/90 flex items-center justify-between">
            <span>Google & Email signups</span>
            <span className="font-bold underline text-amber-800 group-hover:translate-x-0.5 transition-transform">View →</span>
          </div>
        </div>

        {/* Active Rooms */}
        <div 
          onClick={() => onNavigateTab('rooms')}
          className="p-5 bg-white hover:bg-slate-50/60 border border-slate-200/80 hover:border-indigo-200 rounded-2xl transition-all cursor-pointer group shadow-xs hover:shadow-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">Active Rooms</span>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">{ov.activeRooms}</span>
            <span className="text-xs text-slate-500">/ {ov.totalRooms} total</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 flex items-center gap-1">
            <span className="text-indigo-600 font-bold">{ov.endedRooms}</span> closed or expired
          </div>
        </div>

        {/* Total Files Stored */}
        <div 
          onClick={() => onNavigateTab('files')}
          className="p-5 bg-white hover:bg-slate-50/60 border border-slate-200/80 hover:border-cyan-200 rounded-2xl transition-all cursor-pointer group shadow-xs hover:shadow-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">Live Files</span>
            <div className="p-2.5 bg-cyan-50 text-cyan-600 rounded-xl group-hover:scale-110 transition-transform">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">{ov.totalFiles}</span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">active</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            {stats?.recentActivity.filesLast24h || 0} uploaded in last 24h
          </div>
        </div>

        {/* Storage Consumed */}
        <div 
          onClick={() => onNavigateTab('statistics')}
          className="p-5 bg-white hover:bg-slate-50/60 border border-slate-200/80 hover:border-purple-200 rounded-2xl transition-all cursor-pointer group shadow-xs hover:shadow-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">Platform Data Stored</span>
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl group-hover:scale-110 transition-transform">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">
              {formatBytes(ov.totalStorageBytes)}
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Disk buffer: {formatBytes(sh?.uploadsDiskUsageBytes || 0)}
          </div>
        </div>

        {/* Connected Members */}
        <div 
          onClick={() => onNavigateTab('members')}
          className="p-5 bg-white hover:bg-slate-50/60 border border-slate-200/80 hover:border-emerald-200 rounded-2xl transition-all cursor-pointer group shadow-xs hover:shadow-md"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">Room Peers (P2P)</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-110 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tracking-tight">{ov.activeMembers}</span>
            <span className="text-xs text-slate-500">live sockets</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            {ov.totalMembers} total transfer participants
          </div>
        </div>
      </div>

      {/* 4. SECOND ROW: CATEGORY DISTRIBUTION + CONTAINER HEALTH */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Breakdown (2 columns) */}
        <div className="lg:col-span-2 p-6 bg-white border border-slate-200/80 rounded-3xl space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-indigo-600" />
              Files & Storage Distribution by Category
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('statistics')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 transition-colors flex items-center gap-1"
            >
              Detailed GB breakdown <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3 pt-2">
            {stats?.storageByCategory && stats.storageByCategory.length > 0 ? (
              stats.storageByCategory.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 capitalize flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        cat.category === 'image' ? 'bg-indigo-500' :
                        cat.category === 'video' ? 'bg-rose-500' :
                        cat.category === 'audio' ? 'bg-purple-500' :
                        cat.category === 'document' ? 'bg-sky-500' :
                        cat.category === 'code' ? 'bg-emerald-500' :
                        cat.category === 'archive' ? 'bg-amber-500' :
                        'bg-slate-500'
                      }`} />
                      {cat.category}
                    </span>
                    <span className="text-slate-500">
                      <strong className="text-slate-800 font-bold">{cat.count} files</strong> ({formatBytes(cat.bytes)}) • <span className="font-mono font-bold text-indigo-600">{cat.percentage}%</span>
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        cat.category === 'image' ? 'bg-gradient-to-r from-indigo-500 to-violet-500' :
                        cat.category === 'video' ? 'bg-gradient-to-r from-rose-500 to-pink-500' :
                        cat.category === 'audio' ? 'bg-gradient-to-r from-purple-500 to-indigo-500' :
                        cat.category === 'document' ? 'bg-gradient-to-r from-sky-500 to-cyan-500' :
                        cat.category === 'code' ? 'bg-gradient-to-r from-emerald-500 to-teal-500' :
                        cat.category === 'archive' ? 'bg-gradient-to-r from-amber-500 to-orange-500' :
                        'bg-slate-400'
                      }`}
                      style={{ width: `${Math.max(cat.percentage, cat.count > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-6 text-xs text-slate-400">
                No files uploaded yet in any active rooms.
              </div>
            )}
          </div>
        </div>

        {/* Node Health Gauge */}
        <div className="p-6 bg-white border border-slate-200/80 rounded-3xl flex flex-col justify-between space-y-4 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Container Health
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                sh?.status === 'healthy' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
              }`}>
                {sh?.status?.toUpperCase() || 'HEALTHY'}
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex justify-between text-slate-600 mb-1.5 font-medium">
                  <span>Process Heap Memory</span>
                  <span className="text-slate-900 font-bold">
                    {sh?.memoryUsedMb || 0} MB / {sh?.memoryTotalMb || 0} MB ({sh?.memoryPercentage || 0}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${Math.min(sh?.memoryPercentage || 0, 100)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 text-slate-600">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span>Port Binding:</span>
                  <span className="text-slate-800 font-mono font-medium">0.0.0.0:3000 (Protected)</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span>Maintenance Mode:</span>
                  <span className={sh?.maintenanceMode ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                    {sh?.maintenanceMode ? 'ACTIVE' : 'OFFLINE (Normal)'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span>Total Served Bandwidth:</span>
                  <span className="text-indigo-600 font-bold font-mono">{formatBytes(ov.totalBandwidthBytes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Total File Downloads:</span>
                  <span className="text-slate-800 font-bold">{ov.totalDownloads} downloads</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('system')}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-bold transition-colors"
          >
            View Full Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
};
