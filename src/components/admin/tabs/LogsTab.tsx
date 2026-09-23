import React, { useState } from 'react';
import {
  FileText,
  Search,
  AlertTriangle,
  Info,
  AlertCircle,
  Trash2,
  Download,
  Filter,
  ShieldAlert,
} from 'lucide-react';
import { AdminAuditLog } from '../../../types/admin';
import { clearAdminAuditLogs } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';

interface LogsTabProps {
  logs: AdminAuditLog[];
  isLoading: boolean;
  onRefresh: () => void;
  isSuperAdmin: boolean;
}

export const LogsTab: React.FC<LogsTabProps> = ({
  logs,
  isLoading,
  onRefresh,
  isSuperAdmin,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [clearConfirm, setClearConfirm] = useState<boolean>(false);
  const [isClearing, setIsClearing] = useState<boolean>(false);

  const handleClearLogs = async () => {
    setIsClearing(true);
    try {
      await clearAdminAuditLogs();
      setClearConfirm(false);
      onRefresh();
    } catch (err: any) {
      alert(`Could not clear logs: ${err.message}`);
    } finally {
      setIsClearing(false);
    }
  };

  const handleExportLogs = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `airshare_audit_logs_${new Date().toISOString().substring(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const filteredLogs = logs.filter((log) => {
    if (severityFilter !== 'all' && log.severity !== severityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        log.actor.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        (log.targetId && log.targetId.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/25">
            <ShieldAlert className="w-3 h-3" />
            CRITICAL
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/25">
            <AlertTriangle className="w-3 h-3" />
            WARNING
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300">
            <Info className="w-3 h-3 text-indigo-400" />
            INFO
          </span>
        );
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-slate-900/70 border border-slate-800 rounded-2xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search logs by actor, action, room code, or details..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Severity selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-950/60 rounded-xl border border-slate-800/80">
            {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg capitalize transition-all ${
                  severityFilter === sev
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportLogs}
            className="p-2 text-slate-300 hover:text-white bg-slate-850 hover:bg-slate-800 border border-slate-700/60 rounded-xl transition-colors shadow-sm"
            title="Export audit logs to JSON"
          >
            <Download className="w-4 h-4" />
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setClearConfirm(true)}
              className="p-2 text-rose-400 hover:text-white hover:bg-rose-600 bg-rose-500/10 border border-rose-500/20 rounded-xl transition-colors shadow-sm"
              title="Clear audit logs (Super Admin)"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">Timestamp</th>
                <th className="px-5 py-3.5">Severity</th>
                <th className="px-5 py-3.5">Actor</th>
                <th className="px-5 py-3.5">Action</th>
                <th className="px-5 py-3.5">Target</th>
                <th className="px-5 py-3.5">Event Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                    No audit records match the current filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                    {/* Timestamp */}
                    <td className="px-5 py-3.5 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>

                    {/* Severity */}
                    <td className="px-5 py-3.5">
                      {getSeverityBadge(log.severity)}
                    </td>

                    {/* Actor */}
                    <td className="px-5 py-3.5 font-medium text-slate-200">
                      {log.actor}
                    </td>

                    {/* Action */}
                    <td className="px-5 py-3.5 font-mono text-[11px] text-indigo-300 font-bold">
                      {log.action}
                    </td>

                    {/* Target */}
                    <td className="px-5 py-3.5 text-slate-400">
                      {log.targetId ? (
                        <span className="font-mono bg-slate-800 px-1.5 py-0.5 rounded text-[10px] text-slate-300">
                          {log.targetType}:{log.targetId}
                        </span>
                      ) : (
                        <span className="capitalize">{log.targetType}</span>
                      )}
                    </td>

                    {/* Details */}
                    <td className="px-5 py-3.5 text-slate-300 max-w-[360px] truncate" title={log.details}>
                      {log.details}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear Logs Confirmation */}
      <AdminConfirmModal
        isOpen={clearConfirm}
        title="Clear All Audit Logs"
        message="Are you sure you want to purge all historical audit logs? This irreversible action will wipe the security trail."
        confirmLabel="Purge Audit Trail"
        isDestructive={true}
        isLoading={isClearing}
        onConfirm={handleClearLogs}
        onCancel={() => setClearConfirm(false)}
      />
    </div>
  );
};
