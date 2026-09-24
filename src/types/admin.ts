export type AdminRole = 'super_admin' | 'moderator' | 'auditor';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  avatarUrl?: string;
  createdAt: number;
  lastLoginAt: number;
  isPrimary?: boolean;
}

export interface AdminDashboardStats {
  overview: {
    activeRooms: number;
    endedRooms: number;
    totalRooms: number;
    totalFiles: number;
    totalStorageBytes: number;
    activeMembers: number;
    totalMembers: number;
    totalDownloads: number;
    totalBandwidthBytes: number;
  };
  storageByCategory: {
    category: string;
    count: number;
    bytes: number;
    percentage: number;
  }[];
  recentActivity: {
    roomsLast24h: number;
    filesLast24h: number;
    downloadsLast24h: number;
    bandwidthLast24h: number;
  };
  systemHealth: {
    status: 'healthy' | 'warning' | 'critical';
    uptimeSeconds: number;
    memoryUsedMb: number;
    memoryTotalMb: number;
    memoryPercentage: number;
    activeConnections: number;
    uploadsDiskUsageBytes: number;
    firestoreStatus: 'connected' | 'offline' | 'quota_exhausted';
    maintenanceMode: boolean;
  };
}

export interface AdminRoomItem {
  code: string;
  isPaused: boolean;
  isEnded: boolean;
  allowMemberUploads?: boolean;
  hostId?: string;
  hostName?: string;
  memberCount: number;
  fileCount: number;
  totalSizeBytes: number;
  createdAt: number;
  updatedAt: number;
  sessionDurationDays?: number;
  members: {
    id: string;
    name: string;
    color: string;
    isHost: boolean;
    joinedAt: number;
    canUpload?: boolean;
    lastSeen?: number;
  }[];
  files: {
    id: string;
    name: string;
    size: number;
    type: string;
    category: string;
    folderName?: string;
    uploadedAt: number;
    downloadUrl?: string;
    storagePath?: string;
    uploaderName?: string;
    downloadCount?: number;
  }[];
}

export interface AdminFileItem {
  id: string;
  roomCode: string;
  name: string;
  size: number;
  type: string;
  category: string;
  folderName?: string;
  uploadedAt: number;
  downloadUrl?: string;
  storagePath?: string;
  uploaderId?: string;
  uploaderName?: string;
  downloadCount: number;
  existsOnDisk?: boolean;
}

export interface AdminAuditLog {
  id: string;
  timestamp: number;
  actor: string;
  action: string;
  targetType: 'room' | 'file' | 'member' | 'settings' | 'user' | 'system';
  targetId?: string;
  details: string;
  ipAddress?: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface AdminReportItem {
  id: string;
  roomCode?: string;
  fileId?: string;
  fileName?: string;
  reportedBy?: string;
  reason: 'spam' | 'copyright' | 'malware' | 'abuse' | 'other';
  description: string;
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  createdAt: number;
  updatedAt: number;
  actionTaken?: string;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'maintenance' | 'success';
  isActive: boolean;
  targetRooms?: string[]; // empty means all active rooms
  createdAt: number;
  expiresAt?: number;
}

export interface AdminAppSettings {
  maxFileSizeMb: number;
  defaultRoomDurationDays: number;
  maxMembersPerRoom: number;
  allowGuestUploadsDefault: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  rateLimitPerMinute: number;
  autoCleanupDays: number;
  enablePublicP2P: boolean;
  allowedFileExtensions?: string[];
  blockedFileExtensions?: string[];
  uploadRateLimitPerMinute: number;
  apiRateLimitPerMinute: number;
  maxConcurrentUploads: number;
  freeFileRetentionDays: number;
  abuseThresholdRiskScore: number;
  blockDurationHours: number;
  anonymousSessionExpiryDays: number;
  freePlanPrice: string;
  proPlanPrice: string;
  businessPlanPrice?: string;
  agencyPlanPrice?: string;
  enterprisePlanPrice: string;
  freeStorageQuotaGb: number;
  proStorageQuotaGb: number;
  businessStorageQuotaGb?: number;
  agencyStorageQuotaGb?: number;
  enterpriseStorageQuotaGb: number;
  freeMaxRoomDurationDays?: number;
  proMaxRoomDurationDays?: number;
  businessMaxRoomDurationDays?: number;
  agencyMaxRoomDurationDays?: number;
  enterpriseMaxRoomDurationDays?: number;
}
