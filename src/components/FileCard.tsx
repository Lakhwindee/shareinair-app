import React from 'react';
import {
  FileText,
  Image as ImageIcon,
  Video,
  Music,
  Code,
  Archive,
  File,
  Download,
  Eye,
  Trash2,
  Lock,
} from 'lucide-react';
import { FileCategory, FileItem } from '../types';
import { formatFileSize, formatRelativeTime, downloadFile } from '../utils/fileUtils';

interface FileCardProps {
  file: FileItem;
  onPreview: (file: FileItem) => void;
  onDelete?: (fileId: string) => void;
  isPaused?: boolean;
}

export const FileCard: React.FC<FileCardProps> = ({
  file,
  onPreview,
  onDelete,
  isPaused = false,
}) => {
  const getCategoryConfig = (cat: FileCategory) => {
    switch (cat) {
      case 'image':
        return {
          icon: ImageIcon,
          color: 'text-purple-400',
          bg: 'bg-purple-500/15 border-purple-500/30',
          badge: 'Image',
        };
      case 'video':
        return {
          icon: Video,
          color: 'text-rose-400',
          bg: 'bg-rose-500/15 border-rose-500/30',
          badge: 'Video',
        };
      case 'audio':
        return {
          icon: Music,
          color: 'text-pink-400',
          bg: 'bg-pink-500/15 border-pink-500/30',
          badge: 'Audio',
        };
      case 'document':
        return {
          icon: FileText,
          color: 'text-blue-400',
          bg: 'bg-blue-500/15 border-blue-500/30',
          badge: 'Document',
        };
      case 'code':
        return {
          icon: Code,
          color: 'text-emerald-400',
          bg: 'bg-emerald-500/15 border-emerald-500/30',
          badge: 'Code',
        };
      case 'archive':
        return {
          icon: Archive,
          color: 'text-amber-400',
          bg: 'bg-amber-500/15 border-amber-500/30',
          badge: 'Archive',
        };
      default:
        return {
          icon: File,
          color: 'text-slate-400',
          bg: 'bg-slate-500/15 border-slate-500/30',
          badge: 'File',
        };
    }
  };

  const config = getCategoryConfig(file.category);
  const Icon = config.icon;
  const url = file.blobUrl || file.dataUrl;
  const isImage = file.category === 'image' && !!url;

  return (
    <div
      id={`file-card-${file.id}`}
      className="group relative flex flex-col justify-between bg-slate-900/85 hover:bg-slate-900/95 backdrop-blur-xl border border-slate-800/90 hover:border-slate-700 rounded-2xl p-4 transition-all duration-200 shadow-md hover:shadow-2xl hover:shadow-cyan-950/30"
    >
      {/* Top row with Category Icon / Thumbnail and Badge */}
      <div className="flex items-start justify-between gap-3 mb-3">
        {isImage ? (
          <div
            onClick={() => onPreview(file)}
            className="w-14 h-14 rounded-xl overflow-hidden bg-slate-950 border border-slate-700 shrink-0 cursor-pointer relative group-hover:border-cyan-400 transition-colors shadow-inner"
          >
            <img
              src={url}
              alt={file.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          </div>
        ) : (
          <div className={`p-3.5 rounded-xl border ${config.bg} shrink-0`}>
            <Icon className={`w-6 h-6 ${config.color}`} />
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-300">
            {config.badge}
          </span>
          {onDelete && (
            <button
              id={`btn-delete-file-${file.id}`}
              onClick={() => onDelete(file.id)}
              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-rose-950/40 transition-all cursor-pointer"
              title="Remove File"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* File Info */}
      <div className="min-w-0 mb-4">
        <h4
          className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors cursor-pointer"
          onClick={() => onPreview(file)}
          title={file.name}
        >
          {file.name}
        </h4>
        <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
          <span className="font-mono">{formatFileSize(file.size)}</span>
          <span>&bull;</span>
          <span>{formatRelativeTime(file.uploadedAt)}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 pt-3 border-t border-slate-800/80">
        <button
          id={`btn-preview-file-${file.id}`}
          onClick={() => onPreview(file)}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-800/80 hover:bg-slate-750 text-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-cyan-400" />
          <span>Preview</span>
        </button>

        <button
          id={`btn-download-file-${file.id}`}
          onClick={() => downloadFile(file)}
          disabled={isPaused}
          title={isPaused ? "File downloading paused by sender" : "Download File"}
          className={`flex items-center justify-center p-2.5 rounded-xl transition-all cursor-pointer ${
            isPaused
              ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
              : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-950/40'
          }`}
        >
          {isPaused ? <Lock className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
