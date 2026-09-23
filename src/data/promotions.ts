export interface CampaignSchedule {
  durationHours: number; // e.g., 24, 72, 168, 336, 720, or custom
  durationLabel: string;
  startDate: number;
  endDate: number;
  cpmRate: number; // Cost per 1000 impressions in USD
  budgetType: 'daily' | 'total';
  dailyBudget: number;
  totalBudget: number;
  targetImpressions: number;
  estimatedClicks: number;
  currency: string;
  shareOfVoice: '100% Full Takeover' | '50% Co-Flight' | '25% Standard Rotation';
}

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
  };
  ctaText: string;
  ctaLink: string;
  accentColor?: string;
  accentBg?: string;
  badge: string;
  imageUrl: string;
  isUserCreated?: boolean;
  status?: 'active' | 'paused' | 'scheduled' | 'expired';
  impressions?: number;
  clicks?: number;
  createdAt?: number;
  plan?: 'starter' | 'growth' | 'takeover' | 'custom';
  schedule?: CampaignSchedule;
  specs?: {
    medium: string;
    curatedBy: string;
    edition: string;
  };
  promoOffer?: string;
  brandLogo?: string;
}

export interface FlightOption {
  id: string;
  label: string;
  shortLabel: string;
  hours: number;
  cpm: number;
  recommendedDailyBudget: number;
  description: string;
  badge?: string;
  shareOfVoice: '100% Full Takeover' | '50% Co-Flight' | '25% Standard Rotation';
}

export const FLIGHT_DURATION_OPTIONS: FlightOption[] = [
  {
    id: 'flight_24h',
    label: '24 Hours (Flash Takeover)',
    shortLabel: '24 Hours',
    hours: 24,
    cpm: 14.0,
    recommendedDailyBudget: 350,
    description: 'High-impact 1-day product drops, event announcements, or single-day launches.',
    badge: 'FLASH LAUNCH',
    shareOfVoice: '100% Full Takeover',
  },
  {
    id: 'flight_3d',
    label: '3 Days (Weekend Surge)',
    shortLabel: '3 Days',
    hours: 72,
    cpm: 12.0,
    recommendedDailyBudget: 280,
    description: 'Captures weekend high-volume creator file transfers and peak digital workflows.',
    shareOfVoice: '100% Full Takeover',
  },
  {
    id: 'flight_7d',
    label: '7 Days (Weekly Sprint)',
    shortLabel: '7 Days',
    hours: 168,
    cpm: 9.8,
    recommendedDailyBudget: 200,
    description: 'The standard WeTransfer full-flight duration. Delivers maximum brand recall and continuous CTR.',
    badge: 'MOST POPULAR',
    shareOfVoice: '100% Full Takeover',
  },
  {
    id: 'flight_14d',
    label: '14 Days (Bi-Weekly Domination)',
    shortLabel: '14 Days',
    hours: 336,
    cpm: 8.2,
    recommendedDailyBudget: 175,
    description: 'Sustained presence across two full workweeks for enterprise software, luxury, or automotive.',
    shareOfVoice: '100% Full Takeover',
  },
  {
    id: 'flight_30d',
    label: '30 Days (Monthly Brand Partner)',
    shortLabel: '30 Days',
    hours: 720,
    cpm: 6.8,
    recommendedDailyBudget: 150,
    description: 'Long-term partnership with exclusive rotation and priority brand spotlight placement.',
    badge: 'BEST VALUE',
    shareOfVoice: '100% Full Takeover',
  },
  {
    id: 'flight_custom',
    label: 'Custom Flight & Budget',
    shortLabel: 'Custom',
    hours: 48,
    cpm: 10.0,
    recommendedDailyBudget: 100,
    description: 'Set your own custom hours and daily budget limit tailored to your exact marketing goals.',
    shareOfVoice: '100% Full Takeover',
  },
];

export interface WallpaperPreset {
  id: string;
  name: string;
  category: string;
  imageUrl: string;
  previewUrl: string;
  recommendedColor: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'preset-cyber-neon',
    name: 'Cyberpunk Shibuya Nocturne',
    category: 'Digital & Gaming',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#f43f5e',
  },
  {
    id: 'preset-nordic-brutalist',
    name: 'Nordic Monolith & Coast',
    category: 'Architecture & Design',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#38bdf8',
  },
  {
    id: 'preset-hyper-space',
    name: 'Azure Coast & Serene Waters',
    category: 'Nature & Serenity',
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#0ea5e9',
  },
  {
    id: 'preset-alpine-mist',
    name: 'Bernese Alpine Ridge',
    category: 'Outdoor & Nature',
    imageUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#10b981',
  },
  {
    id: 'preset-luxury-automotive',
    name: 'Gran Turismo Hypercar Sunset',
    category: 'Automotive & Luxury',
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#e11d48',
  },
  {
    id: 'preset-minimal-modern-studio',
    name: 'Minimalist Industrial Loft',
    category: 'Product & Fashion',
    imageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#8b5cf6',
  },
  {
    id: 'preset-abstract-flow',
    name: 'Iridescent Kinetic Fluid',
    category: 'Art & Culture',
    imageUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2000&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#ec4899',
  },
];

export const INITIAL_PROMOTION_CAMPAIGNS: PromotionCampaign[] = [
  {
    id: 'brand-polestar-electric',
    title: 'Polestar 4: SUV Coupé Reimagined',
    subtitle: '100% Electric Performance with zero rear-window aerodynamics',
    sponsorOrArtist: 'Polestar Automotive',
    category: 'Automotive & Tech',
    tagline: 'Pure electric performance meets Scandinavian minimalism.',
    description:
      'Engineered without compromise. The Polestar 4 introduces high-definition camera rearview tech, 544 horsepower dual-motor acceleration, and an eco-conscious interior woven from recycled PET polymers.',
    author: {
      name: 'Polestar Design Team',
      handle: '@polestarcars',
      location: 'Gothenburg, Sweden',
      role: 'Official Brand Partner',
    },
    ctaText: 'Book VIP Test Drive',
    ctaLink: 'https://www.polestar.com',
    accentColor: '#38bdf8', // sky-400
    accentBg: 'rgba(56, 189, 248, 0.15)',
    badge: 'SPONSORED',
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=2000&auto=format&fit=crop',
    status: 'active',
    impressions: 142800,
    clicks: 11450,
    plan: 'takeover',
    promoOffer: 'Exclusive: 0% APR Financing + Free Home Wallbox Charger',
    specs: {
      medium: 'Full-Screen Wallpaper Takeover',
      curatedBy: 'AirShare Brand Partnerships',
      edition: 'Q1 Global Campaign',
    },
  },
  {
    id: 'studio-monolith',
    title: 'Hasselblad 907X: Medium Format Mastery',
    subtitle: 'Monolith & Mist: Arctic Brutalism monograph by Freja Lindqvist',
    sponsorOrArtist: 'Hasselblad × Studio Monolith',
    category: 'Creative Tech & Imaging',
    tagline: '50-megapixel medium-format sensor in the world’s most compact body.',
    description:
      'Captured across 14 remote fjord installations over three winters, Monolith & Mist documents how stark brutalist structures age under freezing Atlantic squalls. Shot exclusively on the Hasselblad 907X 50C.',
    author: {
      name: 'Freja Lindqvist & Hasselblad',
      handle: '@hasselblad',
      location: 'Gothenburg & Oslo',
      role: 'Global Creative Ambassador',
    },
    ctaText: 'Explore Camera & Prints',
    ctaLink: 'https://www.hasselblad.com',
    accentColor: '#0ea5e9', // sky-500
    accentBg: 'rgba(14, 165, 233, 0.15)',
    badge: 'BRAND PARTNER',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2000&auto=format&fit=crop',
    status: 'active',
    impressions: 89400,
    clicks: 6820,
    plan: 'growth',
    promoOffer: 'Save $500 on 907X Anniversary Kit with code AIRSHARE500',
    specs: {
      medium: 'Medium Format Film & Digital (Hasselblad 907X)',
      curatedBy: 'AirShare Creative Collective',
      edition: 'Fall / Winter 2025',
    },
  },
  {
    id: 'tokyo-cyber-twilight',
    title: 'Sony Cinema Line FX3: Nocturnal Tokyo',
    subtitle: 'Full-frame low-light cinematic performance in Shibuya Midnight',
    sponsorOrArtist: 'Sony Alpha & Cinema Line',
    category: 'Film & Digital Cinema',
    tagline: 'Expanded ISO up to 409,600 with dual base ISO 800/12800.',
    description:
      'An intimate visual narrative capturing the electric stillness between 2 AM and sunrise in Tokyo. Sato captures hyper-crisp neon dynamics with 15+ stops of dynamic range on the Sony FX3.',
    author: {
      name: 'Kenji Sato',
      handle: '@sonyalpha',
      location: 'Tokyo, Japan',
      role: 'Sony Artisan of Imagery',
    },
    ctaText: 'Discover Sony FX3 Cinema',
    ctaLink: 'https://electronics.sony.com',
    accentColor: '#f43f5e', // rose-500
    accentBg: 'rgba(244, 63, 94, 0.15)',
    badge: 'FEATURED AD',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=2000&auto=format&fit=crop',
    status: 'active',
    impressions: 112000,
    clicks: 9400,
    plan: 'growth',
    promoOffer: 'Complimentary 160GB CFexpress Type A card on camera purchase',
    specs: {
      medium: 'Sony Full-Frame FX3 & GM Master Lenses',
      curatedBy: 'AirShare NightLab',
      edition: 'Vol. IX · Neon Horizons',
    },
  },
  {
    id: 'deep-cosmos-lumina',
    title: 'Aman Sanctuary: Azure Coast Retreats',
    subtitle: 'Private Mediterranean clifftop villas & pristine crystal coves',
    sponsorOrArtist: 'Aman Luxury Resorts & Hotels',
    category: 'Luxury Travel & Escapes',
    tagline: 'Peace, seclusion, and unmatched coastal serenity.',
    description:
      'Immerse in the breathtaking serenity of untouched coastal waters. Indulge in private infinity pool pavilions, holistic wellness therapies, and Michelin-caliber Mediterranean dining overlooking dawn tides.',
    author: {
      name: 'Aman Curated Escapes',
      handle: '@aman',
      location: 'Mallorca & Porto Heli',
      role: 'Luxury Hospitality Partner',
    },
    ctaText: 'Reserve Private Villa',
    ctaLink: 'https://www.aman.com',
    accentColor: '#0ea5e9', // sky-500
    accentBg: 'rgba(14, 165, 233, 0.15)',
    badge: 'SPONSORED',
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=2000&auto=format&fit=crop',
    status: 'active',
    impressions: 74500,
    clicks: 5310,
    plan: 'starter',
    promoOffer: 'Summer 2025 Bookings: $300 Spa & Dining Experience Credit Included',
    specs: {
      medium: 'Cinematic Full-Frame Capture',
      curatedBy: 'AirShare Luxury Collection',
      edition: 'Coastal Horizons 2025',
    },
  },
  {
    id: 'alpine-silent-ridge',
    title: 'Patagonia: Alpine Glacial Conservation',
    subtitle: 'Bernese Oberland alpine ridge expedition & climate stewardship',
    sponsorOrArtist: 'Patagonia Action Works',
    category: 'Eco & Sustainability',
    tagline: '100% of profits dedicated to preserving wild places.',
    description:
      'Shot on solo alpine ascents with carbon-neutral backcountry gear. This campaign raises awareness for glacial retreat across Central Europe, directly funding the Alpine Climate Defense coalition.',
    author: {
      name: 'Patagonia Environmental Collective',
      handle: '@patagonia',
      location: 'Ventura, CA & Bern, Switzerland',
      role: 'Certified B Corp Partner',
    },
    ctaText: 'Support Alpine Conservation',
    ctaLink: 'https://www.patagonia.com',
    accentColor: '#10b981', // emerald-500
    accentBg: 'rgba(16, 185, 129, 0.15)',
    badge: 'ECO SPONSOR',
    imageUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2000&auto=format&fit=crop',
    status: 'active',
    impressions: 65100,
    clicks: 4890,
    plan: 'starter',
    promoOffer: 'Every donation matched 1:1 by Patagonia Action Works',
    specs: {
      medium: 'High altitude panoramic film',
      curatedBy: 'AirShare Eco Initiative',
      edition: 'Alpine Chronicle 2025',
    },
  },
];

export const PROMOTION_CAMPAIGNS = INITIAL_PROMOTION_CAMPAIGNS;

// Local storage key for custom user campaigns
const CAMPAIGNS_STORAGE_KEY = 'airshare_custom_campaigns_v1';

export function getSavedUserCampaigns(): PromotionCampaign[] {
  try {
    const raw = localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveUserCampaign(campaign: PromotionCampaign): PromotionCampaign[] {
  const existing = getSavedUserCampaigns();
  const updated = [campaign, ...existing.filter((c) => c.id !== campaign.id)];
  try {
    localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Could not persist campaign locally:', err);
  }
  return updated;
}

export function deleteUserCampaign(campaignId: string): PromotionCampaign[] {
  const existing = getSavedUserCampaigns();
  const updated = existing.filter((c) => c.id !== campaignId);
  try {
    localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}

export function getAllActiveCampaigns(): PromotionCampaign[] {
  const userCampaigns = getSavedUserCampaigns().filter((c) => c.status !== 'paused');
  return [...userCampaigns, ...INITIAL_PROMOTION_CAMPAIGNS];
}

