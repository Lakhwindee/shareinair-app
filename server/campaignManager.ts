import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const ADMIN_DATA_DIR = path.join(UPLOADS_DIR, 'admin_meta');
const CAMPAIGNS_DIR = path.join(UPLOADS_DIR, 'campaigns');

if (!fs.existsSync(ADMIN_DATA_DIR)) {
  fs.mkdirSync(ADMIN_DATA_DIR, { recursive: true });
}
if (!fs.existsSync(CAMPAIGNS_DIR)) {
  fs.mkdirSync(CAMPAIGNS_DIR, { recursive: true });
}

const CAMPAIGNS_FILE = path.join(ADMIN_DATA_DIR, 'campaigns.json');

export interface PromotionCampaign {
  id: string;
  title: string;
  subtitle: string;
  sponsorOrArtist: string;
  category: string;
  tagline: string;
  description: string;
  author: {
    name: string;
    handle: string;
    location: string;
    role: string;
    avatarUrl?: string;
  };
  ctaText: string;
  ctaLink: string;
  badge?: string;
  imageUrl: string;
  isUserCreated?: boolean;
  status: 'active' | 'paused' | 'pending_approval' | 'rejected';
  paymentStatus?: 'paid' | 'pending' | 'failed';
  paymentDetails?: {
    transactionId: string;
    amount: number;
    currency: string;
    paymentMethod: string;
    paidAt: number;
  };
  impressions: number;
  clicks: number;
  createdAt: number;
  plan?: string;
  schedule?: {
    durationHours: number;
    durationLabel: string;
    startDate: number;
    endDate: number;
    cpmRate: number;
    budgetType: string;
    dailyBudget: number;
    totalBudget: number;
    targetImpressions: number;
    estimatedClicks: number;
    currency: string;
    shareOfVoice: string;
  };
  specs?: {
    medium: string;
    curatedBy: string;
    edition: string;
  };
}

// Default initial curated campaigns
const DEFAULT_INITIAL_CAMPAIGNS: PromotionCampaign[] = [
  {
    id: 'campaign-alpine-glow',
    title: 'Alpine Glow & Emerald Lake',
    subtitle: 'High-Altitude Wilderness Collection',
    sponsorOrArtist: 'National Park Photography Collective',
    category: 'Nature & Wilderness',
    tagline: 'Discover the untamed majesty of glacial mountain ranges.',
    description: 'Captured during the golden hour in the Canadian Rockies. This panoramic photograph celebrates untouched wilderness, glacial crystal waters, and pristine mountain air.',
    author: {
      name: 'Elena Rostova',
      handle: '@elenarostova',
      location: 'Banff National Park, Canada',
      role: 'Master Landscape Artist',
    },
    ctaText: 'Explore Collection',
    ctaLink: 'https://unsplash.com',
    badge: 'CURATED SPOTLIGHT',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 4890,
    clicks: 342,
    createdAt: 1718000000000,
    specs: {
      medium: 'Medium Format Digital Capture (8K)',
      curatedBy: 'AirShare Editorial Board',
      edition: 'Official Launch Showcase',
    },
  },
  {
    id: 'campaign-aurora-borealis',
    title: 'Arctic Aurora & Glacial Fjords',
    subtitle: 'Northern Skies Astronomy Project',
    sponsorOrArtist: 'Nordic Light Observatory',
    category: 'Celestial & Arctic',
    tagline: 'Solar winds colliding with the Earth’s magnetosphere.',
    description: 'A mesmerizing dance of vibrant green and violet geomagnetic light cascading over snow-dusted Lofoten peaks. An emblem of nocturnal solitude and awe.',
    author: {
      name: 'Magnus Lindholm',
      handle: '@magnus_arctic',
      location: 'Tromsø, Norway',
      role: 'Astrophotographer & Polar Guide',
    },
    ctaText: 'View Sky Almanac',
    ctaLink: 'https://unsplash.com',
    badge: 'EDITORIAL CHOICE',
    imageUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 6120,
    clicks: 521,
    createdAt: 1718100000000,
    specs: {
      medium: 'Long-Exposure Astro Photography (30s @ f/1.4)',
      curatedBy: 'AirShare Editorial Board',
      edition: 'Aurora Series Vol. 1',
    },
  },
  {
    id: 'campaign-kyoto-pagoda',
    title: 'Kyoto Golden Hour Pagoda',
    subtitle: 'Heritage & Sacred Spaces Series',
    sponsorOrArtist: 'Kyoto Cultural Heritage Guild',
    category: 'Culture & Architecture',
    tagline: 'Timeless spiritual stillness surrounded by Japanese maple foliage.',
    description: 'Centuries of contemplation echoed through traditional woodwork, tiled eaves, and autumn hues. A tribute to harmony between handcrafted design and natural landscape.',
    author: {
      name: 'Kenji Takahashi',
      handle: '@kenji_kyoto',
      location: 'Higashiyama, Kyoto, Japan',
      role: 'Heritage Architect & Photographer',
    },
    ctaText: 'Discover Kyoto Stories',
    ctaLink: 'https://unsplash.com',
    badge: 'CULTURAL HERITAGE',
    imageUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 3950,
    clicks: 298,
    createdAt: 1718200000000,
    specs: {
      medium: 'Leica Summilux Prime Capture',
      curatedBy: 'AirShare Editorial Board',
      edition: 'Sacred Architecture Portfolio',
    },
  },
];

let campaignsStore: PromotionCampaign[] = [];

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data) as T;
    }
  } catch (e) {
    console.warn(`Could not read ${filePath}:`, e);
  }
  return fallback;
}

function safeWriteJson<T>(filePath: string, data: T): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.warn(`Could not write ${filePath}:`, e);
  }
}

export function initCampaignStore(): void {
  campaignsStore = safeReadJson<PromotionCampaign[]>(CAMPAIGNS_FILE, []);
  
  if (!campaignsStore || campaignsStore.length === 0) {
    campaignsStore = [...DEFAULT_INITIAL_CAMPAIGNS];
    safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  } else {
    // Repair any campaigns that might have had broken/empty imageUrls
    let repaired = false;
    for (const c of campaignsStore) {
      if (!c.imageUrl || c.imageUrl.trim() === '') {
        c.imageUrl = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop';
        repaired = true;
      }
    }
    if (repaired) {
      safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
    }
  }
}

const DEFAULT_HOUSE_IDS = new Set([
  'campaign-alpine-glow',
  'campaign-aurora-borealis',
  'campaign-kyoto-pagoda',
  'brand-alpine-emerald',
  'brand-aurora-borealis',
  'brand-kyoto-pagoda',
  'brand-santorini-aegean',
  'brand-cyber-tokyo',
  'brand-cosmic-milkyway',
  'test-flight-1',
]);

export function isHouseCampaign(c: PromotionCampaign): boolean {
  if (!c || !c.id) return false;
  if (DEFAULT_HOUSE_IDS.has(c.id)) return true;
  if (c.id.startsWith('admin-house-') || c.id.startsWith('house-') || c.id.startsWith('test-')) return true;
  if (c.isUserCreated !== true) return true;
  return false;
}

export function getAllCampaigns(): PromotionCampaign[] {
  if (campaignsStore.length === 0) {
    initCampaignStore();
  }
  return campaignsStore;
}

export function getUserCampaigns(): PromotionCampaign[] {
  return getAllCampaigns().filter((c) => c.isUserCreated === true && !isHouseCampaign(c) && !c.id.startsWith('test-'));
}

export function getHouseCampaigns(): PromotionCampaign[] {
  return getAllCampaigns().filter((c) => isHouseCampaign(c));
}

export function saveCampaign(campaign: PromotionCampaign): PromotionCampaign[] {
  if (!campaign.imageUrl || campaign.imageUrl.trim() === '') {
    campaign.imageUrl = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop';
  }
  
  const existingIdx = campaignsStore.findIndex((c) => c.id === campaign.id);
  if (existingIdx >= 0) {
    campaignsStore[existingIdx] = { ...campaignsStore[existingIdx], ...campaign };
  } else {
    campaignsStore.unshift(campaign);
  }
  
  safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  return campaignsStore;
}

export function deleteCampaign(id: string): PromotionCampaign[] {
  campaignsStore = campaignsStore.filter((c) => c.id !== id);
  safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  return campaignsStore;
}

export function updateCampaignStatus(
  id: string,
  status: 'active' | 'paused' | 'pending_approval' | 'rejected'
): PromotionCampaign | null {
  const item = campaignsStore.find((c) => c.id === id);
  if (!item) return null;
  item.status = status;
  safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  return item;
}

export function recordImpression(id: string): void {
  const item = campaignsStore.find((c) => c.id === id);
  if (item) {
    item.impressions = (item.impressions || 0) + 1;
    safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  }
}

export function recordClick(id: string): void {
  const item = campaignsStore.find((c) => c.id === id);
  if (item) {
    item.clicks = (item.clicks || 0) + 1;
    safeWriteJson(CAMPAIGNS_FILE, campaignsStore);
  }
}

const campaignVisualsMemoryCache = new Map<string, { buffer: Buffer; mimeType: string }>();

export function getCachedVisual(filename: string): { buffer: Buffer; mimeType: string } | undefined {
  return campaignVisualsMemoryCache.get(filename);
}

/**
 * Save an uploaded visual file and return its permanent public URL (/uploads/campaigns/...)
 * Automatically converts iPhone HEIC/HEIF photos to high-compatibility universal JPEG.
 */
export async function saveUploadedVisual(buffer: Buffer, originalName?: string, mimeType?: string): Promise<string> {
  const isHeic = 
    originalName?.toLowerCase().endsWith('.heic') || 
    originalName?.toLowerCase().endsWith('.heif') ||
    mimeType?.includes('heic') ||
    mimeType?.includes('heif');

  if (isHeic) {
    try {
      const convertedBuffer = await sharp(buffer).jpeg({ quality: 92 }).toBuffer();
      const filename = `ad_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.jpg`;
      const targetPath = path.join(CAMPAIGNS_DIR, filename);
      fs.writeFileSync(targetPath, convertedBuffer);
      campaignVisualsMemoryCache.set(filename, { buffer: convertedBuffer, mimeType: 'image/jpeg' });
      return `/uploads/campaigns/${filename}`;
    } catch (err) {
      console.warn('Could not convert HEIC with sharp, saving original buffer:', err);
    }
  }

  const detectedMime = mimeType?.includes('png')
    ? 'image/png'
    : mimeType?.includes('webp')
    ? 'image/webp'
    : 'image/jpeg';

  const ext = mimeType?.includes('png')
    ? '.png'
    : mimeType?.includes('webp')
    ? '.webp'
    : path.extname(originalName || '.jpg').toLowerCase() || '.jpg';
    
  const filename = `ad_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const targetPath = path.join(CAMPAIGNS_DIR, filename);
  
  fs.writeFileSync(targetPath, buffer);
  campaignVisualsMemoryCache.set(filename, { buffer, mimeType: detectedMime });
  
  return `/uploads/campaigns/${filename}`;
}

export async function saveUploadedVisualBase64(base64Data: string, originalName?: string): Promise<string> {
  const matches = base64Data.match(/^data:image\/([a-zA-Z0-9+\/.-]+);base64,(.+)$/) || base64Data.match(/^data:(.+);base64,(.+)$/);
  const rawBase64 = matches ? matches[2] : base64Data.replace(/^data:.*;base64,/, '');
  const buffer = Buffer.from(rawBase64, 'base64');
  
  let mimeType = 'image/jpeg';
  if (matches && matches[1]) {
    mimeType = `image/${matches[1]}`;
  }
  
  return saveUploadedVisual(buffer, originalName, mimeType);
}
