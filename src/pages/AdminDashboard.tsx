import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  Layers,
  FileText,
  Users,
  Activity,
  Shield,
  FileCheck,
  Megaphone,
  CreditCard,
  Settings,
  Server,
  LogOut,
  ExternalLink,
  Menu,
  X,
  RefreshCw,
  Bell,
  Sparkles,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  fetchAdminDashboardStats,
  fetchAdminRooms,
  fetchAdminFiles,
  fetchAdminMembers,
  fetchAdminAuditLogs,
  fetchAdminReports,
  fetchAdminAnnouncements,
  fetchAdminSettings,
  fetchAdminUsers,
  fetchAdminAnonymousUsers,
  fetchAdminRegisteredUsers,
  fetchAdminCampaigns,
  fetchAdminSystemHealth,
} from '../services/adminApi';
import {
  AdminUser,
  AdminDashboardStats,
  AdminRoomItem,
  AdminFileItem,
  AdminAuditLog,
  AdminReportItem,
  AdminAnnouncement,
  AdminAppSettings,
} from '../types/admin';
import { AdminLoginModal } from '../components/admin/AdminLoginModal';
import { AuthProvider, useAdminAuth } from '../context/AuthContext';
import { DashboardTab } from '../components/admin/tabs/DashboardTab';
import { StatisticsTab } from '../components/admin/tabs/StatisticsTab';
import { RoomsTab } from '../components/admin/tabs/RoomsTab';
import { FilesTab } from '../components/admin/tabs/FilesTab';
import { MembersTab } from '../components/admin/tabs/MembersTab';
import { UsersTab } from '../components/admin/tabs/UsersTab';
import { BandwidthTab } from '../components/admin/tabs/BandwidthTab';
import { LogsTab } from '../components/admin/tabs/LogsTab';
import { ReportsTab } from '../components/admin/tabs/ReportsTab';
import { AnnouncementsTab } from '../components/admin/tabs/AnnouncementsTab';
import { AdsTab } from '../components/admin/tabs/AdsTab';
import { PlansTab } from '../components/admin/tabs/PlansTab';
import { SettingsTab } from '../components/admin/tabs/SettingsTab';
import { AdminsTab } from '../components/admin/tabs/AdminsTab';
import { SystemTab } from '../components/admin/tabs/SystemTab';
import { AdminConfirmModal } from '../components/admin/AdminConfirmModal';

const AdminDashboardContent: React.FC = () => {
  const { currentAdmin, isAuthChecking, logout, checkAuth } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [targetFilter, setTargetFilter] = useState<string | undefined>(undefined);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState<boolean>(false);

  // Loaded Data
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [rooms, setRooms] = useState<AdminRoomItem[]>([]);
  const [files, setFiles] = useState<AdminFileItem[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<any[]>([]);
  const [anonUsers, setAnonUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [settings, setSettings] = useState<AdminAppSettings | null>(null);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [campaignsCount, setCampaignsCount] = useState<number>(0);
  const [systemHealth, setSystemHealth] = useState<any>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Fetch all administrative data
  const loadData = useCallback(async () => {
    if (!currentAdmin) return;
    setIsLoading(true);
    try {
      const [
        statsData,
        roomsData,
        filesData,
        membersData,
        logsData,
        reportsData,
        announcementsData,
        settingsData,
        adminsData,
        anonData,
        registeredData,
        campaignsData,
        healthData,
      ] = await Promise.all([
        fetchAdminDashboardStats().catch(() => null),
        fetchAdminRooms().catch(() => ({ rooms: [] })),
        fetchAdminFiles().catch(() => ({ files: [] })),
        fetchAdminMembers().catch(() => ({ members: [] })),
        fetchAdminAuditLogs().catch(() => ({ total: 0, logs: [] })),
        fetchAdminReports().catch(() => ({ reports: [] })),
        fetchAdminAnnouncements().catch(() => ({ announcements: [] })),
        fetchAdminSettings().catch(() => ({ settings: null as any })),
        fetchAdminUsers().catch(() => ({ admins: [] })),
        fetchAdminAnonymousUsers().catch(() => ({ users: [] })),
        fetchAdminRegisteredUsers().catch(() => ({ users: [] })),
        fetchAdminCampaigns().catch(() => ({ campaigns: [], userCampaigns: [] })),
        fetchAdminSystemHealth().catch(() => null),
      ]);

      if (statsData) setStats(statsData);
      setRooms(roomsData.rooms || []);
      setFiles(filesData.files || []);
      setMembers(membersData.members || []);
      setLogs(logsData.logs || []);
      setReports(reportsData.reports || []);
      setAnnouncements(announcementsData.announcements || []);
      if (settingsData.settings) setSettings(settingsData.settings);
      setAdmins(adminsData.admins || []);
      setAnonUsers(anonData.users || []);
      setRegisteredUsers(registeredData.users || []);
      if (campaignsData && Array.isArray((campaignsData as any).campaigns)) {
        setCampaignsCount((campaignsData as any).campaigns.length);
      }
      if (healthData) setSystemHealth(healthData);
    } catch (err) {
      console.error('Failed to load admin dataset:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentAdmin]);

  useEffect(() => {
    if (currentAdmin) {
      loadData();
    }
  }, [currentAdmin, loadData]);

  // Calculate live combined storage across all rooms and users (ALWAYS call hooks at top level)
  const totalCombinedStorageBytes = useMemo(() => {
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
    if (sum === 0 && stats?.overview?.totalStorageBytes) {
      sum = stats.overview.totalStorageBytes;
    }
    if (sum === 0 && stats?.systemHealth?.uploadsDiskUsageBytes) {
      sum = stats.systemHealth.uploadsDiskUsageBytes;
    }
    return sum;
  }, [rooms, stats]);

  const totalStorageGBFormatted = `${(totalCombinedStorageBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;

  const handleNavigateTab = (tabId: string, filter?: string) => {
    setActiveTab(tabId);
    if (filter !== undefined) {
      setTargetFilter(filter);
    }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard & Metrics', icon: LayoutDashboard },
    { id: 'statistics', label: 'Storage & Statistics', icon: BarChart3, badge: totalStorageGBFormatted },
    { id: 'rooms', label: 'Active Rooms', icon: Layers, count: rooms.length },
    { id: 'files', label: 'Files Vault', icon: FileText, count: files.length },
    { id: 'members', label: 'Room Members', icon: Users, count: members.length },
    { id: 'users', label: 'Users & Signups', icon: UserCheck, count: registeredUsers.length },
    { id: 'anon', label: 'Anonymous Trackers', icon: Activity, count: anonUsers.length },
    { id: 'logs', label: 'Audit Security Trail', icon: FileCheck },
    { id: 'reports', label: 'Abuse Moderation', icon: ShieldAlert, count: reports.filter((r) => r.status === 'pending').length },
    { id: 'announcements', label: 'Broadcasts', icon: Megaphone, count: announcements.length },
    { id: 'ads', label: 'Ad Campaigns', icon: Megaphone, count: campaignsCount },
    { id: 'plans', label: 'Tier Quotas & Prices', icon: CreditCard },
    { id: 'settings', label: 'Settings & Security', icon: Settings },
    { id: 'admins', label: 'Administrators', icon: Shield, count: admins.length },
    { id: 'system', label: 'System & Health', icon: Server, badge: systemHealth?.status || 'OK' },
  ];

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-3">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono font-bold uppercase tracking-widest text-slate-600">Verifying Admin Access...</p>
      </div>
    );
  }

  if (!currentAdmin) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-50/60 via-slate-100 to-purple-50/60" />
        <AdminLoginModal
          isOpen={true}
          onSuccess={() => {
            checkAuth();
          }}
          onClose={() => {
            window.location.href = '/';
          }}
        />
      </div>
    );
  }

  const isSuperAdmin = currentAdmin.role === 'super_admin' || currentAdmin.isPrimary;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row selection:bg-indigo-500 selection:text-white relative">
      {/* Mobile Sidebar Toggle */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center font-bold text-white shadow-md shadow-indigo-200">
            A
          </div>
          <span className="font-bold text-sm tracking-tight text-slate-900">AirShare Admin</span>
        </div>
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-72 bg-white/95 backdrop-blur-xl border-r border-slate-200/90 flex flex-col transition-transform duration-200 ease-in-out shadow-xs ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-200/80 hidden md:flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-purple-600 flex items-center justify-center font-extrabold text-white text-base shadow-lg shadow-indigo-300/50">
              A
            </div>
            <div>
              <h1 className="font-extrabold text-sm text-slate-900 tracking-tight flex items-center gap-1.5">
                <span>AirShare Admin</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </h1>
              <p className="text-[11px] text-slate-500 font-medium">Enterprise Control Hub</p>
            </div>
          </div>
        </div>

        {/* Admin User Info Card */}
        <div className="p-3.5 mx-3 my-3 bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/50 border border-indigo-100/90 rounded-2xl flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{currentAdmin.name}</p>
            <p className="text-[10px] text-slate-500 truncate">{currentAdmin.email}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-indigo-600 text-white shadow-xs">
              {currentAdmin.role}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="p-2 text-slate-400 hover:text-rose-600 bg-white hover:bg-rose-50 border border-slate-200/80 rounded-xl transition-colors shrink-0 shadow-xs cursor-pointer"
            title="Sign out of admin console"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-1 py-1 custom-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setTargetFilter(undefined);
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-300/40'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span className="truncate">{tab.label}</span>
                </div>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shadow-xs ${
                      isActive
                        ? 'bg-white text-indigo-700'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Link */}
        <div className="p-3 border-t border-slate-200/80">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = '/';
            }}
            className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 flex items-center justify-center gap-2 transition-all shadow-xs"
          >
            <span>Return to AirShare App</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
          </a>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="hidden md:flex items-center justify-between px-8 py-4.5 bg-white/80 border-b border-slate-200/80 backdrop-blur-md sticky top-0 z-30 shadow-xs">
          <div>
            <h2 className="text-lg font-black text-slate-900 capitalize flex items-center gap-2">
              <span>{tabs.find((t) => t.id === activeTab)?.label || activeTab}</span>
              {activeTab === 'statistics' && (
                <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                  Combined All Users & Rooms
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Manage system infrastructure, file storage loads, moderation, and promotions.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Quick Live Storage Badge */}
            <button
              type="button"
              onClick={() => setActiveTab('statistics')}
              className="px-3.5 py-2 bg-gradient-to-r from-indigo-50 via-purple-50 to-pink-50 hover:from-indigo-100 hover:to-pink-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all shadow-xs"
              title="Click to view full combined GB statistics"
            >
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>Mixed Storage: <strong>{totalStorageGBFormatted}</strong></span>
            </button>

            <button
              onClick={loadData}
              disabled={isLoading}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 border border-slate-200/90 transition-all shadow-xs hover:shadow"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : 'text-slate-600'}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <div className="p-4 md:p-8 flex-1 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <DashboardTab
              stats={stats}
              registeredUsersCount={registeredUsers.length}
              isLoading={isLoading}
              onRefresh={loadData}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'statistics' && (
            <StatisticsTab
              stats={stats}
              rooms={rooms}
              files={files}
              isLoading={isLoading}
              onRefresh={loadData}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'rooms' && (
            <RoomsTab
              rooms={rooms}
              isLoading={isLoading}
              onRefresh={loadData}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'files' && (
            <FilesTab
              files={files}
              isLoading={isLoading}
              onRefresh={loadData}
            />
          )}

          {activeTab === 'members' && (
            <MembersTab
              members={members}
              registeredUsersCount={registeredUsers.length}
              isLoading={isLoading}
              onRefresh={loadData}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {(activeTab === 'users' || activeTab === 'anon') && (
            <UsersTab
              registeredUsers={registeredUsers}
              anonUsers={anonUsers}
              initialSubTab={activeTab === 'anon' ? 'anon' : 'registered'}
              isLoading={isLoading}
              onRefresh={loadData}
            />
          )}

          {activeTab === 'logs' && (
            <LogsTab
              logs={logs}
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsTab
              reports={reports}
              isLoading={isLoading}
              onRefresh={loadData}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsTab
              announcements={announcements}
              isLoading={isLoading}
              onRefresh={loadData}
            />
          )}

          {activeTab === 'ads' && (
            <AdsTab
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
            />
          )}

          {activeTab === 'plans' && (
            <PlansTab
              settings={settings}
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              settings={settings}
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
            />
          )}

          {activeTab === 'admins' && (
            <AdminsTab
              admins={admins}
              currentAdmin={currentAdmin}
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
            />
          )}

          {activeTab === 'system' && (
            <SystemTab
              systemHealth={systemHealth}
              isLoading={isLoading}
              onRefresh={loadData}
              isSuperAdmin={isSuperAdmin}
            />
          )}
        </div>
      </main>

      {/* Admin Logout Confirmation Modal */}
      <AdminConfirmModal
        isOpen={showLogoutConfirm}
        title="Sign Out of Admin Console?"
        message="Are you sure you want to log out of the ShareInAir admin console?"
        confirmLabel="Sign Out"
        cancelLabel="Stay Logged In"
        isDestructive={true}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout().then(() => {
            window.location.href = '/';
          });
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
};

export const AdminDashboard: React.FC = () => {
  return (
    <AuthProvider>
      <AdminDashboardContent />
    </AuthProvider>
  );
};
