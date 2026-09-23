import React, { useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, Shield, Lock, CheckCircle2 } from 'lucide-react';
import { AdminUser } from '../../../types/admin';
import { addAdminAccount, removeAdminAccount } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';

interface AdminsTabProps {
  admins: AdminUser[];
  currentAdmin: AdminUser | null;
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

export const AdminsTab: React.FC<AdminsTabProps> = ({
  admins,
  currentAdmin,
  isLoading,
  onRefresh,
  isSuperAdmin,
}) => {
  const [showAdd, setShowAdd] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [role, setRole] = useState<'super_admin' | 'moderator' | 'auditor'>('moderator');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    admin: AdminUser | null;
  }>({
    isOpen: false,
    admin: null,
  });
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setIsSubmitting(true);
    try {
      await addAdminAccount(email.trim(), name.trim(), role);
      setEmail('');
      setName('');
      setShowAdd(false);
      onRefresh();
    } catch (err: any) {
      alert(`Could not add administrator: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm.admin) return;
    setIsDeleting(true);
    try {
      await removeAdminAccount(deleteConfirm.admin.id);
      setDeleteConfirm({ isOpen: false, admin: null });
      onRefresh();
    } catch (err: any) {
      alert(`Could not remove administrator: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex items-center justify-between p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Authorized Administrators & Role-Based Access Control</h2>
          </div>
          <p className="text-xs text-slate-400">
            Designate team members with server-side administrative access to AirShare.
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-900/30 transition-all"
          >
            <UserPlus className="w-4 h-4" />
            Invite Administrator
          </button>
        )}
      </div>

      {/* Invite Modal / Drawer */}
      {showAdd && (
        <form onSubmit={handleAdd} className="p-6 bg-slate-900 border border-indigo-500/30 rounded-2xl space-y-4 shadow-xl">
          <h3 className="text-sm font-semibold text-indigo-300">Grant Administrator Access</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Google / User Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@example.com"
                className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="First Last"
                className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Role Privileges</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="moderator">Moderator (Rooms & Content)</option>
                <option value="auditor">Auditor (Read-only + Logs)</option>
                <option value="super_admin">Super Admin (Full Control)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-all shadow-md"
            >
              {isSubmitting ? 'Granting...' : 'Authorize Administrator'}
            </button>
          </div>
        </form>
      )}

      {/* Admin List */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Administrator</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Assigned Role</th>
                <th className="px-5 py-3.5">Last Login</th>
                <th className="px-5 py-3.5">Created</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {admins.map((adm) => (
                <tr key={adm.id} className="hover:bg-slate-800/40">
                  <td className="px-5 py-4 font-semibold text-slate-200">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 bg-indigo-600/20 text-indigo-400 rounded-lg flex items-center justify-center font-bold">
                        {adm.name ? adm.name.charAt(0).toUpperCase() : 'A'}
                      </div>
                      <span>{adm.name}</span>
                      {adm.isPrimary && (
                        <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded font-mono">
                          Owner
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-300 font-mono">
                    {adm.email}
                  </td>
                  <td className="px-5 py-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                      adm.role === 'super_admin' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' :
                      adm.role === 'moderator' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' :
                      'bg-slate-800 text-slate-400'
                    }`}>
                      {adm.role.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-400">
                    {adm.lastLoginAt ? new Date(adm.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-5 py-4 text-slate-500">
                    {new Date(adm.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {!adm.isPrimary && isSuperAdmin && adm.id !== currentAdmin?.id && (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm({ isOpen: true, admin: adm })}
                        className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                        title="Revoke administrator access"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation */}
      <AdminConfirmModal
        isOpen={deleteConfirm.isOpen}
        title="Revoke Administrator Access"
        message={`Are you sure you want to revoke admin privileges for ${deleteConfirm.admin?.email}? They will immediately lose access to the AirShare Admin Console.`}
        confirmLabel="Revoke Access"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, admin: null })}
      />
    </div>
  );
};
