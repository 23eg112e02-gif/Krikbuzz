import { matchCacheKey, readJson, writeJson } from './storage.js';

export const MISSED_THRESHOLD_MS = 2 * 60 * 1000;

export function readLastSeen(matchId) {
  const value = readJson(matchCacheKey('seen', matchId), null);
  if (!value || !Number.isInteger(value.seq) || !Number.isFinite(value.at)) return null;
  return value;
}

export function writeLastSeen(matchId, seq, now = Date.now()) {
  if (!matchId || !Number.isInteger(seq) || seq < 0) return false;
  return writeJson(matchCacheKey('seen', matchId), { seq, at: now });
}

export function shouldShowMissed(lastSeen, currentSeq, now = Date.now()) {
  if (!lastSeen) return false;
  if (now - lastSeen.at < MISSED_THRESHOLD_MS) return false;
  return Number.isInteger(currentSeq) && currentSeq > lastSeen.seq;
}

export function summarizeMissed(balls, sinceSeq) {
  const missed = (balls || []).filter((b) => Number.isInteger(b.seq) && b.seq > sinceSeq);
  if (!missed.length) return null;
  let runs = 0;
  let wickets = 0;
  let fours = 0;
  let sixes = 0;
  for (const b of missed) {
    runs += b.totalRuns ?? 0;
    if (b.wicket) wickets += 1;
    if (b.runsBatter === 4) fours += 1;
    if (b.runsBatter === 6) sixes += 1;
  }
  return {
    count: missed.length,
    runs,
    wickets,
    fours,
    sixes,
    boundaries: fours + sixes,
    fromSeq: missed[0].seq,
    toSeq: missed.at(-1).seq,
  };
}
