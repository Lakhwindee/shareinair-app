import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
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

const AdminDashboardContent: React.FC = () => {
  const { currentAdmin, isAuthChecking, logout, checkAuth } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [targetFilter, setTargetFilter] = useState<string | undefined>(undefined);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);

  // Loaded Data
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [rooms, setRooms] = useState<AdminRoomItem[]>([]);
  const [files, setFiles] = useState<AdminFileItem[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [anonUsers, setAnonUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [settings, setSettings] = useState<AdminAppSettings | null>(null);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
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

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 gap-3">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono uppercase tracking-widest">Verifying Admin Access...</p>
      </div>
    );
  }

  if (!currentAdmin) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/20 via-slate-950 to-slate-950" />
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

  const handleNavigateTab = (tabId: string, filter?: string) => {
    setActiveTab(tabId);
    if (filter !== undefined) {
      setTargetFilter(filter);
    }
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard & Metrics', icon: LayoutDashboard },
    { id: 'rooms', label: 'Active Rooms', icon: Layers, count: rooms.length },
    { id: 'files', label: 'Files Vault', icon: FileText, count: files.length },
    { id: 'members', label: 'Members', icon: Users, count: members.length },
    { id: 'anon', label: 'Anonymous Trackers', icon: Activity, count: anonUsers.length },
    { id: 'logs', label: 'Audit Security Trail', icon: FileCheck },
    { id: 'reports', label: 'Abuse Moderation', icon: ShieldAlert, count: reports.filter(r => r.status === 'pending').length },
    { id: 'announcements', label: 'Broadcasts', icon: Megaphone, count: announcements.length },
    { id: 'ads', label: 'Ad Campaigns', icon: Megaphone },
    { id: 'plans', label: 'Tier Quotas & Prices', icon: CreditCard },
    { id: 'settings', label: 'Settings & Security', icon: Settings },
    { id: 'admins', label: 'Administrators', icon: Shield, count: admins.length },
    { id: 'system', label: 'System & Health', icon: Server, badge: systemHealth?.status || 'OK' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row selection:bg-indigo-500 selection:text-white">
      {/* Mobile Sidebar Toggle */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center font-bold text-white shadow">
            A
          </div>
          <span className="font-bold text-sm tracking-tight text-white">AirShare Admin</span>
        </div>
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 text-slate-300 hover:text-white bg-slate-800 rounded-xl"
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-72 bg-slate-900/95 backdrop-blur-xl border-r border-slate-800 flex flex-col transition-transform duration-200 ease-in-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800 hidden md:flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-900/40">
            A
          </div>
          <div>
            <h1 className="font-bold text-sm text-white">AirShare Admin</h1>
            <p className="text-[10px] text-slate-400 font-mono">Secure Console v2.6</p>
          </div>
        </div>

        {/* Admin User Info Card */}
        <div className="p-4 mx-3 my-3 bg-slate-950/80 border border-slate-800/80 rounded-2xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{currentAdmin.name}</p>
            <p className="text-[10px] text-slate-400 truncate">{currentAdmin.email}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {currentAdmin.role}
            </span>
          </div>
          <button
            onClick={() => {
              logout().then(() => {
                window.location.href = '/';
              });
            }}
            className="p-2 text-slate-400 hover:text-rose-400 bg-slate-900 hover:bg-rose-500/10 rounded-xl transition-colors shrink-0"
            title="Sign out of admin console"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 overflow-y-auto px-3 space-y-1 py-2 custom-scrollbar">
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
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/30 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{tab.label}</span>
                </div>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Link */}
        <div className="p-4 border-t border-slate-800">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = '/';
            }}
            className="w-full py-2 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-medium text-slate-300 hover:text-white flex items-center justify-center gap-2 transition-colors"
          >
            <span>Return to App</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="hidden md:flex items-center justify-between px-8 py-5 bg-slate-900/50 border-b border-slate-800 backdrop-blur-md sticky top-0 z-30">
          <div>
            <h2 className="text-lg font-bold text-white capitalize">
              {tabs.find((t) => t.id === activeTab)?.label || activeTab}
            </h2>
            <p className="text-xs text-slate-400">
              Manage system infrastructure, active file transfers, moderation, and promotions.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadData}
              disabled={isLoading}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-2 border border-slate-700 transition-colors shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Data</span>
            </button>
          </div>
        </header>

        <div className="p-4 md:p-8 flex-1 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <DashboardTab
              stats={stats}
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
              isLoading={isLoading}
              onRefresh={loadData}
            />
          )}

          {activeTab === 'anon' && (
            <UsersTab
              users={anonUsers}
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
