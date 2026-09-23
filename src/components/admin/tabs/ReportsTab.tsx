import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle, XCircle, Search, Filter } from 'lucide-react';
import { AdminReportItem } from '../../../types/admin';
import { updateAdminReportStatus } from '../../../services/adminApi';

interface ReportsTabProps {
  reports: AdminReportItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string, filter?: string) => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  reports,
  isLoading,
  onRefresh,
  onNavigateTab,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const handleUpdateStatus = async (id: string, status: AdminReportItem['status']) => {
    try {
      await updateAdminReportStatus(id, status);
      onRefresh();
    } catch (err: any) {
      alert(`Could not update report: ${err.message}`);
    }
  };

  const filtered = reports.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Filter */}
      <div className="flex items-center justify-between p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-400" />
          <span className="text-sm font-semibold text-slate-200">Abuse Reports & Moderation Queue</span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-950/60 rounded-xl border border-slate-800/80">
          {(['all', 'pending', 'investigating', 'resolved', 'dismissed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-all ${
                statusFilter === st ? 'bg-slate-800 text-white shadow' : 'text-slate-400 hover:text-slate-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Reports List */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Reported Target</th>
                <th className="px-5 py-3.5">Reason</th>
                <th className="px-5 py-3.5">Description</th>
                <th className="px-5 py-3.5">Reported By</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Moderator Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                    No abuse reports in this queue.
                  </td>
                </tr>
              ) : (
                filtered.map((rep) => (
                  <tr key={rep.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-4 font-mono font-bold text-indigo-300">
                      {rep.roomCode ? (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('rooms', rep.roomCode)}
                          className="hover:underline"
                        >
                          Room #{rep.roomCode}
                        </button>
                      ) : (
                        <span>File: {rep.fileName || rep.fileId}</span>
                      )}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-200 uppercase text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        {rep.reason}
                      </span>
                    </td>
                    <td className="px-5 py-4 max-w-[280px] text-slate-300 truncate" title={rep.description}>
                      {rep.description}
                    </td>
                    <td className="px-5 py-4 text-slate-400">
                      {rep.reportedBy || 'Guest User'}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                        rep.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                        rep.status === 'investigating' ? 'bg-indigo-500/20 text-indigo-300' :
                        rep.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-400' :
                        'bg-slate-800 text-slate-400'
                      }`}>
                        {rep.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-400 text-[11px]">
                      {new Date(rep.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {rep.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(rep.id, 'resolved')}
                            className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-600 hover:text-white text-emerald-400 rounded-lg text-xs font-medium border border-emerald-500/20 transition-colors"
                          >
                            Resolve
                          </button>
                        )}
                        {rep.status !== 'dismissed' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(rep.id, 'dismissed')}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-lg text-xs font-medium border border-slate-700 transition-colors"
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
