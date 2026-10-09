export type FileCategory = 'image' | 'video' | 'audio' | 'document' | 'code' | 'archive' | 'other';

export interface RoomMember {
  id: string;
  name: string;
  color: string;
  avatarIcon?: string;
  isHost?: boolean;
  joinedAt: number;
  canUpload?: boolean; // Per-member upload permission (true by default)
  isFolderLocked?: boolean;
  folderPassword?: string;
}

export interface FileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  category: FileCategory;
  uploadedAt: number;
  dataUrl?: string;     // Base64 payload or thumbnail for sync across devices
  thumbnailUrl?: string; // Quick preview thumbnail for images
  blobUrl?: string;     // Local object URL for zero-latency preview
  downloadUrl?: string; // Direct download URL
  storagePath?: string; // Cloud storage path
  isChunkedInFirestore?: boolean; // When binary data is chunked in Firestore
  chunkCount?: number;  // Number of Firestore chunks
  isUploading?: boolean;
  isProcessing?: boolean;
  uploadProgress?: number;
  uploadedBytes?: number;
  uploadSpeed?: string;
  isTransferring?: boolean;
  transferProgress?: number;
  error?: string;
  // Collaboration / Member ownership
  uploaderId?: string;
  uploaderName?: string;
  uploaderColor?: string;
  folderName?: string;
}

export interface CustomBranding {
  companyName?: string;
  logoUrl?: string;
  bannerText?: string;
  primaryColor?: string;
  watermarkText?: string;
  enableWhiteLabel?: boolean;
}

export interface Room {
  code: string;
  roomName?: string; // Optional user-defined name or auto-assigned fallback
  isPaused: boolean;
  isEnded: boolean;
  createdAt: number;
  updatedAt: number;
  files: FileItem[];
  allowMemberUploads?: boolean; // Toggle for 2-way collaboration
  members?: RoomMember[];
  hostId?: string;
  hostName?: string;
  hostUserId?: string; // User UID when authenticated
  hostEmail?: string;  // User Email when authenticated
  sessionDurationDays?: number;
  storageLimitGb?: number;
  // B2B Enterprise & Paid Tier Features
  roomPassword?: string;
  isPasswordProtected?: boolean;
  customBranding?: CustomBranding;
  planTier?: 'free' | 'pro' | 'business' | 'agency' | 'enterprise';
}

export interface HostedRoomSummary {
  code: string;
  roomName?: string;
  createdAt: number;
  updatedAt: number;
  fileCount: number;
  totalBytes: number;
  isPaused: boolean;
  allowMemberUploads?: boolean;
  memberCount?: number;
  hostName?: string;
  hostUserId?: string;
  hostEmail?: string;
  isPasswordProtected?: boolean;
  customBranding?: CustomBranding;
  planTier?: 'free' | 'pro' | 'business' | 'agency' | 'enterprise';
}

export interface RecentRoom {
  code: string;
  roomName?: string;
  lastVisited: number;
  fileCount: number;
  isPaused?: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
  duration?: number;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  plan: 'free' | 'pro' | 'business' | 'agency' | 'enterprise';
  companyOrStudio?: string;
  bio?: string;
  defaultRoomDurationDays?: number;
  storageUsedBytes: number;
  storageLimitBytes: number;
  totalTransfersCount?: number;
  roomsCreatedCount?: number;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number;
}

