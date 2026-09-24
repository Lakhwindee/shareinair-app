import React, { useState } from 'react';
import {
  FileText,
  Search,
  Filter,
  Download,
  Trash2,
  Eye,
  Folder,
  HardDrive,
  Sparkles,
  RefreshCw,
  Image as ImageIcon,
  Video,
  Music,
  Archive,
  Code,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { AdminFileItem } from '../../../types/admin';
import { deleteAdminFile, cleanupOrphanedFiles } from '../../../services/adminApi';
import { AdminConfirmModal } from '../AdminConfirmModal';
import { AdminFilePreviewModal } from '../AdminFilePreviewModal';

interface FilesTabProps {
  files: AdminFileItem[];
  isLoading: boolean;
  onRefresh: () => void;
  initialRoomCode?: string;
}

export const FilesTab: React.FC<FilesTabProps> = ({
  files,
  isLoading,
  onRefresh,
  initialRoomCode,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [roomFilter, setRoomFilter] = useState<string>(initialRoomCode || '');
  const [previewFile, setPreviewFile] = useState<AdminFileItem | null>(null);

  // Cleaner state
  const [isCleaning, setIsCleaning] = useState<boolean>(false);
  const [cleanerResult, setCleanerResult] = useState<string | null>(null);

  // Confirmation Modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    file: AdminFileItem | null;
  }>({
    isOpen: false,
    file: null,
  });
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileCategoryIcon = (category: string) => {
    switch (category) {
      case 'image': return <ImageIcon className="w-4 h-4 text-indigo-400" />;
      case 'video': return <Video className="w-4 h-4 text-purple-400" />;
      case 'audio': return <Music className="w-4 h-4 text-emerald-400" />;
      case 'code': return <Code className="w-4 h-4 text-amber-400" />;
      case 'archive': return <Archive className="w-4 h-4 text-orange-400" />;
      default: return <FileText className="w-4 h-4 text-cyan-400" />;
    }
  };

  const handleCleanupOrphaned = async () => {
    setIsCleaning(true);
    setCleanerResult(null);
    try {
      const res = await cleanupOrphanedFiles();
      setCleanerResult(res.message);
      onRefresh();
      setTimeout(() => setCleanerResult(null), 6000);
    } catch (err: any) {
      alert(`Cleanup failed: ${err.message}`);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleDeleteFile = async () => {
    if (!deleteConfirm.file) return;
    setIsDeleting(true);
    try {
      await deleteAdminFile(deleteConfirm.file.id);
      setDeleteConfirm({ isOpen: false, file: null });
      onRefresh();
    } catch (err: any) {
      alert(`Could not delete file: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter files
  const filteredFiles = files.filter((f) => {
    if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
    if (roomFilter && f.roomCode.toLowerCase() !== roomFilter.toLowerCase()) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        f.roomCode.toLowerCase().includes(q) ||
        (f.folderName && f.folderName.toLowerCase().includes(q)) ||
        (f.uploaderName && f.uploaderName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const categories = ['all', 'image', 'video', 'audio', 'document', 'code', 'archive', 'other'];

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Filter and Actions */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 bg-white border border-slate-200/80 rounded-2xl shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by file name, folder, room code, or uploader..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>

        {roomFilter && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-700 font-bold">
            <span>Room: #{roomFilter}</span>
            <button
              onClick={() => setRoomFilter('')}
              className="text-indigo-500 hover:text-indigo-800 font-black ml-1"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCleanupOrphaned}
            disabled={isCleaning}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all flex items-center gap-1.5 shadow-xs"
          >
            <Sparkles className={`w-3.5 h-3.5 text-amber-500 ${isCleaning ? 'animate-spin' : ''}`} />
            {isCleaning ? 'Scanning Disk...' : 'Purge Orphaned Temp Files'}
          </button>
        </div>
      </div>

      {cleanerResult && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-800 font-medium animate-in fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{cleanerResult}</span>
        </div>
      )}

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize shrink-0 transition-all border ${
              categoryFilter === cat
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-transparent shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Files Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-5 py-3.5">File Name</th>
                <th className="px-5 py-3.5">Room</th>
                <th className="px-5 py-3.5">Folder</th>
                <th className="px-5 py-3.5">Size</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5">Uploader</th>
                <th className="px-5 py-3.5">Downloads</th>
                <th className="px-5 py-3.5">Uploaded</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFiles.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-400 font-medium">
                    {searchQuery ? 'No files match your search filter.' : 'No files found in any rooms.'}
                  </td>
                </tr>
              ) : (
                filteredFiles.map((file) => {
                  const downloadUrl = file.downloadUrl || `/api/rooms/${file.roomCode}/files/${file.id}/download`;
                  return (
                    <tr key={file.id + file.roomCode} className="hover:bg-indigo-50/30 transition-colors">
                      {/* Name with icon */}
                      <td className="px-5 py-4 max-w-[240px]">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl shrink-0 shadow-2xs">
                            {getFileCategoryIcon(file.category)}
                          </div>
                          <div className="truncate font-bold text-slate-800" title={file.name}>
                            {file.name}
                          </div>
                        </div>
                      </td>

                      {/* Room Code */}
                      <td className="px-5 py-4 font-mono text-indigo-600 font-bold">
                        <button
                          type="button"
                          onClick={() => setRoomFilter(file.roomCode)}
                          className="hover:underline"
                        >
                          #{file.roomCode}
                        </button>
                      </td>

                      {/* Folder Name */}
                      <td className="px-5 py-4">
                        {file.folderName ? (
                          <span className="inline-flex items-center gap-1 text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-slate-200">
                            <Folder className="w-3 h-3 text-amber-500" />
                            {file.folderName}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Size */}
                      <td className="px-5 py-4 font-mono font-bold text-slate-900">
                        {formatBytes(file.size)}
                      </td>

                      {/* Category */}
                      <td className="px-5 py-4">
                        <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-[10px] capitalize font-bold border border-indigo-100">
                          {file.category}
                        </span>
                      </td>

                      {/* Uploader */}
                      <td className="px-5 py-4 font-medium text-slate-700">
                        {file.uploaderName || 'Host'}
                      </td>

                      {/* Downloads */}
                      <td className="px-5 py-4">
                        <span className="text-indigo-600 font-bold font-mono">{file.downloadCount || 0}</span>
                      </td>

                      {/* Upload Date */}
                      <td className="px-5 py-4 text-slate-500 text-[11px]">
                        {new Date(file.uploadedAt).toLocaleDateString()}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            title="Preview file"
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <a
                            href={downloadUrl}
                            download={file.name}
                            title="Download file"
                            className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ isOpen: true, file })}
                            title="Delete file permanently"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Preview Modal */}
      <AdminFilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />

      {/* Delete Confirmation */}
      <AdminConfirmModal
        isOpen={deleteConfirm.isOpen}
        title="Delete File from Room & Storage"
        message={`Are you sure you want to permanently delete "${deleteConfirm.file?.name}"? This file will be immediately removed from Room #${deleteConfirm.file?.roomCode} and all server storage.`}
        confirmLabel="Delete File"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDeleteFile}
        onCancel={() => setDeleteConfirm({ isOpen: false, file: null })}
      />
    </div>
  );
};
