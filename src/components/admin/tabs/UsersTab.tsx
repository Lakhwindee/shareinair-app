import React, { useState } from 'react';
import {
  Users,
  Search,
  ShieldAlert,
  UserCheck,
  Shield,
  HardDrive,
  AlertTriangle,
  Crown,
  Trash2,
  Edit2,
  CheckCircle2,
  Mail,
  Calendar,
  Layers,
  Activity,
  UserX,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  updateAdminAnonymousUser,
  updateAdminRegisteredUser,
  deleteAdminRegisteredUser,
} from '../../../services/adminApi';

export interface RegisteredUserItem {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  plan: 'free' | 'pro' | 'business' | 'agency' | 'enterprise' | string;
  storageUsedBytes: number;
  storageLimitBytes: number;
  totalTransfersCount?: number;
  roomsCreatedCount?: number;
  createdAt: number;
  lastLoginAt: number;
  status: 'active' | 'suspended' | 'blocked';
  role?: string;
  phone?: string;
  ipAddress?: string;
}

interface UsersTabProps {
  users?: any[]; // For backwards compatibility
  registeredUsers?: RegisteredUserItem[];
  anonUsers?: any[];
  isLoading: boolean;
  onRefresh: () => void;
  initialSubTab?: 'registered' | 'anon';
}

export const UsersTab: React.FC<UsersTabProps> = ({
  users = [],
  registeredUsers = [],
  anonUsers = [],
  isLoading,
  onRefresh,
  initialSubTab = 'registered',
}) => {
  // Support either direct prop or fallback
  const allAnonUsers = anonUsers.length > 0 ? anonUsers : users;
  const [activeSubTab, setActiveSubTab] = useState<'registered' | 'anon'>(
    registeredUsers.length > 0 ? 'registered' : initialSubTab
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Edit Plan Modal State
  const [editingUser, setEditingUser] = useState<RegisteredUserItem | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<string>('free');

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  };

  // Toggle Anonymous User Status
  const handleAnonStatusToggle = async (userId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'blocked' ? 'active' : 'blocked';
    setActionLoading(userId);
    try {
      await updateAdminAnonymousUser(userId, {
        status: nextStatus,
        reason: nextStatus === 'blocked' ? 'Blocked by administrator' : 'Unblocked by administrator',
      });
      onRefresh();
    } catch (err: any) {
      alert(`Failed to update visitor status: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Toggle Registered User Status (Active vs Suspended)
  const handleRegisteredStatusToggle = async (user: RegisteredUserItem) => {
    const nextStatus = user.status === 'suspended' || user.status === 'blocked' ? 'active' : 'suspended';
    setActionLoading(user.uid);
    try {
      await updateAdminRegisteredUser(user.uid, {
        status: nextStatus,
      });
      onRefresh();
    } catch (err: any) {
      alert(`Failed to update user status: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Update Registered User Plan
  const handleSavePlanChange = async () => {
    if (!editingUser) return;
    setActionLoading(editingUser.uid);
    try {
      await updateAdminRegisteredUser(editingUser.uid, {
        plan: selectedPlan,
      });
      setEditingUser(null);
      onRefresh();
    } catch (err: any) {
      alert(`Failed to update user plan: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Delete Registered User
  const handleDeleteRegisteredUser = async (user: RegisteredUserItem) => {
    if (!window.confirm(`Are you sure you want to permanently delete user record for "${user.email || user.displayName}"?`)) {
      return;
    }
    setActionLoading(user.uid);
    try {
      await deleteAdminRegisteredUser(user.uid);
      onRefresh();
    } catch (err: any) {
      alert(`Failed to delete user: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Filtering
  const filteredRegisteredUsers = registeredUsers.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.email?.toLowerCase().includes(q) ||
      u.displayName?.toLowerCase().includes(q) ||
      u.uid?.toLowerCase().includes(q) ||
      u.plan?.toLowerCase().includes(q)
    );
  });

  const filteredAnonUsers = allAnonUsers.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.anonymousUserId?.toLowerCase().includes(q) ||
      u.ipAddress?.toLowerCase().includes(q) ||
      u.userAgent?.toLowerCase().includes(q)
    );
  });

  // Calculate Registered Users Metrics
  const totalPaidUsers = registeredUsers.filter((u) => u.plan && u.plan !== 'free').length;
  const totalRegisteredStorage = registeredUsers.reduce((sum, u) => sum + (u.storageUsedBytes || 0), 0);

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Banner & Header */}
      <div className="p-6 bg-white border border-slate-200/90 rounded-3xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-indigo-50 text-indigo-700 border border-indigo-200">
              Identity & Membership Database
            </span>
          </div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>Users, Members & Visitor Sessions</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
            Live database of registered accounts who signed up on ShareInAir, alongside anonymous guest transfer sessions.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by email, name, ID..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title="Refresh database"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-black text-slate-900 font-mono">{registeredUsers.length}</div>
            <div className="text-xs font-semibold text-slate-500">Registered Accounts (Signups)</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-black text-amber-600 font-mono">{totalPaidUsers} Pro / Paid</div>
            <div className="text-xs font-semibold text-slate-500">Upgraded Subscriptions</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-black text-slate-900 font-mono">{formatBytes(totalRegisteredStorage)}</div>
            <div className="text-xs font-semibold text-slate-500">Total User Cloud Storage</div>
          </div>
        </div>
      </div>

      {/* Segmented Sub-Tab Switch */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-px">
        <button
          type="button"
          onClick={() => setActiveSubTab('registered')}
          className={`px-5 py-3 rounded-t-2xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'registered'
              ? 'bg-white border-slate-200 text-indigo-600 shadow-xs relative -bottom-[1px]'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="w-4 h-4 text-indigo-600" />
          <span>Registered Accounts & Signups</span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 text-[10px] font-extrabold border border-indigo-200">
            {registeredUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('anon')}
          className={`px-5 py-3 rounded-t-2xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer border-t border-x ${
            activeSubTab === 'anon'
              ? 'bg-white border-slate-200 text-slate-900 shadow-xs relative -bottom-[1px]'
              : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Activity className="w-4 h-4 text-slate-500" />
          <span>Anonymous Guest Trackers</span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
            {allAnonUsers.length}
          </span>
        </button>
      </div>

      {/* ==================== SUB-TAB 1: REGISTERED SIGNUP USERS ==================== */}
      {activeSubTab === 'registered' && (
        <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3.5">User / Member</th>
                  <th className="px-5 py-3.5">Plan Tier</th>
                  <th className="px-5 py-3.5">Storage Used</th>
                  <th className="px-5 py-3.5">Signed Up Date</th>
                  <th className="px-5 py-3.5">Last Login</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRegisteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">
                      <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mb-3">
                        <Users className="w-6 h-6" />
                      </div>
                      <div className="text-slate-700 font-bold text-sm">No registered signups found</div>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                        When users create an account with email or Google on ShareInAir, their profile appears here automatically in real time.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredRegisteredUsers.map((u) => {
                    const quota = u.storageLimitBytes || (u.plan === 'pro' ? 2000 * 1024 * 1024 * 1024 : 10 * 1024 * 1024 * 1024);
                    const used = u.storageUsedBytes || 0;
                    const pct = Math.min(100, (used / quota) * 100);
                    const isSuperAdminUser = u.role === 'admin' || u.email === 'manindersinghjudge@gmail.com';

                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/70 transition-colors">
                        {/* User Details */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            {u.photoURL ? (
                              <img
                                src={u.photoURL}
                                alt={u.displayName}
                                className="w-9 h-9 rounded-full object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                                {(u.displayName?.[0] || u.email?.[0] || 'U').toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5 truncate">
                                <span>{u.displayName || u.email?.split('@')[0] || 'Member'}</span>
                                {isSuperAdminUser && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold uppercase">
                                    ADMIN
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono truncate">
                                {u.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Plan Tier Badge */}
                        <td className="px-5 py-4">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border flex items-center gap-1 ${
                                u.plan === 'enterprise'
                                  ? 'bg-purple-100 text-purple-800 border-purple-300'
                                  : u.plan === 'agency'
                                  ? 'bg-blue-100 text-blue-800 border-blue-300'
                                  : u.plan === 'business'
                                  ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                                  : u.plan === 'pro'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {u.plan && u.plan !== 'free' && <Crown className="w-3 h-3 text-amber-600" />}
                              <span>{u.plan || 'FREE'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(u);
                                setSelectedPlan(u.plan || 'free');
                              }}
                              className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                              title="Change user plan tier"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        {/* Storage Usage Bar */}
                        <td className="px-5 py-4">
                          <div className="flex flex-col gap-1 w-36">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-900 font-bold">{formatBytes(used)}</span>
                              <span className="text-slate-400">{formatBytes(quota)}</span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                              <div
                                className={`h-full ${
                                  pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-indigo-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Signed Up Date */}
                        <td className="px-5 py-4 font-mono text-[11px] text-slate-600">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Recent'}
                        </td>

                        {/* Last Login */}
                        <td className="px-5 py-4 font-mono text-[11px] text-slate-500">
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'}
                        </td>

                        {/* Status */}
                        <td className="px-5 py-4">
                          {u.status === 'suspended' || u.status === 'blocked' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <ShieldAlert className="w-3 h-3 text-rose-600" />
                              Suspended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              Active
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={actionLoading === u.uid}
                              onClick={() => handleRegisteredStatusToggle(u)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                u.status === 'suspended'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                            </button>

                            {!isSuperAdminUser && (
                              <button
                                type="button"
                                disabled={actionLoading === u.uid}
                                onClick={() => handleDeleteRegisteredUser(u)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Delete user"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2: ANONYMOUS GUEST VISITOR SESSIONS ==================== */}
      {activeSubTab === 'anon' && (
        <div className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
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
              <tbody className="divide-y divide-slate-100">
                {filteredAnonUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400 font-medium">
                      No anonymous guest visitor sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredAnonUsers.map((u) => {
                    const quota = u.storageQuotaBytes || 5 * 1024 * 1024 * 1024;
                    const used = u.storageUsedBytes || 0;
                    const pct = Math.min(100, (used / quota) * 100);

                    return (
                      <tr key={u.anonymousUserId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono font-bold text-indigo-600">{u.anonymousUserId}</span>
                            <span className="text-[10px] text-slate-400 font-mono">IP: {u.ipAddress || 'unknown'}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col gap-1 w-36">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-900 font-bold">{formatBytes(used)}</span>
                              <span className="text-slate-500">{pct.toFixed(0)}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                              <div
                                className={`h-full ${pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-mono">
                          <div className="text-slate-900 font-bold">{u.fileCount || 0} files</div>
                          <div className="text-[10px] text-slate-500">{u.uploadCount || 0} uploads</div>
                        </td>
                        <td className="px-5 py-4 font-mono">
                          <div className="text-slate-700 font-medium">{u.downloadCount || 0} downloads</div>
                          <div className="text-[10px] text-slate-500">{u.shareCount || 0} shares</div>
                        </td>
                        <td className="px-5 py-4">
                          {u.status === 'blocked' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <ShieldAlert className="w-3 h-3 text-rose-600" />
                              Blocked
                            </span>
                          ) : u.status === 'rate_limited' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              Rate Limited
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              Active
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 font-mono text-[11px] text-slate-500">
                          {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            disabled={actionLoading === u.anonymousUserId}
                            onClick={() => handleAnonStatusToggle(u.anonymousUserId, u.status)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              u.status === 'blocked'
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                : 'bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200'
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
      )}

      {/* Edit User Plan Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900">Change User Subscription Plan</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <p className="text-xs text-slate-500 mb-1">Target Account:</p>
              <p className="text-sm font-bold text-slate-900 truncate">{editingUser.email}</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Select New Plan Tier:</label>
              <div className="grid grid-cols-2 gap-2">
                {['free', 'pro', 'business', 'agency', 'enterprise'].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setSelectedPlan(tier)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      selectedPlan === tier
                        ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold uppercase text-slate-900">{tier}</div>
                    <div className="text-[10px] text-slate-500">
                      {tier === 'free' ? '10 GB Quota' : tier === 'pro' ? '2 TB Quota' : 'Enterprise Quota'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading === editingUser.uid}
                onClick={handleSavePlanChange}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
              >
                {actionLoading === editingUser.uid ? 'Saving...' : 'Update Plan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
