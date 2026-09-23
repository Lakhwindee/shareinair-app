import React, { useState, useMemo } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  FolderOpen,
  Filter,
  DownloadCloud,
  FileCheck,
  Sparkles,
} from 'lucide-react';
import { FileCategory, FileItem } from '../types';
import { FileCard } from './FileCard';
import { formatFileSize, formatRelativeTime, downloadFile } from '../utils/fileUtils';

interface FileGridProps {
  files: FileItem[];
  onPreview: (file: FileItem) => void;
  onDeleteFile?: (fileId: string) => void;
  isPaused?: boolean;
}

export const FileGrid: React.FC<FileGridProps> = ({
  files,
  onPreview,
  onDeleteFile,
  isPaused = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const categories = [
    { id: 'all', label: 'All Files' },
    { id: 'image', label: 'Images' },
    { id: 'document', label: 'Documents' },
    { id: 'video', label: 'Videos' },
    { id: 'audio', label: 'Audio' },
    { id: 'code', label: 'Code' },
    { id: 'archive', label: 'Archives' },
  ];

  const filteredFiles = useMemo(() => {
    return files.filter((file) => {
      const matchesSearch = file.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = selectedCategory === 'all' || file.category === selectedCategory;
      return matchesSearch && matchesCat;
    });
  }, [files, searchQuery, selectedCategory]);

  const totalSize = useMemo(() => {
    return files.reduce((acc, f) => acc + (f.size || 0), 0);
  }, [files]);

  return (
    <div id="file-grid-section" className="space-y-4">
      {/* Controls bar: Search, Categories, Layout switch */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-900/80 p-3 rounded-2xl border border-slate-800">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="input-search-files"
            type="text"
            placeholder={`Search ${files.length} shared files...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-950/70 border border-slate-800 rounded-xl text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
          />
        </div>

        {/* View toggle & file count summary */}
        <div className="flex items-center justify-between md:justify-end gap-2">
          <span className="text-xs font-medium text-slate-400 px-2 py-1 bg-slate-950/50 rounded-lg border border-slate-800">
            {filteredFiles.length} file{filteredFiles.length !== 1 ? 's' : ''} &bull; {formatFileSize(totalSize)}
          </span>

          <div className="flex items-center p-0.5 bg-slate-950/70 border border-slate-800 rounded-xl">
            <button
              id="btn-view-grid"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              id="btn-view-list"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {categories.map((cat) => {
          const count =
            cat.id === 'all'
              ? files.length
              : files.filter((f) => f.category === cat.id).length;

          if (count === 0 && cat.id !== 'all') return null;

          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              id={`filter-category-${cat.id}`}
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300 shadow-sm shadow-cyan-950/30'
                  : 'bg-slate-900/60 hover:bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                  isSelected ? 'bg-cyan-500/30 text-cyan-200' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* File Listings */}
      {filteredFiles.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-slate-900/40 border border-slate-800/80 rounded-3xl text-center">
          <div className="p-4 bg-slate-800/60 rounded-2xl mb-3 text-slate-400">
            <FolderOpen className="w-8 h-8 opacity-60" />
          </div>
          <h4 className="text-sm font-bold text-white">No files match your query</h4>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            {searchQuery
              ? `No files found matching "${searchQuery}". Try a different keyword.`
              : 'This folder is currently empty. Drop files above to start sharing.'}
          </p>
          {searchQuery && (
            <button
              id="btn-clear-search"
              onClick={() => setSearchQuery('')}
              className="mt-3 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-400 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Clear Search
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div
          id="files-grid-container"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filteredFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              onPreview={onPreview}
              onDelete={onDeleteFile}
              isPaused={isPaused}
            />
          ))}
        </div>
      ) : (
        /* List View */
        <div
          id="files-list-container"
          className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800/80"
        >
          {filteredFiles.map((file) => (
            <div
              key={file.id}
              id={`file-row-${file.id}`}
              className="flex items-center justify-between p-3 sm:p-4 hover:bg-slate-800/50 transition-colors gap-3"
            >
              <div
                className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                onClick={() => onPreview(file)}
              >
                <div className="p-2 bg-slate-800 rounded-xl shrink-0">
                  <FileCheck className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-white truncate hover:text-cyan-300 transition-colors">
                    {file.name}
                  </h4>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                    <span className="font-mono">{formatFileSize(file.size)}</span>
                    <span>&bull;</span>
                    <span className="capitalize">{file.category}</span>
                    <span>&bull;</span>
                    <span>{formatRelativeTime(file.uploadedAt)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  id={`btn-list-preview-${file.id}`}
                  onClick={() => onPreview(file)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Preview
                </button>
                <button
                  id={`btn-list-download-${file.id}`}
                  onClick={() => downloadFile(file)}
                  disabled={isPaused}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    isPaused
                      ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md'
                  }`}
                  title={isPaused ? "Paused" : "Download"}
                >
                  <DownloadCloud className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
