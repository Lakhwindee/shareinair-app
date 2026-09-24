import React, { useState } from 'react';
import {
  Layers,
  Search,
  Filter,
  Play,
  Pause,
  Trash2,
  Users,
  FileText,
  Clock,
  HardDrive,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { AdminRoomItem } from '../../../types/admin';
import { updateAdminRoom, deleteAdminRoom, purgeAdminRoomFiles } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';

interface RoomsTabProps {
  rooms: AdminRoomItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string, filter?: string) => void;
}

export const RoomsTab: React.FC<RoomsTabProps> = ({
  rooms,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'ended'>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [expandedRoomCode, setExpandedRoomCode] = useState<string | null>(null);

  // Confirmation Modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    action?: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleTogglePause = async (room: AdminRoomItem) => {
    try {
      await updateAdminRoom(room.code, { isPaused: !room.isPaused });
      onRefresh();
    } catch (err: any) {
      alert(`Could not update room: ${err.message}`);
    }
  };

  const handleToggleMemberUploads = async (room: AdminRoomItem) => {
    try {
      await updateAdminRoom(room.code, { allowMemberUploads: !room.allowMemberUploads });
      onRefresh();
    } catch (err: any) {
      alert(`Could not update room: ${err.message}`);
    }
  };

  const handleExtendDuration = async (room: AdminRoomItem) => {
    const current = room.sessionDurationDays || 7;
    const newDays = current + 7;
    try {
      await updateAdminRoom(room.code, { sessionDurationDays: newDays });
      onRefresh();
    } catch (err: any) {
      alert(`Could not extend room duration: ${err.message}`);
    }
  };

  const promptTerminateRoom = (room: AdminRoomItem) => {
    setConfirmModal({
      isOpen: true,
      title: `Terminate Room #${room.code}`,
      message: `Are you sure you want to terminate Room #${room.code}? All ${room.memberCount} connected members will be immediately disconnected, and the room will be marked ended.`,
      confirmLabel: 'Terminate Room',
      isDestructive: true,
      action: async () => {
        await updateAdminRoom(room.code, { isEnded: true });
        onRefresh();
      },
    });
  };

  const promptDeleteRoom = (room: AdminRoomItem) => {
    setConfirmModal({
      isOpen: true,
      title: `Permanently Delete Room #${room.code}`,
      message: `This will completely purge Room #${room.code} from server memory and disk database. This action cannot be undone.`,
      confirmLabel: 'Permanently Delete',
      isDestructive: true,
      action: async () => {
        await deleteAdminRoom(room.code);
        onRefresh();
      },
    });
  };

  const promptPurgeFiles = (room: AdminRoomItem) => {
    setConfirmModal({
      isOpen: true,
      title: `Purge All Files in Room #${room.code}`,
      message: `Are you sure you want to delete all ${room.fileCount} files in Room #${room.code}? Connected members will retain their room connection, but all file payloads will be deleted.`,
      confirmLabel: 'Purge Files',
      isDestructive: true,
      action: async () => {
        await purgeAdminRoomFiles(room.code);
        onRefresh();
      },
    });
  };

  const executeConfirmAction = async () => {
    if (!confirmModal.action) return;
    setActionLoading(true);
    try {
      await confirmModal.action();
      setConfirmModal({ ...confirmModal, isOpen: false });
    } catch (err: any) {
      alert(`Operation failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Filtered list
  const filteredRooms = rooms.filter((r) => {
    if (statusFilter === 'active' && (r.isEnded || r.isPaused)) return false;
    if (statusFilter === 'paused' && (!r.isPaused || r.isEnded)) return false;
    if (statusFilter === 'ended' && !r.isEnded) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        r.code.toLowerCase().includes(q) ||
        (r.hostName && r.hostName.toLowerCase().includes(q)) ||
        (r.hostId && r.hostId.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white border border-slate-200/80 rounded-2xl shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by 6-digit room code, host name, or device ID..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
          {(['all', 'active', 'paused', 'ended'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setStatusFilter(filter)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                statusFilter === filter
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {/* Rooms Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Room Code</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Host / Creator</th>
                <th className="px-5 py-3.5">Peers</th>
                <th className="px-5 py-3.5">Files & Volume</th>
                <th className="px-5 py-3.5">Created / Expiry</th>
                <th className="px-5 py-3.5">Collaboration</th>
                <th className="px-5 py-3.5 text-right">Admin Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRooms.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400 font-medium">
                    {searchQuery ? 'No rooms match your search query.' : 'No rooms created on this server yet.'}
                  </td>
                </tr>
              ) : (
                filteredRooms.map((room) => {
                  const isExpanded = expandedRoomCode === room.code;
                  return (
                    <React.Fragment key={room.code}>
                      <tr className="hover:bg-indigo-50/30 transition-colors">
                        {/* Code */}
                        <td className="px-5 py-4 font-mono font-black text-sm text-indigo-600">
                          <div className="flex items-center gap-2">
                            <span>#{room.code}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(room.code)}
                              title="Copy room code"
                              className="p-1 hover:bg-indigo-50 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors"
                            >
                              {copiedCode === room.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-5 py-4">
                          {room.isEnded ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                              Ended
                            </span>
                          ) : room.isPaused ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-600 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Paused
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active
                            </span>
                          )}
                        </td>

                        {/* Host */}
                        <td className="px-5 py-4">
                          <div className="font-bold text-slate-800 truncate max-w-[140px]">
                            {room.hostName || 'Anonymous Host'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]">
                            {room.hostId || 'web-client'}
                          </div>
                        </td>

                        {/* Peers */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5 text-slate-800">
                            <Users className="w-3.5 h-3.5 text-indigo-600" />
                            <span className="font-bold">{room.memberCount}</span>
                          </div>
                        </td>

                        {/* Files & Volume */}
                        <td className="px-5 py-4">
                          <div className="text-slate-900 font-bold flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-cyan-600" />
                            {room.fileCount} files
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono font-medium">
                            {formatBytes(room.totalSizeBytes)}
                          </div>
                        </td>

                        {/* Created & Duration */}
                        <td className="px-5 py-4 text-slate-600 text-[11px]">
                          <div className="font-medium">{new Date(room.createdAt).toLocaleDateString()}</div>
                          <div className="text-slate-400 text-[10px]">
                            {room.sessionDurationDays || 7} days validity
                          </div>
                        </td>

                        {/* Collaboration Toggle */}
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => handleToggleMemberUploads(room)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border ${
                              room.allowMemberUploads
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 shadow-xs'
                                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {room.allowMemberUploads ? '2-Way Uploads' : 'Host-Only'}
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Toggle Details */}
                            <button
                              type="button"
                              onClick={() => setExpandedRoomCode(isExpanded ? null : room.code)}
                              title={isExpanded ? 'Collapse' : 'Inspect files and members'}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </button>

                            {/* Pause / Resume */}
                            {!room.isEnded && (
                              <button
                                type="button"
                                onClick={() => handleTogglePause(room)}
                                title={room.isPaused ? 'Resume Room' : 'Pause Room'}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  room.isPaused
                                    ? 'text-emerald-600 hover:bg-emerald-50'
                                    : 'text-amber-600 hover:bg-amber-50'
                                }`}
                              >
                                {room.isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                              </button>
                            )}

                            {/* Purge files */}
                            {room.fileCount > 0 && (
                              <button
                                type="button"
                                onClick={() => promptPurgeFiles(room)}
                                title="Purge files in room"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                <HardDrive className="w-4 h-4" />
                              </button>
                            )}

                            {/* Terminate */}
                            {!room.isEnded ? (
                              <button
                                type="button"
                                onClick={() => promptTerminateRoom(room)}
                                title="Terminate room"
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                <ShieldAlert className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => promptDeleteRoom(room)}
                                title="Permanently delete from database"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Collapsible Details Drawer */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80 border-y border-slate-200">
                          <td colSpan={8} className="p-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Members List */}
                              <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-xs">
                                <h4 className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5" />
                                  Connected Room Members ({room.members.length})
                                </h4>
                                {room.members.length === 0 ? (
                                  <p className="text-xs text-slate-400">No active members connected right now.</p>
                                ) : (
                                  <div className="space-y-1.5 max-h-40 overflow-auto pr-1 custom-scrollbar">
                                    {room.members.map((m) => (
                                      <div key={m.id} className="flex items-center justify-between text-xs p-2.5 bg-slate-50 border border-slate-150 rounded-xl">
                                        <div className="flex items-center gap-2">
                                          <div className="w-4 h-4 rounded-full shadow-xs" style={{ backgroundColor: m.color || '#6366f1' }} />
                                          <span className="font-bold text-slate-800">{m.name}</span>
                                          {m.isHost && (
                                            <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">Host</span>
                                          )}
                                        </div>
                                        <span className="text-[10px] text-slate-500 font-mono">
                                          Joined {new Date(m.joinedAt).toLocaleTimeString()}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Files List */}
                              <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-xs">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-bold text-cyan-700 uppercase tracking-wider flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5" />
                                    Room File Manifest ({room.files.length})
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={() => onNavigateTab('files', room.code)}
                                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                                  >
                                    View in File Vault →
                                  </button>
                                </div>
                                {room.files.length === 0 ? (
                                  <p className="text-xs text-slate-400">No files uploaded to this room yet.</p>
                                ) : (
                                  <div className="space-y-1.5 max-h-40 overflow-auto pr-1 custom-scrollbar">
                                    {room.files.map((f) => (
                                      <div key={f.id} className="flex items-center justify-between text-xs p-2.5 bg-slate-50 border border-slate-150 rounded-xl">
                                        <div className="truncate max-w-[200px] text-slate-800 font-semibold">
                                          {f.name}
                                        </div>
                                        <div className="text-[11px] text-slate-600 font-mono font-bold shrink-0">
                                          {formatBytes(f.size)}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-200 text-xs">
                              <div className="text-slate-600">
                                Session Duration: <span className="text-slate-900 font-bold">{room.sessionDurationDays || 7} days</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleExtendDuration(room)}
                                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 font-bold rounded-xl border border-slate-200 shadow-xs transition-all"
                                >
                                  + Extend 7 Days
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog */}
      <AdminConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        isDestructive={confirmModal.isDestructive}
        isLoading={actionLoading}
        onConfirm={executeConfirmAction}
        onCancel={() => setConfirmModal({ ...confirmModal, isOpen: false })}
      />
    </div>
  );
};
