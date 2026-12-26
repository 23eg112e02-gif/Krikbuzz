const TEAM_PALETTE = {
  'hyderabad hawks': { bg: '#0f766e', fg: '#ffffff', accent: '#14b8a6' },
  'mumbai mariners': { bg: '#1d4ed8', fg: '#ffffff', accent: '#60a5fa' },
};

const FALLBACK_COLORS = [
  { bg: '#0f766e', fg: '#ffffff', accent: '#2dd4bf' },
  { bg: '#1d4ed8', fg: '#ffffff', accent: '#60a5fa' },
  { bg: '#b45309', fg: '#ffffff', accent: '#fbbf24' },
  { bg: '#9f1239', fg: '#ffffff', accent: '#fb7185' },
  { bg: '#4338ca', fg: '#ffffff', accent: '#818cf8' },
  { bg: '#0369a1', fg: '#ffffff', accent: '#38bdf8' },
  { bg: '#15803d', fg: '#ffffff', accent: '#4ade80' },
  { bg: '#7e22ce', fg: '#ffffff', accent: '#c084fc' },
];

export function teamInitials(name) {
  if (!name || typeof name !== 'string') return 'KB';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function teamColor(name) {
  const key = String(name || '').trim().toLowerCase();
  if (TEAM_PALETTE[key]) return TEAM_PALETTE[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export function shortTeamName(name) {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0];
}
