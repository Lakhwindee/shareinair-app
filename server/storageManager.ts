import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs';
import path from 'path';
import { isInlineSafeMime, isValidEtag, sanitizeFilename } from './securityUtils.ts';

export interface StorageConfig {
  provider: 'local' | 'cloudflare_r2';
  // Cloudflare R2 / S3 credentials
  accountId?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  bucketName?: string;
  publicUrl?: string; // Optional custom domain or worker URL
  autoDeleteDays?: number; // Automatic expiration in days (e.g. 1, 3, 7 days)
  p2pEnabled?: boolean;
}

const CONFIG_FILE = path.join(process.cwd(), 'uploads', 'storage_engine_config.json');

// Default config loaded from environment variables or stored settings
let currentStorageConfig: StorageConfig = {
  provider: (process.env.STORAGE_PROVIDER as any) === 'cloudflare_r2' ? 'cloudflare_r2' : 'local',
  accountId: process.env.R2_ACCOUNT_ID || '',
  accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  bucketName: process.env.R2_BUCKET_NAME || 'airshare-files',
  publicUrl: process.env.R2_PUBLIC_URL || '',
  autoDeleteDays: Number(process.env.FILE_AUTO_DELETE_DAYS) || 3,
  p2pEnabled: true,
};

// Load saved config if present (env vars take precedence for secrets if set)
try {
  if (fs.existsSync(CONFIG_FILE)) {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    currentStorageConfig = {
      ...parsed,
      ...currentStorageConfig,
      provider: process.env.STORAGE_PROVIDER ? currentStorageConfig.provider : (parsed.provider || currentStorageConfig.provider),
      accountId: process.env.R2_ACCOUNT_ID || parsed.accountId || '',
      accessKeyId: process.env.R2_ACCESS_KEY_ID || parsed.accessKeyId || '',
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || parsed.secretAccessKey || '',
      bucketName: process.env.R2_BUCKET_NAME || parsed.bucketName || 'airshare-files',
      publicUrl: process.env.R2_PUBLIC_URL || parsed.publicUrl || '',
      autoDeleteDays: Number(process.env.FILE_AUTO_DELETE_DAYS) || Number(parsed.autoDeleteDays) || 3,
      p2pEnabled: parsed.p2pEnabled !== undefined ? Boolean(parsed.p2pEnabled) : true,
    };
  }
} catch {
  console.warn('[Storage] Could not load stored storage config');
}

export function getStorageConfig(): StorageConfig {
  return { ...currentStorageConfig };
}

export function updateStorageConfig(newConfig: Partial<StorageConfig>): StorageConfig {
  currentStorageConfig = { ...currentStorageConfig, ...newConfig };
  try {
    const dir = path.dirname(CONFIG_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(currentStorageConfig, null, 2));
  } catch {
    console.error('[Storage] Error saving storage config to disk');
  }
  cachedS3Client = null;
  return { ...currentStorageConfig };
}

let cachedS3Client: S3Client | null = null;

function getR2Client(): S3Client | null {
  if (cachedS3Client) return cachedS3Client;
  if (!currentStorageConfig.accountId || !currentStorageConfig.accessKeyId || !currentStorageConfig.secretAccessKey) {
    return null;
  }
  const endpoint = `https://${currentStorageConfig.accountId}.r2.cloudflarestorage.com`;
  cachedS3Client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId: currentStorageConfig.accessKeyId,
      secretAccessKey: currentStorageConfig.secretAccessKey,
    },
  });
  return cachedS3Client;
}

/**
 * Upload a local file to Cloudflare R2 bucket.
 * Always returns the storageKey on success (downloads must go through authorized room routes).
 */
export async function uploadToCloudflareR2(localFilePath: string, storageKey: string, mimeType: string): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) {
    return null;
  }

  try {
    const fileStream = fs.createReadStream(localFilePath);
    const command = new PutObjectCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
      Body: fileStream,
      ContentType: mimeType || 'application/octet-stream',
    });

    await client.send(command);
    return storageKey;
  } catch (err) {
    console.error('[Storage] Cloudflare R2 upload error:', err instanceof Error ? err.message : 'Upload failed');
    return null;
  }
}

export function isR2Configured(): boolean {
  return Boolean(
    currentStorageConfig.provider === 'cloudflare_r2' &&
      currentStorageConfig.accountId &&
      currentStorageConfig.accessKeyId &&
      currentStorageConfig.secretAccessKey &&
      currentStorageConfig.bucketName
  );
}

/**
 * Initialize a direct-to-R2 S3 multipart upload (supports 10 GB+ files without touching server disk)
 */
export async function initR2MultipartUpload(storageKey: string, mimeType: string): Promise<{ uploadId: string; key: string } | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName || currentStorageConfig.provider !== 'cloudflare_r2') {
    return null;
  }

  const command = new CreateMultipartUploadCommand({
    Bucket: currentStorageConfig.bucketName,
    Key: storageKey,
    ContentType: mimeType || 'application/octet-stream',
  });
  const res = await client.send(command);
  if (!res.UploadId) return null;
  return { uploadId: res.UploadId, key: storageKey };
}

/**
 * Generate a short-lived presigned PUT URL (15 min) for a single validated multipart part (1..10000)
 */
export async function signR2MultipartPart(storageKey: string, uploadId: string, partNumber: number): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
    throw new Error('Part number must be an integer between 1 and 10000.');
  }

  const command = new UploadPartCommand({
    Bucket: currentStorageConfig.bucketName,
    Key: storageKey,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return await getSignedUrl(client, command, { expiresIn: 900 });
}

/**
 * List uploaded multipart parts directly from R2 to cross-verify part numbers, sizes, and ETags
 */
export async function listR2MultipartParts(
  storageKey: string,
  uploadId: string
): Promise<Array<{ PartNumber: number; ETag: string; Size: number }>> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return [];

  const collected: Array<{ PartNumber: number; ETag: string; Size: number }> = [];
  let marker: string | undefined;

  do {
    const res = await client.send(
      new ListPartsCommand({
        Bucket: currentStorageConfig.bucketName,
        Key: storageKey,
        UploadId: uploadId,
        PartNumberMarker: marker,
      })
    );
    if (Array.isArray(res.Parts)) {
      for (const p of res.Parts) {
        if (p.PartNumber && p.ETag) {
          collected.push({
            PartNumber: p.PartNumber,
            ETag: p.ETag,
            Size: Number(p.Size || 0),
          });
        }
      }
    }
    marker = res.IsTruncated ? res.NextPartNumberMarker : undefined;
  } while (marker);

  return collected;
}

/**
 * Inspect actual completed object metadata (size, content-type, ETag) in R2
 */
export async function headR2Object(storageKey: string): Promise<{ size: number; contentType?: string; etag?: string } | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;
  try {
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: currentStorageConfig.bucketName,
        Key: storageKey,
      })
    );
    return {
      size: Number(res.ContentLength || 0),
      contentType: res.ContentType,
      etag: res.ETag,
    };
  } catch {
    return null;
  }
}

/**
 * Complete an R2 multipart upload after validating part numbers and ETags
 */
export async function completeR2MultipartUpload(
  storageKey: string,
  uploadId: string,
  parts: Array<{ PartNumber: number; ETag: string }>
): Promise<{ storageKey: string; actualSize: number } | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;

  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 10000) {
    throw new Error('Invalid multipart parts list.');
  }

  const seenParts = new Set<number>();
  const sortedParts = [...parts]
    .sort((a, b) => a.PartNumber - b.PartNumber)
    .map((p) => {
      const pn = Number(p.PartNumber);
      if (!Number.isInteger(pn) || pn < 1 || pn > 10000 || seenParts.has(pn)) {
        throw new Error(`Invalid or duplicate part number: ${p.PartNumber}`);
      }
      if (!isValidEtag(p.ETag)) {
        throw new Error(`Invalid ETag format for part ${pn}`);
      }
      seenParts.add(pn);
      return {
        PartNumber: pn,
        ETag: p.ETag.trim(),
      };
    });

  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
      UploadId: uploadId,
      MultipartUpload: { Parts: sortedParts },
    })
  );

  // Verify actual stored object size via HeadObjectCommand
  const head = await headR2Object(storageKey);
  return {
    storageKey,
    actualSize: head ? head.size : -1,
  };
}

/**
 * Abort an incomplete R2 multipart upload so partial parts are cleaned up
 */
export async function abortR2MultipartUpload(storageKey: string, uploadId: string): Promise<void> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return;
  try {
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: currentStorageConfig.bucketName,
        Key: storageKey,
        UploadId: uploadId,
      })
    );
  } catch (err) {
    console.warn('[Storage] R2 abort multipart notice:', err instanceof Error ? err.message : 'Abort failed');
  }
}

/**
 * Get short-lived (5 minute) presigned download or inline-stream URL from R2.
 * Only called AFTER strict room membership & authorization verification.
 */
export async function getR2DownloadUrl(
  storageKey: string,
  fileName?: string,
  inline = false,
  mimeType?: string,
  expiresInSeconds = 300
): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;

  try {
    const safeName = fileName ? sanitizeFilename(fileName) : undefined;
    const safeMime = mimeType && isInlineSafeMime(mimeType) ? mimeType : 'application/octet-stream';
    const allowInline = Boolean(inline && mimeType && isInlineSafeMime(mimeType));
    const dispositionType = allowInline ? 'inline' : 'attachment';
    const ttl = Math.min(900, Math.max(60, expiresInSeconds));

    const command = new GetObjectCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
      ResponseContentDisposition: safeName
        ? `${dispositionType}; filename="${safeName.replace(/"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
        : dispositionType,
      ResponseContentType: allowInline ? safeMime : 'application/octet-stream',
    });

    return await getSignedUrl(client, command, { expiresIn: ttl });
  } catch (err) {
    console.error('[Storage] R2 get signed URL error:', err instanceof Error ? err.message : 'Sign failed');
    return null;
  }
}

/**
 * Delete file from Cloudflare R2
 */
export async function deleteFromCloudflareR2(storageKey: string): Promise<boolean> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return false;

  try {
    const command = new DeleteObjectCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
    });
    await client.send(command);
    return true;
  } catch (err) {
    console.error('[Storage] Cloudflare R2 delete error:', err instanceof Error ? err.message : 'Delete failed');
    return false;
  }
}

/**
 * Test R2 connection (Super Admin only)
 */
export async function testR2Connection(config: StorageConfig): Promise<{ success: boolean; message: string }> {
  try {
    if (!config.accountId || !config.accessKeyId || !config.secretAccessKey || !config.bucketName) {
      return { success: false, message: 'Missing Account ID, Access Key ID, Secret Access Key, or Bucket Name' };
    }
    const testClient = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    const testKey = `_test_healthcheck_${Date.now()}.txt`;
    await testClient.send(
      new PutObjectCommand({
        Bucket: config.bucketName,
        Key: testKey,
        Body: 'ShareInAir R2 Connection Successful',
      })
    );

    try {
      await testClient.send(
        new DeleteObjectCommand({
          Bucket: config.bucketName,
          Key: testKey,
        })
      );
    } catch {}

    return { success: true, message: 'Cloudflare R2 connected successfully! Zero egress bandwidth active.' };
  } catch (err: any) {
    return { success: false, message: `R2 connection failed: ${err?.message || 'Connection error'}` };
  }
}
