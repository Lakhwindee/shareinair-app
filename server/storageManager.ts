import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs';
import path from 'path';

export interface StorageConfig {
  provider: 'local' | 'cloudflare_r2';
  // Cloudflare R2 / S3 credentials
  accountId?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  bucketName?: string;
  publicUrl?: string; // Optional custom domain or worker URL (e.g. https://files.yourdomain.com)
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

// Load saved config if present
try {
  if (fs.existsSync(CONFIG_FILE)) {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    currentStorageConfig = { ...currentStorageConfig, ...parsed };
  }
} catch (e) {
  console.warn('[Storage] Could not load stored storage config:', e);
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
  } catch (e) {
    console.error('[Storage] Error saving storage config to disk:', e);
  }
  cachedS3Client = null; // Re-initialize client if config changed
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
 * Upload a local file to Cloudflare R2 bucket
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

    // Return public URL or direct download URL
    if (currentStorageConfig.publicUrl) {
      const base = currentStorageConfig.publicUrl.replace(/\/+$/, '');
      return `${base}/${encodeURIComponent(storageKey)}`;
    }

    // Generate signed download URL (valid for 24 hours) or API proxy
    return `/api/storage/r2/download/${encodeURIComponent(storageKey)}`;
  } catch (err) {
    console.error('[Storage] Cloudflare R2 upload error:', err);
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
 * Generate a short-lived presigned PUT URL for a single multipart part (16 MB slice)
 */
export async function signR2MultipartPart(storageKey: string, uploadId: string, partNumber: number): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;

  const command = new UploadPartCommand({
    Bucket: currentStorageConfig.bucketName,
    Key: storageKey,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return await getSignedUrl(client, command, { expiresIn: 3600 });
}

/**
 * Complete an R2 multipart upload after all parts have been uploaded directly from the browser
 */
export async function completeR2MultipartUpload(
  storageKey: string,
  uploadId: string,
  parts: Array<{ PartNumber: number; ETag: string }>
): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;

  const sortedParts = [...parts]
    .sort((a, b) => a.PartNumber - b.PartNumber)
    .map((p) => ({
      PartNumber: Number(p.PartNumber),
      ETag: p.ETag,
    }));

  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
      UploadId: uploadId,
      MultipartUpload: { Parts: sortedParts },
    })
  );

  if (currentStorageConfig.publicUrl) {
    const base = currentStorageConfig.publicUrl.replace(/\/+$/, '');
    return `${base}/${storageKey.split('/').map(encodeURIComponent).join('/')}`;
  }
  return `/api/storage/r2/download/${encodeURIComponent(storageKey)}`;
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
    console.warn('[Storage] R2 abort multipart notice:', err);
  }
}

/**
 * Get presigned download or inline-stream URL from R2
 */
export async function getR2DownloadUrl(storageKey: string, fileName?: string, inline = false): Promise<string | null> {
  const client = getR2Client();
  if (!client || !currentStorageConfig.bucketName) return null;

  try {
    const dispositionType = inline ? 'inline' : 'attachment';
    const command = new GetObjectCommand({
      Bucket: currentStorageConfig.bucketName,
      Key: storageKey,
      ResponseContentDisposition: fileName ? `${dispositionType}; filename="${encodeURIComponent(fileName)}"` : undefined,
    });
    // 24 hours expiry
    return await getSignedUrl(client, command, { expiresIn: 86400 });
  } catch (err) {
    console.error('[Storage] R2 get signed URL error:', err);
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
    console.error('[Storage] Cloudflare R2 delete error:', err);
    return false;
  }
}

/**
 * Test R2 connection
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

    // Test write tiny heartbeat
    const testKey = `_test_healthcheck_${Date.now()}.txt`;
    await testClient.send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: testKey,
      Body: 'AirShare R2 Connection Successful',
    }));

    // Cleanup test key
    try {
      await testClient.send(new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: testKey,
      }));
    } catch {}

    return { success: true, message: 'Cloudflare R2 connected successfully! Zero egress bandwidth active.' };
  } catch (err: any) {
    return { success: false, message: `R2 connection failed: ${err.message || String(err)}` };
  }
}
