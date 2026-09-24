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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full max-w-3xl bg-white border border-slate-200/90 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0 shadow-xs">
              {getFileIcon()}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">{file.name}</h3>
              <p className="text-xs text-slate-500">
                {formatBytes(file.size)} • Room: <span className="font-mono font-bold text-indigo-600">#{file.roomCode}</span> • Uploaded by {file.uploaderName || 'Host'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={downloadUrl}
              download={file.name}
              className="px-3.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors rounded-xl hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-slate-50/50">
          {file.category === 'image' && file.downloadUrl ? (
            <img
              src={file.downloadUrl}
              alt={file.name}
              className="max-h-[60vh] max-w-full object-contain rounded-xl border border-slate-200 shadow-md"
              referrerPolicy="no-referrer"
            />
          ) : file.category === 'video' && file.downloadUrl ? (
            <video
              src={file.downloadUrl}
              controls
              className="max-h-[60vh] max-w-full rounded-xl border border-slate-200 shadow-md"
            />
          ) : file.category === 'audio' && file.downloadUrl ? (
            <div className="w-full max-w-sm p-6 rounded-3xl bg-white border border-slate-200 shadow-xl text-center flex flex-col items-center">
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 p-1 shadow-lg flex items-center justify-center mb-4">
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                  <Music className="w-8 h-8 text-indigo-600" />
                </div>
              </div>
              <p className="text-sm font-bold text-slate-900 mb-1 truncate max-w-xs">{file.name}</p>
              <span className="text-[10px] text-indigo-600 font-mono mb-4 font-bold">{formatBytes(file.size)} &bull; Crystal Audio</span>
              <audio src={file.downloadUrl} controls className="w-full rounded-xl" />
            </div>
          ) : (
            <div className="text-center p-8 max-w-md">
              <div className="p-4 bg-indigo-50 text-indigo-600 rounded-2xl w-16 h-16 mx-auto mb-4 flex items-center justify-center border border-indigo-100 shadow-xs">
                {getFileIcon()}
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-1">{file.name}</h4>
              <p className="text-xs text-slate-500 mb-6">
                Binary preview is not supported for this file type ({file.type || file.category}). You can download the complete original file to view it locally.
              </p>
              <a
                href={downloadUrl}
                download={file.name}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-all"
              >
                <Download className="w-4 h-4" />
                Download Original File
              </a>
            </div>
          )}
        </div>

        {/* Footer Meta */}
        <div className="px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div>MIME Type: <span className="text-slate-800 font-mono font-medium">{file.type || 'application/octet-stream'}</span></div>
          <div>Total Downloads: <span className="text-indigo-600 font-bold font-mono">{file.downloadCount}</span></div>
        </div>
      </div>
    </div>
  );
};
