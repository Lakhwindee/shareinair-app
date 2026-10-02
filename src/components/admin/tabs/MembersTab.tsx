import React, { useState } from 'react';
import { Users, Search, Shield, UserX, Check, X, AlertTriangle, UserCheck } from 'lucide-react';
import { updateAdminMember } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';

interface MembersTabProps {
  members: any[];
  registeredUsersCount?: number;
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const MembersTab: React.FC<MembersTabProps> = ({
  members,
  registeredUsersCount = 0,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [kickConfirm, setKickConfirm] = useState<{
    isOpen: boolean;
    member: any | null;
  }>({
    isOpen: false,
    member: null,
  });
  const [isKicking, setIsKicking] = useState<boolean>(false);

  const handleToggleUpload = async (member: any) => {
    try {
      await updateAdminMember(member.roomCode, member.id, {
        canUpload: !member.canUpload,
      });
      onRefresh();
    } catch (err: any) {
      alert(`Could not toggle member permission: ${err.message}`);
    }
  };

  const handleKickMember = async () => {
    if (!kickConfirm.member) return;
    setIsKicking(true);
    try {
      await updateAdminMember(kickConfirm.member.roomCode, kickConfirm.member.id, {
        kick: true,
      });
      setKickConfirm({ isOpen: false, member: null });
      onRefresh();
    } catch (err: any) {
      alert(`Could not kick member: ${err.message}`);
    } finally {
      setIsKicking(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.roomCode.toLowerCase().includes(q) ||
        (m.id && m.id.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Helpful Switcher Banner */}
      <div className="p-4 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-700 shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900">Looking for Signed-Up Platform Accounts?</h4>
            <p className="text-[11px] text-slate-500">
              This tab displays temporary room session peers. To view permanent signed-up user accounts ({registeredUsersCount}), switch to Users & Signups.
            </p>
          </div>
        </div>
        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab('users')}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 transition-colors shadow-xs flex items-center justify-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>View {registeredUsersCount} Signed-Up Users</span>
            <span>&rarr;</span>
          </button>
        )}
      </div>

      {/* Top Filter and Search Bar */}
      <div className="flex items-center justify-between gap-3 p-4 bg-white border border-slate-200/80 rounded-2xl shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by member display name, device ID, or room code..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Member Name</th>
                <th className="px-5 py-3.5">Room</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Upload Rights</th>
                <th className="px-5 py-3.5">Joined Time</th>
                <th className="px-5 py-3.5">Room Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400 font-medium">
                    No active members found.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => (
                  <tr key={member.id + member.roomCode} className="hover:bg-indigo-50/30 transition-colors">
                    {/* Name + Avatar */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-white text-xs shadow-xs"
                          style={{ backgroundColor: member.color || '#6366f1' }}
                        >
                          {member.name ? member.name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div className="font-bold text-slate-800">{member.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{member.id}</div>
                        </div>
                      </div>
                    </td>

                    {/* Room */}
                    <td className="px-5 py-4 font-mono font-bold text-indigo-600">
                      #{member.roomCode}
                    </td>

                    {/* Role */}
                    <td className="px-5 py-4">
                      {member.isHost ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          <Shield className="w-3 h-3 text-indigo-600" />
                          Host
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                          Member
                        </span>
                      )}
                    </td>

                    {/* Upload Rights */}
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleToggleUpload(member)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all border ${
                          member.canUpload
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        }`}
                      >
                        {member.canUpload ? (
                          <>
                            <Check className="w-3 h-3" />
                            Allowed
                          </>
                        ) : (
                          <>
                            <X className="w-3 h-3" />
                            Restricted
                          </>
                        )}
                      </button>
                    </td>

                    {/* Joined */}
                    <td className="px-5 py-4 text-slate-500 text-[11px]">
                      {new Date(member.joinedAt).toLocaleTimeString()}
                    </td>

                    {/* Room Status */}
                    <td className="px-5 py-4">
                      <span className={`text-[11px] font-bold ${member.roomActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {member.roomActive ? 'Online' : 'Ended'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 text-right">
                      {!member.isHost && (
                        <button
                          type="button"
                          onClick={() => setKickConfirm({ isOpen: true, member })}
                          title="Kick member from room"
                          className="px-2.5 py-1 text-xs font-bold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 rounded-lg transition-colors border border-rose-200"
                        >
                          Kick
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Kick Confirmation */}
      <AdminConfirmModal
        isOpen={kickConfirm.isOpen}
        title="Kick Member from Room"
        message={`Are you sure you want to disconnect ${kickConfirm.member?.name} from Room #${kickConfirm.member?.roomCode}?`}
        confirmLabel="Kick Member"
        isDestructive={true}
        isLoading={isKicking}
        onConfirm={handleKickMember}
        onCancel={() => setKickConfirm({ isOpen: false, member: null })}
      />
    </div>
  );
};
