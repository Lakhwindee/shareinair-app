import React, { useRef, useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UploadCloud,
  Download,
  Trash2,
  FileText,
  Film,
  Music,
  Code2,
  Archive,
  File,
  Loader2,
  Clock,
  Search,
  Eye,
  X,
  LayoutGrid,
  List,
  Folder,
  FolderOpen,
  FolderPlus,
  Users,
  ArrowLeft,
  ChevronRight,
  Crown,
  Files,
  Zap,
  Timer,
  Gauge,
} from 'lucide-react';
import { FileItem, Room, RoomMember } from '../types';
import { formatFileSize, formatRelativeTime, downloadFile, getAllFileEntries } from '../utils/fileUtils';
import { getColorById } from '../utils/memberUtils';
import { safeFetchJson, isStaticDeployment } from '../utils/apiUtils';
import { joinMemberInFirestore } from '../services/firebase';

export function getTransferStats(file: FileItem): {
  speedStr?: string;
  etaStr?: string;
  isQueued: boolean;
  isFinalizing: boolean;
} {
  const isQueued = file.uploadSpeed === 'Queued';
  const hasDownload = Boolean(
    (file.downloadUrl && file.downloadUrl.length > 0) ||
    (file.blobUrl && file.blobUrl.length > 0) ||
    (file.dataUrl && file.dataUrl.length > 0)
  );

  const isFinalizing =
    Boolean(file.isUploading && !file.error) &&
    (file.uploadSpeed === 'Finalizing upload...' ||
     file.uploadSpeed === 'Finalizing...' ||
     ((file.uploadProgress ?? 0) >= 100 && !file.downloadUrl) ||
     Boolean(file.uploadedBytes !== undefined && file.size > 0 && file.uploadedBytes >= file.size && !file.downloadUrl));

  if (isQueued || isFinalizing) {
    return { isQueued, isFinalizing };
  }

  let raw = (file.uploadSpeed || '').trim();
  let speedStr: string | undefined = undefined;
  let etaStr: string | undefined = undefined;

  if (raw.includes('•')) {
    const parts = raw.split('•').map((s) => s.trim());
    speedStr = parts[0];
    if (parts[1]) {
      etaStr = parts[1].replace(/^~/, '').trim();
    }
  } else if (raw) {
    speedStr = raw;
  }

  if (!etaStr && file.size > 0 && (file.uploadProgress ?? 0) < 100) {
    const uploaded = file.uploadedBytes !== undefined && file.uploadedBytes > 0
      ? file.uploadedBytes
      : Math.round((file.size * (file.uploadProgress ?? 0)) / 100);

    const remainingBytes = Math.max(0, file.size - uploaded);
    if (remainingBytes > 0 && speedStr) {
      let bytesPerSec = 0;
      const match = speedStr.match(/^([\d.]+)\s*(MB\/s|KB\/s|GB\/s|B\/s)/i);
      if (match) {
        const val = parseFloat(match[1]);
        const unit = match[2].toUpperCase();
        if (unit === 'GB/S') bytesPerSec = val * 1024 * 1024 * 1024;
        else if (unit === 'MB/S') bytesPerSec = val * 1024 * 1024;
        else if (unit === 'KB/S') bytesPerSec = val * 1024;
        else if (unit === 'B/S') bytesPerSec = val;
      }

      if (bytesPerSec > 512) {
        const secLeft = Math.ceil(remainingBytes / bytesPerSec);
        if (secLeft > 3600) {
          etaStr = `${Math.floor(secLeft / 3600)}h ${Math.floor((secLeft % 3600) / 60)}m left`;
        } else if (secLeft > 60) {
          etaStr = `${Math.floor(secLeft / 60)}m ${secLeft % 60}s left`;
        } else {
          etaStr = `${secLeft}s left`;
        }
      }
    }
  }

  return { speedStr, etaStr, isQueued, isFinalizing };
}
import { FilePreviewModal } from './FilePreviewModal';
import { MacFolderWidget } from './MacFolderWidget';
import { MemberManageModal } from './MemberManageModal';
import { ConfirmModal } from './ConfirmModal';

interface UploadRoomStepProps {
  room: Room;
  onFilesSelected: (files: FileList | File[]) => void;
  isUploading: boolean;
  onDeleteFile: (fileId: string) => void;
  onDeleteAllFiles?: (fileIds?: string[]) => void;
  onResumeUpload?: (fileId: string) => void;
  onCancelUpload?: (fileId: string) => void;
  isReceiver?: boolean;
  currentMember?: { id: string; name: string; color: string } | null;
  totalStorageUsed?: number;
  maxStorageLimit?: number;
  hostedRoomsCount?: number;
  onShowToast?: (title: string, message?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onToggleMemberUpload?: (memberId: string, currentCanUpload: boolean) => void;
  onDeleteMemberFolder?: (memberId: string) => void;
  onOpenFolderSetup?: () => void;
}

export const UploadRoomStep: React.FC<UploadRoomStepProps> = ({
  room,
  onFilesSelected,
  isUploading,
  onDeleteFile,
  onDeleteAllFiles,
  onResumeUpload,
  onCancelUpload,
  isReceiver = false,
  currentMember,
  totalStorageUsed,
  maxStorageLimit = 5 * 1024 * 1024 * 1024,
  hostedRoomsCount = 1,
  onShowToast,
  onToggleMemberUpload,
  onDeleteMemberFolder,
  onOpenFolderSetup,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all'); // 'all' or memberId
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [managingMember, setManagingMember] = useState<{
    id: string;
    name: string;
    color: string;
    count: number;
    size: number;
    canUpload?: boolean;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return (localStorage.getItem('airshare_view_mode') as 'grid' | 'list') || 'grid';
    } catch {
      return 'grid';
    }
  });
  const [activeSubFolder, setActiveSubFolder] = useState<string | null>(null);
  const [viewAllFilesFlat, setViewAllFilesFlat] = useState(false);

  // Filter actively uploading files
  const uploadingFiles = useMemo(() => {
    return room.files.filter(
      (f) => Boolean(f.isUploading && !f.error)
    );
  }, [room.files]);

  // Compute aggregate real-time transfer stats across all active uploads
  const overallStats = useMemo(() => {
    if (uploadingFiles.length === 0) return null;

    let totalSize = 0;
    let totalUploaded = 0;
    let totalBytesPerSec = 0;

    let hasFinalizing = false;

    uploadingFiles.forEach((f) => {
      const size = f.size || 0;
      const uploaded = f.uploadedBytes !== undefined && f.uploadedBytes > 0
        ? f.uploadedBytes
        : Math.round((size * (f.uploadProgress ?? 0)) / 100);

      totalSize += size;
      totalUploaded += uploaded;

      const stats = getTransferStats(f);
      if (stats.isFinalizing) {
        hasFinalizing = true;
      }
      if (stats.speedStr) {
        const match = stats.speedStr.match(/^([\d.]+)\s*(MB\/s|KB\/s|GB\/s|B\/s)/i);
        if (match) {
          const val = parseFloat(match[1]);
          const unit = match[2].toUpperCase();
          if (unit === 'GB/S') totalBytesPerSec += val * 1024 * 1024 * 1024;
          else if (unit === 'MB/S') totalBytesPerSec += val * 1024 * 1024;
          else if (unit === 'KB/S') totalBytesPerSec += val * 1024;
          else if (unit === 'B/S') totalBytesPerSec += val;
        }
      }
    });

    const calculatedProgress = totalSize > 0 ? Math.round((totalUploaded / totalSize) * 100) : 0;
    const overallProgress = hasFinalizing ? Math.min(99, calculatedProgress) : Math.min(100, calculatedProgress);
    const remainingBytes = Math.max(0, totalSize - totalUploaded);

    let speedFormatted = '';
    if (totalBytesPerSec >= 1024 * 1024) {
      speedFormatted = `${(totalBytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
    } else if (totalBytesPerSec > 0) {
      speedFormatted = `${Math.round(totalBytesPerSec / 1024)} KB/s`;
    }

    let etaFormatted = '';
    if (totalBytesPerSec > 512 && remainingBytes > 0) {
      const secLeft = Math.ceil(remainingBytes / totalBytesPerSec);
      if (secLeft > 3600) {
        etaFormatted = `${Math.floor(secLeft / 3600)}h ${Math.floor((secLeft % 3600) / 60)}m left`;
      } else if (secLeft > 60) {
        etaFormatted = `${Math.floor(secLeft / 60)}m ${secLeft % 60}s left`;
      } else {
        etaFormatted = `${secLeft}s left`;
      }
    }

    return {
      count: uploadingFiles.length,
      totalSize,
      totalUploaded,
      overallProgress,
      hasFinalizing,
      speedFormatted,
      etaFormatted,
    };
  }, [uploadingFiles]);

  // Auto switch to flat view or user's folder view when uploading starts or files are added so user immediately sees their files
  useEffect(() => {
    if (isUploading) {
      if (isReceiver && currentMember?.id) {
        setSelectedMemberFilter(currentMember.id);
      } else {
        setViewAllFilesFlat(true);
      }
    }
  }, [isUploading, isReceiver, currentMember?.id]);

  const prevFilesCountRef = useRef(room.files.length);
  useEffect(() => {
    if (room.files.length > prevFilesCountRef.current) {
      if (room.allowMemberUploads) {
        if (isReceiver && currentMember?.id) {
          setSelectedMemberFilter(currentMember.id);
        } else {
          setViewAllFilesFlat(true);
        }
      }
    }
    prevFilesCountRef.current = room.files.length;
  }, [room.files.length, room.allowMemberUploads, isReceiver, currentMember?.id]);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'file' | 'subfolder' | 'allFiles';
    id: string;
    name: string;
    count?: number;
    fileIds?: string[];
  } | null>(null);

  const [cancelUploadTarget, setCancelUploadTarget] = useState<{ id: string; name: string } | null>(null);

  const isFileOwnedByHost = (file: FileItem) => {
    if (file.uploaderId && file.uploaderId !== 'host' && file.uploaderId !== 'host_default' && (!room.hostId || file.uploaderId !== room.hostId)) {
      return false;
    }
    if (file.uploaderName && file.uploaderName !== 'Host' && file.uploaderName !== 'Admin' && (!room.hostName || file.uploaderName !== room.hostName)) {
      return false;
    }
    return (
      !file.uploaderId ||
      file.uploaderId === 'host' ||
      file.uploaderId === 'host_default' ||
      file.uploaderName === 'Host' ||
      file.uploaderName === 'Admin' ||
      (room.hostId && file.uploaderId === room.hostId) ||
      (room.hostName && file.uploaderName === room.hostName)
    );
  };

  // Ownership check:
  // "jiske bhi folder me hai files sirf wahi apne folder se delete kr sakta hai koi or kisi ke folder se kush nai delete kr sakta host bhi nai"
  const canDeleteThisFile = (file: FileItem) => {
    if (isReceiver) {
      // Member can ONLY delete their own files in their own folder
      if (!currentMember?.id) return false;
      return (
        file.uploaderId === currentMember.id ||
        Boolean(currentMember.name && file.uploaderName && file.uploaderName.toLowerCase() === currentMember.name.toLowerCase())
      );
    } else {
      // Host can ONLY delete Host's own files in Host's folder. Host CANNOT delete member files!
      return isFileOwnedByHost(file);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'file') {
      onDeleteFile(deleteTarget.id);
    } else if (deleteTarget.type === 'subfolder') {
      const subFiles = room.files.filter((f) => f.folderName === deleteTarget.name && canDeleteThisFile(f));
      if (onDeleteAllFiles) {
        onDeleteAllFiles(subFiles.map((f) => f.id));
      } else {
        subFiles.forEach((f) => onDeleteFile(f.id));
      }
    } else if (deleteTarget.type === 'allFiles') {
      const targetIds = deleteTarget.fileIds || userDeletableFiles.map((f) => f.id);
      if (onDeleteAllFiles) {
        onDeleteAllFiles(targetIds);
      } else {
        targetIds.forEach((id) => onDeleteFile(id));
      }
    }
    setDeleteTarget(null);
  };

  useEffect(() => {
    setActiveSubFolder(null);
  }, [selectedMemberFilter]);

  const isCurrentMemberUploadAllowed = () => {
    if (!isReceiver) return true; // host can always upload
    if (room.allowMemberUploads === false) return false;
    if (currentMember?.id && room.members) {
      const mem = room.members.find((m) => m.id === currentMember.id);
      if (mem && mem.canUpload === false) return false;
    }
    return true;
  };

  const canUpload = isCurrentMemberUploadAllowed();

  const handleToggleViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('airshare_view_mode', mode);
    } catch {}
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!canUpload) {
      onShowToast?.('Uploads Restricted', 'The room host has set uploads to Host-Only.', 'warning');
      return;
    }
    const files = await getAllFileEntries(e.dataTransfer.items);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      e.target.value = '';
    }
  };

  const handleDownload = async (file: FileItem) => {
    if (room.isPaused) {
      onShowToast?.(
        'Session Paused',
        'Session is paused by the sender. File downloads are currently disabled.',
        'warning'
      );
      return;
    }
    try {
      setDownloadingFileId(file.id);
      await downloadFile(file, room.code);
      onShowToast?.('Download Complete', `Saved ${file.name}`, 'success');
    } catch (err: any) {
      console.error('Download error:', err);
      onShowToast?.('Download Failed', err.message || 'Could not download file', 'error');
    } finally {
      setDownloadingFileId(null);
    }
  };

  // Bulk download all files in the room or in the current member folder
  const handleDownloadAll = async (filesToDownload = room.files) => {
    if (room.isPaused) {
      onShowToast?.(
        'Session Paused',
        'Session is paused by the sender. File downloads are currently disabled.',
        'warning'
      );
      return;
    }
    if (filesToDownload.length === 0) return;
    onShowToast?.('Downloading Files', `Starting download of ${filesToDownload.length} files...`, 'info');
    for (const file of filesToDownload) {
      try {
        await downloadFile(file, room.code);
        await new Promise((r) => setTimeout(r, 350));
      } catch (err) {
        console.warn('Batch download skip on file:', file.name, err);
      }
    }
  };

  // Extract distinct folders from members and files (Including Host and all Members)
  const membersSignature = (room.members || []).map(m => `${m.id}:${m.name || ''}:${m.color || ''}`).sort().join('|');
  const filesSignature = (room.files || []).map(f => `${f.id}:${f.size}:${f.uploaderId || ''}`).join(',');

  const allFolders = useMemo(() => {
    // When member uploads is OFF: No folders should show for anyone
    if (!room.allowMemberUploads) {
      return [];
    }

    if (typeof window !== 'undefined' && room.code) {
      try {
        localStorage.removeItem('airshare_explicit_disabled_' + room.code);
      } catch {}
    }

    const foldersMap = new Map<
      string,
      { id: string; name: string; color: string; count: number; size: number; isHost?: boolean; canUpload?: boolean; isLocked?: boolean }
    >();

    const hostMember = (room.members || []).find((m) => m.isHost || m.id === 'host' || (room.hostId && m.id === room.hostId));

    // 1. Host's Folder (Always named 'Host' with signature creamy warm white 'cream' color)
    foldersMap.set('host', {
      id: 'host',
      name: 'Host',
      color: 'cream',
      count: 0,
      size: 0,
      isHost: true,
      canUpload: true,
    });

    // 2. Add all registered room members uniquely
    const memberMap = new Map<string, any>();
    (room.members || []).forEach((m) => {
      const isHostMember = Boolean(m.isHost) || m.id === 'host' || (room.hostId && m.id === room.hostId);
      if (isHostMember) return;
      memberMap.set(m.id, m);
    });

    // Ensure currentMember is also present in memberMap (only for receivers)
    if (isReceiver && currentMember?.id && currentMember.id !== 'host') {
      if (!memberMap.has(currentMember.id)) {
        memberMap.set(currentMember.id, {
          id: currentMember.id,
          name: currentMember.name || 'My Folder',
          color: currentMember.color || 'purple',
          isHost: false,
          canUpload: true,
        });
      }
    }

    // Populate foldersMap from unique members
    memberMap.forEach((m, id) => {
      const isMe = currentMember && currentMember.id === id;
      const cleanMemberName = isMe && currentMember.name ? currentMember.name : (m.name && m.name !== 'Member' && m.name !== 'Guest' ? m.name : 'Member');
      foldersMap.set(id, {
        id,
        name: cleanMemberName,
        color: (isMe && currentMember.color ? currentMember.color : m.color) || 'purple',
        count: 0,
        size: 0,
        isHost: false,
        canUpload: m.canUpload !== false,
      });
    });

    // 3. Populate counts and sizes from files with robust uploader matching
    room.files.forEach((f) => {
      const isHostFile =
        (f.uploaderId && f.uploaderId !== 'host' && f.uploaderId !== 'host_default' && (!room.hostId || f.uploaderId !== room.hostId))
          ? false
          : (f.uploaderName && f.uploaderName !== 'Host' && f.uploaderName !== 'Admin' && (!room.hostName || f.uploaderName !== room.hostName))
          ? false
          : (
            !f.uploaderId ||
            f.uploaderId === 'host' ||
            f.uploaderId === 'host_default' ||
            f.uploaderName === 'Host' ||
            f.uploaderName === 'Admin' ||
            (room.hostId && f.uploaderId === room.hostId) ||
            (room.hostName && f.uploaderName === room.hostName)
          );

      if (isHostFile) {
        const h = foldersMap.get('host');
        if (h) {
          h.count += 1;
          h.size += f.size || 0;
        }
      } else {
        const uploaderId = f.uploaderId;
        let entry = uploaderId ? foldersMap.get(uploaderId) : undefined;
        
        // If not found by ID, try matching by uploader name
        if (!entry && f.uploaderName) {
          for (const [id, folder] of foldersMap.entries()) {
            if (folder.name.toLowerCase() === f.uploaderName.toLowerCase()) {
              entry = folder;
              break;
            }
          }
        }

        if (entry) {
          entry.count += 1;
          entry.size += f.size || 0;
        } else if (uploaderId) {
          foldersMap.set(uploaderId, {
            id: uploaderId,
            name: f.uploaderName || 'Member',
            color: f.uploaderColor || 'purple',
            count: 1,
            size: f.size || 0,
            isHost: false,
            canUpload: true,
          });
        }
      }
    });

    const rawFolders = Array.from(foldersMap.values());

    // Sort folders stably with secondary tie-breakers to prevent any flickering or jumping
    return rawFolders.sort((a, b) => {
      // 1. Host folder is strictly #1
      if (a.isHost) return -1;
      if (b.isHost) return 1;

      // 2. For receiver/members, their own folder comes right after Host (#2)
      if (currentMember?.id) {
        if (a.id === currentMember.id) return -1;
        if (b.id === currentMember.id) return 1;
      }

      // 3. Alphabetical for other folders with strict ID tie-breaker
      const nameCompare = a.name.localeCompare(b.name);
      if (nameCompare !== 0) return nameCompare;
      return a.id.localeCompare(b.id);
    });
  }, [room.allowMemberUploads, membersSignature, filesSignature, room.hostId, room.hostName, isReceiver, currentMember?.id, currentMember?.name, currentMember?.color]);

  // If viewing a member folder that was genuinely removed from the room, revert cleanly
  useEffect(() => {
    if (!room.allowMemberUploads) {
      if (selectedMemberFilter !== 'all') {
        setSelectedMemberFilter('all');
      }
      return;
    }
    // Never reset if viewing 'all', 'host', or the user's own folder
    if (selectedMemberFilter === 'all' || selectedMemberFilter === 'host') return;
    if (currentMember?.id && selectedMemberFilter === currentMember.id) return;

    // Only reset if allFolders has populated and the member is truly gone from both members and files
    if (allFolders.length > 0) {
      const existsInFolders = allFolders.some((f) => f.id === selectedMemberFilter);
      const existsInFiles = room.files.some((f) => f.uploaderId === selectedMemberFilter);
      const existsInMembers = (room.members || []).some((m) => m.id === selectedMemberFilter);
      if (!existsInFolders && !existsInFiles && !existsInMembers) {
        setSelectedMemberFilter('all');
      }
    }
  }, [allFolders, room.allowMemberUploads, selectedMemberFilter, currentMember?.id, room.files, room.members]);

  const currentFolder = useMemo(() => {
    if (selectedMemberFilter === 'all') return null;
    const found = allFolders.find((f) => f.id === selectedMemberFilter);
    if (found) return found;

    // Resilient fallback so folder view never flickers during state transitions
    if (selectedMemberFilter === 'host') {
      return {
        id: 'host',
        name: 'Host',
        color: 'cream',
        count: room.files.filter((f) => !f.uploaderId || f.uploaderId === 'host' || f.uploaderId === 'host_default' || f.uploaderName === 'Host' || f.uploaderName === 'Admin' || (room.hostId && f.uploaderId === room.hostId)).length,
        size: room.files.filter((f) => !f.uploaderId || f.uploaderId === 'host' || f.uploaderId === 'host_default' || f.uploaderName === 'Host' || f.uploaderName === 'Admin' || (room.hostId && f.uploaderId === room.hostId)).reduce((sum, f) => sum + (f.size || 0), 0),
        isHost: true,
        canUpload: true,
      };
    }
    if (currentMember?.id && selectedMemberFilter === currentMember.id) {
      return {
        id: currentMember.id,
        name: currentMember.name || 'My Folder',
        color: currentMember.color || 'purple',
        count: room.files.filter((f) => f.uploaderId === currentMember.id).length,
        size: room.files.filter((f) => f.uploaderId === currentMember.id).reduce((sum, f) => sum + (f.size || 0), 0),
        isHost: false,
        canUpload: true,
      };
    }
    return null;
  }, [allFolders, selectedMemberFilter, currentMember?.id, currentMember?.name, currentMember?.color, room.files, room.hostId]);

  // Filter and search files
  const filteredFiles = useMemo(() => {
    return room.files.filter((file) => {
      const matchesSearch = file.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = selectedCategory === 'all' || file.category === selectedCategory;
      const isHostFile =
        (file.uploaderId && file.uploaderId !== 'host' && file.uploaderId !== 'host_default' && (!room.hostId || file.uploaderId !== room.hostId))
          ? false
          : (file.uploaderName && file.uploaderName !== 'Host' && file.uploaderName !== 'Admin' && (!room.hostName || file.uploaderName !== room.hostName))
          ? false
          : (
            !file.uploaderId ||
            file.uploaderId === 'host' ||
            file.uploaderId === 'host_default' ||
            file.uploaderName === 'Host' ||
            file.uploaderName === 'Admin' ||
            (room.hostId && file.uploaderId === room.hostId) ||
            (room.hostName && file.uploaderName === room.hostName)
          );

      let matchesMember = true;
      if (selectedMemberFilter === 'all') {
        matchesMember = true;
      } else if (selectedMemberFilter === 'host') {
        matchesMember = isHostFile;
      } else {
        matchesMember =
          file.uploaderId === selectedMemberFilter ||
          Boolean(currentFolder && file.uploaderName && file.uploaderName.toLowerCase() === currentFolder.name.toLowerCase());
      }

      return matchesSearch && matchesCat && matchesMember;
    });
  }, [room.files, searchQuery, selectedCategory, selectedMemberFilter, room.hostId, room.hostName, currentFolder]);

  const totalSize = useMemo(() => {
    const filesToCount = !room.allowMemberUploads
      ? room.files.filter((f) => {
          if (f.uploaderId && f.uploaderId !== 'host' && f.uploaderId !== 'host_default' && (!room.hostId || f.uploaderId !== room.hostId)) return false;
          if (f.uploaderName && f.uploaderName !== 'Host' && f.uploaderName !== 'Admin' && (!room.hostName || f.uploaderName !== room.hostName)) return false;
          return true;
        })
      : room.files;
    return filesToCount.reduce((acc, f) => acc + (f.size || 0), 0);
  }, [room.files, room.allowMemberUploads, room.hostId, room.hostName]);

  const displayedFiles = useMemo(() => {
    return activeSubFolder
      ? filteredFiles.filter((f) => f.folderName === activeSubFolder)
      : filteredFiles;
  }, [filteredFiles, activeSubFolder]);

  // Files in the current view that the current user has permission to delete
  const userDeletableFiles = useMemo(() => {
    return displayedFiles.filter((f) => canDeleteThisFile(f));
  }, [displayedFiles, isReceiver, currentMember?.id, currentMember?.name, room.hostId]);

  const canDeleteAll = useMemo(() => {
    return userDeletableFiles.length > 0;
  }, [userDeletableFiles.length]);

  const uploadedSubFolders = useMemo(() => {
    if (!room.allowMemberUploads || activeSubFolder) return [];
    const map = new Map<string, { name: string; count: number; size: number; color: string }>();
    filteredFiles.forEach((f) => {
      // Ignore pseudo folder names like 'Host' or 'Member' if they were ever set previously
      if (f.folderName && f.folderName !== 'Host' && f.folderName !== 'Member') {
        const existing = map.get(f.folderName) || {
          name: f.folderName,
          count: 0,
          size: 0,
          color: f.uploaderColor || 'sky',
        };
        existing.count += 1;
        existing.size += f.size || 0;
        map.set(f.folderName, existing);
      }
    });
    return Array.from(map.values());
  }, [filteredFiles, activeSubFolder, room.allowMemberUploads, room.code]);

  const effectiveFilesCount = useMemo(() => {
    if (!room.allowMemberUploads) {
      return filteredFiles.length;
    }
    return room.files.length;
  }, [room.allowMemberUploads, filteredFiles.length, room.files.length]);

  const categories: { id: string; label: string; count: number }[] = useMemo(() => {
    const baseFiles =
      !room.allowMemberUploads || selectedMemberFilter !== 'all'
        ? filteredFiles
        : room.files;

    return [
      { id: 'all', label: 'All', count: baseFiles.length },
      { id: 'image', label: 'Images', count: baseFiles.filter((f) => f.category === 'image').length },
      { id: 'document', label: 'Docs', count: baseFiles.filter((f) => f.category === 'document').length },
      { id: 'video', label: 'Videos', count: baseFiles.filter((f) => f.category === 'video').length },
      { id: 'audio', label: 'Audio', count: baseFiles.filter((f) => f.category === 'audio').length },
      { id: 'code', label: 'Code', count: baseFiles.filter((f) => f.category === 'code').length },
      { id: 'archive', label: 'Archives', count: baseFiles.filter((f) => f.category === 'archive').length },
    ].filter((c) => c.id === 'all' || c.count > 0);
  }, [room.files, room.allowMemberUploads, selectedMemberFilter, filteredFiles]);

  const getCategoryMeta = (category: string) => {
    switch (category) {
      case 'document':
        return { icon: FileText, color: 'text-sky-400', bg: 'bg-sky-950/60 border-sky-500/30' };
      case 'video':
        return { icon: Film, color: 'text-rose-400', bg: 'bg-rose-950/60 border-rose-500/30' };
      case 'audio':
        return { icon: Music, color: 'text-purple-400', bg: 'bg-purple-950/60 border-purple-500/30' };
      case 'code':
        return { icon: Code2, color: 'text-emerald-400', bg: 'bg-emerald-950/60 border-emerald-500/30' };
      case 'archive':
        return { icon: Archive, color: 'text-amber-400', bg: 'bg-amber-950/60 border-amber-500/30' };
      default:
        return { icon: File, color: 'text-slate-300', bg: 'bg-slate-900/70 border-white/15' };
    }
  };

  const getFileVisual = (file: FileItem) => {
    const url = file.blobUrl || file.thumbnailUrl || file.dataUrl;
    if (file.category === 'image' && url) {
      return (
        <div className="w-full h-16 sm:h-20 bg-slate-900/80 rounded-lg overflow-hidden relative group-hover:brightness-105 transition-all border border-white/10">
          <img
            src={url}
            alt={file.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            loading="lazy"
          />
        </div>
      );
    }

    const config = getCategoryMeta(file.category);
    const IconComponent = config.icon;
    const fileExt = file.name.split('.').pop()?.toUpperCase() || file.category;

    return (
      <div
        className={`w-full h-16 sm:h-20 rounded-lg border ${config.bg} flex flex-col items-center justify-center gap-1 transition-colors relative`}
      >
        <IconComponent className={`w-6 h-6 ${config.color}`} />
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-300 px-1.5 py-0.5 rounded bg-black/40 border border-white/10">
          .{fileExt.slice(0, 5)}
        </span>
      </div>
    );
  };

  return (
    <div
      id="upload-room-step-container"
      data-google-anno-skip="true"
      className="google-anno-skip w-full max-w-7xl mx-auto px-3 sm:px-6 pt-0 pb-1 h-full flex-1 min-h-0 flex flex-col overflow-hidden gap-2 bg-transparent"
      onDragOver={(e) => {
        e.preventDefault();
        if (canUpload) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden File & Folder Inputs */}
      <input
        ref={fileInputRef}
        id="room-file-input"
        type="file"
        multiple
        accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={folderInputRef}
        id="room-folder-input"
        type="file"
        multiple
        accept="image/*,video/*,audio/*,application/pdf,application/zip,application/x-zip-compressed,text/*,.zip,.rar,.7z,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mov,.avi,.mkv,.webm,.mp3,.wav,.jpg,.jpeg,.png,.gif,.webp,.heic,*/*"
        {...({ webkitdirectory: '', directory: '' } as any)}
        className="hidden"
        onChange={handleFileChange}
      />

      {/* TOP SECTION: File stats, bulk download and view mode toggles when files exist */}
      {effectiveFilesCount > 0 && (
        <div
          id="upload-top-action-bar"
          className="shrink-0 flex items-center justify-between sm:justify-end gap-2 flex-wrap w-full sm:w-auto sm:ml-auto"
        >
          <div className="flex items-center gap-2 text-xs text-slate-300 flex-wrap">
            {room.isPaused && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-950/60 border border-amber-500/30 text-amber-300 font-semibold text-[11px]">
                Paused
              </span>
            )}

            <span className="text-[11px] sm:text-xs text-slate-300 font-medium px-2 py-1 rounded-lg bg-slate-900/40 border border-white/15 flex items-center gap-1.5 flex-wrap backdrop-blur-md">
              <span>
                {effectiveFilesCount} file{effectiveFilesCount !== 1 ? 's' : ''} &bull;{' '}
                <span className="font-mono font-bold text-sky-300">{formatFileSize(totalSize)}</span>
              </span>
              {!isReceiver && totalStorageUsed !== undefined && (
                <span className="text-[10px] text-slate-400 font-mono border-l border-white/15 pl-1.5">
                  Total: {formatFileSize(totalStorageUsed)} / 5 GB
                </span>
              )}
            </span>

            {/* Bulk Download All Button (if more than 1 file and inside a specific folder or subfolder) */}
            {room.files.length > 1 && (selectedMemberFilter !== 'all' || Boolean(activeSubFolder)) && (
              <button
                id="btn-download-all-files"
                type="button"
                onClick={() => handleDownloadAll(filteredFiles)}
                disabled={room.isPaused}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed backdrop-blur-md"
                title="Download files"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download</span>
                <span>({filteredFiles.length})</span>
              </button>
            )}

            {/* View Mode Toggle: Grid vs List */}
            <div className="flex items-center p-0.5 rounded-lg bg-black/30 border border-white/15 backdrop-blur-md">
              <button
                id="btn-view-grid"
                type="button"
                onClick={() => handleToggleViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'grid' ? 'bg-sky-500 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                id="btn-view-list"
                type="button"
                onClick={() => handleToggleViewMode('list')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'list' ? 'bg-sky-500 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
                title="List View"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Delete All Files Button Icon (Strictly deletes only your own files) */}
            {canDeleteAll && (
              <button
                id="btn-delete-all-files"
                type="button"
                onClick={() => {
                  if (userDeletableFiles.length === 0) return;
                  setDeleteTarget({
                    type: 'allFiles',
                    id: 'all',
                    name: isReceiver ? 'all your uploaded files' : 'your files in Host folder',
                    count: userDeletableFiles.length,
                    fileIds: userDeletableFiles.map((f) => f.id),
                  });
                }}
                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 hover:border-rose-400/60 text-rose-300 hover:text-rose-100 text-xs font-semibold transition-all cursor-pointer shadow-xs backdrop-blur-md flex items-center gap-1.5"
                title={`Delete your files (${userDeletableFiles.length})`}
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="hidden sm:inline">Delete All</span>
                <span>({userDeletableFiles.length})</span>
              </button>
            )}

            {/* Search input when files exist */}
            {room.files.length > 3 && (
              <div className="relative hidden lg:block w-36">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="input-search-folder"
                  type="text"
                  placeholder="Filter..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-6 py-1 text-[11px] bg-black/30 border border-white/15 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-sky-400 backdrop-blur-md"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Global drag over notification overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-40 bg-sky-950/70 backdrop-blur-sm border-4 border-dashed border-sky-400 flex flex-col items-center justify-center text-white pointer-events-none">
          <UploadCloud className="w-14 h-14 text-sky-300 animate-bounce mb-2" />
          <p className="text-lg font-extrabold text-white">Drop files to upload in bulk</p>
          <p className="text-xs text-sky-200 mt-0.5">
            Files will be tagged under your name ({currentMember?.name || 'You'}) in this room
          </p>
        </div>
      )}

      {/* 
        MAIN CONTENT CANVAS:
        - When member uploads is ON and viewing 'all' (no search): Show ONLY the Member Folders in a responsive grid. Files are NEVER shown loose outside!
        - When a folder is clicked (or member uploads is OFF, or search is active): Show Folder Detail view with its files.
      */}
      <div id="room-main-canvas" className="w-full flex-1 min-h-0 flex flex-col overflow-hidden pt-0.5">

        {/* If Member uploads is ON and "All Folders" is selected without search and NOT in flat all-files mode, show Member Folders Grid */}
        {Boolean(room.allowMemberUploads) && allFolders.length > 0 && selectedMemberFilter === 'all' && !searchQuery.trim() && !viewAllFilesFlat ? (
          <div className="w-full flex-1 min-h-0 flex flex-col overflow-hidden pt-1 px-1">
            <div className="flex items-center justify-between gap-2 mb-3 shrink-0 flex-wrap">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-extrabold text-white">Member Folders ({allFolders.length})</span>
                <span className="hidden sm:inline text-[11px] text-slate-400 font-medium">Click a folder to open and view its files</span>
              </div>
              <div className="flex items-center gap-2">
                {room.files.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewAllFilesFlat(true)}
                    className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer border border-white/10 shadow-xs"
                    title="View all files across all folders in a list"
                  >
                    <Files className="w-3.5 h-3.5 text-sky-400" />
                    <span>View All Files ({room.files.length})</span>
                  </button>
                )}
                {isReceiver && onOpenFolderSetup && (
                  <button
                    id="btn-create-member-folder-strip"
                    type="button"
                    onClick={onOpenFolderSetup}
                    className="px-2.5 py-1 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold border border-sky-400/30 inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    title="Assign or change your folder name and color"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{allFolders.some((f) => f.id === currentMember?.id && f.name && f.name !== 'Member' && f.name !== 'Guest') ? 'Customize My Folder' : 'Set Up Name & Color'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Responsive Grid of Member Folders */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-28 sm:pb-32 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 content-start auto-rows-max scrollbar-thin">
              {allFolders.map((f) => {
                const isCurrentMe = !f.isHost && currentMember?.id === f.id;

                const handleFolderOpen = () => {
                  setSelectedMemberFilter(f.id);
                  setViewAllFilesFlat(false);
                };

                return (
                  <div key={f.id} className="w-full">
                    <MacFolderWidget
                      id={f.id}
                      name={f.name}
                      count={f.count}
                      size={f.size}
                      color={f.color}
                      isHost={f.isHost}
                      isCurrentMe={isCurrentMe}
                      canUpload={f.canUpload !== false}
                      onClick={handleFolderOpen}
                      onDoubleClick={() => {
                        if (!f.isHost) {
                          if (!isReceiver) {
                            setManagingMember(f);
                          } else if (isCurrentMe) {
                            onOpenFolderSetup?.();
                          }
                        } else {
                          setSelectedMemberFilter('host');
                        }
                      }}
                      onManageClick={() => {
                        if (!f.isHost) {
                          if (!isReceiver) {
                            setManagingMember(f);
                          } else if (isCurrentMe) {
                            onOpenFolderSetup?.();
                          }
                        }
                      }}
                      onDownloadFolder={() => {
                        const folderFiles = room.files.filter((file) => {
                          if (f.isHost) {
                            return (
                              !file.uploaderId ||
                              file.uploaderId === 'host' ||
                              file.uploaderId === 'host_default' ||
                              file.uploaderName === 'Host' ||
                              file.uploaderName === 'Admin' ||
                              (room.hostId && file.uploaderId === room.hostId)
                            );
                          } else {
                            return (
                              file.uploaderId === f.id ||
                              (file.uploaderName && file.uploaderName.toLowerCase() === f.name.toLowerCase())
                            );
                          }
                        });
                        if (folderFiles.length === 0) {
                          onShowToast?.('Folder Empty', `No files found in ${f.name}'s folder to download.`, 'warning');
                          return;
                        }
                        handleDownloadAll(folderFiles);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* FILES SECTION (When inside a specific folder, in search mode, or flat mode when member uploads is OFF) */
          <div id="folder-files-section" className="w-full flex-1 min-h-0 flex flex-col overflow-hidden pt-0.5">
          {/* Member Folders Filter Strip when viewing All files in a Group Room */}
          {Boolean(room.allowMemberUploads) && allFolders.length > 0 && selectedMemberFilter === 'all' && (
            <div className="shrink-0 flex items-center justify-between gap-2 pb-2 px-1 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {viewAllFilesFlat && (
                  <button
                    type="button"
                    onClick={() => setViewAllFilesFlat(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-xl bg-sky-500 hover:bg-sky-400 text-white shadow-xs shrink-0 cursor-pointer mr-1"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    <span>Back to Folders View</span>
                  </button>
                )}
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-0.5">Folders:</span>
                <button
                  type="button"
                  onClick={() => {
                    setViewAllFilesFlat(false);
                    setSelectedMemberFilter('all');
                  }}
                  className={`px-2.5 py-1 text-xs font-bold rounded-xl shadow-xs shrink-0 cursor-pointer ${
                    !viewAllFilesFlat ? 'bg-sky-500 text-white' : 'bg-black/40 hover:bg-black/60 text-slate-200 border border-white/15'
                  }`}
                >
                  All Folders
                </button>
                {allFolders.map((f) => {
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setViewAllFilesFlat(false);
                        setSelectedMemberFilter(f.id);
                      }}
                      className="px-2.5 py-1 text-xs font-bold rounded-xl bg-black/40 hover:bg-black/60 text-slate-200 border border-white/15 hover:border-white/30 backdrop-blur-sm shadow-xs shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-all"
                    >
                      <span className={`w-2 h-2 rounded-full ${getColorById(f.color).dot}`} />
                      {f.isHost && <Crown className="w-3 h-3 text-amber-400" />}
                      <span>{f.name}</span>
                      <span className="text-[10px] text-slate-400">({f.count})</span>
                    </button>
                  );
                })}
              </div>
              {isReceiver && onOpenFolderSetup && (
                <button
                  type="button"
                  onClick={onOpenFolderSetup}
                  className="px-2 py-1 text-[11px] font-bold rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/30 shrink-0 cursor-pointer inline-flex items-center gap-1 transition-all"
                  title="Customize your folder"
                >
                  <FolderPlus className="w-3 h-3" />
                  <span>My Folder</span>
                </button>
              )}
            </div>
          )}

          {/* Breadcrumb Header when inside a specific folder */}
          {Boolean(room.allowMemberUploads) && currentFolder && (
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-1 py-1 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  id="btn-back-to-all-folders"
                  onClick={() => {
                    setViewAllFilesFlat(false);
                    setSelectedMemberFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/40 hover:bg-black/60 text-white text-xs font-bold transition-all cursor-pointer border border-white/20 backdrop-blur-sm shadow-md"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
                  <span>Back to All Folders</span>
                </button>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 text-white text-xs font-bold border border-white/20 backdrop-blur-sm shadow-md">
                  <span className={`w-2.5 h-2.5 rounded-full ${getColorById(currentFolder.color).dot}`} />
                  {currentFolder.isHost && (
                    <Crown className="w-3.5 h-3.5 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                  )}
                  <span>
                    {currentFolder.name}'s Folder
                  </span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    ({filteredFiles.length} {filteredFiles.length === 1 ? 'file' : 'files'})
                  </span>
                  {isReceiver && currentFolder.id === currentMember?.id && onOpenFolderSetup && (
                    <button
                      type="button"
                      onClick={onOpenFolderSetup}
                      className="ml-1 px-1.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
                      title="Change folder name & color"
                    >
                      Customize
                    </button>
                  )}

                </div>
              </div>

              {filteredFiles.length > 1 && (selectedMemberFilter !== 'all' || Boolean(activeSubFolder)) && (
                <button
                  type="button"
                  onClick={() => handleDownloadAll(filteredFiles)}
                  disabled={room.isPaused}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 border border-emerald-400/40 text-white text-xs font-bold transition-all cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download All ({filteredFiles.length})</span>
                </button>
              )}
            </div>
          )}

          {/* Header when searching */}
          {searchQuery.trim() && (
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-1 py-1 flex-wrap">
              <span className="text-xs font-bold text-slate-300">
                Search Results for "{searchQuery}" ({filteredFiles.length})
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-sky-400 hover:text-sky-300 underline font-medium cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          )}

          {/* Header when in flat room view (member uploads OFF) with multiple files */}
          {!room.allowMemberUploads && !searchQuery.trim() && filteredFiles.length > 1 && Boolean(activeSubFolder) && (
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-1 py-1 flex-wrap">
              <span className="text-xs font-bold text-slate-300">
                All Files ({filteredFiles.length})
              </span>
              <button
                type="button"
                onClick={() => handleDownloadAll(filteredFiles)}
                disabled={room.isPaused}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 border border-emerald-400/40 text-white text-xs font-bold transition-all cursor-pointer shadow-md disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download All ({filteredFiles.length})</span>
              </button>
            </div>
          )}

          {/* Subfolder Breadcrumb Header if inside an uploaded subfolder */}
          {activeSubFolder && (
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-1 py-1 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  id="btn-back-to-subfolders"
                  onClick={() => setActiveSubFolder(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/40 hover:bg-black/60 text-white text-xs font-bold transition-all cursor-pointer border border-white/20 backdrop-blur-sm shadow-md"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
                  <span>Back to Folders</span>
                </button>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 text-white text-xs font-bold border border-white/20 backdrop-blur-sm shadow-md">
                  <Folder className="w-4 h-4 text-amber-400 fill-amber-400/30" />
                  <span>{activeSubFolder}</span>
                </div>
              </div>
            </div>
          )}

          {filteredFiles.length === 0 ? null : (
            <>
              {/* Category Filter Pills (if multiple categories) */}
              {categories.length > 2 && (
                <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-2.5 py-0.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer shrink-0 ${
                        selectedCategory === cat.id
                          ? 'bg-sky-500 text-white shadow-xs'
                          : 'bg-slate-900/60 hover:bg-slate-900/80 text-slate-300 border border-white/10'
                      }`}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  ))}
                </div>
              )}

              {/* VIEW MODE 1: COMPACT GRID */}
              {viewMode === 'grid' && (
                <div
                  id="files-grid-container"
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 min-h-0 overflow-y-auto pr-1 pb-28 sm:pb-32 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 sm:gap-2.5 content-start auto-rows-max scrollbar-thin"
                  style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
                >
                  <AnimatePresence>
                    {/* Render Uploaded Folders First */}
                    {!activeSubFolder && uploadedSubFolders.map((subFolder) => (
                      <motion.div
                        key={`subfolder-${subFolder.name}`}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="relative group"
                      >
                        <MacFolderWidget
                          id={subFolder.name}
                          name={subFolder.name}
                          count={subFolder.count}
                          size={subFolder.size}
                          color={subFolder.color || 'sky'}
                          isHost={false}
                          onClick={() => setActiveSubFolder(subFolder.name)}
                          onDoubleClick={() => setActiveSubFolder(subFolder.name)}
                        />
                        {displayedFiles.some((f) => f.folderName === subFolder.name && canDeleteThisFile(f)) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget({ type: 'subfolder', id: subFolder.name, name: subFolder.name });
                            }}
                            className="absolute top-1.5 right-1.5 p-1 rounded-md bg-slate-900/80 hover:bg-rose-950/90 text-slate-300 hover:text-rose-300 border border-white/20 transition-all opacity-0 group-hover:opacity-100 shadow-md cursor-pointer"
                            title="Delete Folder"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </motion.div>
                    ))}

                    {displayedFiles.map((file) => {
                      const uploaderColorMeta = getColorById(file.uploaderColor);
                      const isMyFile = currentMember && file.uploaderId === currentMember.id;
                      const stats = getTransferStats(file);

                      // EXACT Neon Upload Progress Card Design when file is uploading
                      if (file.isUploading && !file.error) {
                        const percentNumber = Math.min(100, Math.max(0, Math.round(file.uploadProgress ?? 0)));
                        const displayPercent = stats.isFinalizing ? 99 : percentNumber;
                        const uploadedBytesCount = file.uploadedBytes !== undefined && file.uploadedBytes > 0
                          ? file.uploadedBytes
                          : Math.round((file.size * displayPercent) / 100);

                        const radius = 28;
                        const circumference = 2 * Math.PI * radius;
                        const strokeDashoffset = circumference * (1 - (stats.isQueued ? 0 : Math.max(2, displayPercent) / 100));

                        return (
                          <div
                            key={file.id || `${file.name}_${file.size}`}
                            id={`file-card-uploading-${file.id}`}
                            className="relative flex flex-col justify-between bg-[#0d1826] border border-[#1d3148] rounded-[24px] p-3.5 text-white shadow-[0_12px_32px_rgba(0,160,255,0.2)] transition-all overflow-hidden"
                          >
                            {/* Top Dark Preview Box */}
                            <div className="relative w-full bg-[#070d16] rounded-[18px] border border-[#152335] p-4 flex flex-col items-center justify-center min-h-[150px] shadow-inner">
                              {/* Red Circular Cancel Button Top-Right */}
                              {onCancelUpload && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCancelUploadTarget({ id: file.id, name: file.name });
                                  }}
                                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-[#ff2d55] hover:bg-rose-600 text-white flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer z-10"
                                  title="Cancel Upload"
                                >
                                  <X className="w-4 h-4 stroke-[3]" />
                                </button>
                              )}

                              {/* Circular Progress Ring in Center */}
                              <div className="relative flex items-center justify-center my-1">
                                <svg className="w-[72px] h-[72px] transform -rotate-90">
                                  <circle
                                    cx="36"
                                    cy="36"
                                    r={radius}
                                    className="stroke-[#182638]"
                                    strokeWidth="5.5"
                                    fill="transparent"
                                  />
                                  <circle
                                    cx="36"
                                    cy="36"
                                    r={radius}
                                    className="stroke-[#00a6ff] transition-all duration-300 ease-out drop-shadow-[0_0_10px_#00a6ff]"
                                    strokeWidth="5.5"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeDashoffset}
                                    strokeLinecap="round"
                                    fill="transparent"
                                  />
                                </svg>
                                <span className="absolute text-lg font-black text-white font-mono tracking-tight drop-shadow-md">
                                  {stats.isQueued ? '0%' : `${displayPercent}%`}
                                </span>
                              </div>
                            </div>

                            {/* File Title */}
                            <h4
                              className="text-base font-extrabold text-white truncate px-1 my-2.5 tracking-tight drop-shadow-xs"
                              title={file.name}
                            >
                              {file.name}
                            </h4>

                            {/* Bottom Control Box */}
                            <div className="p-3 rounded-[18px] bg-[#070d16] border border-[#152335] flex flex-col gap-2.5 w-full box-border overflow-hidden">
                              {/* Row 1: Size & Percent */}
                              <div className="flex items-center justify-between text-xs sm:text-sm font-mono leading-tight gap-1 w-full min-w-0">
                                <span className="font-extrabold text-slate-100 truncate min-w-0">
                                  {stats.isQueued
                                    ? 'Waiting...'
                                    : stats.isFinalizing
                                    ? 'Finalizing...'
                                    : `${formatFileSize(uploadedBytesCount)} / ${formatFileSize(file.size)}`}
                                </span>
                                <span className="font-black text-[#00a6ff] shrink-0">
                                  {stats.isQueued ? '0%' : `${displayPercent}%`}
                                </span>
                              </div>

                              {/* Row 2: Progress Bar */}
                              <div className="w-full bg-[#132032] rounded-full h-2.5 overflow-hidden p-[1px] border border-[#1e3046]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ease-out ${
                                    stats.isQueued
                                      ? 'bg-amber-500/50 w-full animate-pulse'
                                      : stats.isFinalizing
                                      ? 'bg-gradient-to-r from-[#0062ff] via-[#00a6ff] to-[#00e5ff] w-full animate-pulse'
                                      : 'bg-gradient-to-r from-[#0062ff] via-[#00a6ff] to-[#00e5ff] shadow-[0_0_12px_#00a6ff]'
                                  }`}
                                  style={{ width: stats.isQueued ? '100%' : `${Math.max(2, Math.min(100, displayPercent))}%` }}
                                />
                              </div>

                              {/* Row 3: Time Remaining (without lightning icon or speed) */}
                              <div className="flex items-center justify-end text-xs font-mono text-slate-300 gap-1 w-full min-w-0 pt-0.5">
                                {!stats.isQueued && !stats.isFinalizing && stats.etaStr ? (
                                  <span className="text-[#ffcc00] font-black tracking-tight">
                                    ~{stats.etaStr}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-semibold">
                                    {stats.isQueued ? 'In Queue...' : stats.isFinalizing ? 'Finalizing...' : 'Uploading...'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={file.id || `${file.name}_${file.size}`}
                          id={`file-card-grid-${file.id}`}
                          className={`group relative flex flex-col justify-between bg-white/10 hover:bg-white/15 backdrop-blur-2xl border rounded-2xl p-2.5 text-white transition-all duration-150 shadow-lg ${
                            file.uploaderColor
                              ? `${uploaderColorMeta.border} hover:shadow-${uploaderColorMeta.id}-500/15`
                              : 'border-white/20 hover:border-white/40'
                          }`}
                        >
                          {/* Visual / Thumbnail */}
                          <div
                            onClick={() => setPreviewFile(file)}
                            className="cursor-pointer overflow-hidden rounded-lg relative"
                            title="Click to preview file"
                          >
                            {getFileVisual(file)}

                            {/* Percentage Overlay directly ON OVER the file preview/icon */}
                            {Boolean(file.isUploading && !file.error) && (() => {
                              const percentNumber = Math.min(100, Math.max(0, Math.round(file.uploadProgress ?? 0)));
                              const displayPercent = stats.isFinalizing ? 99 : percentNumber;
                              return (
                                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center z-10 transition-all p-1">
                                  {/* Prominent Circular Percentage Badge directly over file */}
                                  <div className="relative flex items-center justify-center">
                                    <svg className="w-11 h-11 transform -rotate-90">
                                      <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        className="stroke-white/20"
                                        strokeWidth="3.5"
                                        fill="transparent"
                                      />
                                      <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        className="stroke-sky-400 transition-all duration-300 ease-out"
                                        strokeWidth="3.5"
                                        strokeDasharray={2 * Math.PI * 18}
                                        strokeDashoffset={2 * Math.PI * 18 * (1 - (stats.isQueued ? 0 : Math.max(2, displayPercent) / 100))}
                                        strokeLinecap="round"
                                        fill="transparent"
                                      />
                                    </svg>
                                    <span className="absolute text-[11px] font-black text-white font-mono tracking-tight drop-shadow-md">
                                      {stats.isQueued ? '0%' : `${displayPercent}%`}
                                    </span>
                                  </div>

                                  {/* Cancel Upload button directly on Thumbnail top-right */}
                                  {onCancelUpload && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCancelUploadTarget({ id: file.id, name: file.name });
                                      }}
                                      className="absolute top-1 right-1 p-1 rounded-full bg-rose-500/80 hover:bg-rose-600 text-white transition-all cursor-pointer shadow-md"
                                      title="Cancel Upload"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Uploader Member Name Pill overlay on Thumbnail */}
                            {Boolean(room.allowMemberUploads) && file.uploaderName && !file.isUploading && (
                              <div
                                className={`absolute top-1 left-1 max-w-[90%] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md backdrop-blur-md text-[9px] font-bold border shadow-xs ${uploaderColorMeta.badgeBg} ${uploaderColorMeta.badgeText} ${uploaderColorMeta.border}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${uploaderColorMeta.dot} shrink-0 animate-pulse`}
                                />
                                <span className="truncate">{file.uploaderName}</span>
                              </div>
                            )}
                          </div>

                          {/* File Details */}
                          <div className="mt-1.5 min-w-0 flex-1">
                            <h4
                              onClick={() => setPreviewFile(file)}
                              className="text-xs font-bold text-white truncate cursor-pointer hover:text-sky-300 transition-colors drop-shadow-xs"
                              title={file.name}
                            >
                              {file.name}
                            </h4>

                            {!file.isUploading && (
                              <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-300 font-mono truncate">
                                <span>{formatFileSize(file.size)}</span>
                                <span>&bull;</span>
                                <span>{formatRelativeTime(file.uploadedAt)}</span>
                              </div>
                            )}

                            {/* Upload Loading Progress Details (Transferred KB/MB, Speed, Progress Bar) */}
                            {Boolean(file.isUploading && !file.error) && (() => {
                              const percentNumber = Math.min(100, Math.max(0, Math.round(file.uploadProgress ?? 0)));
                              const displayPercent = stats.isFinalizing ? 99 : percentNumber;
                              const uploadedBytesCount = file.uploadedBytes !== undefined && file.uploadedBytes > 0
                                ? file.uploadedBytes
                                : Math.round((file.size * displayPercent) / 100);
                              return (
                                <div className="mt-1.5 p-1.5 rounded-xl bg-slate-950/70 border border-sky-500/30 flex flex-col gap-1 w-full box-border overflow-hidden">
                                  {/* Line 1: Transferred Size & Percentage */}
                                  <div className="flex items-center justify-between text-[10px] font-mono leading-tight gap-1 w-full min-w-0">
                                    <span className="font-bold text-white/90 truncate min-w-0">
                                      {stats.isQueued
                                        ? 'Waiting...'
                                        : stats.isFinalizing
                                        ? 'Finalizing...'
                                        : `${formatFileSize(uploadedBytesCount)} / ${formatFileSize(file.size)}`}
                                    </span>
                                    <span className="text-[10px] font-black text-sky-400 shrink-0">
                                      {stats.isQueued ? '0%' : `${displayPercent}%`}
                                    </span>
                                  </div>

                                  {/* Progress Bar */}
                                  <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden p-0.5 border border-white/10 shadow-inner">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ease-out ${
                                        stats.isQueued
                                          ? 'bg-amber-500/50 w-full animate-pulse'
                                          : stats.isFinalizing
                                          ? 'bg-gradient-to-r from-sky-400 via-emerald-400 to-indigo-500 w-full animate-pulse'
                                          : 'bg-gradient-to-r from-sky-400 to-emerald-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]'
                                      }`}
                                      style={{ width: stats.isQueued ? '100%' : `${Math.max(2, Math.min(100, displayPercent))}%` }}
                                    />
                                  </div>

                                  {/* Line 2: Time Remaining */}
                                  {!stats.isQueued && !stats.isFinalizing && stats.etaStr && (
                                    <div className="flex items-center justify-end text-[9px] font-mono text-slate-300 gap-1 w-full min-w-0 pt-0.5">
                                      <span className="text-amber-300 font-extrabold shrink-0">
                                        ~{stats.etaStr}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Upload Error & Resume */}
                            {file.error && !file.isUploading && (
                              <div className="mt-2 pt-1.5 border-t border-rose-500/20 flex items-center justify-between">
                                <span className="text-[10px] text-rose-400 font-medium">{file.error}</span>
                                {onResumeUpload && (
                                  <button
                                    onClick={() => onResumeUpload(file.id)}
                                    className="px-2 py-1 text-[10px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 rounded transition-colors"
                                  >
                                    Resume
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Card Action Buttons (Only when file upload is complete) */}
                          {!file.isUploading && (
                            <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-between gap-1">
                              <button
                                id={`btn-preview-${file.id}`}
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                title="Preview File"
                              >
                                <Eye className="w-3.5 h-3.5 hover:text-sky-300" />
                              </button>

                              <div className="flex items-center gap-1">
                                {canDeleteThisFile(file) && (
                                  <button
                                    id={`btn-delete-${file.id}`}
                                    type="button"
                                    onClick={() => setDeleteTarget({ type: 'file', id: file.id, name: file.name })}
                                    className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-950/50 transition-colors cursor-pointer"
                                    title="Delete File"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}

                                  <button
                                    id={`btn-download-${file.id}`}
                                    type="button"
                                    disabled={downloadingFileId === file.id}
                                    onClick={() => handleDownload(file)}
                                    className={`p-1 rounded-md transition-colors cursor-pointer bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 shadow-xs ${
                                      downloadingFileId === file.id ? 'opacity-70 cursor-wait' : ''
                                    }`}
                                    title="Download File"
                                  >
                                    {downloadingFileId === file.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                    })}
                  </AnimatePresence>
                </div>
              )}

              {/* VIEW MODE 2: COMPACT LIST */}
              {viewMode === 'list' && (
                <div
                  id="files-list-container"
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 min-h-0 overflow-y-auto pr-1 pb-28 sm:pb-32 flex flex-col gap-1.5 scrollbar-thin"
                  style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
                >
                  <AnimatePresence>
                    {!activeSubFolder && uploadedSubFolders.map((subFolder) => (
                      <motion.div
                        key={`subfolder-list-${subFolder.name}`}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        onClick={() => setActiveSubFolder(subFolder.name)}
                        className="group flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-950/45 hover:bg-slate-900/65 backdrop-blur-2xl border border-white/15 hover:border-sky-400/60 text-white transition-all cursor-pointer shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                            <Folder className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30" />
                          </div>
                          <span className="text-xs font-bold text-white truncate">{subFolder.name}</span>
                          <span className="text-[10px] text-slate-400 font-mono">({subFolder.count} items, {formatFileSize(subFolder.size)})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isReceiver && room.allowMemberUploads && selectedMemberFilter === currentMember?.id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget({ type: 'subfolder', id: subFolder.name, name: subFolder.name });
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-950/50 transition-colors cursor-pointer"
                              title="Delete Folder"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                        </div>
                      </motion.div>
                    ))}

                    {displayedFiles.map((file) => {
                      const meta = getCategoryMeta(file.category);
                      const Icon = meta.icon;
                      const ext = file.name.split('.').pop()?.toUpperCase() || file.category;
                      const uploaderColorMeta = getColorById(file.uploaderColor);
                      const isMyFile = currentMember && file.uploaderId === currentMember.id;
                      const stats = getTransferStats(file);

                      return (
                        <div
                          key={file.id || `${file.name}_${file.size}`}
                          id={`file-row-${file.id}`}
                          className="group flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-white/10 hover:bg-white/15 backdrop-blur-2xl border border-white/20 hover:border-white/40 text-white transition-all shadow-md"
                        >
                          {/* Left: Mini icon + File name + Uploader tag */}
                          <div
                            onClick={() => setPreviewFile(file)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                            title="Click to preview"
                          >
                            <div
                              className={`w-7 h-7 rounded-lg border ${meta.bg} flex items-center justify-center shrink-0`}
                            >
                              <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
                            </div>

                            <span className="text-xs font-semibold text-white truncate max-w-xs sm:max-w-md md:max-w-lg lg:max-w-xl group-hover:text-sky-300 transition-colors">
                              {file.name}
                            </span>

                            <span className="text-[10px] font-mono font-bold uppercase text-slate-400 px-1 py-0.2 rounded bg-black/40 border border-white/5 shrink-0 hidden sm:inline">
                              .{ext.slice(0, 4)}
                            </span>

                            {/* Uploader Tag in List View */}
                            {Boolean(room.allowMemberUploads) && file.uploaderName && (
                              <span
                                className={`hidden md:inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-bold border ${uploaderColorMeta.badgeBg} ${uploaderColorMeta.badgeText} ${uploaderColorMeta.border} shrink-0`}
                              >
                                <span className={`w-1 h-1 rounded-full ${uploaderColorMeta.dot}`} />
                                <span>{file.uploaderName}</span>
                              </span>
                            )}

                            {/* Upload Loading Progress Animation in List Mode */}
                            {Boolean(file.isUploading && !file.error) && (() => {
                              const percentNumber = Math.min(100, Math.max(0, Math.round(file.uploadProgress ?? 0)));
                              const displayPercent = stats.isFinalizing ? 99 : percentNumber;
                              const uploadedBytesCount = file.uploadedBytes !== undefined && file.uploadedBytes > 0
                                ? file.uploadedBytes
                                : Math.round((file.size * displayPercent) / 100);
                              return (
                                <div className="flex items-center gap-2 ml-2 sm:ml-3">
                                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-sky-300 font-medium whitespace-nowrap">
                                    <span className="font-semibold text-white/90">
                                      {stats.isQueued
                                        ? 'In Queue'
                                        : stats.isFinalizing
                                        ? 'Finalizing upload...'
                                        : `${formatFileSize(uploadedBytesCount)} / ${formatFileSize(file.size)}`}
                                    </span>
                                    <span className="text-[10px] font-black text-sky-400 shrink-0 ml-0.5">
                                      {stats.isQueued ? 'Queued' : `${displayPercent}%`}
                                    </span>
                                    {!stats.isQueued && !stats.isFinalizing && stats.speedStr && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-bold">
                                        <Zap className="w-2.5 h-2.5 text-emerald-400" />
                                        <span>{stats.speedStr}</span>
                                      </span>
                                    )}
                                    {!stats.isQueued && !stats.isFinalizing && stats.etaStr && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/30 text-amber-200 font-bold">
                                        <Timer className="w-2.5 h-2.5 text-amber-300 animate-pulse" />
                                        <span>~{stats.etaStr}</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="w-20 sm:w-28 bg-slate-900/90 rounded-full h-2 overflow-hidden p-0.5 border border-white/15 shadow-inner block">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ease-out relative overflow-hidden ${
                                        stats.isQueued
                                          ? 'bg-amber-500/40 w-full animate-pulse'
                                          : stats.isFinalizing
                                          ? 'bg-gradient-to-r from-sky-400 via-emerald-400 to-indigo-500 w-full animate-pulse shadow-[0_0_8px_rgba(56,189,248,0.6)]'
                                          : 'bg-gradient-to-r from-sky-400 via-emerald-400 to-indigo-500 shadow-[0_0_8px_rgba(56,189,248,0.6)]'
                                      }`}
                                      style={{ width: stats.isQueued ? '100%' : `${Math.max(2, Math.min(100, displayPercent))}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Upload Error & Resume in List Mode */}
                            {file.error && !file.isUploading && (
                              <div className="flex items-center gap-2 ml-2 sm:ml-3">
                                <span className="text-[10px] text-rose-400 font-medium whitespace-nowrap">{file.error}</span>
                                {onResumeUpload && (
                                  <button
                                    onClick={() => onResumeUpload(file.id)}
                                    className="px-2 py-0.5 text-[10px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 rounded transition-colors"
                                  >
                                    Resume
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Right: File Size + Relative time + Actions */}
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="flex items-center gap-2 text-[10px] text-slate-300 font-mono">
                              <span>{formatFileSize(file.size)}</span>
                              <span className="hidden md:inline">&bull;</span>
                              <span className="hidden md:inline text-slate-400">
                                {formatRelativeTime(file.uploadedAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              {Boolean(file.isUploading && !file.error) ? (
                                <div className="flex items-center gap-2">
                                  {(() => {
                                    const percentNumber = Math.min(100, Math.max(0, Math.round(file.uploadProgress ?? 0)));
                                    const displayPercent = stats.isFinalizing ? 99 : percentNumber;
                                    return (
                                      <span className="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono text-xs font-extrabold shadow-xs">
                                        {stats.isQueued ? 'Queued' : `${displayPercent}%`}
                                      </span>
                                    );
                                  })()}
                                  {onCancelUpload && (
                                    <button
                                      type="button"
                                      onClick={() => setCancelUploadTarget({ id: file.id, name: file.name })}
                                      className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer"
                                      title="Cancel Upload"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <button
                                    id={`btn-preview-list-${file.id}`}
                                    type="button"
                                    onClick={() => setPreviewFile(file)}
                                    className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                    title="Preview File"
                                  >
                                    <Eye className="w-3.5 h-3.5 hover:text-sky-300" />
                                  </button>

                                  {canDeleteThisFile(file) && (
                                    <button
                                      id={`btn-delete-list-${file.id}`}
                                      type="button"
                                      onClick={() => setDeleteTarget({ type: 'file', id: file.id, name: file.name })}
                                      className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-950/50 transition-colors cursor-pointer"
                                      title="Delete File"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  <button
                                    id={`btn-download-list-${file.id}`}
                                    type="button"
                                    disabled={downloadingFileId === file.id}
                                    onClick={() => handleDownload(file)}
                                    className={`p-1 rounded-md transition-colors cursor-pointer bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 shadow-xs ${
                                      downloadingFileId === file.id ? 'opacity-70 cursor-wait' : ''
                                    }`}
                                    title="Download File"
                                  >
                                    {downloadingFileId === file.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                                    ) : (
                                      <Download className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </>
          )}
        </div>
        )}
      </div>

      {/* File Preview Modal */}
      <FilePreviewModal
        file={previewFile}
        isOpen={!!previewFile}
        onClose={() => setPreviewFile(null)}
        isPaused={room.isPaused}
        roomCode={room.code}
        allFiles={room.files}
        onSelectFile={(f) => setPreviewFile(f)}
        onShowToast={onShowToast}
      />

      {/* Member Folder Management Modal (Host only) */}
      <MemberManageModal
        isOpen={!!managingMember}
        member={managingMember}
        onClose={() => setManagingMember(null)}
        onToggleUpload={(memberId, currentCanUpload) => {
          onToggleMemberUpload?.(memberId, !currentCanUpload);
          if (managingMember && managingMember.id === memberId) {
            setManagingMember({
              ...managingMember,
              canUpload: !currentCanUpload,
            });
          }
        }}
        onDeleteMember={(memberId) => {
          onDeleteMemberFolder?.(memberId);
          setManagingMember(null);
        }}
      />

      {/* Delete Confirmation Warning Modal */}
      <ConfirmModal
        isOpen={deleteTarget !== null}
        title={
          deleteTarget?.type === 'allFiles'
            ? `Delete All Files (${deleteTarget.count ?? room.files.length})?`
            : deleteTarget?.type === 'subfolder'
            ? `Delete Folder "${deleteTarget.name}"?`
            : 'Delete File?'
        }
        description={
          deleteTarget?.type === 'allFiles'
            ? `Warning: Are you sure you want to permanently delete all ${deleteTarget.count ?? room.files.length} files? This action cannot be undone and the files will be removed for everyone in this room.`
            : deleteTarget?.type === 'subfolder'
            ? `Are you sure you want to delete this folder? Everything inside "${deleteTarget.name}" will be permanently deleted.`
            : `Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`
        }
        confirmText={deleteTarget?.type === 'allFiles' ? 'Yes, Delete All' : 'Delete'}
        cancelText="Cancel"
        variant="danger"
        icon="trash"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Cancel Upload Confirmation Warning Modal */}
      <ConfirmModal
        isOpen={cancelUploadTarget !== null}
        title="Cancel Upload?"
        description={`Are you sure you want to cancel uploading "${cancelUploadTarget?.name}"? The upload progress will be discarded.`}
        confirmText="Yes, Cancel Upload"
        cancelText="Continue Uploading"
        variant="danger"
        icon="warning"
        onConfirm={() => {
          if (cancelUploadTarget && onCancelUpload) {
            onCancelUpload(cancelUploadTarget.id);
          }
          setCancelUploadTarget(null);
        }}
        onCancel={() => setCancelUploadTarget(null)}
      />


    </div>
  );
};
