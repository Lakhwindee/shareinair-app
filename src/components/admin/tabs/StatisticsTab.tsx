import React, { useState, useMemo } from 'react';
import {
  HardDrive,
  BarChart3,
  Layers,
  FileText,
  Users,
  Video,
  Music,
  Image as ImageIcon,
  Archive,
  Code2,
  RefreshCw,
  TrendingUp,
  ArrowUpRight,
  Download,
  Search,
  Filter,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  PieChart,
  Crown,
  Database,
  Shield,
  Zap,
} from 'lucide-react';
import { AdminDashboardStats, AdminRoomItem, AdminFileItem } from '../../../types/admin';

interface StatisticsTabProps {
  stats: AdminDashboardStats | null;
  rooms: AdminRoomItem[];
  files: AdminFileItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string, filter?: string) => void;
}

export const StatisticsTab: React.FC<StatisticsTabProps> = ({
  stats,
  rooms,
  files,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roomSortBy, setRoomSortBy] = useState<'size_desc' | 'size_asc' | 'files_desc' | 'code'>('size_desc');
  const [unitMode, setUnitMode] = useState<'auto' | 'gb' | 'mb'>('auto');

  // Format bytes into human readable GB, MB, KB
  const formatBytes = (bytes: number, forcedUnit?: 'auto' | 'gb' | 'mb'): string => {
    if (!bytes || bytes <= 0) return '0.00 MB';
    if (forcedUnit === 'gb' || (forcedUnit === 'auto' && bytes >= 1024 * 1024 * 1024)) {
      return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }
    if (forcedUnit === 'mb' || (forcedUnit === 'auto' && bytes >= 1024 * 1024)) {
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }
    if (bytes >= 1024) {
      return (bytes / 1024).toFixed(1) + ' KB';
    }
    return bytes + ' B';
  };

  // Convert raw bytes specifically to exact GB value
  const toGB = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0.00 GB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(3) + ' GB';
  };

  // Aggregated data calculations combining ALL users and ALL rooms
  const totalCombinedStorageBytes = useMemo(() => {
    // 1. First priority: sum all file sizes across all rooms
    let sum = 0;
    if (Array.isArray(rooms) && rooms.length > 0) {
      rooms.forEach((r) => {
        if (Array.isArray(r.files)) {
          r.files.forEach((f) => {
            sum += Number(f.size) || 0;
          });
        } else if (r.totalSizeBytes) {
          sum += Number(r.totalSizeBytes) || 0;
        }
      });
    }

    // 2. If rooms sum is 0, check stats.overview.totalStorageBytes or disk usage
    if (sum === 0 && stats?.overview?.totalStorageBytes) {
      sum = stats.overview.totalStorageBytes;
    }
    if (sum === 0 && stats?.systemHealth?.uploadsDiskUsageBytes) {
      sum = stats.systemHealth.uploadsDiskUsageBytes;
    }
    return sum;
  }, [rooms, stats]);

  // Total files count combining all rooms
  const totalCombinedFilesCount = useMemo(() => {
    let count = 0;
    if (Array.isArray(rooms) && rooms.length > 0) {
      rooms.forEach((r) => {
        count += (r.files && Array.isArray(r.files)) ? r.files.length : (r.fileCount || 0);
      });
    }
    if (count === 0 && stats?.overview?.totalFiles) {
      count = stats.overview.totalFiles;
    }
    return count;
  }, [rooms, stats]);

  // Aggregate storage by category across all rooms
  const categoryStats = useMemo(() => {
    const catMap: Record<string, { count: number; bytes: number; color: string; label: string; icon: any }> = {
      video: { count: 0, bytes: 0, color: 'from-rose-500 to-pink-500', label: 'Videos', icon: Video },
      audio: { count: 0, bytes: 0, color: 'from-purple-500 to-indigo-500', label: 'Audio & Music', icon: Music },
      image: { count: 0, bytes: 0, color: 'from-sky-500 to-cyan-500', label: 'Images & Photos', icon: ImageIcon },
      document: { count: 0, bytes: 0, color: 'from-blue-600 to-indigo-600', label: 'Documents & PDFs', icon: FileText },
      archive: { count: 0, bytes: 0, color: 'from-amber-500 to-orange-500', label: 'ZIP & Archives', icon: Archive },
      code: { count: 0, bytes: 0, color: 'from-emerald-500 to-teal-500', label: 'Code & Scripts', icon: Code2 },
      other: { count: 0, bytes: 0, color: 'from-slate-400 to-slate-600', label: 'Other Files', icon: Database },
    };

    // Traverse all room files
    rooms.forEach((r) => {
      (r.files || []).forEach((f) => {
        const cat = (f.category || 'other').toLowerCase();
        const target = catMap[cat] || catMap.other;
        target.count += 1;
        target.bytes += Number(f.size) || 0;
      });
    });

    // Fallback to stats.storageByCategory if room files were empty
    if (totalCombinedStorageBytes > 0 && Object.values(catMap).every((c) => c.bytes === 0) && stats?.storageByCategory) {
      stats.storageByCategory.forEach((sc) => {
        const cat = (sc.category || 'other').toLowerCase();
        const target = catMap[cat] || catMap.other;
        target.count += sc.count || 0;
        target.bytes += sc.bytes || 0;
      });
    }

    return Object.entries(catMap)
      .map(([id, data]) => ({
        id,
        ...data,
        gb: (data.bytes / (1024 * 1024 * 1024)).toFixed(3),
        percentage: totalCombinedStorageBytes > 0 ? (data.bytes / totalCombinedStorageBytes) * 100 : 0,
      }))
      .sort((a, b) => b.bytes - a.bytes);
  }, [rooms, totalCombinedStorageBytes, stats]);

  // Aggregate user/uploader contributions across ALL rooms
  const uploaderStats = useMemo(() => {
    const userMap: Record<string, { id: string; name: string; filesCount: number; bytes: number; roomsCount: Set<string> }> = {};

    rooms.forEach((r) => {
      (r.files || []).forEach((f) => {
        const uploaderName = f.uploaderName || (r.hostName && f.uploaderName === 'Host' ? r.hostName : 'Host / Creator');
        const key = uploaderName.trim().toLowerCase();
        if (!userMap[key]) {
          userMap[key] = {
            id: key,
            name: uploaderName,
            filesCount: 0,
            bytes: 0,
            roomsCount: new Set(),
          };
        }
        userMap[key].filesCount += 1;
        userMap[key].bytes += Number(f.size) || 0;
        userMap[key].roomsCount.add(r.code);
      });
    });

    return Object.values(userMap)
      .map((u) => ({
        ...u,
        roomsCount: u.roomsCount.size,
        percentage: totalCombinedStorageBytes > 0 ? (u.bytes / totalCombinedStorageBytes) * 100 : 0,
      }))
      .sort((a, b) => b.bytes - a.bytes);
  }, [rooms, totalCombinedStorageBytes]);

  // Find the largest file across all rooms
  const largestFile = useMemo(() => {
    let top: { name: string; size: number; roomCode: string; uploaderName?: string; category?: string } | null = null;
    rooms.forEach((r) => {
      (r.files || []).forEach((f) => {
        const size = Number(f.size) || 0;
        if (!top || size > top.size) {
          top = {
            name: f.name,
            size,
            roomCode: r.code,
            uploaderName: f.uploaderName,
            category: f.category,
          };
        }
      });
    });
    return top;
  }, [rooms]);

  // Sort & filter room storage list
  const filteredRooms = useMemo(() => {
    let list = rooms.map((r) => {
      let roomBytes = 0;
      if (Array.isArray(r.files)) {
        roomBytes = r.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
      } else {
        roomBytes = Number(r.totalSizeBytes) || 0;
      }
      return {
        ...r,
        computedBytes: roomBytes,
        computedFilesCount: (r.files && Array.isArray(r.files)) ? r.files.length : (r.fileCount || 0),
        percentageOfTotal: totalCombinedStorageBytes > 0 ? (roomBytes / totalCombinedStorageBytes) * 100 : 0,
      };
    });

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((r) =>
        r.code.toLowerCase().includes(q) ||
        (r.hostName && r.hostName.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => {
      if (roomSortBy === 'size_desc') return b.computedBytes - a.computedBytes;
      if (roomSortBy === 'size_asc') return a.computedBytes - b.computedBytes;
      if (roomSortBy === 'files_desc') return b.computedFilesCount - a.computedFilesCount;
      return a.code.localeCompare(b.code);
    });
  }, [rooms, searchQuery, roomSortBy, totalCombinedStorageBytes]);

  // Top 8 largest individual files across the entire platform
  const topLargestFiles = useMemo(() => {
    const allFiles: { name: string; size: number; roomCode: string; uploaderName?: string; category?: string; uploadedAt?: number }[] = [];
    rooms.forEach((r) => {
      (r.files || []).forEach((f) => {
        allFiles.push({
          name: f.name,
          size: Number(f.size) || 0,
          roomCode: r.code,
          uploaderName: f.uploaderName,
          category: f.category,
          uploadedAt: f.uploadedAt,
        });
      });
    });
    return allFiles.sort((a, b) => b.size - a.size).slice(0, 8);
  }, [rooms]);

  // Total server allocated limit (default 50 GB or configurable)
  const totalAllocatedQuotaGb = 50;
  const totalAllocatedQuotaBytes = totalAllocatedQuotaGb * 1024 * 1024 * 1024;
  const quotaUsedPercent = Math.min(100, Math.max(0, (totalCombinedStorageBytes / totalAllocatedQuotaBytes) * 100));

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. HERO BANNER: TOTAL GB FILLED COMBINED */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 text-white p-6 md:p-8 shadow-xl shadow-indigo-500/15 border border-indigo-400/30">
        {/* Subtle decorative glowing background shapes */}
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-cyan-400/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-xs font-semibold text-white">
              <Database className="w-3.5 h-3.5 text-cyan-300" />
              <span>Platform-Wide Combined Storage Analytics</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] text-cyan-200 font-mono">Live All Rooms Mixed</span>
            </div>

            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight drop-shadow-xs">
              {toGB(totalCombinedStorageBytes)}
            </h1>

            <p className="text-sm md:text-base text-indigo-100/90 max-w-2xl leading-relaxed">
              Total data stored across <strong className="text-white font-bold">{rooms.length} rooms</strong> and uploaded by all users combined.
              Equivalent to <strong className="text-white font-mono">{formatBytes(totalCombinedStorageBytes, 'mb')}</strong> ({totalCombinedStorageBytes.toLocaleString()} bytes).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Unit Switcher */}
            <div className="inline-flex items-center p-1 bg-white/15 backdrop-blur-md rounded-2xl border border-white/20">
              <button
                type="button"
                onClick={() => setUnitMode('auto')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  unitMode === 'auto' ? 'bg-white text-indigo-700 shadow-md' : 'text-white/80 hover:text-white'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => setUnitMode('gb')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  unitMode === 'gb' ? 'bg-white text-indigo-700 shadow-md' : 'text-white/80 hover:text-white'
                }`}
              >
                GB
              </button>
              <button
                type="button"
                onClick={() => setUnitMode('mb')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  unitMode === 'mb' ? 'bg-white text-indigo-700 shadow-md' : 'text-white/80 hover:text-white'
                }`}
              >
                MB
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="px-4 py-2.5 bg-white hover:bg-slate-50 text-indigo-700 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-black/10 active:scale-95"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Stats</span>
            </button>
          </div>
        </div>

        {/* Global Storage Capacity Progress Meter */}
        <div className="relative z-10 mt-6 pt-6 border-t border-white/15">
          <div className="flex items-center justify-between text-xs font-medium mb-2">
            <span className="text-white/90 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-cyan-300" />
              <span>Server Capacity Allocation: <strong>{toGB(totalCombinedStorageBytes)}</strong> / {totalAllocatedQuotaGb} GB Allocated</span>
            </span>
            <span className="font-mono font-bold text-white bg-white/20 px-2 py-0.5 rounded-lg text-[11px]">
              {quotaUsedPercent.toFixed(1)}% Used
            </span>
          </div>

          <div className="w-full bg-black/25 rounded-full h-3.5 overflow-hidden p-0.5 border border-white/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-white transition-all duration-500 shadow-sm"
              style={{ width: `${Math.max(1, quotaUsedPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. SIX COLORFUL KPI STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Total GB Card */}
        <div className="p-5 bg-white border border-indigo-100 hover:border-indigo-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Total GB Filled</span>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight">
            {toGB(totalCombinedStorageBytes)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {formatBytes(totalCombinedStorageBytes, unitMode)} total
          </p>
        </div>

        {/* Total Files Uploaded */}
        <div className="p-5 bg-white border border-sky-100 hover:border-sky-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Total Files</span>
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl group-hover:scale-110 transition-transform">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight">
            {totalCombinedFilesCount.toLocaleString()}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Across {rooms.length} rooms
          </p>
        </div>

        {/* Total Rooms */}
        <div className="p-5 bg-white border border-emerald-100 hover:border-emerald-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Active Rooms</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl group-hover:scale-110 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight">
            {rooms.filter((r) => !r.isEnded).length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {rooms.length} total created
          </p>
        </div>

        {/* Total Users / Uploaders */}
        <div className="p-5 bg-white border border-purple-100 hover:border-purple-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Uploaders</span>
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl group-hover:scale-110 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight">
            {uploaderStats.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Distinct contributors
          </p>
        </div>

        {/* Avg Storage per Room */}
        <div className="p-5 bg-white border border-amber-100 hover:border-amber-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Avg Room Size</span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl group-hover:scale-110 transition-transform">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight">
            {formatBytes(rooms.length > 0 ? totalCombinedStorageBytes / rooms.length : 0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Per room average
          </p>
        </div>

        {/* Largest File */}
        <div className="p-5 bg-white border border-rose-100 hover:border-rose-200 rounded-2xl shadow-xs hover:shadow-md transition-all group">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Largest File</span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl group-hover:scale-110 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-slate-900 tracking-tight truncate" title={largestFile?.name || 'None'}>
            {largestFile ? formatBytes(largestFile.size) : '0 B'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate" title={largestFile ? `In Room #${largestFile.roomCode}` : 'No files yet'}>
            {largestFile ? `Room #${largestFile.roomCode}` : 'No uploads yet'}
          </p>
        </div>
      </div>

      {/* 3. CATEGORY STORAGE BREAKDOWN (VIBRANT BARS & METRICS) */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-6 md:p-7 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="w-5 h-5 text-indigo-600" />
              <span>Storage Breakdown by File Category (All Rooms Combined)</span>
            </h2>
            <p className="text-xs text-slate-500">
              Visual share of GB and MB across all file formats stored on the platform.
            </p>
          </div>

          <span className="text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-full self-start sm:self-auto">
            {categoryStats.filter((c) => c.count > 0).length} Active Categories
          </span>
        </div>

        {/* Multi-segment Colored Stacked Bar */}
        <div className="w-full bg-slate-100 rounded-2xl h-4 overflow-hidden flex p-0.5 border border-slate-200">
          {categoryStats.map((c) => {
            if (c.percentage <= 0) return null;
            return (
              <div
                key={c.id}
                style={{ width: `${c.percentage}%` }}
                className={`h-full bg-gradient-to-r ${c.color} transition-all duration-300 first:rounded-l-xl last:rounded-r-xl`}
                title={`${c.label}: ${formatBytes(c.bytes)} (${c.percentage.toFixed(1)}%)`}
              />
            );
          })}
        </div>

        {/* Category Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {categoryStats.map((cat) => {
            const Icon = cat.icon;
            return (
              <div
                key={cat.id}
                className="p-4 rounded-2xl bg-slate-50 hover:bg-white border border-slate-200/70 hover:border-indigo-200 hover:shadow-xs transition-all space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 truncate">{cat.label}</span>
                  <div className={`p-1.5 rounded-lg bg-gradient-to-r ${cat.color} text-white shadow-xs`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div>
                  <div className="text-lg font-extrabold text-slate-900 tracking-tight">
                    {formatBytes(cat.bytes, unitMode)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
                    <span>{cat.count} files</span>
                    <span className="font-bold text-indigo-600 font-mono">{cat.percentage.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. TWO-COLUMN LAYOUT: ROOM STORAGE LEADERBOARD + TOP UPLOADERS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ROOM STORAGE LEADERBOARD (2 cols) */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs flex flex-col space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-600" />
                <span>Room Storage Distribution</span>
              </h3>
              <p className="text-xs text-slate-500">
                Detailed data load per room. Click any room to inspect or jump to its files.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search room code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all w-40 sm:w-48"
                />
              </div>

              <select
                value={roomSortBy}
                onChange={(e) => setRoomSortBy(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="size_desc">Largest Data First</option>
                <option value="size_asc">Smallest First</option>
                <option value="files_desc">Most Files First</option>
                <option value="code">Code A-Z</option>
              </select>
            </div>
          </div>

          {/* Table of Rooms */}
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3">Room Code</th>
                  <th className="py-3 px-3">Host</th>
                  <th className="py-3 px-3">Files</th>
                  <th className="py-3 px-3">Storage Filled</th>
                  <th className="py-3 px-3">% of Server</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {filteredRooms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No matching rooms found.
                    </td>
                  </tr>
                ) : (
                  filteredRooms.map((r) => (
                    <tr key={r.code} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-indigo-600">
                        #{r.code}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-800">{r.hostName || 'Host'}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {r.computedFilesCount} files
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900 font-mono">
                          {formatBytes(r.computedBytes, unitMode)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div
                              className="h-full bg-indigo-600 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(2, r.percentageOfTotal))}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono text-slate-500">
                            {r.percentageOfTotal.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigateTab('rooms', r.code)}
                          className="px-2.5 py-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* TOP USERS / UPLOADERS (1 col) */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs flex flex-col space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-600" />
              <span>User Storage Contributors</span>
            </h3>
            <p className="text-xs text-slate-500">
              Users and creators who uploaded the most data across all rooms.
            </p>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[420px] space-y-2.5 pr-1 custom-scrollbar">
            {uploaderStats.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No uploads recorded yet.
              </div>
            ) : (
              uploaderStats.map((u, idx) => (
                <div
                  key={u.id}
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-purple-50/50 border border-slate-200/60 hover:border-purple-200 transition-all flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{u.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {u.filesCount} files in {u.roomsCount} rooms
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold font-mono text-purple-700">
                      {formatBytes(u.bytes, unitMode)}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {u.percentage.toFixed(1)}% total
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 5. TOP 8 LARGEST FILES ACROSS ALL ROOMS */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-rose-600" />
              <span>Platform's Heaviest Files Leaderboard</span>
            </h3>
            <p className="text-xs text-slate-500">
              The largest single files uploaded into any room, with direct room references.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('files')}
            className="px-3 py-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors inline-flex items-center gap-1.5"
          >
            <span>Open Files Vault</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topLargestFiles.length === 0 ? (
            <div className="col-span-4 py-8 text-center text-slate-400 text-xs">
              No files currently uploaded.
            </div>
          ) : (
            topLargestFiles.map((f, i) => (
              <div
                key={i}
                className="p-4 rounded-2xl bg-slate-50 hover:bg-white border border-slate-200/70 hover:border-rose-200 hover:shadow-xs transition-all space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-slate-800 truncate" title={f.name}>
                      {f.name}
                    </h4>
                    <span className="text-[10px] font-mono text-indigo-600">
                      Room #{f.roomCode}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-100 px-2 py-0.5 rounded-full shrink-0">
                    #{i + 1}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-1 border-t border-slate-200/60">
                  <span className="text-sm font-extrabold text-slate-900 font-mono">
                    {formatBytes(f.size)}
                  </span>
                  <span className="text-[10px] text-slate-500 capitalize">
                    {f.category || 'file'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
