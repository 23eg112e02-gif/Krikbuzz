// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { MISSED_THRESHOLD_MS, readLastSeen, shouldShowMissed, summarizeMissed, writeLastSeen } from './missed.js';

describe('what did I miss helpers', () => {
  beforeEach(() => localStorage.clear());

  it('stores and reads last seen seq per match', () => {
    writeLastSeen('demo', 12, 1000);
    writeLastSeen('other', 4, 2000);
    expect(readLastSeen('demo')).toEqual({ seq: 12, at: 1000 });
    expect(readLastSeen('other')).toEqual({ seq: 4, at: 2000 });
  });

  it('triggers only after 2+ minutes away with new balls', () => {
    const now = 500_000;
    expect(shouldShowMissed({ seq: 10, at: now - MISSED_THRESHOLD_MS + 1 }, 15, now)).toBe(false);
    expect(shouldShowMissed({ seq: 10, at: now - MISSED_THRESHOLD_MS }, 10, now)).toBe(false);
    expect(shouldShowMissed({ seq: 10, at: now - MISSED_THRESHOLD_MS }, 15, now)).toBe(true);
  });

  it('summarizes runs, wickets, fours, and sixes strictly from stored balls', () => {
    const balls = [
      { seq: 10, totalRuns: 6, runsBatter: 6, wicket: false }, // already seen
      { seq: 11, totalRuns: 4, runsBatter: 4, wicket: false },
      { seq: 12, totalRuns: 0, runsBatter: 0, wicket: true },
      { seq: 13, totalRuns: 6, runsBatter: 6, wicket: false },
      { seq: 14, totalRuns: 1, runsBatter: 1, wicket: false },
    ];
    expect(summarizeMissed(balls, 10)).toEqual({
      count: 4,
      runs: 11,
      wickets: 1,
      fours: 1,
      sixes: 1,
      boundaries: 2,
      fromSeq: 11,
      toSeq: 14,
    });
  });
});
