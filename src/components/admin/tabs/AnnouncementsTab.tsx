import React, { useState } from 'react';
import { Megaphone, Plus, Trash2, AlertCircle, CheckCircle, Info, Wrench } from 'lucide-react';
import { AdminAnnouncement } from '../../../types/admin';
import { createAdminAnnouncement, deleteAdminAnnouncement } from '../../../services/adminApi';

interface AnnouncementsTabProps {
  announcements: AdminAnnouncement[];
  isLoading: boolean;
  onRefresh: () => void;
}

export const AnnouncementsTab: React.FC<AnnouncementsTabProps> = ({
  announcements,
  isLoading,
  onRefresh,
}) => {
  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [title, setTitle] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [type, setType] = useState<'info' | 'warning' | 'maintenance' | 'success'>('info');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !message) return;
    setIsSubmitting(true);
    try {
      await createAdminAnnouncement({ title, message, type });
      setTitle('');
      setMessage('');
      setShowCreate(false);
      onRefresh();
    } catch (err: any) {
      alert(`Could not broadcast announcement: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminAnnouncement(id);
      onRefresh();
    } catch (err: any) {
      alert(`Could not delete announcement: ${err.message}`);
    }
  };

  const getTypeIcon = (t: string) => {
    switch (t) {
      case 'warning': return <AlertCircle className="w-4 h-4 text-amber-400" />;
      case 'maintenance': return <Wrench className="w-4 h-4 text-rose-400" />;
      case 'success': return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      default: return <Info className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Header with Broadcast Action */}
      <div className="flex items-center justify-between p-5 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">Live System Broadcasts & Announcements</h2>
          </div>
          <p className="text-xs text-slate-400">
            Publish real-time banner alerts directly pushed across all active room peers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(!showCreate)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-900/30 transition-all"
        >
          <Plus className="w-4 h-4" />
          Create Broadcast
        </button>
      </div>

      {/* Create Announcement Drawer */}
      {showCreate && (
        <form onSubmit={handleCreate} className="p-6 bg-slate-900 border border-indigo-500/30 rounded-2xl space-y-4 shadow-xl">
          <h3 className="text-sm font-semibold text-indigo-300">Broadcast New System Alert</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Banner Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Scheduled Network Upgrade"
                className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Alert Category</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="info">Information (Indigo)</option>
                <option value="warning">Warning Notice (Amber)</option>
                <option value="maintenance">Maintenance Alert (Rose)</option>
                <option value="success">Feature Highlight (Emerald)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Message Content</label>
            <textarea
              required
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. Fast cloud downloads are now active across all rooms."
              className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-all shadow-md"
            >
              {isSubmitting ? 'Broadcasting...' : 'Broadcast to All Active Rooms'}
            </button>
          </div>
        </form>
      )}

      {/* Announcements List */}
      <div className="space-y-3">
        {announcements.length === 0 ? (
          <div className="p-8 text-center bg-slate-900/40 border border-slate-800 rounded-2xl text-xs text-slate-500">
            No active announcements currently broadcasted.
          </div>
        ) : (
          announcements.map((ann) => (
            <div
              key={ann.id}
              className="flex items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-2xl"
            >
              <div className="flex items-start gap-3">
                <div className="p-2 bg-slate-800 rounded-xl shrink-0 mt-0.5">
                  {getTypeIcon(ann.type)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-200">{ann.title}</h4>
                    <span className="text-[10px] uppercase font-semibold px-2 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                      {ann.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{ann.message}</p>
                  <div className="text-[10px] text-slate-500 mt-2">
                    Broadcasted on {new Date(ann.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleDelete(ann.id)}
                className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors"
                title="Remove broadcast"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
