import { describe, expect, it } from 'vitest';
import { applyBallToMatch, mergeBalls, reconnectDelay, replaySince } from './feed.js';

describe('mergeBalls', () => {
  it('deduplicates by seq and keeps the highest sequence order', () => {
    expect(mergeBalls([{ seq: 2 }, { seq: 1 }], [{ seq: 2 }, { seq: 3 }]).map((b) => b.seq)).toEqual([1, 2, 3]);
  });

  it('merges replayed ball details without losing live commentary', () => {
    expect(mergeBalls(
      [{ seq: 2, liveCommentary: 'Six!' }],
      [{ seq: 2, type: 'ball', score: { runs: 6 } }],
    )).toEqual([{ seq: 2, liveCommentary: 'Six!', type: 'ball', score: { runs: 6 } }]);
  });

  it('never uses zero as a replay starting sequence', () => {
    expect(replaySince(0)).toBe(1);
    expect(replaySince(20)).toBe(1);
    expect(replaySince(100)).toBe(70);
  });
});

describe('reconnectDelay', () => {
  it('backs off exponentially and caps the delay with jitter', () => {
    expect(reconnectDelay(0, () => 0)).toBe(500);
    expect(reconnectDelay(3, () => 0.5)).toBe(4250);
    expect(reconnectDelay(20, () => 0.999)).toBe(30499);
  });
});

describe('applyBallToMatch', () => {
  const match = {
    game: 1,
    innings: 1,
    oversPerInnings: 20,
    lastSeq: 4,
    score: { runs: 6 },
    nextPredictableOver: { cycle: 1, innings: 1, over: 2 },
  };

  it('updates the live score and opens the next unstarted over', () => {
    expect(applyBallToMatch(match, {
      seq: 5, cycle: 1, innings: 1, over: 2,
      score: { runs: 8 }, battingTeam: 'Hyderabad Hawks',
    })).toMatchObject({
      lastSeq: 5,
      score: { runs: 8 },
      battingTeam: 'Hyderabad Hawks',
      nextPredictableOver: { cycle: 1, innings: 1, over: 3 },
    });
  });

  it('moves to innings two after the final first-innings over', () => {
    expect(applyBallToMatch({
      ...match,
      nextPredictableOver: { cycle: 1, innings: 1, over: 20 },
    }, { seq: 6, cycle: 1, innings: 1, over: 20, score: {}, inningsComplete: true }))
      .toMatchObject({ innings: 2, nextPredictableOver: { cycle: 1, innings: 2, over: 1 } });
  });
});
