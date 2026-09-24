import React from 'react';
import { X, Download, FileText, Image as ImageIcon, Video, Music, Archive, Code } from 'lucide-react';
import { AdminFileItem } from '../../types/admin';

interface AdminFilePreviewModalProps {
  file: AdminFileItem | null;
  onClose: () => void;
}

export const AdminFilePreviewModal: React.FC<AdminFilePreviewModalProps> = ({ file, onClose }) => {
  if (!file) return null;

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = () => {
    switch (file.category) {
      case 'image': return <ImageIcon className="w-5 h-5 text-indigo-400" />;
      case 'video': return <Video className="w-5 h-5 text-purple-400" />;
      case 'audio': return <Music className="w-5 h-5 text-emerald-400" />;
      case 'code': return <Code className="w-5 h-5 text-amber-400" />;
      case 'archive': return <Archive className="w-5 h-5 text-orange-400" />;
      default: return <FileText className="w-5 h-5 text-cyan-400" />;
    }
  };

  const baseDownloadUrl = file.downloadUrl || (file.roomCode ? `/api/rooms/${file.roomCode}/files/${file.id}/download` : `/api/download/${file.id}`);
  const downloadUrl = baseDownloadUrl.includes('?')
    ? `${baseDownloadUrl}&download=1&name=${encodeURIComponent(file.name)}`
    : `${baseDownloadUrl}?download=1&name=${encodeURIComponent(file.name)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-3xl bg-slate-900/80 backdrop-blur-2xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-slate-800 rounded-xl border border-slate-700/60 shrink-0">
              {getFileIcon()}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-100 truncate">{file.name}</h3>
              <p className="text-xs text-slate-400">
                {formatBytes(file.size)} • Room: <span className="font-mono text-indigo-400">{file.roomCode}</span> • Uploaded by {file.uploaderName || 'Host'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={downloadUrl}
              download={file.name}
              className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-slate-950/40">
          {file.category === 'image' && file.downloadUrl ? (
            <img
              src={file.downloadUrl}
              alt={file.name}
              className="max-h-[60vh] max-w-full object-contain rounded-lg border border-slate-800 shadow-md"
              referrerPolicy="no-referrer"
            />
          ) : file.category === 'video' && file.downloadUrl ? (
            <video
              src={file.downloadUrl}
              controls
              className="max-h-[60vh] max-w-full rounded-lg border border-slate-800 shadow-md"
            />
          ) : file.category === 'audio' && file.downloadUrl ? (
            <div className="w-full max-w-sm p-6 rounded-3xl bg-slate-950/40 backdrop-blur-2xl border border-white/20 shadow-2xl text-center flex flex-col items-center">
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-tr from-slate-900 to-slate-950 border border-white/20 p-2 shadow-2xl flex items-center justify-center mb-4">
                <div className="w-full h-full rounded-full border border-white/10 flex items-center justify-center p-2 animate-[spin_8s_linear_infinite]">
                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-500 p-0.5 flex items-center justify-center">
                    <div className="w-full h-full rounded-full bg-slate-950/80 flex items-center justify-center">
                      <Music className="w-5 h-5 text-emerald-400" />
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-sm font-bold text-white mb-1 truncate max-w-xs">{file.name}</p>
              <span className="text-[10px] text-cyan-300 font-mono mb-4">{formatBytes(file.size)} &bull; Crystal Audio</span>
              <audio src={file.downloadUrl} controls className="w-full rounded-xl opacity-90 accent-emerald-400" />
            </div>
          ) : (
            <div className="text-center p-8 max-w-md">
              <div className="p-4 bg-slate-800/80 rounded-2xl w-16 h-16 mx-auto mb-4 flex items-center justify-center border border-slate-700/60">
                {getFileIcon()}
              </div>
              <h4 className="text-base font-semibold text-slate-200 mb-1">{file.name}</h4>
              <p className="text-sm text-slate-400 mb-6">
                Binary preview is not supported for this file type ({file.type || file.category}). You can download the complete original file to view it locally.
              </p>
              <a
                href={downloadUrl}
                download={file.name}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg transition-all"
              >
                <Download className="w-4 h-4" />
                Download Original File
              </a>
            </div>
          )}
        </div>

        {/* Footer Meta */}
        <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>MIME Type: <span className="text-slate-300 font-mono">{file.type || 'application/octet-stream'}</span></div>
          <div>Total Downloads: <span className="text-indigo-400 font-semibold">{file.downloadCount}</span></div>
        </div>
      </div>
    </div>
  );
};
