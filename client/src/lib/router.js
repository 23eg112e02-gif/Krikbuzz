export function parseHashRoute(hash = '') {
  const cleaned = String(hash || '').replace(/^#/, '');
  const match = /^\/match\/([^/?#]+)$/.exec(cleaned);
  if (match) {
    try {
      const matchId = decodeURIComponent(match[1]);
      if (matchId) return { page: 'match', matchId };
    } catch {
      return { page: 'match', matchId: 'demo' };
    }
  }
  if (cleaned === '/matches') return { page: 'home' };
  // A first visit lands straight on the live demo: no login, no extra tap.
  return { page: 'match', matchId: 'demo' };
}

export function matchHref(matchId) {
  return `#/match/${encodeURIComponent(matchId)}`;
}

export function canPredictMatch(matchId, match, ballCount = 0) {
  if (matchId === 'demo') return true;
  return Number(match?.lastSeq || 0) > 0 || ballCount > 0;
}
