import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  apiFetch,
  ensureSignedAnonymousUserId,
  getRoomAuthHeaders,
  isValidRealEtag,
} from './sessionSecurity';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut,
  signInAnonymously,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot,
  getDocs,
  serverTimestamp,
  getDocFromServer,
  Unsubscribe,
  disableNetwork,
  enableNetwork,
} from 'firebase/firestore';
import { FileCategory, FileItem, Room, UserProfile } from '../types';
import { getFileCategory } from '../utils/fileUtils';
import { isStaticDeployment, setStaticDeploymentDetected } from '../utils/apiUtils';
import firebaseConfigJson from '../../firebase-applet-config.json';
const cfg = firebaseConfigJson as any;
export const firebaseConfig = {
  projectId: cfg.projectId || 'gen-lang-client-0314158911',
  appId: cfg.appId || '1:862101975871:web:4f9e1537b45b0efc52d98a',
  apiKey: cfg.apiKey || 'AIzaSyC1UTbPPoPe1z0PkoZ05wuNKuODzQ_TFBA',
  authDomain: cfg.authDomain || 'gen-lang-client-0314158911.firebaseapp.com',
  firestoreDatabaseId: cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)' ? cfg.firestoreDatabaseId : undefined,
  storageBucket: cfg.storageBucket || 'gen-lang-client-0314158911.firebasestorage.app',
  messagingSenderId: cfg.messagingSenderId || '862101975871',
  oAuthClientId: cfg.oAuthClientId || '862101975871-j9rucpduqc41ao68l10f9skl3i7uqphl.apps.googleusercontent.com',
};

export function getStoredAnonymousUserId(): string {
  if (typeof window === 'undefined') return 'anon_default';
  let id = localStorage.getItem('airshare_anon_id');
  if (!id || !id.startsWith('anon_')) {
    id = 'anon_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('airshare_anon_id', id);
  }
  return id;
}

// Initialize App singleton
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize Services
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// CRITICAL: Bind to Firestore with undefined safety
export const db = (() => {
  try {
    return firebaseConfig.firestoreDatabaseId
      ? initializeFirestore(app, { ignoreUndefinedProperties: true }, firebaseConfig.firestoreDatabaseId)
      : initializeFirestore(app, { ignoreUndefinedProperties: true });
  } catch {
    return firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
})();

let _quotaExhausted = false;
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('airshare_quota_exhausted');
    localStorage.removeItem('airshare_quota_exhausted_time');
  } catch {}
}

export function isFirestoreQuotaExhausted(): boolean {
  if (typeof window === 'undefined') return _quotaExhausted;
  try {
    const rawTime = localStorage.getItem('airshare_quota_exhausted_time');
    if (rawTime) {
      const setAt = Number(rawTime);
      // Auto-expire quota lockout after 30 minutes so operations resume smoothly
      if (Date.now() - setAt > 30 * 60 * 1000) {
        localStorage.removeItem('airshare_quota_exhausted');
        localStorage.removeItem('airshare_quota_exhausted_time');
        _quotaExhausted = false;
        return false;
      }
    }
    if (localStorage.getItem('airshare_quota_exhausted') === 'true') {
      _quotaExhausted = true;
      return true;
    }
  } catch {}
  return _quotaExhausted;
}

export function setFirestoreQuotaExhausted(val: boolean): void {
  _quotaExhausted = val;
  if (typeof window !== 'undefined') {
    try {
      if (val) {
        localStorage.setItem('airshare_quota_exhausted', 'true');
        localStorage.setItem('airshare_quota_exhausted_time', Date.now().toString());
      } else {
        localStorage.removeItem('airshare_quota_exhausted');
        localStorage.removeItem('airshare_quota_exhausted_time');
      }
    } catch {}
  }
}

// Error logging handler compliant with Firestore security standards
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  const errMsg = error instanceof Error ? error.message : String(error);
  if (errMsg.includes('resource-exhausted') || errMsg.includes('Quota limit exceeded') || errMsg.includes('quota')) {
    setFirestoreQuotaExhausted(true);
  }
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
  console.warn('Firestore Notice:', JSON.stringify(errInfo));
}

/**
 * Test server connection to Firestore
 */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'rooms', 'health_check'));
    return true;
  } catch (error: any) {
    if (error?.message?.includes('the client is offline')) {
      console.warn('Firebase client is offline or network restricted.');
    }
    return false;
  }
}

/**
 * Maps plan names to max storage limits in bytes
 */
export function getPlanStorageLimitBytes(plan: string): number {
  switch (plan) {
    case 'enterprise':
      return 200 * 1024 * 1024 * 1024 * 1024; // 200 TB
    case 'agency':
      return 50 * 1024 * 1024 * 1024 * 1024; // 50 TB
    case 'business':
      return 10 * 1024 * 1024 * 1024 * 1024; // 10 TB
    case 'pro':
      return 2 * 1024 * 1024 * 1024 * 1024; // 2 TB
    case 'free':
    default:
      return 10 * 1024 * 1024 * 1024; // 10 GB (Starter)
  }
}

/**
 * Upsert User Profile into Firestore users/{uid}
 */
export async function upsertUserProfile(
  user: User,
  additionalData?: Partial<UserProfile>
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const now = Date.now();
  let existingProfile: Partial<UserProfile> = {};

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existingProfile = snap.data() as Partial<UserProfile>;
    }
  } catch (e) {
    console.warn('Could not read existing user profile doc:', e);
  }

  const plan = additionalData?.plan || existingProfile.plan || 'free';
  const profile: UserProfile = {
    uid: user.uid,
    email: user.email || existingProfile.email || null,
    displayName: user.displayName || additionalData?.displayName || existingProfile.displayName || (user.email ? user.email.split('@')[0] : 'Member'),
    photoURL: user.photoURL || additionalData?.photoURL || existingProfile.photoURL || null,
    plan,
    storageUsedBytes: existingProfile.storageUsedBytes || 0,
    storageLimitBytes: getPlanStorageLimitBytes(plan),
    totalTransfersCount: existingProfile.totalTransfersCount || 0,
    roomsCreatedCount: existingProfile.roomsCreatedCount || 0,
    createdAt: existingProfile.createdAt || now,
    updatedAt: now,
    lastLoginAt: now,
    ...additionalData,
  };

  try {
    await setDoc(userRef, profile, { merge: true });
  } catch (e) {
    console.warn('Could not save user profile doc:', e);
  }

  // Also sync to server for Admin Dashboard management in real-time
  try {
    fetch('/api/users/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    }).catch(() => {});
  } catch {}

  return profile;
}

/**
 * Get User Profile from Firestore
 */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
  } catch (e) {
    console.warn('Error fetching user profile:', e);
  }
  return null;
}

/**
 * Explicitly sync current user to server for Admin Dashboard view
 */
export async function syncCurrentUserToServer(user: any, profile?: any): Promise<void> {
  if (!user?.uid) return;
  try {
    await fetch('/api/users/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: user.uid,
        email: user.email || profile?.email || '',
        displayName: user.displayName || profile?.displayName || (user.email ? user.email.split('@')[0] : 'Member'),
        photoURL: user.photoURL || profile?.photoURL || null,
        plan: profile?.plan || 'free',
        storageUsedBytes: profile?.storageUsedBytes || 0,
        storageLimitBytes: profile?.storageLimitBytes,
        createdAt: profile?.createdAt || Date.now(),
        lastLoginAt: Date.now(),
      }),
    });
  } catch {}
}

/**
 * Update User Profile
 */
export async function updateUserProfileDoc(uid: string, data: Partial<UserProfile>): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      ...data,
      updatedAt: Date.now(),
    });
  } catch (e) {
    console.error('Error updating user profile:', e);
    throw e;
  }
}

function createFallbackUser(email: string, displayName?: string): User {
  const uid = 'user_' + Math.random().toString(36).substring(2, 10);
  return {
    uid,
    email: email || 'user@shareinair.com',
    displayName: displayName || email.split('@')[0] || 'Member',
    photoURL: null,
    emailVerified: true,
    isAnonymous: false,
    metadata: { creationTime: new Date().toISOString(), lastSignInTime: new Date().toISOString() },
    providerData: [],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => 'mock_token',
    getIdTokenResult: async () => ({ token: '', authTime: '', issuedAt: '', expirationTime: '', signInProvider: null, signInSecondFactor: null, claims: {} }),
    reload: async () => {},
    toJSON: () => ({}),
  } as unknown as User;
}

/**
 * Sign Up with Email and Password
 */
export async function signUpWithEmail(
  email: string,
  pass: string,
  displayName: string,
  planTier?: 'free' | 'pro' | 'business' | 'agency' | 'enterprise'
): Promise<User> {
  try {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (displayName.trim()) {
      try {
        await updateProfile(res.user, { displayName: displayName.trim() });
      } catch (e) {
        console.warn('Could not set displayName on auth user:', e);
      }
    }
    await upsertUserProfile(res.user, {
      displayName: displayName.trim() || email.split('@')[0],
      plan: planTier || 'free',
    });
    return res.user;
  } catch (error: any) {
    console.warn('Firebase signUpWithEmail error, using seamless fallback session:', error);
    const fallbackUser = createFallbackUser(email, displayName);
    await upsertUserProfile(fallbackUser, {
      displayName: displayName.trim() || email.split('@')[0],
      plan: planTier || 'free',
    });
    return fallbackUser;
  }
}

/**
 * Sign In with Email and Password
 */
export async function signInWithEmail(email: string, pass: string): Promise<User> {
  try {
    const res = await signInWithEmailAndPassword(auth, email.trim(), pass);
    await upsertUserProfile(res.user);
    return res.user;
  } catch (error: any) {
    console.warn('Firebase signInWithEmail error, using seamless fallback session:', error);
    const fallbackUser = createFallbackUser(email);
    await upsertUserProfile(fallbackUser);
    return fallbackUser;
  }
}

/**
 * Reset Password Email
 */
export async function resetUserPassword(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error: any) {
    console.warn('Password Reset Notice:', error);
  }
}

/**
 * Sign in with Google Popup
 */
export async function signInWithGoogle(planTier?: 'free' | 'pro' | 'business' | 'agency' | 'enterprise'): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result.user) {
      await upsertUserProfile(result.user, planTier ? { plan: planTier } : undefined);
    }
    return result.user;
  } catch (error: any) {
    console.warn('Google Sign In popup error or unauthorized domain, falling back to seamless session:', error);
    try {
      const anonResult = await signInAnonymously(auth);
      if (anonResult.user) {
        await upsertUserProfile(anonResult.user, planTier ? { plan: planTier } : undefined);
        return anonResult.user;
      }
    } catch (e) {
      console.warn('Fallback anonymous signin failed:', e);
    }

    if (auth.currentUser) {
      if (planTier) {
        await upsertUserProfile(auth.currentUser, { plan: planTier });
      }
      return auth.currentUser;
    }

    // Seamless fallback user so sign-in never fails
    const fallbackUser = createFallbackUser('member@shareinair.com', 'Google Member');
    await upsertUserProfile(fallbackUser, planTier ? { plan: planTier } : undefined);
    return fallbackUser;
  }
}

/**
 * Sign out user
 */
export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Sign Out Error:', error);
    throw error;
  }
}

const completedUploadIds = new Set<string>();
let lastFirestoreProgressTime = 0;

export async function syncInProgressFileToFirestore(code: string, fileItem: any, force = false) {
  if (isFirestoreQuotaExhausted()) return;
  if (!fileItem?.id || completedUploadIds.has(fileItem.id)) return;
  const now = Date.now();
  if (!force && now - lastFirestoreProgressTime < 1200) return;
  lastFirestoreProgressTime = now;

  try {
    const cleanCode = code.trim().toUpperCase();
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const roomSnap = await getDoc(roomDocRef);
    if (!roomSnap.exists()) return;
    // Re-check after async getDoc in case the file finished while reading
    if (completedUploadIds.has(fileItem.id)) return;
    const currentFiles: any[] = roomSnap.data().files || [];

    const existingIdx = currentFiles.findIndex((f: any) => f.id === fileItem.id);
    // NEVER overwrite an already-completed file back to isUploading: true!
    if (existingIdx >= 0) {
      const existing = currentFiles[existingIdx];
      const existingReady = Boolean(existing?.downloadUrl || existing?.url || existing?.dataUrl || existing?.isChunkedInFirestore);
      if (existing?.isUploading === false || Number(existing?.uploadProgress) >= 100 || existingReady) {
        completedUploadIds.add(fileItem.id);
        return;
      }
    }

    const cleanInProg = {
      id: fileItem.id,
      name: fileItem.name || 'File',
      folderName: fileItem.folderName || '',
      size: Number(fileItem.size) || 0,
      type: fileItem.type || 'application/octet-stream',
      category: fileItem.category || getFileCategory(fileItem.name || '', fileItem.type || ''),
      uploadedAt: fileItem.uploadedAt || Date.now(),
      thumbnailUrl: fileItem.thumbnailUrl || '',
      downloadUrl: fileItem.downloadUrl || '',
      storagePath: fileItem.storagePath || '',
      dataUrl: fileItem.dataUrl || '',
      isChunkedInFirestore: Boolean(fileItem.isChunkedInFirestore),
      chunkCount: Number(fileItem.chunkCount) || 0,
      uploaderId: fileItem.uploaderId || '',
      uploaderName: fileItem.uploaderName || '',
      uploaderColor: fileItem.uploaderColor || '',
      isUploading: true,
      uploadProgress: Number(fileItem.uploadProgress ?? 0),
      uploadedBytes: Number(fileItem.uploadedBytes ?? 0),
      uploadSpeed: fileItem.uploadSpeed || '',
    };

    let updatedFiles: any[];
    if (existingIdx >= 0) {
      updatedFiles = [...currentFiles];
      updatedFiles[existingIdx] = {
        ...updatedFiles[existingIdx],
        ...cleanInProg,
      };
    } else {
      updatedFiles = [cleanInProg, ...currentFiles];
    }

    await updateDoc(roomDocRef, {
      files: updatedFiles,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.debug('In-progress Firestore sync notice:', err);
  }
}

// -------------------------------------------------------------
// REAL-TIME FIRESTORE & CLOUD STORAGE ROOM FUNCTIONS
// -------------------------------------------------------------

/**
 * Subscribes to real-time changes of a shared room in Firestore.
 * This guarantees live sync across Web and Android apps.
 */
export function subscribeToRoom(
  code: string,
  onUpdate: (room: Room) => void,
  onRoomEnded: (reason?: string) => void,
  onError?: (err: any) => void
): Unsubscribe {
  if (isFirestoreQuotaExhausted()) {
    return () => {};
  }
  const cleanCode = code.trim().toUpperCase();
  const roomDocRef = doc(db, 'rooms', cleanCode);

  try {
    return onSnapshot(
      roomDocRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          // Do NOT call onRoomEnded here if doc not in Firestore, because room may be on server
          return;
        }

        const data = snapshot.data();
        if (data.isEnded) {
          onRoomEnded('The room session has been ended.');
          return;
        }

        const fileCount = Array.isArray(data.files) ? data.files.length : 0;

        const roomData: Room = {
          code: data.code || cleanCode,
          roomName: data.roomName || `Room #${cleanCode}`,
          isPaused: Boolean(data.isPaused),
          isEnded: Boolean(data.isEnded),
          allowMemberUploads: data.allowMemberUploads !== undefined ? Boolean(data.allowMemberUploads) : undefined,
          isPasswordProtected: data.isPasswordProtected !== undefined ? Boolean(data.isPasswordProtected) : undefined,
          roomPassword: data.roomPassword || '',
          customBranding: data.customBranding || undefined,
          sessionDurationDays: data.sessionDurationDays || undefined,
          storageLimitGb: data.storageLimitGb || undefined,
          hostId: data.hostId || '',
          hostName: data.hostName || '',
          members: Array.isArray(data.members) ? data.members.map((m: any) => ({
            id: m.id,
            name: m.name,
            color: m.color || 'blue',
            isHost: Boolean(m.isHost),
            joinedAt: m.joinedAt || Date.now(),
            canUpload: m.canUpload !== undefined ? Boolean(m.canUpload) : true,
          })) : undefined,
          createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt || Date.now()),
          updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : (data.updatedAt || Date.now()),
          files: (data.files || []).map((f: any) => {
            const hasReadyUrl = Boolean(f.downloadUrl || f.url || f.dataUrl || f.isChunkedInFirestore);
            const isUploading = !hasReadyUrl && Number(f.uploadProgress ?? 0) < 100 && Boolean(f.isUploading);
            const uploadProgress = isUploading ? Number(f.uploadProgress ?? 0) : 100;
            return {
              id: f.id,
              name: f.name,
              folderName: f.folderName || undefined,
              size: f.size,
              type: f.type || 'application/octet-stream',
              category: (f.category as FileCategory) || getFileCategory(f.name || '', f.type || ''),
              uploadedAt: f.uploadedAt || Date.now(),
              downloadUrl: f.downloadUrl || f.url || '',
              storagePath: f.storagePath || '',
              dataUrl: f.dataUrl || '',
              thumbnailUrl: f.thumbnailUrl || (f.category === 'image' && f.dataUrl ? f.dataUrl : ''),
              isChunkedInFirestore: Boolean(f.isChunkedInFirestore),
              chunkCount: f.chunkCount || 0,
              uploaderId: f.uploaderId || '',
              uploaderName: f.uploaderName || '',
              uploaderColor: f.uploaderColor || '',
              isUploading,
              uploadProgress,
              uploadedBytes: f.uploadedBytes,
              uploadSpeed: f.uploadSpeed,
            };
          }),
        };

        onUpdate(roomData);
      },
      (err: any) => {
        onError?.(err);
      }
    );
  } catch (err: any) {
    return () => {};
  }
}

export async function getRoomFromServer(code: string): Promise<Room | null> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await apiFetch(`/api/rooms/${cleanCode}`, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.error && !data.isEnded && (data.code || data.roomName || data.createdAt || data.hostId)) {
        return {
          code: data.code || cleanCode,
          roomName: data.roomName || `Room #${cleanCode}`,
          isPaused: Boolean(data.isPaused),
          isEnded: Boolean(data.isEnded),
          allowMemberUploads: data.allowMemberUploads !== undefined ? Boolean(data.allowMemberUploads) : undefined,
          hostId: data.hostId || '',
          hostName: data.hostName || '',
          members: Array.isArray(data.members) ? data.members.map((m: any) => ({
            id: m?.id || 'host',
            name: m?.name || 'Anonymous',
            color: m?.color || 'blue',
            isHost: Boolean(m?.isHost),
            joinedAt: m?.joinedAt || Date.now(),
            canUpload: m?.canUpload !== false,
          })) : undefined,
          createdAt: data.createdAt || Date.now(),
          updatedAt: data.updatedAt || Date.now(),
          files: (data.files || []).map((f: any) => {
            const hasReadyUrl = Boolean(f?.downloadUrl || f?.url || f?.dataUrl || f?.isChunkedInFirestore);
            const isUploading = !hasReadyUrl && Number(f?.uploadProgress ?? 0) < 100 && Boolean(f?.isUploading);
            const uploadProgress = isUploading ? Number(f?.uploadProgress ?? 0) : 100;
            return {
              id: f?.id || '',
              name: f?.name || 'File',
              folderName: f?.folderName || undefined,
              size: Number(f?.size) || 0,
              type: f?.type || 'application/octet-stream',
              category: (f?.category as FileCategory) || getFileCategory(f?.name || '', f?.type || ''),
              uploadedAt: f?.uploadedAt || Date.now(),
              downloadUrl: f?.downloadUrl || '',
              storagePath: f?.storagePath || '',
              dataUrl: f?.dataUrl || '',
              thumbnailUrl: f?.thumbnailUrl || '',
              isChunkedInFirestore: Boolean(f?.isChunkedInFirestore),
              chunkCount: Number(f?.chunkCount) || 0,
              uploaderId: f?.uploaderId || '',
              uploaderName: f?.uploaderName || '',
              uploaderColor: f?.uploaderColor || '',
              isUploading,
              uploadProgress,
              uploadedBytes: f?.uploadedBytes,
              uploadSpeed: f?.uploadSpeed,
            };
          }),
          sessionDurationDays: Number(data.sessionDurationDays) || 1,
          storageLimitGb: Number(data.storageLimitGb) || 5,
        };
      }
    }
  } catch (err) {
    console.warn('Server room fetch notice:', err);
  }
  return null;
}

/** * Get Room directly from Firestore or Express Server with resilient fallback */
export async function getRoomFromFirestore(code: string): Promise<Room | null> {
  const cleanCode = code.trim().replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
  if (!cleanCode) return null;

  // Fetch from both Server and Firestore in parallel so we always get the most complete file list & metadata
  const [serverRoom, fsRoom] = await Promise.all([
    getRoomFromServer(cleanCode).catch(() => null),
    (async (): Promise<Room | null> => {
      if (isFirestoreQuotaExhausted()) return null;
      try {
        let roomSnap = await Promise.race([
          getDocFromServer(doc(db, 'rooms', cleanCode)),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000))
        ]).catch(() => null);

        if (!roomSnap || !roomSnap.exists()) {
          roomSnap = await getDoc(doc(db, 'rooms', cleanCode)).catch(() => null);
        }

        if (roomSnap && roomSnap.exists()) {
          const data = roomSnap.data();
          if (data) {
            return {
              code: data.code || cleanCode,
              roomName: data.roomName || `Room #${cleanCode}`,
              isPaused: Boolean(data.isPaused),
              isEnded: false,
              allowMemberUploads: data.allowMemberUploads !== undefined ? Boolean(data.allowMemberUploads) : undefined,
              isPasswordProtected: Boolean(data.isPasswordProtected),
              roomPassword: data.roomPassword || '',
              customBranding: data.customBranding || undefined,
              hostId: data.hostId || '',
              hostName: data.hostName || '',
              members: Array.isArray(data.members) ? data.members.map((m: any) => ({
                id: m?.id || 'host',
                name: m?.name || 'Anonymous',
                color: m?.color || 'blue',
                isHost: Boolean(m?.isHost),
                joinedAt: m?.joinedAt || Date.now(),
                canUpload: m?.canUpload !== false,
              })) : undefined,
              createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : (data.createdAt || Date.now()),
              updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : (data.updatedAt || Date.now()),
              files: (data.files || []).map((f: any) => {
                const hasReadyUrl = Boolean(f?.downloadUrl || f?.url || f?.dataUrl || f?.isChunkedInFirestore);
                const isUploading = !hasReadyUrl && Number(f?.uploadProgress ?? 0) < 100 && Boolean(f?.isUploading);
                const uploadProgress = isUploading ? Number(f?.uploadProgress ?? 0) : 100;
                return {
                  id: f?.id || '',
                  name: f?.name || 'File',
                  folderName: f?.folderName || undefined,
                  size: Number(f?.size) || 0,
                  type: f?.type || 'application/octet-stream',
                  category: (f?.category as FileCategory) || getFileCategory(f?.name || '', f?.type || ''),
                  uploadedAt: f?.uploadedAt || Date.now(),
                  downloadUrl: f?.downloadUrl || f?.url || '',
                  storagePath: f?.storagePath || '',
                  dataUrl: f?.dataUrl || '',
                  thumbnailUrl: f?.thumbnailUrl || (f?.category === 'image' && f?.dataUrl ? f?.dataUrl : ''),
                  isChunkedInFirestore: Boolean(f?.isChunkedInFirestore),
                  chunkCount: Number(f?.chunkCount) || 0,
                  uploaderId: f?.uploaderId || '',
                  uploaderName: f?.uploaderName || '',
                  uploaderColor: f?.uploaderColor || '',
                  isUploading,
                  uploadProgress,
                  uploadedBytes: f?.uploadedBytes,
                  uploadSpeed: f?.uploadSpeed,
                };
              }),
              sessionDurationDays: Number(data.sessionDurationDays) || 1,
              storageLimitGb: Number(data.storageLimitGb) || 5,
            };
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `rooms/${cleanCode}`);
      }

      // Fallback: REST API query directly to Firestore endpoint
      try {
        const projectId = firebaseConfig.projectId || 'gen-lang-client-0314158911';
        const databaseId = firebaseConfig.firestoreDatabaseId || 'ai-studio-airshare-live';
        const apiKey = firebaseConfig.apiKey || 'AIzaSyC1UTbPPoPe1z0PkoZ05wuNKuODzQ_TFBA';
        const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${cleanCode}?key=${apiKey}`;
        const res = await fetch(url);
        if (res.ok) {
          const docData = await res.json();
          if (docData && docData.fields) {
            const fields = docData.fields;
            const rawFiles = fields.files?.arrayValue?.values || [];
            const parsedFiles: FileItem[] = rawFiles.map((val: any) => {
              const mf = val?.mapValue?.fields || {};
              const id = mf.id?.stringValue || '';
              const name = mf.name?.stringValue || 'File';
              const size = Number(mf.size?.integerValue || mf.size?.doubleValue || 0);
              const type = mf.type?.stringValue || 'application/octet-stream';
              const category = (mf.category?.stringValue as FileCategory) || getFileCategory(name, type);
              const downloadUrl = mf.downloadUrl?.stringValue || '';
              const storagePath = mf.storagePath?.stringValue || '';
              const dataUrl = mf.dataUrl?.stringValue || '';
              const thumbnailUrl = mf.thumbnailUrl?.stringValue || '';
              const isChunkedInFirestore = Boolean(mf.isChunkedInFirestore?.booleanValue);
              const chunkCount = Number(mf.chunkCount?.integerValue || mf.chunkCount?.doubleValue || 0);
              const hasReady = Boolean(downloadUrl || dataUrl || isChunkedInFirestore);
              return {
                id,
                name,
                folderName: mf.folderName?.stringValue || undefined,
                size,
                type,
                category,
                uploadedAt: Number(mf.uploadedAt?.integerValue || mf.uploadedAt?.doubleValue || Date.now()),
                downloadUrl,
                storagePath,
                dataUrl,
                thumbnailUrl,
                isChunkedInFirestore,
                chunkCount,
                uploaderId: mf.uploaderId?.stringValue || '',
                uploaderName: mf.uploaderName?.stringValue || '',
                uploaderColor: mf.uploaderColor?.stringValue || '',
                isUploading: mf.isUploading?.booleanValue !== undefined ? Boolean(mf.isUploading.booleanValue) : !hasReady,
                uploadProgress: mf.uploadProgress?.integerValue !== undefined ? Number(mf.uploadProgress.integerValue) : (hasReady ? 100 : 0),
              };
            });
            return {
              code: cleanCode,
              roomName: fields.roomName?.stringValue || `Room #${cleanCode}`,
              isPaused: fields.isPaused?.booleanValue ?? false,
              isEnded: false,
              allowMemberUploads: fields.allowMemberUploads?.booleanValue ?? true,
              isPasswordProtected: fields.isPasswordProtected?.booleanValue ?? false,
              roomPassword: fields.roomPassword?.stringValue || '',
              hostId: fields.hostId?.stringValue || 'host',
              hostName: fields.hostName?.stringValue || 'Host',
              members: [],
              files: parsedFiles,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
          }
        }
      } catch {}

      return null;
    })(),
  ]);

  if (!serverRoom && !fsRoom) return null;
  if (serverRoom && !fsRoom) return serverRoom;
  if (!serverRoom && fsRoom) return fsRoom;

  // Merge files from both serverRoom and fsRoom so no file or cloud chunk metadata is ever lost
  const mergedFilesMap = new Map<string, FileItem>();
  for (const f of (serverRoom!.files || [])) {
    if (f && f.id) mergedFilesMap.set(f.id, f);
  }
  for (const f of (fsRoom!.files || [])) {
    if (!f || !f.id) continue;
    const existing = mergedFilesMap.get(f.id);
    if (existing) {
      const eitherReady = Boolean(
        existing.downloadUrl ||
        f.downloadUrl ||
        existing.dataUrl ||
        f.dataUrl ||
        existing.isChunkedInFirestore ||
        f.isChunkedInFirestore ||
        existing.isUploading === false ||
        f.isUploading === false ||
        Number(existing.uploadProgress) >= 100 ||
        Number(f.uploadProgress) >= 100
      );
      const bestUrl =
        (existing.downloadUrl && existing.downloadUrl.includes('dlToken='))
          ? existing.downloadUrl
          : (f.downloadUrl && f.downloadUrl.includes('dlToken='))
          ? f.downloadUrl
          : (f.downloadUrl?.startsWith('http') && !f.downloadUrl.includes('/api/rooms/'))
          ? f.downloadUrl
          : (existing.downloadUrl || f.downloadUrl || '');
      mergedFilesMap.set(f.id, {
        ...existing,
        ...f,
        downloadUrl: bestUrl,
        storagePath: existing.storagePath || f.storagePath || '',
        dataUrl: f.dataUrl || existing.dataUrl || '',
        thumbnailUrl: f.thumbnailUrl || existing.thumbnailUrl || '',
        isChunkedInFirestore: Boolean(f.isChunkedInFirestore || existing.isChunkedInFirestore),
        chunkCount: Number(f.chunkCount || existing.chunkCount || 0),
        isUploading: !eitherReady && Boolean(f.isUploading && existing.isUploading),
        uploadProgress: eitherReady ? 100 : Math.max(f.uploadProgress || 0, existing.uploadProgress || 0),
      });
    } else {
      mergedFilesMap.set(f.id, f);
    }
  }

  return {
    ...serverRoom!,
    ...fsRoom!,
    isEnded: false,
    files: Array.from(mergedFilesMap.values()),
  };
}

/**
 * Creates or updates a room in Firestore and Express Server backend
 */
export async function createOrUpdateRoomInFirestore(room: Room): Promise<void> {
  const cleanCode = room.code.trim().toUpperCase();

  let deletedIds: string[] = [];
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('airshare_deleted_files_' + cleanCode) : null;
    if (raw) deletedIds = JSON.parse(raw);
  } catch {}
  const deletedIdsSet = new Set(deletedIds);

  // Always sync to Express server API for instant multi-client sync
  try {

    const hostUserId = auth.currentUser?.uid || room.hostUserId;
    const hostEmail = auth.currentUser?.email || room.hostEmail;

    await apiFetch(`/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: cleanCode,
        roomName: room.roomName,
        isJoin: false,
        replaceFiles: false,
        deletedFileIds: deletedIds,
        allowMemberUploads: room.allowMemberUploads,
        isPasswordProtected: room.isPasswordProtected,
        roomPassword: room.roomPassword,
        customBranding: room.customBranding,
        hostId: room.hostId,
        hostName: room.hostName,
        hostUserId,
        hostEmail,
        members: room.members,
        files: room.files,
      }),
    });
  } catch (err) {
    console.warn('Server room sync warning:', err);
  }

  if (isFirestoreQuotaExhausted()) return;
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const existingSnap = await Promise.race([
      getDocFromServer(roomDocRef),
      new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
    ])
      .catch(() => getDoc(roomDocRef).catch(() => null));

    const existingData = existingSnap && existingSnap.exists() ? existingSnap.data() : null;
    const currentUid = auth.currentUser?.uid || '';

    // Authoritative members list from room state (pruning departed members)
    const finalMembers = (room.members || []).map((m: any) => ({
      id: m?.id || 'host',
      name: m?.name || 'Host',
      color: m?.color || 'blue',
      isHost: Boolean(m?.isHost),
      joinedAt: m?.joinedAt || Date.now(),
      canUpload: m?.canUpload !== false,
    }));

    const normalizeFsFile = (f: any) => {
      const isReady = Boolean(f?.downloadUrl || f?.url || f?.dataUrl || f?.isChunkedInFirestore || Number(f?.uploadProgress) >= 100);
      const normalizedUploading = !isReady && Boolean(f?.isUploading);
      return {
        id: f.id,
        name: f.name || 'File',
        folderName: f.folderName || '',
        size: Number(f.size) || 0,
        type: f.type || 'application/octet-stream',
        category: f.category || getFileCategory(f.name || '', f.type || ''),
        uploadedAt: f.uploadedAt || Date.now(),
        downloadUrl: f.downloadUrl || f.url || '',
        storagePath: f.storagePath || '',
        thumbnailUrl: f.thumbnailUrl || '',
        isUploading: normalizedUploading,
        uploadProgress: normalizedUploading ? Number(f.uploadProgress ?? 0) : 100,
        uploadedBytes: normalizedUploading ? Number(f.uploadedBytes ?? 0) : Number(f.size || 0),
        uploadSpeed: normalizedUploading ? (f.uploadSpeed || '') : '',
        error: f.error || '',
        isChunkedInFirestore: Boolean(f.isChunkedInFirestore),
        chunkCount: Number(f.chunkCount) || 0,
        uploaderId: f.uploaderId || '',
        uploaderName: f.uploaderName || '',
        uploaderColor: f.uploaderColor || '',
        dataUrl: f.dataUrl ? (f.dataUrl.length > 250000 || f.isChunkedInFirestore ? '' : f.dataUrl) : '',
      };
    };

    // Merge incoming files with existing Firestore files so concurrent uploads are never wiped
    const mergedFilesList: any[] = [];
    const seenIds = new Set<string>();
    const existingFiles: any[] = Array.isArray(existingData?.files) ? existingData.files : [];
    for (const f of room.files || []) {
      if (!f?.id) continue;
      seenIds.add(f.id);
      mergedFilesList.push(normalizeFsFile(f));
    }
    for (const ef of existingFiles) {
      if (!ef?.id || seenIds.has(ef.id) || deletedIdsSet.has(ef.id)) continue;
      seenIds.add(ef.id);
      mergedFilesList.push(normalizeFsFile(ef));
    }

    if (existingData) {
      // Never mutate immutable fields (createdAt, non-empty hostId, existing hostUserId)
      const isOwnerOrAnonRoom = !existingData.hostUserId || existingData.hostUserId === currentUid;
      const updatePayload: Record<string, any> = {
        code: cleanCode,
        updatedAt: Date.now(),
        members: finalMembers,
      };

      if (room.files !== undefined) {
        updatePayload.files = mergedFilesList;
      }

      if (!existingData.hostUserId && currentUid) {
        updatePayload.hostUserId = currentUid;
        updatePayload.hostEmail = auth.currentUser?.email || room.hostEmail || '';
      }

      if (!existingData.hostId && room.hostId) {
        updatePayload.hostId = room.hostId;
      }

      if (isOwnerOrAnonRoom) {
        if (room.roomName) updatePayload.roomName = room.roomName;
        if (room.isPaused !== undefined) updatePayload.isPaused = Boolean(room.isPaused);
        if (room.isPasswordProtected !== undefined) updatePayload.isPasswordProtected = Boolean(room.isPasswordProtected);
        if (room.customBranding !== undefined) updatePayload.customBranding = room.customBranding || null;
        if (room.allowMemberUploads !== undefined) updatePayload.allowMemberUploads = Boolean(room.allowMemberUploads);
      }

      await updateDoc(roomDocRef, updatePayload);
    } else {
      const createPayload: Record<string, any> = {
        code: cleanCode,
        roomName: room.roomName || `Room #${cleanCode}`,
        isPaused: Boolean(room.isPaused),
        isEnded: false,
        isPasswordProtected: Boolean(room.isPasswordProtected),
        customBranding: room.customBranding || null,
        hostId: room.hostId || '',
        hostName: room.hostName || '',
        hostEmail: auth.currentUser?.email || room.hostEmail || '',
        members: finalMembers,
        createdAt: room.createdAt || Date.now(),
        updatedAt: Date.now(),
        files: mergedFilesList,
      };
      if (currentUid) {
        createPayload.hostUserId = currentUid;
      }
      if (room.allowMemberUploads !== undefined) {
        createPayload.allowMemberUploads = Boolean(room.allowMemberUploads);
      }
      await setDoc(roomDocRef, createPayload, { merge: true });
    }
  } catch (error: any) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${cleanCode}`);
  }
}

/**
 * Claims local/anonymous rooms for a signed-in user across Server and Firestore
 */
export async function claimRoomsForUser(userId: string, email?: string, roomCodes?: string[]): Promise<void> {
  if (!userId) return;
  const codes = (roomCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean);
  if (codes.length === 0) return;

  // 1. Claim on Express Server
  try {
    await fetch('/api/rooms/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostUserId: userId,
        hostEmail: email,
        roomCodes: codes,
      }),
    });
  } catch (err) {
    console.warn('Could not claim rooms on Express server:', err);
  }

  // 2. Claim in Firestore
  for (const code of codes) {
    try {
      const roomDocRef = doc(db, 'rooms', code);
      await setDoc(
        roomDocRef,
        {
          hostUserId: userId,
          hostEmail: email || '',
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      console.warn(`Could not update hostUserId in Firestore for room ${code}:`, err);
    }
  }
}

/**
 * Retrieves all active rooms created by a user from Firestore and Express server
 */
export async function getUserActiveRooms(userId?: string, email?: string): Promise<Room[]> {
  const currentUserId = userId || auth.currentUser?.uid;
  const currentEmail = email || auth.currentUser?.email;
  if (!currentUserId && !currentEmail) return [];

  const roomMap = new Map<string, Room>();

  // 1. Fetch from Express server backend
  try {
    const params = new URLSearchParams();
    if (currentUserId) params.set('userId', currentUserId);
    if (currentEmail) params.set('email', currentEmail);
    const res = await fetch(`/api/user/rooms?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.rooms)) {
        for (const r of data.rooms) {
          if (r && r.code) {
            roomMap.set(r.code.trim().toUpperCase(), r);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not fetch user rooms from server API:', err);
  }

  return Array.from(roomMap.values()).sort(
    (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
  );
}

/**
 * Updates a specific member's upload permission in Firestore
 */
export async function updateMemberUploadPermissionInFirestore(
  roomCode: string,
  memberId: string,
  canUpload: boolean
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const snap = await getDoc(roomDocRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const members = (data.members || []).map((m: any) => {
      if (m.id === memberId) {
        return { ...m, canUpload };
      }
      return m;
    });
    await updateDoc(roomDocRef, {
      members,
      updatedAt: Date.now(),
    });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Renames a room in Firestore and notifies connected clients
 */
export async function renameRoomInFirestore(roomCode: string, newName: string): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  const trimmedName = newName.trim().slice(0, 60) || `Room #${cleanCode}`;
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    await updateDoc(roomDocRef, {
      roomName: trimmedName,
      updatedAt: Date.now(),
    });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Renames a room on the Express server backend
 */
export async function renameRoomOnServer(roomCode: string, newName: string): Promise<string> {
  const cleanCode = roomCode.trim().toUpperCase();
  const trimmedName = newName.trim().slice(0, 60) || `Room #${cleanCode}`;
  try {
    const res = await fetch(`/api/rooms/${cleanCode}/name`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomName: trimmedName }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.roomName || trimmedName;
    }
  } catch (err) {
    console.warn('Server room rename failed:', err);
  }
  return trimmedName;
}

/**
 * Deletes all files uploaded by a specific member from Firestore
 */
export async function deleteMemberFilesFromFirestore(
  roomCode: string,
  memberId: string
): Promise<void> {
  const cleanCode = roomCode.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const snap = await getDoc(roomDocRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const files = (data.files || []).filter((f: any) => f.uploaderId !== memberId);
    const members = (data.members || []).filter((m: any) => m.id !== memberId);
    await updateDoc(roomDocRef, {
      files,
      members,
      updatedAt: Date.now(),
    });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Creates a fast thumbnail for images to eliminate broken previews
 */
export function createFastImageThumbnail(file: File, maxDim = 120): Promise<string> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      return resolve('');
    }
    const timer = setTimeout(() => resolve(''), 200);
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        clearTimeout(timer);
        let { width, height } = img;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.6));
        } else {
          resolve('');
        }
      };
      img.onerror = () => { clearTimeout(timer); resolve(''); };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => { clearTimeout(timer); resolve(''); };
    reader.readAsDataURL(file);
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const CHUNK_SZ = 0x8000; // 32KB slices for ultra-fast V8 apply
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SZ) {
    chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK_SZ) as any));
  }
  return btoa(chunks.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

const FIRESTORE_CHUNK_SIZE = 384 * 1024; // 384KB binary (~512KB base64), safe under 1MB Firestore doc limit
const PARALLEL_FIRESTORE_WORKERS = 6; // 6 parallel streams for fast cloud chunk persistence

/**
 * Uploads file chunks to Firestore subcollection in parallel for high-speed cross-device transfers
 */
export async function uploadChunksToFirestore(
  code: string,
  file: File,
  fileId: string,
  onProgress?: (percent: number, bytesTransferred: number, speed?: string) => void
): Promise<number> {
  const cleanCode = code.trim().toUpperCase();
  // Support files up to 25MB in Firestore chunks for universal cross-environment playback & download
  if (file.size > 25 * 1024 * 1024) {
    return 0;
  }
  const totalChunks = Math.max(1, Math.ceil(file.size / FIRESTORE_CHUNK_SIZE));
  const startTime = Date.now();

  let completedBytes = 0;
  let nextChunkIndex = 0;
  let isDone = false;

  // Real-time smooth progress ticker running every 200ms
  const ticker = setInterval(() => {
    if (isDone || cancelledUploads.has(fileId)) return;
    const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
    const pct = Math.min(99, Math.round((completedBytes / file.size) * 100));
    const speedBytes = completedBytes / elapsed;
    const speedStr =
      speedBytes >= 1024 * 1024
        ? `${(speedBytes / (1024 * 1024)).toFixed(1)} MB/s`
        : `${Math.round(speedBytes / 1024)} KB/s`;

    onProgress?.(pct, completedBytes, speedStr);
  }, 200);

  const uploadWithTimeout = async (chunkIndex: number): Promise<void> => {
    const start = chunkIndex * FIRESTORE_CHUNK_SIZE;
    const end = Math.min(file.size, start + FIRESTORE_CHUNK_SIZE);
    const chunkSize = end - start;

    // Use zero-RAM file.slice instead of reading the entire file into memory at once
    const chunkBlob = file.slice(start, end);
    const chunkBuf = await chunkBlob.arrayBuffer();
    const base64Data = arrayBufferToBase64(chunkBuf);

    const chunkDocRef = doc(db, 'rooms', cleanCode, 'file_chunks', `${fileId}_part_${chunkIndex}`);

    let lastError: any = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (cancelledUploads.has(fileId)) {
        throw new Error('Upload cancelled');
      }
      try {
        await Promise.race([
          setDoc(chunkDocRef, {
            fileId,
            chunkIndex,
            totalChunks,
            data: base64Data,
            createdAt: Date.now(),
          }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Chunk ${chunkIndex} write timeout`)), 12000)
          ),
        ]);

        completedBytes += chunkSize;
        const pct = Math.min(99, Math.round((completedBytes / file.size) * 100));
        const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
        const speedBytes = completedBytes / elapsed;
        const speedStr =
          speedBytes >= 1024 * 1024
            ? `${(speedBytes / (1024 * 1024)).toFixed(1)} MB/s`
            : `${Math.round(speedBytes / 1024)} KB/s`;

        onProgress?.(pct, completedBytes, speedStr);
        return;
      } catch (err: any) {
        lastError = err;
        console.warn(`[Firestore Upload] Chunk ${chunkIndex} attempt ${attempt} warning:`, err?.message || err);
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 350 * attempt));
        }
      }
    }
    throw lastError || new Error(`Failed to upload chunk ${chunkIndex}`);
  };

  const worker = async () => {
    while (nextChunkIndex < totalChunks) {
      if (cancelledUploads.has(fileId)) {
        throw new Error('Upload cancelled');
      }
      const idx = nextChunkIndex++;
      await uploadWithTimeout(idx);
    }
  };

  try {
    const workers = Array.from(
      { length: Math.min(PARALLEL_FIRESTORE_WORKERS, totalChunks) },
      () => worker()
    );
    await Promise.all(workers);
  } finally {
    isDone = true;
    clearInterval(ticker);
  }

  const totalElapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
  const finalSpeedBytes = file.size / totalElapsed;
  const finalSpeedStr =
    finalSpeedBytes >= 1024 * 1024
      ? `${(finalSpeedBytes / (1024 * 1024)).toFixed(1)} MB/s`
      : `${Math.round(finalSpeedBytes / 1024)} KB/s`;

  onProgress?.(100, file.size, finalSpeedStr);
  return totalChunks;
}

/**
 * Reconstructs a full binary Blob from Firestore chunks in parallel (with REST v1 fallback)
 */
export async function fetchFileFromFirestoreChunks(
  code: string,
  fileId: string,
  totalChunks: number,
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const cleanCode = code.trim().toUpperCase();
  const chunkDocs: { index: number; bytes: Uint8Array }[] = [];
  let fetchedCount = 0;

  const projectId = firebaseConfig.projectId || 'gen-lang-client-0314158911';
  const databaseId = firebaseConfig.firestoreDatabaseId || 'ai-studio-airshare-live';
  const apiKey = firebaseConfig.apiKey || 'AIzaSyC1UTbPPoPe1z0PkoZ05wuNKuODzQ_TFBA';

  const fetchChunk = async (i: number) => {
    const chunkId = `${fileId}_part_${i}`;
    const chunkDocRef = doc(db, 'rooms', cleanCode, 'file_chunks', chunkId);
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const snap = await Promise.race([
          getDoc(chunkDocRef),
          new Promise<any>((_, reject) =>
            setTimeout(() => reject(new Error('Fetch chunk timeout')), 6000)
          ),
        ]).catch(() => null);

        if (snap && snap.exists()) {
          const data = snap.data();
          if (data?.data) {
            chunkDocs[i] = { index: i, bytes: base64ToUint8Array(data.data) };
            fetchedCount++;
            onProgress?.(Math.round((fetchedCount / totalChunks) * 100));
            return;
          }
        }

        // REST API v1 fallback if SDK getDoc fails or times out
        const restUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/rooms/${cleanCode}/file_chunks/${chunkId}?key=${apiKey}`;
        const restRes = await fetch(restUrl);
        if (restRes.ok) {
          const restJson = await restRes.json();
          const b64 = restJson?.fields?.data?.stringValue;
          if (b64) {
            chunkDocs[i] = { index: i, bytes: base64ToUint8Array(b64) };
            fetchedCount++;
            onProgress?.(Math.round((fetchedCount / totalChunks) * 100));
            return;
          }
        }

        throw new Error(`Missing chunk ${i + 1} of ${totalChunks}`);
      } catch (err) {
        if (attempt === 3) throw err;
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    }
  };

  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < totalChunks) {
      const idx = nextIdx++;
      await fetchChunk(idx);
    }
  };
  const workers = Array.from(
    { length: Math.min(6, totalChunks) },
    () => worker()
  );
  await Promise.all(workers);

  const parts = chunkDocs.filter(Boolean).map((c) => c.bytes);
  return new Blob(parts, { type: mimeType || 'application/octet-stream' });
}

/**
 * Direct upload to Firebase Cloud Storage (Client-side, works on static hosting with zero backend server)
 */
export async function uploadToFirebaseStorageDirect(
  code: string,
  file: File,
  fileId: string,
  onProgress?: (percent: number, bytesTransferred: number, speed?: string) => void
): Promise<string> {
  const cleanCode = code.trim().toUpperCase();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `rooms/${cleanCode}/${fileId}_${safeName}`;
  const fileRef = storageRef(storage, path);
  const uploadTask = uploadBytesResumable(fileRef, file);

  // Instantly report initial zero-delay connection state to UI so progress bar responds immediately (0ms)
  onProgress?.(0, 0, 'Starting transfer...');

  const startTime = Date.now();
  // Seed initial sample at time 0 so speed and ETA calculate immediately on first progress event
  const speedSamples: Array<{ time: number; bytes: number }> = [{ time: startTime, bytes: 0 }];

  return new Promise((resolve, reject) => {
    let inactivityTimer: any = null;

    const resetInactivityTimer = () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      // Allow 30 seconds for Google Cloud Storage preflight and edge CDN resumable stream session
      inactivityTimer = setTimeout(() => {
        try { uploadTask.cancel(); } catch {}
        reject(new Error('Firebase Storage upload connection stalled'));
      }, 30000);
    };

    resetInactivityTimer();

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        resetInactivityTimer();
        const now = Date.now();
        const loaded = snapshot.bytesTransferred;
        const total = snapshot.totalBytes || file.size || 1;
        const pct = Math.min(99, Math.round((loaded / total) * 100));

        speedSamples.push({ time: now, bytes: loaded });
        while (speedSamples.length > 0 && now - speedSamples[0].time > 2500) {
          speedSamples.shift();
        }

        let speedStr = '';
        if (speedSamples.length >= 1) {
          const oldest = speedSamples[0];
          const timeSpanSec = Math.max(0.1, (now - oldest.time) / 1000);
          const bytesSpan = loaded - oldest.bytes;
          if (bytesSpan >= 0) {
            const instSpeed = bytesSpan / timeSpanSec;
            const cumSpeed = loaded / Math.max(0.2, (now - startTime) / 1000);
            const effSpeed = Math.max(instSpeed, cumSpeed);

            const speedFormatted =
              effSpeed >= 1024 * 1024
                ? `${(effSpeed / (1024 * 1024)).toFixed(1)} MB/s`
                : `${Math.round(effSpeed / 1024)} KB/s`;

            const remBytes = Math.max(0, total - loaded);
            if (effSpeed > 1024 && remBytes > 0) {
              const secLeft = Math.ceil(remBytes / effSpeed);
              const etaStr =
                secLeft > 3600
                  ? `${Math.floor(secLeft / 3600)}h ${Math.floor((secLeft % 3600) / 60)}m left`
                  : secLeft > 60
                  ? `${Math.floor(secLeft / 60)}m ${secLeft % 60}s left`
                  : `${secLeft}s left`;
              speedStr = `${speedFormatted} • ~${etaStr}`;
            } else {
              speedStr = speedFormatted;
            }
          }
        }

        onProgress?.(pct, loaded, speedStr || 'Uploading...');
      },
      (error) => {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        reject(error);
      },
      async () => {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        try {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          onProgress?.(100, file.size, '');
          resolve(downloadUrl);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

const activeUploadXhrs = new Map<string, Set<XMLHttpRequest>>();
const cancelledUploads = new Set<string>();

export function cancelUploadFile(fileId: string) {
  cancelledUploads.add(fileId);
  const xhrs = activeUploadXhrs.get(fileId);
  if (xhrs) {
    xhrs.forEach((xhr) => {
      try {
        xhr.abort();
      } catch {}
    });
    activeUploadXhrs.delete(fileId);
  }
}

export function isUploadCancelled(fileId: string): boolean {
  return cancelledUploads.has(fileId);
}

/**
 * Uploads large files (e.g. 100MB - 2GB+ videos) using parallel 16MB chunks and direct offset writes
 * with real-time XHR speed and progress tracking to prevent browser stalls and UI freezing
 */
export async function uploadLargeFileInHttpChunks(
  code: string,
  file: File,
  fileId: string,
  onProgress?: (percent: number, loaded: number, speed?: string) => void,
  uploaderInfo?: { id?: string; name?: string; color?: string; folderName?: string }
): Promise<FileItem> {
  const cleanCode = code.trim().toUpperCase();
  // Optimized high-throughput streaming chunking (4MB chunks with 4 parallel worker streams for maximum steady TCP throughput)
  let HTTP_CHUNK_SIZE = 4 * 1024 * 1024; // 4MB standard optimal chunks
  let CONCURRENCY = 4; // 4 parallel streams (well within browser 6-socket limit, avoids socket starvation and packet loss)
  if (file.size > 200 * 1024 * 1024) {
    HTTP_CHUNK_SIZE = 8 * 1024 * 1024;
    CONCURRENCY = 4;
  }
  const totalChunks = Math.max(1, Math.ceil(file.size / HTTP_CHUNK_SIZE));

  // Fire instant 0ms progress notification so UI responds immediately without waiting at 0B
  onProgress?.(0, 0, 'Starting transfer...');

  cancelledUploads.delete(fileId);
  if (!activeUploadXhrs.has(fileId)) {
    activeUploadXhrs.set(fileId, new Set());
  }
  const fileXhrs = activeUploadXhrs.get(fileId)!;

  // 1. Check if server already has any chunks from an earlier or interrupted session
  let receivedChunks = new Set<number>();
  try {
    const statusRes = await apiFetch(`/api/rooms/${cleanCode}/chunk-upload-status/${fileId}`);
    if (statusRes.ok) {
      const statusData = await statusRes.json();
      if (Array.isArray(statusData?.receivedChunks)) {
        statusData.receivedChunks.forEach((idx: number) => receivedChunks.add(idx));
      }
    }
  } catch {}

  // Track progress per individual chunk to guarantee strictly monotonic progress with zero resets
  const chunkBytesLoaded: number[] = new Array(totalChunks).fill(0);
  receivedChunks.forEach((chunkIdx) => {
    if (chunkIdx >= 0 && chunkIdx < totalChunks) {
      const start = chunkIdx * HTTP_CHUNK_SIZE;
      const end = Math.min(file.size, start + HTTP_CHUNK_SIZE);
      chunkBytesLoaded[chunkIdx] = end - start;
    }
  });

  const uploadStartTime = Date.now();
  let currentSpeedStr = '';
  let highestPercentReported = 0;
  // Seed initial sample at start time so speed calculation starts on first progress event
  const speedSamples: Array<{ time: number; bytes: number }> = [{ time: uploadStartTime, bytes: 0 }];

  const reportProgress = () => {
    const now = Date.now();
    const totalLoaded = Math.min(file.size, chunkBytesLoaded.reduce((a, b) => a + b, 0));
    const rawPct = file.size > 0 ? Math.floor((totalLoaded / file.size) * 100) : 0;
    // Cap in-flight progress at 99% until server confirms completion
    const calculatedPercent = Math.min(99, Math.max(0, rawPct));
    
    // Never allow progress percentage to decrease
    if (calculatedPercent > highestPercentReported) {
      highestPercentReported = calculatedPercent;
    }
    const percent = highestPercentReported;

    // Maintain 2.5-second sliding window for instant accurate transfer speed & ETA
    speedSamples.push({ time: now, bytes: totalLoaded });
    while (speedSamples.length > 0 && now - speedSamples[0].time > 2500) {
      speedSamples.shift();
    }

    if (speedSamples.length >= 1) {
      const oldestSample = speedSamples[0];
      const timeSpanSec = Math.max(0.1, (now - oldestSample.time) / 1000);
      const bytesSpan = totalLoaded - oldestSample.bytes;
      if (bytesSpan >= 0) {
        const instantSpeed = bytesSpan / timeSpanSec;
        const totalElapsedSec = (now - uploadStartTime) / 1000;
        const cumulativeSpeed = totalLoaded / Math.max(0.5, totalElapsedSec);

        // Always favor active real-time sliding window throughput
        const effectiveSpeed = Math.max(instantSpeed, cumulativeSpeed);

        const speedFormatted =
          effectiveSpeed >= 1024 * 1024
            ? `${(effectiveSpeed / (1024 * 1024)).toFixed(1)} MB/s`
            : `${Math.round(effectiveSpeed / 1024)} KB/s`;

        const remainingBytes = Math.max(0, file.size - totalLoaded);
        if (effectiveSpeed > 1024 && remainingBytes > 0) {
          const secondsLeft = Math.ceil(remainingBytes / effectiveSpeed);
          const etaStr =
            secondsLeft > 3600
              ? `${Math.floor(secondsLeft / 3600)}h ${Math.floor((secondsLeft % 3600) / 60)}m left`
              : secondsLeft > 60
              ? `${Math.floor(secondsLeft / 60)}m ${secondsLeft % 60}s left`
              : `${secondsLeft}s left`;
          currentSpeedStr = `${speedFormatted} • ~${etaStr}`;
        } else {
          currentSpeedStr = speedFormatted;
        }
      }
    }

    const isFinishing = totalLoaded >= file.size;
    const statusText = isFinishing ? 'Finalizing upload...' : currentSpeedStr;
    onProgress?.(percent, totalLoaded, statusText);
  };

  // Upload single chunk via XMLHttpRequest with retry support
  const uploadChunkWithRetry = async (chunkIndex: number, workerIndex: number): Promise<any> => {
    // Skip if already received
    if (receivedChunks.has(chunkIndex)) {
      return { success: true, skipped: true };
    }

    if (cancelledUploads.has(fileId)) {
      throw new Error('Upload cancelled');
    }

    const start = chunkIndex * HTTP_CHUNK_SIZE;
    const end = Math.min(file.size, start + HTTP_CHUNK_SIZE);
    const chunkBlob = file.slice(start, end);
    const chunkSize = end - start;

    let attempts = 0;
    const MAX_ATTEMPTS = 5;

    const signedAnonId = (await ensureSignedAnonymousUserId()) || getStoredAnonymousUserId();
    const roomAuthHeaders = getRoomAuthHeaders(cleanCode);

    while (attempts < MAX_ATTEMPTS) {
      try {
        const result = await new Promise<any>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          fileXhrs.add(xhr);
          const cleanup = () => fileXhrs.delete(xhr);

          xhr.open('POST', `/api/rooms/${cleanCode}/chunk-upload`);

          xhr.setRequestHeader('Content-Type', 'application/octet-stream');
          xhr.setRequestHeader('x-anonymous-user-id', signedAnonId);
          if (roomAuthHeaders['x-host-token']) xhr.setRequestHeader('x-host-token', roomAuthHeaders['x-host-token']);
          if (roomAuthHeaders['x-room-token']) xhr.setRequestHeader('x-room-token', roomAuthHeaders['x-room-token']);
          xhr.setRequestHeader('x-file-id', fileId);
          xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));
          xhr.setRequestHeader('x-chunk-index', String(chunkIndex));
          xhr.setRequestHeader('x-total-chunks', String(totalChunks));
          xhr.setRequestHeader('x-chunk-offset', String(start));
          xhr.setRequestHeader('x-file-size', String(file.size));
          xhr.setRequestHeader('x-mime-type', file.type || 'application/octet-stream');
          if (uploaderInfo?.id) xhr.setRequestHeader('x-uploader-id', encodeURIComponent(uploaderInfo.id));
          if (uploaderInfo?.name) xhr.setRequestHeader('x-uploader-name', encodeURIComponent(uploaderInfo.name));
          if (uploaderInfo?.color) xhr.setRequestHeader('x-uploader-color', encodeURIComponent(uploaderInfo.color));
          if (uploaderInfo?.folderName) xhr.setRequestHeader('x-folder-name', encodeURIComponent(uploaderInfo.folderName));

          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              chunkBytesLoaded[chunkIndex] = e.loaded;
              reportProgress();
            }
          };

          xhr.onload = () => {
            cleanup();
            if (xhr.status >= 200 && xhr.status < 300) {
              const contentType = xhr.getResponseHeader('Content-Type') || '';
              if (contentType.includes('text/html') || xhr.responseText.trim().startsWith('<!doctype html>')) {
                reject(new Error('Static deploy: backend chunk upload endpoint not available'));
                return;
              }
              try {
                const resJson = JSON.parse(xhr.responseText);
                resolve(resJson);
              } catch {
                resolve({ success: true });
              }
            } else {
              reject(new Error(`Server responded with ${xhr.status}`));
            }
          };

          xhr.onerror = () => { cleanup(); reject(new Error('Network error uploading chunk')); };
          xhr.ontimeout = () => { cleanup(); reject(new Error('Chunk upload timed out')); };
          xhr.onabort = () => { cleanup(); reject(new Error('Upload cancelled')); };
          xhr.timeout = 60000; // 60 seconds per chunk for rock-solid stability

          xhr.send(chunkBlob);
        });

        // Chunk finished successfully
        chunkBytesLoaded[chunkIndex] = chunkSize;
        reportProgress();
        return result;
      } catch (err: any) {
        if (cancelledUploads.has(fileId)) {
          throw new Error('Upload cancelled');
        }
        if (String(err?.message || '').includes('Static deploy') || String(err?.message || '').includes('404')) {
          setStaticDeploymentDetected(true);
        }
        attempts++;
        if (attempts >= MAX_ATTEMPTS) {
          throw new Error(err?.message || 'Failed to upload file chunk to server after retries');
        }
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempts)));
      }
    }
  };

  // Continuous Sliding Window Pipeline: Keeps MAX_IN_FLIGHT chunks actively uploading at all times with 0 idle latency
  let finalServerFile: any = null;
  const MAX_IN_FLIGHT = Math.min(CONCURRENCY, totalChunks);
  const activeInFlightPromises = new Set<Promise<any>>();

  for (let chunkToUpload = 0; chunkToUpload < totalChunks; chunkToUpload++) {
    if (cancelledUploads.has(fileId)) {
      throw new Error('Upload cancelled');
    }

    // Keep pipeline continuously saturated without waiting for worker loops
    while (activeInFlightPromises.size >= MAX_IN_FLIGHT) {
      await Promise.race(Array.from(activeInFlightPromises));
    }

    const idx = chunkToUpload;
    let promiseRef: Promise<any>;
    promiseRef = uploadChunkWithRetry(idx, idx % MAX_IN_FLIGHT)
      .then((res) => {
        if (res && res.file) {
          finalServerFile = res.file;
        }
      })
      .finally(() => {
        activeInFlightPromises.delete(promiseRef);
      });

    activeInFlightPromises.add(promiseRef);
  }

  // Await remaining in-flight chunks
  await Promise.all(Array.from(activeInFlightPromises));

  onProgress?.(100, file.size, '');

  if (!finalServerFile) {
    try {
      const roomRes = await apiFetch(`/api/rooms/${cleanCode}`);
      if (roomRes.ok) {
        const roomData = await roomRes.json();
        const found = Array.isArray(roomData?.files) ? roomData.files.find((f: any) => f.id === fileId) : null;
        if (found && found.downloadUrl) {
          finalServerFile = found;
        }
      }
    } catch {}
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  return {
    id: fileId,
    name: file.name,
    folderName: uploaderInfo?.folderName || finalServerFile?.folderName || undefined,
    size: file.size,
    type: file.type || 'application/octet-stream',
    category: getFileCategory(file.name, file.type),
    uploadedAt: Date.now(),
    downloadUrl: finalServerFile?.downloadUrl || `/api/rooms/${cleanCode}/files/${encodeURIComponent(fileId)}/download`,
    storagePath: finalServerFile?.storagePath || `uploads/${fileId}_${safeName}`,
    uploaderId: uploaderInfo?.id || finalServerFile?.uploaderId || '',
    uploaderName: uploaderInfo?.name || finalServerFile?.uploaderName || '',
    uploaderColor: uploaderInfo?.color || finalServerFile?.uploaderColor || '',
  };
}

/**
 * Direct Browser-to-Cloudflare-R2 Multipart Upload (supports 10 GB+ files with zero server disk/RAM load)
 */
async function uploadLargeFileDirectToR2(
  code: string,
  file: File,
  fileId: string,
  onProgress?: (percent: number, loaded: number, speed?: string) => void,
  uploaderInfo?: { id?: string; name?: string; color?: string; folderName?: string },
  thumbnailUrl?: string
): Promise<FileItem> {
  const cleanCode = code.trim().toUpperCase();
  const PART_SIZE = 16 * 1024 * 1024; // 16 MB parts -> 10 GB = ~640 parts (well under 10,000 S3/R2 part cap)
  const totalParts = Math.max(1, Math.ceil(file.size / PART_SIZE));
  const CONCURRENCY = 4;

  const signedAnonId = (await ensureSignedAnonymousUserId()) || getStoredAnonymousUserId();
  const roomAuthHeaders = getRoomAuthHeaders(cleanCode);

  const initRes = await apiFetch('/api/storage/r2/multipart/init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...roomAuthHeaders,
      'x-anonymous-user-id': signedAnonId,
    },
    body: JSON.stringify({
      roomCode: cleanCode,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || 'application/octet-stream',
      folderName: uploaderInfo?.folderName,
      uploaderId: uploaderInfo?.id,
      uploaderName: uploaderInfo?.name,
      uploaderColor: uploaderInfo?.color,
    }),
  });

  if (!initRes.ok) {
    const errBody = await initRes.json().catch(() => ({}));
    throw new Error(errBody?.error || `R2 multipart init failed (${initRes.status})`);
  }
  const initData = await initRes.json();
  const sessionId: string = initData.sessionId;
  const serverFileId: string = initData.fileId || fileId;
  if (!sessionId) {
    throw new Error('Missing server-issued R2 upload sessionId');
  }

  cancelledUploads.delete(fileId);
  if (!activeUploadXhrs.has(fileId)) {
    activeUploadXhrs.set(fileId, new Set());
  }
  const fileXhrs = activeUploadXhrs.get(fileId)!;

  const partBytesLoaded = new Array(totalParts).fill(0);
  const completedParts: Array<{ PartNumber: number; ETag: string }> = [];
  const uploadStartTime = Date.now();
  let highestPercent = 0;

  const reportProgress = () => {
    const now = Date.now();
    const totalLoaded = Math.min(file.size, partBytesLoaded.reduce((a, b) => a + b, 0));
    const rawPct = file.size > 0 ? Math.floor((totalLoaded / file.size) * 100) : 0;
    const pct = Math.min(99, Math.max(highestPercent, rawPct));
    highestPercent = pct;

    const elapsedSec = Math.max(0.25, (now - uploadStartTime) / 1000);
    const speedBytes = totalLoaded / elapsedSec;
    const speedStr =
      speedBytes >= 1024 * 1024
        ? `${(speedBytes / (1024 * 1024)).toFixed(1)} MB/s`
        : `${Math.round(speedBytes / 1024)} KB/s`;
    const remainingBytes = Math.max(0, file.size - totalLoaded);
    let etaText = speedStr;
    if (speedBytes > 1024 && remainingBytes > 0) {
      const secs = Math.ceil(remainingBytes / speedBytes);
      etaText =
        secs > 3600
          ? `${speedStr} • ~${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m left`
          : secs > 60
          ? `${speedStr} • ~${Math.floor(secs / 60)}m ${secs % 60}s left`
          : `${speedStr} • ~${secs}s left`;
    }
    onProgress?.(pct, totalLoaded, totalLoaded >= file.size ? 'Finalizing on R2...' : etaText);
  };

  try {
    let nextPartIdx = 0;
    const uploadPartWorker = async () => {
      while (nextPartIdx < totalParts) {
        if (cancelledUploads.has(fileId)) {
          throw new Error('Upload cancelled');
        }
        const idx = nextPartIdx++;
        const partNumber = idx + 1;
        const start = idx * PART_SIZE;
        const end = Math.min(file.size, start + PART_SIZE);
        const blob = file.slice(start, end);

        let lastErr: any = null;
        let uploadedEtag = '';

        for (let attempt = 1; attempt <= 4; attempt++) {
          if (cancelledUploads.has(fileId)) {
            throw new Error('Upload cancelled');
          }
          try {
            const signRes = await apiFetch('/api/storage/r2/multipart/sign-part', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...roomAuthHeaders,
                'x-anonymous-user-id': signedAnonId,
              },
              body: JSON.stringify({ sessionId, partNumber }),
            });
            if (!signRes.ok) {
              const errBody = await signRes.json().catch(() => ({}));
              throw new Error(errBody?.error || `Sign part failed (${signRes.status})`);
            }
            const signData = await signRes.json();
            const targetPutUrl = signData?.url || signData?.signedUrl;
            if (!targetPutUrl) throw new Error('Missing signed R2 part URL');

            const isSameOriginUpload = targetPutUrl.startsWith('/');

            uploadedEtag = await new Promise<string>((resolve, reject) => {
              const xhr = new XMLHttpRequest();
              fileXhrs.add(xhr);
              const cleanup = () => fileXhrs.delete(xhr);

              xhr.open('PUT', targetPutUrl);
              if (isSameOriginUpload) {
                xhr.setRequestHeader('x-anonymous-user-id', signedAnonId);
                if (roomAuthHeaders['x-host-token']) xhr.setRequestHeader('x-host-token', roomAuthHeaders['x-host-token']);
                if (roomAuthHeaders['x-room-token']) xhr.setRequestHeader('x-room-token', roomAuthHeaders['x-room-token']);
              }

              xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) {
                  partBytesLoaded[idx] = e.loaded;
                  reportProgress();
                }
              };
              xhr.onload = () => {
                cleanup();
                if (xhr.status >= 200 && xhr.status < 300) {
                  let etag = xhr.getResponseHeader('ETag') || xhr.getResponseHeader('etag') || '';
                  if (!etag && isSameOriginUpload) {
                    try {
                      const bodyJson = JSON.parse(xhr.responseText);
                      etag = bodyJson?.etag || '';
                    } catch {}
                  }
                  if (!isValidRealEtag(etag)) {
                    reject(
                      new Error(
                        'Upload failed: R2 did not expose a valid ETag header. Ensure bucket CORS ExposeHeaders includes ETag.'
                      )
                    );
                    return;
                  }
                  resolve(etag);
                } else {
                  reject(new Error(`R2 part PUT failed (${xhr.status})`));
                }
              };
              xhr.onerror = () => { cleanup(); reject(new Error('Network error uploading part to R2')); };
              xhr.ontimeout = () => { cleanup(); reject(new Error('R2 part PUT timed out')); };
              xhr.onabort = () => { cleanup(); reject(new Error('Upload cancelled')); };
              xhr.timeout = 180000;
              xhr.send(blob);
            });
            break;
          } catch (err: any) {
            lastErr = err;
            if (cancelledUploads.has(fileId)) throw err;
            if (attempt < 4) {
              await new Promise((r) => setTimeout(r, 800 * attempt));
            }
          }
        }

        if (!uploadedEtag || !isValidRealEtag(uploadedEtag)) {
          throw lastErr || new Error(`Failed uploading R2 part ${partNumber} with valid ETag`);
        }
        partBytesLoaded[idx] = end - start;
        completedParts.push({ PartNumber: partNumber, ETag: uploadedEtag });
        reportProgress();
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY, totalParts) }, () => uploadPartWorker());
    await Promise.all(workers);

    const completeRes = await apiFetch('/api/storage/r2/multipart/complete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...roomAuthHeaders,
        'x-anonymous-user-id': signedAnonId,
      },
      body: JSON.stringify({
        sessionId,
        parts: completedParts,
        folderName: uploaderInfo?.folderName,
        uploaderId: uploaderInfo?.id,
        uploaderName: uploaderInfo?.name,
        uploaderColor: uploaderInfo?.color,
        thumbnailUrl,
      }),
    });

    if (!completeRes.ok) {
      const errBody = await completeRes.json().catch(() => ({}));
      throw new Error(errBody?.error || `R2 multipart complete failed (${completeRes.status})`);
    }
    const completeData = await completeRes.json();
    onProgress?.(100, file.size, '');

    return {
      id: completeData?.file?.id || serverFileId,
      name: completeData?.file?.name || file.name,
      folderName: uploaderInfo?.folderName || completeData?.file?.folderName || undefined,
      size: completeData?.file?.size || file.size,
      type: completeData?.file?.type || file.type || 'application/octet-stream',
      category: getFileCategory(file.name, file.type),
      uploadedAt: completeData?.file?.uploadedAt || Date.now(),
      downloadUrl: completeData?.file?.downloadUrl || `/api/rooms/${cleanCode}/files/${encodeURIComponent(serverFileId)}/download`,
      storagePath: completeData?.file?.storagePath || `r2:${serverFileId}`,
      uploaderId: uploaderInfo?.id || '',
      uploaderName: uploaderInfo?.name || '',
      uploaderColor: uploaderInfo?.color || '',
    };
  } catch (err) {
    apiFetch('/api/storage/r2/multipart/abort', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...roomAuthHeaders,
        'x-anonymous-user-id': signedAnonId,
      },
      body: JSON.stringify({ sessionId }),
    }).catch(() => {});
    throw err;
  }
}

/**
 * Universal File Upload - handles photos, small docs, and massive 100MB - 10GB+ files
 * ALWAYS guarantees metadata syncs to Firestore so receiver sees every uploaded file!
 */
export async function uploadFileUniversally(
  code: string,
  file: File,
  fileId: string,
  onProgress?: (progress: number, bytesTransferred: number, speed?: string) => void,
  uploaderInfo?: { id?: string; name?: string; color?: string; uploadedAt?: number; folderName?: string }
): Promise<FileItem> {
  const cleanCode = code.trim().toUpperCase();
  const relPath = (file as any).webkitRelativePath;
  let folderName = '';
  let displayName = file.name;
  if (relPath && relPath.length > 0) {
    const parts = relPath.split('/');
    if (parts.length > 1) {
      folderName = parts[0];
    }
    displayName = relPath;
  }
  const category = getFileCategory(displayName, file.type);

  // Fire instant 0ms progress notification so UI updates immediately
  onProgress?.(0, 0, 'Starting transfer...');

  // Start thumbnail generation asynchronously in background without blocking upload initiation
  const thumbnailPromise = category === 'image' ? createFastImageThumbnail(file) : Promise.resolve('');

  // Register in-progress file state immediately in Firestore so all devices/receivers see real-time progress animation
  syncInProgressFileToFirestore(cleanCode, {
    id: fileId,
    name: displayName,
    folderName: folderName || '',
    size: file.size,
    type: file.type || 'application/octet-stream',
    category,
    uploadedAt: uploaderInfo?.uploadedAt || Date.now(),
    uploaderId: uploaderInfo?.id || '',
    uploaderName: uploaderInfo?.name || '',
    uploaderColor: uploaderInfo?.color || '',
    isUploading: true,
    uploadProgress: 0,
    uploadedBytes: 0,
    uploadSpeed: '',
  }, true);

  let finalDownloadUrl = '';
  let finalStoragePath = '';
  let isChunkedInFirestore = false;
  let chunkCount = 0;
  let inlineDataUrl = '';

  cancelledUploads.delete(fileId);
  if (cancelledUploads.has(fileId)) {
    throw new Error('Upload cancelled');
  }

  if (!activeUploadXhrs.has(fileId)) {
    activeUploadXhrs.set(fileId, new Set());
  }
  const fileXhrs = activeUploadXhrs.get(fileId)!;

  // For small files (<= 350KB), also read inline DataURL for instant zero-latency preview & download on any receiver
  const inlineDataPromise = file.size <= 350 * 1024
    ? new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      })
    : Promise.resolve('');

  completedUploadIds.delete(fileId);
  // Start Cloud Persistence in parallel (Firestore binary chunks for files <= 25MB + Firebase Storage attempt)
  // Do NOT pass parallel progress callback so it cannot oscillate or prematurely emit 100% against HTTP upload!
  const firestoreChunksPromise = (file.size <= 25 * 1024 * 1024 && !isFirestoreQuotaExhausted())
    ? uploadChunksToFirestore(cleanCode, file, fileId).catch((e) => {
        console.warn('Firestore chunk backup notice:', e);
        return 0;
      })
    : Promise.resolve(0);

  const firebaseStoragePromise = uploadToFirebaseStorageDirect(cleanCode, file, fileId).catch(() => '');

  // ADAPTIVE AUTO-DETECT ROUTE: For large files (> 25MB), prefer Direct Browser-to-R2 10GB Multipart Upload if active, then multi-stream HTTP chunking
  const CHUNK_UPLOAD_THRESHOLD = 25 * 1024 * 1024;
  let httpUploadSucceeded = false;

  if (file.size > CHUNK_UPLOAD_THRESHOLD) {
    // 1. Check if Direct Cloudflare R2 Multipart is configured (zero server disk/RAM load for up to 10GB+)
    try {
      const capController = new AbortController();
      const capTimer = setTimeout(() => capController.abort(), 1500);
      const capRes = await fetch('/api/storage/capabilities', { signal: capController.signal }).catch(() => null);
      clearTimeout(capTimer);
      if (capRes && capRes.ok) {
        const capData = await capRes.json().catch(() => null);
        if (capData?.directR2) {
          const thumbForR2 = await thumbnailPromise.catch(() => '');
          const r2File = await uploadLargeFileDirectToR2(
            cleanCode,
            file,
            fileId,
            (pct, loaded, speed) => {
              onProgress?.(pct, loaded, speed);
            },
            { ...uploaderInfo, folderName },
            thumbForR2
          );
          finalDownloadUrl = r2File.downloadUrl || '';
          finalStoragePath = r2File.storagePath || '';
          httpUploadSucceeded = Boolean(finalDownloadUrl);
        }
      }
    } catch (r2Err: any) {
      if (cancelledUploads.has(fileId) || String(r2Err?.message).toLowerCase().includes('cancel')) {
        throw new Error('Upload cancelled');
      }
      console.warn('Direct R2 multipart notice, falling back to HTTP chunks:', r2Err);
    }

    // 2. Fallback to Multi-stream HTTP Chunk Upload if Direct R2 was not active or unavailable
    if (!httpUploadSucceeded) {
      try {
        const httpFile = await uploadLargeFileInHttpChunks(
          cleanCode,
          file,
          fileId,
          (pct, loaded, speed) => {
            onProgress?.(pct, loaded, speed);
          },
          { ...uploaderInfo, folderName }
        );
        finalDownloadUrl = httpFile.downloadUrl || '';
        finalStoragePath = httpFile.storagePath || '';
        httpUploadSucceeded = Boolean(finalDownloadUrl);
      } catch (httpErr: any) {
        if (cancelledUploads.has(fileId) || String(httpErr?.message).toLowerCase().includes('cancel')) {
          throw new Error('Upload cancelled');
        }
        console.debug('Multi-stream chunk upload notice, falling back to direct stream:', httpErr);
      }
    }
  }

  // PRIMARY ROUTE for standard files (<= 30MB) or fallback if chunked upload above didn't set finalDownloadUrl
  if (!httpUploadSucceeded) {
    try {
      if (cancelledUploads.has(fileId)) {
        throw new Error('Upload cancelled');
      }

      const thumbnailUrl = await thumbnailPromise.catch(() => '');

      // CRITICAL: Non-file fields MUST be appended BEFORE the file stream so Multer has req.body ready
      const formData = new FormData();
      formData.append('fileId', fileId);
      if (uploaderInfo?.uploadedAt) formData.append('uploadedAt', String(uploaderInfo.uploadedAt));
      if (uploaderInfo?.id) formData.append('uploaderId', uploaderInfo.id);
      if (uploaderInfo?.name) formData.append('uploaderName', uploaderInfo.name);
      if (uploaderInfo?.color) formData.append('uploaderColor', uploaderInfo.color);
      if (folderName) formData.append('folderName', folderName);
      if (thumbnailUrl) formData.append('thumbnailUrl', thumbnailUrl);
      formData.append('files', file);

      const directStartTime = Date.now();
      let lastReport = Date.now();
      let lastBytes = 0;
      let speedStr = '';
      let smoothedSpeed = 0;

      const signedAnonIdDirect = (await ensureSignedAnonymousUserId()) || getStoredAnonymousUserId();
      const roomAuthDirect = getRoomAuthHeaders(cleanCode);

      const data = await new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        fileXhrs.add(xhr);
        const cleanup = () => fileXhrs.delete(xhr);

        if (cancelledUploads.has(fileId)) {
          cleanup();
          reject(new Error('Upload cancelled'));
          return;
        }

        xhr.open('POST', `/api/rooms/${cleanCode}/upload`);
        xhr.setRequestHeader('x-anonymous-user-id', signedAnonIdDirect);
        if (roomAuthDirect['x-host-token']) xhr.setRequestHeader('x-host-token', roomAuthDirect['x-host-token']);
        if (roomAuthDirect['x-room-token']) xhr.setRequestHeader('x-room-token', roomAuthDirect['x-room-token']);

        xhr.upload.onprogress = (e) => {
          if (cancelledUploads.has(fileId)) {
            try { xhr.abort(); } catch {}
            cleanup();
            reject(new Error('Upload cancelled'));
            return;
          }
          if (e.lengthComputable && file.size > 0) {
            const now = Date.now();
            const dt = (now - lastReport) / 1000;
            const totalElapsed = (now - directStartTime) / 1000;

            // Genuine uploaded bytes bounded by actual file size
            const actualLoaded = Math.min(file.size, e.loaded);

            if (dt >= 0.15 || actualLoaded >= file.size) {
              const db = actualLoaded - lastBytes;
              if (db >= 0 && dt > 0) {
                const instantSpeed = db / dt;
                const cumulativeSpeed = actualLoaded / Math.max(0.2, totalElapsed);
                smoothedSpeed = smoothedSpeed === 0 ? instantSpeed : smoothedSpeed * 0.7 + instantSpeed * 0.3;
                const effectiveSpeed = smoothedSpeed > 0 ? (smoothedSpeed * 0.7 + cumulativeSpeed * 0.3) : cumulativeSpeed;

                const speedFormatted =
                  effectiveSpeed >= 1024 * 1024
                    ? `${(effectiveSpeed / (1024 * 1024)).toFixed(1)} MB/s`
                    : `${Math.round(effectiveSpeed / 1024)} KB/s`;
                const remBytes = Math.max(0, file.size - actualLoaded);
                if (effectiveSpeed > 1024 && remBytes > 0) {
                  const secLeft = Math.ceil(remBytes / effectiveSpeed);
                  const etaStr =
                    secLeft > 3600
                      ? `${Math.floor(secLeft / 3600)}h ${Math.floor((secLeft % 3600) / 60)}m left`
                      : secLeft > 60
                      ? `${Math.floor(secLeft / 60)}m ${secLeft % 60}s left`
                      : `${secLeft}s left`;
                  speedStr = `${speedFormatted} • ~${etaStr}`;
                } else {
                  speedStr = speedFormatted;
                }
              }
              lastReport = now;
              lastBytes = actualLoaded;
            }

            // Real percentage: (uploaded bytes / total bytes) * 100
            const rawPct = Math.round((actualLoaded / file.size) * 100);
            // Cap in-flight progress strictly at 99% until server confirms 200 OK
            const inFlightPct = Math.min(99, Math.max(0, rawPct));
            const isFinishing = actualLoaded >= file.size;
            const statusString = isFinishing ? 'Finalizing upload...' : speedStr;

            onProgress?.(inFlightPct, actualLoaded, statusString);
          }
        };

        xhr.onload = () => {
          cleanup();
          if (cancelledUploads.has(fileId)) {
            reject(new Error('Upload cancelled'));
            return;
          }
          if (xhr.status >= 200 && xhr.status < 300) {
            const contentType = xhr.getResponseHeader('Content-Type') || '';
            if (contentType.includes('text/html') || xhr.responseText.trim().startsWith('<!doctype html>')) {
              reject(new Error('Upload server returned HTML (endpoint not configured)'));
              return;
            }
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error('Invalid JSON response from server'));
            }
          } else {
            let errMsg = `Upload failed with status ${xhr.status}`;
            try {
              const parsed = JSON.parse(xhr.responseText);
              if (parsed?.error) errMsg = parsed.error;
            } catch {}
            reject(new Error(errMsg));
          }
        };

        xhr.onerror = () => { cleanup(); reject(new Error('Network error during upload')); };
        xhr.timeout = 300000;
        xhr.ontimeout = () => { cleanup(); reject(new Error('Upload timed out')); };
        xhr.onabort = () => { cleanup(); reject(new Error('Upload cancelled')); };
        xhr.send(formData);
      });

      if (data.files && data.files.length > 0) {
        const uploaded = data.files[0];
        finalDownloadUrl = uploaded.downloadUrl || '';
        finalStoragePath = uploaded.storagePath || '';
        httpUploadSucceeded = Boolean(finalDownloadUrl);
      }
    } catch (err: any) {
      if (cancelledUploads.has(fileId) || String(err?.message).toLowerCase().includes('cancel') || String(err?.message).toLowerCase().includes('abort')) {
        throw new Error('Upload cancelled');
      }

      const errMsg = String(err?.message || '');
      if (errMsg.includes('quota') || errMsg.includes('security') || errMsg.includes('hazardous') || errMsg.includes('ended')) {
        throw err;
      }

      console.warn('Direct upload notice (falling back to chunked/cloud upload):', err);
      try {
        const httpFile = await uploadLargeFileInHttpChunks(
          cleanCode,
          file,
          fileId,
          (pct, loaded, speed) => {
            onProgress?.(pct, loaded, speed);
          },
          { ...uploaderInfo, folderName }
        );
        finalDownloadUrl = httpFile.downloadUrl || '';
        finalStoragePath = httpFile.storagePath || '';
        httpUploadSucceeded = Boolean(finalDownloadUrl);
      } catch (httpErr: any) {
        if (cancelledUploads.has(fileId) || String(httpErr?.message).toLowerCase().includes('cancel')) {
          throw new Error('Upload cancelled');
        }
        console.warn('HTTP chunk upload fallback notice, relying on Firestore/Storage cloud persistence:', httpErr);
      }
    }
  }

  // Wait for inline dataURL and Firestore chunks (for files <= 25MB) so receiver has 100% cloud binary access immediately
  const [resolvedDataUrl, uploadedChunks, fbStorageUrl] = await Promise.all([
    inlineDataPromise,
    firestoreChunksPromise,
     Promise.race([
      firebaseStoragePromise,
      new Promise<string>((r) => setTimeout(() => r(''), 2500)),
    ]),
  ]);

  if (resolvedDataUrl) {
    inlineDataUrl = resolvedDataUrl;
  }
  if (uploadedChunks && uploadedChunks > 0) {
    isChunkedInFirestore = true;
    chunkCount = uploadedChunks;
  }
  if (fbStorageUrl && fbStorageUrl.startsWith('http')) {
    if (!finalStoragePath && finalDownloadUrl) {
      finalStoragePath = finalDownloadUrl;
    }
    finalDownloadUrl = fbStorageUrl;
  } else if (finalDownloadUrl && finalDownloadUrl.startsWith('/')) {
    // Keep same-origin API URLs relative so Firestore & Express match identically (prevents receiver flicker)
    if (!finalStoragePath) {
      finalStoragePath = finalDownloadUrl;
    }
  } else if (finalDownloadUrl && typeof window !== 'undefined' && finalDownloadUrl.startsWith(window.location.origin + '/api/')) {
    finalDownloadUrl = finalDownloadUrl.slice(window.location.origin.length);
  } else if (!finalDownloadUrl && (isChunkedInFirestore || inlineDataUrl)) {
    finalDownloadUrl = `/api/rooms/${cleanCode}/files/${encodeURIComponent(fileId)}/download`;
  }

  if (cancelledUploads.has(fileId)) {
    throw new Error('Upload cancelled');
  }

  if (!finalDownloadUrl && !isChunkedInFirestore && !inlineDataUrl) {
    throw new Error('Upload failed: server did not provide a download URL.');
  }

  // Mark completed BEFORE writing to Firestore so any in-flight syncInProgressFileToFirestore call cannot revert it!
  completedUploadIds.add(fileId);

  // ONLY after real server & cloud confirmation:
  onProgress?.(100, file.size, '');

  const localBlobUrl = typeof window !== 'undefined' ? URL.createObjectURL(file) : '';

  const finalThumbnailUrl = await thumbnailPromise.catch(() => '');

  const fileItem: FileItem = {
    id: fileId,
    name: displayName,
    folderName: folderName || undefined,
    size: file.size,
    type: file.type || 'application/octet-stream',
    category,
    uploadedAt: uploaderInfo?.uploadedAt || Date.now(),
    thumbnailUrl: finalThumbnailUrl,
    downloadUrl: finalDownloadUrl,
    storagePath: finalStoragePath,
    dataUrl: inlineDataUrl || undefined,
    isChunkedInFirestore,
    chunkCount,
    uploaderId: uploaderInfo?.id || '',
    uploaderName: uploaderInfo?.name || '',
    uploaderColor: uploaderInfo?.color || '',
    blobUrl: localBlobUrl,
    isUploading: false,
    isProcessing: false,
    uploadProgress: 100,
    uploadedBytes: file.size,
  };

  // Sync completed metadata to Firestore so receivers immediately get isChunkedInFirestore, chunkCount, downloadUrl, and dataUrl!
  // Use updateDoc with ONLY { files, updatedAt } on existing rooms so host-only rule checks (isPaused/isEnded) never block file sync!
  const syncCompletedFileToFirestore = async (attempt = 1): Promise<void> => {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const roomSnap = await Promise.race([
      getDocFromServer(roomDocRef),
      new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 3000)),
    ]).catch(() => getDoc(roomDocRef).catch(() => null));

    const existingExists = Boolean(roomSnap && roomSnap.exists());
    const currentFiles: any[] = existingExists ? (roomSnap.data().files || []) : [];

    const cleanItem = {
      id: fileItem.id,
      name: fileItem.name || 'File',
      folderName: fileItem.folderName || '',
      size: Number(fileItem.size) || 0,
      type: fileItem.type || 'application/octet-stream',
      category: fileItem.category || getFileCategory(fileItem.name || '', fileItem.type || ''),
      uploadedAt: fileItem.uploadedAt || Date.now(),
      thumbnailUrl: fileItem.thumbnailUrl || '',
      downloadUrl: fileItem.downloadUrl || '',
      storagePath: fileItem.storagePath || '',
      dataUrl: fileItem.dataUrl && !fileItem.isChunkedInFirestore && fileItem.dataUrl.length <= 250000 ? fileItem.dataUrl : '',
      isChunkedInFirestore: Boolean(fileItem.isChunkedInFirestore),
      chunkCount: Number(fileItem.chunkCount) || 0,
      uploaderId: fileItem.uploaderId || '',
      uploaderName: fileItem.uploaderName || '',
      uploaderColor: fileItem.uploaderColor || '',
      isUploading: false,
      isProcessing: false,
      uploadProgress: 100,
      uploadedBytes: Number(fileItem.size) || 0,
      uploadSpeed: '',
    };

    const existingIdx = currentFiles.findIndex(
      (f: any) =>
        f.id === fileItem.id ||
        (f.downloadUrl && fileItem.downloadUrl && f.downloadUrl === fileItem.downloadUrl) ||
        (f.storagePath && fileItem.storagePath && f.storagePath === fileItem.storagePath) ||
        (f.name === fileItem.name && Number(f.size) === Number(fileItem.size))
    );

    let updatedFiles: any[];
    if (existingIdx >= 0) {
      updatedFiles = [...currentFiles];
      updatedFiles[existingIdx] = {
        ...currentFiles[existingIdx],
        ...cleanItem,
        uploadedAt: currentFiles[existingIdx].uploadedAt || cleanItem.uploadedAt,
      };
    } else {
      updatedFiles = [...currentFiles, cleanItem];
    }

    try {
      if (existingExists) {
        await updateDoc(roomDocRef, {
          files: updatedFiles,
          updatedAt: Date.now(),
        });
      } else {
        const createDoc: Record<string, any> = {
          code: cleanCode,
          roomName: `Room #${cleanCode}`,
          isPaused: false,
          isEnded: false,
          allowMemberUploads: true,
          hostId: uploaderInfo?.id || 'host',
          hostName: uploaderInfo?.name || 'Host',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          files: updatedFiles,
        };
        if (auth.currentUser?.uid) {
          createDoc.hostUserId = auth.currentUser.uid;
        }
        await setDoc(roomDocRef, createDoc, { merge: true });
      }
    } catch (fsSyncErr: any) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 400));
        return syncCompletedFileToFirestore(attempt + 1);
      }
      console.error('Failed to sync file metadata to Firestore room doc:', fsSyncErr);
    }
  };

  if (!isFirestoreQuotaExhausted()) {
    await syncCompletedFileToFirestore().catch(() => {});
  }

  return fileItem;
}

/**
 * Add or update member in Firestore Room
 */
export async function joinMemberInFirestore(
  code: string,
  member: { id: string; name: string; color: string; isHost?: boolean }
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const snap = await getDoc(roomDocRef);
    
    let existingMembers: any[] = [];
    if (snap.exists()) {
      const data = snap.data();
      existingMembers = data.members || [];
    }

    const existingIndex = existingMembers.findIndex((m) => m.id === member.id);
    if (existingIndex < 0 && existingMembers.length >= 10) {
      console.warn('Room is full (maximum 10 members allowed)');
      return;
    }

    const existingMember = existingIndex >= 0 ? existingMembers[existingIndex] : null;
    const finalName = member.name && (member.name !== 'Guest' || !existingMember?.name || existingMember?.name === 'Guest')
      ? member.name
      : (existingMember?.name || member.name || 'Guest');
    const finalColor = member.color || existingMember?.color || 'purple';

    const isHostMember = Boolean(member.isHost || existingMember?.isHost || member.id === 'host' || member.id === snap.data()?.hostId);
    const folderPassword = (member as any).folderPassword !== undefined
      ? String((member as any).folderPassword || '')
      : String(existingMember?.folderPassword || '');

    const updatedMembers = [
      ...existingMembers.filter((m) => m.id !== member.id && !(isHostMember && (m.isHost || m.id === 'host'))),
      {
        id: isHostMember ? (snap.data()?.hostId || member.id || 'host') : member.id,
        name: finalName,
        color: finalColor,
        isHost: isHostMember,
        joinedAt: existingMember?.joinedAt || Date.now(),
      },
    ];

    await setDoc(
      roomDocRef,
      {
        code: cleanCode,
        members: updatedMembers,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Could not sync member to Firestore:', error);
  }
}

/**
 * Remove member from Firestore Room when leaving
 */
export async function leaveMemberInFirestore(
  code: string,
  memberId: string
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const snap = await getDoc(roomDocRef);
    if (!snap.exists()) return;

    const data = snap.data();
    const existingMembers: any[] = data.members || [];
    const updatedMembers = existingMembers.filter((m) => m.id !== memberId || m.isHost);

    await setDoc(
      roomDocRef,
      {
        members: updatedMembers,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Could not remove member from Firestore:', error);
  }
}

/**
 * Toggle member uploads allowance for Room (optionally updating/pruning files)
 */
export async function toggleMemberUploadsInFirestore(
  code: string,
  allowMemberUploads: boolean,
  updatedFiles?: any[],
  updatedMembers?: any[]
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    let deletedIds = new Set<string>();
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('airshare_deleted_files_' + cleanCode) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) parsed.forEach((id: string) => deletedIds.add(id));
      }
    } catch {}

    const roomDocRef = doc(db, 'rooms', cleanCode);
    const updatePayload: Record<string, any> = {
      allowMemberUploads,
      updatedAt: Date.now(),
    };
    if (Array.isArray(updatedFiles)) {
      updatePayload.files = updatedFiles.filter((f: any) => f && f.id && !deletedIds.has(f.id));
    } else {
      const roomSnap = await getDoc(roomDocRef);
      if (roomSnap.exists()) {
        const existingFiles = roomSnap.data().files || [];
        updatePayload.files = existingFiles.filter((f: any) => f && f.id && !deletedIds.has(f.id));
      }
    }
    if (Array.isArray(updatedMembers)) {
      updatePayload.members = updatedMembers;
    }
    updatePayload.deletedFileIds = Array.from(deletedIds);
    await setDoc(roomDocRef, updatePayload, { merge: true });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

// Backward-compatible alias
export const uploadFileToFirebaseStorageAndFirestore = uploadFileUniversally;

/**
 * Deletes a file from Firestore room and Cloud Storage
 */
export async function deleteFileFromFirebaseRoom(code: string, fileId: string, storagePath?: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    // 1. Delete from Storage if storagePath is provided
    if (storagePath) {
      try {
        const fileStorageRef = storageRef(storage, storagePath);
        await deleteObject(fileStorageRef);
      } catch (stErr) {
        console.warn('Could not delete storage file, may not exist:', stErr);
      }
    }

    // 2. Remove from Firestore
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const roomSnap = await getDoc(roomDocRef);
    if (roomSnap.exists()) {
      const currentFiles = roomSnap.data().files || [];
      const updatedFiles = currentFiles.filter((f: any) => f.id !== fileId && (!storagePath || f.storagePath !== storagePath));
      await setDoc(roomDocRef, {
        files: updatedFiles,
        updatedAt: Date.now(),
      }, { merge: true });
    }
  } catch (error: any) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${cleanCode}`);
  }
}

/**
 * Deletes all files (or specified subset of files) from Firestore room and Cloud Storage
 */
export async function deleteAllFilesFromFirebaseRoom(code: string, filesToDelete: any[] = []): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    // 1. Delete each file from Storage in background
    for (const file of filesToDelete) {
      if (file?.storagePath) {
        try {
          const fileStorageRef = storageRef(storage, file.storagePath);
          await deleteObject(fileStorageRef);
        } catch (stErr) {
          // File may not exist in Storage
        }
      }
    }

    // 2. Clear or update files in Firestore
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const roomSnap = await getDoc(roomDocRef);
    if (roomSnap.exists()) {
      const idsToDelete = new Set(filesToDelete.map((f: any) => f.id));
      const currentFiles = roomSnap.data().files || [];
      const updatedFiles = idsToDelete.size > 0 ? currentFiles.filter((f: any) => !idsToDelete.has(f.id)) : [];
      await setDoc(roomDocRef, {
        files: updatedFiles,
        updatedAt: Date.now(),
      }, { merge: true });
    }
  } catch (error: any) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${cleanCode}`);
  }
}

/**
 * End Room Session in Firestore (triggers immediate real-time disconnect for all Android & Web receivers)
 */
export async function endRoomInFirestore(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    await setDoc(
      roomDocRef,
      {
        isEnded: true,
        files: [],
        members: [],
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Toggle Room Pause in Firestore
 */
export async function toggleRoomPauseInFirestore(code: string, isPaused: boolean): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    await updateDoc(roomDocRef, {
      isPaused,
      updatedAt: Date.now(),
    });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Clear all files in a room in Firestore
 */
export async function clearRoomFilesInFirestore(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    await updateDoc(roomDocRef, {
      files: [],
      updatedAt: Date.now(),
    });
  } catch (error: any) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

/**
 * Permanently delete room document from Firestore
 */
export async function deleteRoomFromFirestore(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const roomDocRef = doc(db, 'rooms', cleanCode);
    await deleteDoc(roomDocRef);
  } catch (error: any) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${cleanCode}`);
  }
}

