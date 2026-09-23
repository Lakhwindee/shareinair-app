export interface MemberColor {
  id: string;
  name: string;
  badgeBg: string;
  badgeText: string;
  border: string;
  glow: string;
  dot: string;
  gradient: string;
}

export const MEMBER_COLORS: MemberColor[] = [
  {
    id: 'cream',
    name: 'Creamy Warm White',
    badgeBg: 'bg-[#faf5eb]/25',
    badgeText: 'text-[#f5ede2]',
    border: 'border-[#f5ede2]/40',
    glow: 'shadow-amber-200/30',
    dot: 'bg-[#faf5eb]',
    gradient: 'from-[#fffefc] via-[#f7f2ea] to-[#ebdcc8]',
  },
  {
    id: 'blue',
    name: 'Sky Blue',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-300',
    border: 'border-sky-400/40',
    glow: 'shadow-sky-500/30',
    dot: 'bg-sky-400',
    gradient: 'from-sky-500 to-blue-600',
  },
  {
    id: 'purple',
    name: 'Neon Purple',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-300',
    border: 'border-purple-400/40',
    glow: 'shadow-purple-500/30',
    dot: 'bg-purple-400',
    gradient: 'from-purple-500 to-indigo-600',
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-300',
    border: 'border-emerald-400/40',
    glow: 'shadow-emerald-500/30',
    dot: 'bg-emerald-400',
    gradient: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'amber',
    name: 'Warm Amber',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    border: 'border-amber-400/40',
    glow: 'shadow-amber-500/30',
    dot: 'bg-amber-400',
    gradient: 'from-amber-500 to-orange-600',
  },
  {
    id: 'rose',
    name: 'Crimson Rose',
    badgeBg: 'bg-rose-500/15',
    badgeText: 'text-rose-300',
    border: 'border-rose-400/40',
    glow: 'shadow-rose-500/30',
    dot: 'bg-rose-400',
    gradient: 'from-rose-500 to-pink-600',
  },
  {
    id: 'cyan',
    name: 'Electric Cyan',
    badgeBg: 'bg-cyan-500/15',
    badgeText: 'text-cyan-300',
    border: 'border-cyan-400/40',
    glow: 'shadow-cyan-500/30',
    dot: 'bg-cyan-400',
    gradient: 'from-cyan-500 to-blue-500',
  },
  {
    id: 'fuchsia',
    name: 'Vibrant Fuchsia',
    badgeBg: 'bg-fuchsia-500/15',
    badgeText: 'text-fuchsia-300',
    border: 'border-fuchsia-400/40',
    glow: 'shadow-fuchsia-500/30',
    dot: 'bg-fuchsia-400',
    gradient: 'from-fuchsia-500 to-pink-500',
  },
  {
    id: 'lime',
    name: 'Lime Spark',
    badgeBg: 'bg-lime-500/15',
    badgeText: 'text-lime-300',
    border: 'border-lime-400/40',
    glow: 'shadow-lime-500/30',
    dot: 'bg-lime-400',
    gradient: 'from-lime-500 to-emerald-600',
  },
];

const RANDOM_NICKNAMES = [
  'Flash',
  'Neo',
  'Sonic',
  'Aero',
  'Pixel',
  'Cosmo',
  'Blaze',
  'Vortex',
  'Cipher',
  'Nova',
  'Spark',
  'Zephyr',
  'Echo',
  'Titan',
  'Apex',
];

export function getRandomNickname(): string {
  const name = RANDOM_NICKNAMES[Math.floor(Math.random() * RANDOM_NICKNAMES.length)];
  const num = Math.floor(10 + Math.random() * 90);
  return `${name}${num}`;
}

const RANDOM_ROOM_NAMES = [
  'Cosmic Vault',
  'Swift Drop',
  'Apex Share',
  'Nebula Hub',
  'Quantum Stream',
  'Stellar Vault',
  'Horizon Drop',
  'Pulse Share',
  'Vortex Transfer',
  'Echo Vault',
  'Zenith Share',
  'Cyber Drop',
];

export function getRandomRoomName(): string {
  return RANDOM_ROOM_NAMES[Math.floor(Math.random() * RANDOM_ROOM_NAMES.length)];
}

export function assignMemberColor(index: number): MemberColor {
  const memberColors = MEMBER_COLORS.filter((c) => c.id !== 'cream');
  return memberColors[index % memberColors.length];
}

export function getColorById(colorId?: string): MemberColor {
  if (colorId === 'cream' || colorId === 'warm-white') {
    return MEMBER_COLORS.find((c) => c.id === 'cream') || MEMBER_COLORS[0];
  }
  const found = MEMBER_COLORS.find((c) => c.id === colorId);
  return found || (MEMBER_COLORS.find((c) => c.id === 'blue') || MEMBER_COLORS[0]);
}

export function getSavedMemberProfile(roomCode?: string): { id: string; name: string; color: string } {
  try {
    const roomKey = roomCode ? `airshare_mem_${roomCode.trim().toUpperCase()}_` : '';
    let id = roomKey ? sessionStorage.getItem(`${roomKey}id`) : sessionStorage.getItem('airshare_member_id');
    if (!id || id === 'host' || id === 'admin') {
      id = `m_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
      if (roomKey) {
        sessionStorage.setItem(`${roomKey}id`, id);
      } else {
        sessionStorage.setItem('airshare_member_id', id);
      }
    }

    let name = roomKey ? sessionStorage.getItem(`${roomKey}name`) : sessionStorage.getItem('airshare_member_name');
    if (!name || name === 'Host' || name === 'Admin') {
      name = getRandomNickname();
      if (roomKey) {
        sessionStorage.setItem(`${roomKey}name`, name);
      } else {
        sessionStorage.setItem('airshare_member_name', name);
      }
    }

    let color = roomKey ? sessionStorage.getItem(`${roomKey}color`) : sessionStorage.getItem('airshare_member_color');
    if (!color || color === 'cream') {
      const colors = ['blue', 'purple', 'emerald', 'amber', 'rose', 'cyan', 'fuchsia', 'lime'];
      color = colors[Math.floor(Math.random() * colors.length)];
      if (roomKey) {
        sessionStorage.setItem(`${roomKey}color`, color);
      } else {
        sessionStorage.setItem('airshare_member_color', color);
      }
    }
    return { id, name, color };
  } catch {
    return {
      id: `m_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`,
      name: getRandomNickname(),
      color: 'blue',
    };
  }
}

export const getStoredMemberProfile = getSavedMemberProfile;

export function saveMemberProfile(id: string, name: string, color: string, roomCode?: string): void {
  try {
    sessionStorage.setItem('airshare_member_id', id);
    sessionStorage.setItem('airshare_member_name', name);
    sessionStorage.setItem('airshare_member_color', color);
    if (roomCode) {
      const roomKey = `airshare_mem_${roomCode.trim().toUpperCase()}_`;
      sessionStorage.setItem(`${roomKey}id`, id);
      sessionStorage.setItem(`${roomKey}name`, name);
      sessionStorage.setItem(`${roomKey}color`, color);
    }
  } catch {}
}

export function saveStoredMemberProfile(profile: { id: string; name: string; color: string }, roomCode?: string): void {
  saveMemberProfile(profile.id, profile.name, profile.color, roomCode);
}
