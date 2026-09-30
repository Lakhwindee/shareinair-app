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
    id: 'preset-alpine-glow',
    name: 'Alpine Glow & Emerald Lake',
    category: 'Nature & Wilderness',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#38bdf8',
  },
  {
    id: 'preset-aurora-borealis',
    name: 'Arctic Aurora & Glacial Fjords',
    category: 'Celestial & Arctic',
    imageUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#34d399',
  },
  {
    id: 'preset-kyoto-pagoda',
    name: 'Kyoto Golden Hour Pagoda',
    category: 'Culture & Architecture',
    imageUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#f97316',
  },
  {
    id: 'preset-santorini-aegean',
    name: 'Santorini Cliffside & Aegean Sea',
    category: 'Travel & Escapes',
    imageUrl: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#0ea5e9',
  },
  {
    id: 'preset-tokyo-cyber-twilight',
    name: 'Tokyo Neon Nocturne & Rain',
    category: 'Cyberpunk & Urban',
    imageUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#f43f5e',
  },
  {
    id: 'preset-cosmic-milkyway',
    name: 'Deep Cosmos & Milky Way Peaks',
    category: 'Space & Astro Photography',
    imageUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#a855f7',
  },
  {
    id: 'preset-modern-villa',
    name: 'Modernist Villa & Horizon Pool',
    category: 'Architecture & Design',
    imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#60a5fa',
  },
  {
    id: 'preset-tropical-turquoise',
    name: 'Turquoise Cove & Ocean Reef',
    category: 'Nature & Serenity',
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#06b6d4',
  },
  {
    id: 'preset-abstract-fluid',
    name: 'Iridescent Kinetic Fluid Silk',
    category: 'Art & Culture',
    imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#ec4899',
  },
  {
    id: 'preset-luxury-automotive',
    name: 'Gran Turismo Hypercar Sunset',
    category: 'Automotive & Luxury',
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=85&w=2560&auto=format&fit=crop',
    previewUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=400&auto=format&fit=crop',
    recommendedColor: '#e11d48',
  },
];

export const INITIAL_PROMOTION_CAMPAIGNS: PromotionCampaign[] = [
  {
    id: 'brand-alpine-emerald',
    title: 'Dolomites & Alpine Wilderness',
    subtitle: 'Majestic morning mist and pristine emerald glacial reflections',
    sponsorOrArtist: 'National Geographic Expeditions',
    category: 'Nature & Exploration',
    tagline: 'Pure untamed wilderness captured in breathtaking morning light.',
    description:
      'Captured during first light across the high alpine lakes of the Dolomites. Experience the stillness of mountain waters mirroring towering limestone peaks beneath soft golden cloudscapes.',
    author: {
      name: 'Luca Moretti',
      handle: '@lucamoretti_photo',
      location: 'Dolomites, South Tyrol',
      role: 'Alpine Expedition Photographer',
    },
    ctaText: 'Explore Expedition Gallery',
    ctaLink: 'https://www.nationalgeographic.com/expeditions',
    accentColor: '#38bdf8', // sky-400
    accentBg: 'rgba(56, 189, 248, 0.15)',
    badge: 'CURATED ARTWORK',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 168400,
    clicks: 14200,
    plan: 'takeover',
    promoOffer: 'Exclusive 4K Fine Art Wall Prints & 2025 Expedition Pass',
    specs: {
      medium: 'Full-Frame Medium Format Capture',
      curatedBy: 'AirShare Editorial Showcase',
      edition: 'Alpine Horizons · Vol. I',
    },
  },
  {
    id: 'brand-aurora-borealis',
    title: 'Arctic Aurora: Celestial Green',
    subtitle: 'Lofoten winter nightscapes beneath swirling solar ribbons',
    sponsorOrArtist: 'Hasselblad Masters Collective',
    category: 'Celestial & Astro Tech',
    tagline: 'When solar winds dance across the edge of the Arctic Circle.',
    description:
      'Shot across 14 freezing nights above the Arctic circle in Tromsø and Senja. The electric green and violet aurora ribbons drape dramatically over snow-dusted maritime fjords.',
    author: {
      name: 'Astrid Lindholm',
      handle: '@astrid_aurora',
      location: 'Tromsø, Norway',
      role: 'Nordic Astro Ambassador',
    },
    ctaText: 'View 8K Arctic Monograph',
    ctaLink: 'https://www.hasselblad.com',
    accentColor: '#34d399', // emerald-400
    accentBg: 'rgba(52, 211, 153, 0.15)',
    badge: 'FEATURED SPOTLIGHT',
    imageUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 135200,
    clicks: 11840,
    plan: 'growth',
    promoOffer: 'Complimentary Nordic Astro Preset Pack for Creators',
    specs: {
      medium: 'Hasselblad H6D-100c Astro Edition',
      curatedBy: 'AirShare Nocturne Series',
      edition: 'Arctic Symphony · Vol. IV',
    },
  },
  {
    id: 'brand-kyoto-zen',
    title: 'Kyoto Golden Twilight: Five Pagodas',
    subtitle: 'Warm golden sunsets meeting crimson Japanese autumn foliage',
    sponsorOrArtist: 'Sony Alpha Artisans of Imagery',
    category: 'Culture & Fine Art',
    tagline: 'Timeless harmony between ancient architecture and seasonal beauty.',
    description:
      'An intimate visual masterpiece capturing Kyoto during peak autumn foliage. As the sun sets over the historic temple district, rich orange and crimson hues bathe the pagoda in golden serenity.',
    author: {
      name: 'Kenzo Takahashi',
      handle: '@kenzotakahashi',
      location: 'Kyoto, Japan',
      role: 'Sony Artisan of Imagery',
    },
    ctaText: 'Discover Japanese Heritage',
    ctaLink: 'https://electronics.sony.com/imaging',
    accentColor: '#fb923c', // orange-400
    accentBg: 'rgba(251, 146, 60, 0.15)',
    badge: 'SPONSORED EXHIBITION',
    imageUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 149000,
    clicks: 12650,
    plan: 'takeover',
    promoOffer: 'Explore Alpha GM Master Prime Lenses with $300 Creator Rebate',
    specs: {
      medium: 'Sony α1 & FE 85mm F1.4 GM II',
      curatedBy: 'AirShare Heritage Series',
      edition: 'Autumn Solitude · 2025',
    },
  },
  {
    id: 'brand-santorini-aegean',
    title: 'Aman & Santorini: Aegean Infinity',
    subtitle: 'Sun-drenched Cycladic cliffside architecture over deep azure waters',
    sponsorOrArtist: 'Aman Luxury Escapes & Resorts',
    category: 'Luxury Travel & Design',
    tagline: 'Peace, seclusion, and unmatched Mediterranean serenity.',
    description:
      'Immerse in the breathtaking tranquility of the Aegean Sea. Whitewashed cliffside villas, private horizon plunge pools, and uninterrupted panoramic views of endless blue ocean.',
    author: {
      name: 'Elena Vassiliou',
      handle: '@elenavassiliou',
      location: 'Oia, Santorini',
      role: 'Architectural Photographer',
    },
    ctaText: 'Reserve Private Clifftop Villa',
    ctaLink: 'https://www.aman.com',
    accentColor: '#0ea5e9', // sky-500
    accentBg: 'rgba(14, 165, 233, 0.15)',
    badge: 'LUXURY PARTNER',
    imageUrl: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 98400,
    clicks: 7920,
    plan: 'growth',
    promoOffer: 'VIP Mediterranean Summer Bookings: $400 Sunset Dining Credit',
    specs: {
      medium: 'Cinematic High-Dynamic Medium Format',
      curatedBy: 'AirShare Luxury Collection',
      edition: 'Mediterranean Horizons',
    },
  },
  {
    id: 'brand-tokyo-cyber-twilight',
    title: 'Tokyo Midnight Cyberpunk: Neon Rain',
    subtitle: 'Vibrant neon reflections and glowing Tokyo skyline at midnight',
    sponsorOrArtist: 'Cyberpunk Visual Arts Lab',
    category: 'Digital & Cityscape',
    tagline: 'Hyper-vibrant cityscape bathed in electric neon and rain reflections.',
    description:
      'A nocturnal cinematic journey through Tokyo’s bustling streets after dark. Neon signage glows through twilight rain, casting kaleidoscopic reflections across sleek asphalt.',
    author: {
      name: 'Sora Tanaka',
      handle: '@soratanaka_neon',
      location: 'Tokyo, Japan',
      role: 'Cyberpunk Director & Visualist',
    },
    ctaText: 'Discover Neon Lab Art',
    ctaLink: 'https://electronics.sony.com',
    accentColor: '#f43f5e', // rose-500
    accentBg: 'rgba(244, 63, 94, 0.15)',
    badge: 'CREATIVE TAKEOVER',
    imageUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 122000,
    clicks: 10400,
    plan: 'growth',
    promoOffer: 'Free 4K HDR Desktop & Mobile Wallpaper Pack with code AIRSHARE',
    specs: {
      medium: 'Low-Light High Dynamic Range Cinema',
      curatedBy: 'AirShare NightLab',
      edition: 'Neon Horizons · Vol. X',
    },
  },
  {
    id: 'brand-cosmic-milkyway',
    title: 'Milky Way Core & High Mountain Peaks',
    subtitle: 'Billion-star celestial galactic core rising above alpine snow',
    sponsorOrArtist: 'Deep Sky Astronomy Foundation',
    category: 'Space & Astro Photography',
    tagline: 'A cosmic window into the billions of stars in our galactic center.',
    description:
      'Long-exposure star-tracking photograph revealing the colorful dust lanes and sparkling nebula clouds of the Milky Way galaxy rising majestically over pristine snowy peaks.',
    author: {
      name: 'Benjamin Vance',
      handle: '@benvance_astro',
      location: 'Zermatt, Switzerland',
      role: 'Astro-Landscape Specialist',
    },
    ctaText: 'Explore Astro Wallpapers',
    ctaLink: 'https://www.nationalgeographic.com',
    accentColor: '#c084fc', // purple-400
    accentBg: 'rgba(192, 132, 252, 0.15)',
    badge: 'ASTRO EXHIBITION',
    imageUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 114500,
    clicks: 9830,
    plan: 'starter',
    promoOffer: 'Ultra High-Res 8K Wall Art Prints Available for Digital Creators',
    specs: {
      medium: 'Equatorial Star Tracker & High-ISO Full-Frame',
      curatedBy: 'AirShare Cosmos Collection',
      edition: 'Deep Sky Odyssey · 2025',
    },
  },
  {
    id: 'brand-abstract-flow',
    title: 'Prismatic Fluid Waves: Kinetic Silk',
    subtitle: 'Hypnotic iridescent 3D fluid art and chromatic refractive motion',
    sponsorOrArtist: 'Studio Chroma 3D',
    category: 'Abstract & Digital Art',
    tagline: 'Luminous liquid silk ribbons flowing in seamless multidimensional harmony.',
    description:
      'Engineered with advanced ray-traced fluid physics and prismatic light dispersion. Smooth, organic curves ripple with satin sheen and holographic color gradients.',
    author: {
      name: 'Chroma Design Studio',
      handle: '@chroma_3d',
      location: 'London & Berlin',
      role: 'Generative 3D Artist',
    },
    ctaText: 'Explore 3D Art Suite',
    ctaLink: 'https://www.behance.net',
    accentColor: '#ec4899', // pink-500
    accentBg: 'rgba(236, 72, 153, 0.15)',
    badge: 'DIGITAL ARTIST',
    imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=85&w=2560&auto=format&fit=crop',
    status: 'active',
    impressions: 87600,
    clicks: 7120,
    plan: 'growth',
    promoOffer: 'Exclusive Creator 3D Asset Pack & Shader Presets Included',
    specs: {
      medium: 'Ray-Traced Procedural Fluid Dynamics',
      curatedBy: 'AirShare Digital Lab',
      edition: 'Iridescent Motion · Vol. III',
    },
  },
  {
    id: 'brand-polestar-electric',
    title: 'Polestar 4: Gran Turismo Aerodynamics',
    subtitle: '100% Electric Performance with pure Scandinavian design',
    sponsorOrArtist: 'Polestar Automotive',
    category: 'Automotive & Tech',
    tagline: 'Pure electric performance meets sleek aerodynamic minimalism.',
    description:
      'Engineered without compromise. The Polestar introduces high-definition camera rearview tech, 544 horsepower dual-motor acceleration, and an eco-conscious interior woven from recycled PET polymers.',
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
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=85&w=2560&auto=format&fit=crop',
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

