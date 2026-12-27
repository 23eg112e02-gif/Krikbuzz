import { describe, expect, it } from 'vitest';
import { canPredictMatch, matchHref, parseHashRoute } from './router.js';

describe('hash router', () => {
  it('opens the live demo first and keeps the match list at #/matches', () => {
    expect(parseHashRoute('')).toEqual({ page: 'match', matchId: 'demo' });
    expect(parseHashRoute('#/')).toEqual({ page: 'match', matchId: 'demo' });
    expect(parseHashRoute('#/matches')).toEqual({ page: 'home' });
    expect(parseHashRoute('#/match/demo')).toEqual({ page: 'match', matchId: 'demo' });
    expect(parseHashRoute('#/match/real-cricketdata-abc%20123')).toEqual({ page: 'match', matchId: 'real-cricketdata-abc 123' });
    expect(matchHref('real/id 1')).toBe('#/match/real%2Fid%201');
  });

  it('hides predict for non-demo matches unless balls are arriving', () => {
    expect(canPredictMatch('demo', { lastSeq: 0 }, 0)).toBe(true);
    expect(canPredictMatch('real-1', { lastSeq: 0 }, 0)).toBe(false);
    expect(canPredictMatch('real-1', { lastSeq: 5 }, 0)).toBe(true);
    expect(canPredictMatch('real-1', { lastSeq: 0 }, 1)).toBe(true);
  });
});
