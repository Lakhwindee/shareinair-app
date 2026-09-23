import React, { useRef, useState, DragEvent, ChangeEvent } from 'react';
import { UploadCloud, FileUp, Sparkles, Image, FileText, Film, Music, ShieldCheck } from 'lucide-react';

import { getAllFileEntries } from '../utils/fileUtils';

interface DropZoneProps {
  onFilesSelected: (files: FileList | File[]) => void;
  isPaused?: boolean;
  isUploading?: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onFilesSelected,
  isPaused = false,
  isUploading = false,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isPaused && !isUploading) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (isPaused || isUploading) return;

    const files = await getAllFileEntries(e.dataTransfer.items);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      // Reset input value so same files can be re-selected if desired
      e.target.value = '';
    }
  };

  const handleClickZone = () => {
    if (!isPaused && !isUploading && inputRef.current) {
      inputRef.current.click();
    }
  };

  return (
    <div
      id="drop-zone-container"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleClickZone}
      className={`relative group w-full rounded-3xl border-2 border-dashed transition-all duration-200 cursor-pointer overflow-hidden p-6 sm:p-8 flex flex-col items-center justify-center text-center ${
        isPaused
          ? 'bg-slate-900/40 border-slate-800 opacity-60 cursor-not-allowed'
          : isDragOver
          ? 'bg-cyan-950/40 border-cyan-400 scale-[1.008] shadow-2xl shadow-cyan-950/50'
          : 'bg-slate-900/60 hover:bg-slate-900 border-slate-700/80 hover:border-cyan-500/60 shadow-xl shadow-black/20'
      }`}
    >
      <input
        ref={inputRef}
        id="file-upload-input"
        type="file"
        multiple
        accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
        className="hidden"
        onChange={handleFileInputChange}
        disabled={isPaused || isUploading}
      />

      <div className="flex flex-col items-center max-w-lg mx-auto">
        <div
          className={`p-4 rounded-2xl mb-4 transition-transform duration-300 group-hover:scale-110 ${
            isDragOver
              ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/30'
              : 'bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 text-cyan-400'
          }`}
        >
          {isUploading ? (
            <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          ) : isDragOver ? (
            <FileUp className="w-8 h-8 animate-bounce" />
          ) : (
            <UploadCloud className="w-8 h-8" />
          )}
        </div>

        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
          {isUploading
            ? 'Processing & Syncing Files...'
            : isDragOver
            ? 'Drop files here to upload instantly'
            : isPaused
            ? 'File uploading is currently paused'
            : 'Drop files here or click to browse'}
        </h3>

        <p className="mt-1.5 text-xs sm:text-sm text-slate-400 max-w-sm">
          {isPaused
            ? 'Resume the session from the top bar to resume uploading.'
            : 'Share photos, videos, PDFs, code, zips, or docs in seconds across any device.'}
        </p>

        {/* Category badges */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300">
            <Image className="w-3 h-3 text-purple-400" /> Images
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300">
            <Film className="w-3 h-3 text-rose-400" /> Videos
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300">
            <FileText className="w-3 h-3 text-blue-400" /> Documents
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300">
            <Music className="w-3 h-3 text-pink-400" /> Audio
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] font-medium text-slate-300">
            <Sparkles className="w-3 h-3 text-amber-400" /> Any File Type
          </span>
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/80" />
          <span>No login required &bull; Files up to 15MB sync across devices in real-time</span>
        </div>
      </div>
    </div>
  );
};
