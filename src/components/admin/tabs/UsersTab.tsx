import React, { useState } from 'react';
import { Users, Search, ShieldAlert, UserCheck, Shield, HardDrive, AlertTriangle } from 'lucide-react';
import { updateAdminAnonymousUser } from '../../../services/adminApi';

interface UsersTabProps {
  users: any[];
  isLoading: boolean;
  onRefresh: () => void;
}

export const UsersTab: React.FC<UsersTabProps> = ({ users, isLoading, onRefresh }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  };

  const handleStatusToggle = async (userId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'blocked' ? 'active' : 'blocked';
    setActionLoading(userId);
    try {
      await updateAdminAnonymousUser(userId, {
        status: nextStatus,
        reason: nextStatus === 'blocked' ? 'Blocked by administrator' : 'Unblocked by administrator',
      });
      onRefresh();
    } catch (err: any) {
      alert(`Failed to update user status: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.anonymousUserId?.toLowerCase().includes(q) ||
      u.ipAddress?.toLowerCase().includes(q) ||
      u.userAgent?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-400" />
            <span>Anonymous Visitors & Signups Management</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Monitor zero-login visitor storage quotas, activity logs, and block/unblock sessions.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ID, IP, or browser..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Visitor ID / IP</th>
                <th className="px-5 py-3.5">Storage Used</th>
                <th className="px-5 py-3.5">Files / Uploads</th>
                <th className="px-5 py-3.5">Downloads / Shares</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Last Active</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                    No anonymous visitor sessions or signups recorded yet.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const quota = u.storageQuotaBytes || (5 * 1024 * 1024 * 1024);
                  const used = u.storageUsedBytes || 0;
                  const pct = Math.min(100, (used / quota) * 100);

                  return (
                    <tr key={u.anonymousUserId} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono font-bold text-indigo-300">{u.anonymousUserId}</span>
                          <span className="text-[10px] text-slate-500 font-mono">IP: {u.ipAddress || 'unknown'}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col gap-1 w-36">
                          <div className="flex justify-between text-[11px] font-mono">
                            <span className="text-white font-medium">{formatBytes(used)}</span>
                            <span className="text-slate-400">{pct.toFixed(0)}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-mono">
                        <div className="text-white font-medium">{u.fileCount || 0} files</div>
                        <div className="text-[10px] text-slate-500">{u.uploadCount || 0} uploads</div>
                      </td>
                      <td className="px-5 py-4 font-mono">
                        <div className="text-slate-300">{u.downloadCount || 0} downloads</div>
                        <div className="text-[10px] text-slate-500">{u.shareCount || 0} shares</div>
                      </td>
                      <td className="px-5 py-4">
                        {u.status === 'blocked' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            <ShieldAlert className="w-3 h-3" />
                            Blocked
                          </span>
                        ) : u.status === 'rate_limited' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            <AlertTriangle className="w-3 h-3" />
                            Rate Limited
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            <UserCheck className="w-3 h-3" />
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-[11px] text-slate-400">
                        {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString() : 'Never'}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          disabled={actionLoading === u.anonymousUserId}
                          onClick={() => handleStatusToggle(u.anonymousUserId, u.status)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            u.status === 'blocked'
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/20'
                              : 'bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30'
                          }`}
                        >
                          {actionLoading === u.anonymousUserId
                            ? 'Processing...'
                            : u.status === 'blocked'
                            ? 'Unblock'
                            : 'Block User'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
