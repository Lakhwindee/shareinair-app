import React, { useState } from 'react';
import { Users, Search, Shield, UserX, Check, X, AlertTriangle, UserCheck } from 'lucide-react';
import { updateAdminMember } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';

interface MembersTabProps {
  members: any[];
  isLoading: boolean;
  onRefresh: () => void;
}

export const MembersTab: React.FC<MembersTabProps> = ({
  members,
  isLoading,
  onRefresh,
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
      {/* Top Filter and Search Bar */}
      <div className="flex items-center justify-between gap-3 p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by member display name or room code..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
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
            <tbody className="divide-y divide-slate-800/60">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                    No active members found.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => (
                  <tr key={member.id + member.roomCode} className="hover:bg-slate-800/40 transition-colors">
                    {/* Name + Avatar */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-white text-xs shadow-sm"
                          style={{ backgroundColor: member.color || '#6366f1' }}
                        >
                          {member.name ? member.name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-200">{member.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{member.id}</div>
                        </div>
                      </div>
                    </td>

                    {/* Room */}
                    <td className="px-5 py-4 font-mono font-bold text-indigo-300">
                      #{member.roomCode}
                    </td>

                    {/* Role */}
                    <td className="px-5 py-4">
                      {member.isHost ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          <Shield className="w-3 h-3" />
                          Host
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-400">
                          Member
                        </span>
                      )}
                    </td>

                    {/* Upload Rights */}
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => handleToggleUpload(member)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border ${
                          member.canUpload
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20'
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
                    <td className="px-5 py-4 text-slate-400 text-[11px]">
                      {new Date(member.joinedAt).toLocaleTimeString()}
                    </td>

                    {/* Room Status */}
                    <td className="px-5 py-4">
                      <span className={`text-[11px] font-medium ${member.roomActive ? 'text-emerald-400' : 'text-slate-500'}`}>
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
                          className="px-2.5 py-1 text-xs font-medium text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-600 rounded-lg transition-colors border border-rose-500/20"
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
