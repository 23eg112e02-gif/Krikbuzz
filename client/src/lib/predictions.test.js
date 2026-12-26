import { describe, expect, it } from 'vitest';
import { buildPredictionReveal, computeStreak } from './predictions.js';

describe('prediction reveal and streak helpers', () => {
  it('computes current winning streak from newest scored predictions', () => {
    const preds = [
      { status: 'locked', points: 0 },
      { status: 'scored', points: 10 },
      { status: 'scored', points: 3 },
      { status: 'scored', points: 0 },
      { status: 'scored', points: 10 },
    ];
    expect(computeStreak(preds)).toBe(2);
    expect(computeStreak([{ status: 'scored', points: 0 }])).toBe(0);
    expect(computeStreak([])).toBe(0);
  });

  it('builds reveal object with actual runs, points won, and streak', () => {
    const preds = [
      { cycle: 1, innings: 1, over: 4, bucket: '6-10', status: 'scored', actualRuns: 8, points: 10 },
      { cycle: 1, innings: 1, over: 3, bucket: '0-5', status: 'scored', actualRuns: 7, points: 3 },
    ];
    expect(buildPredictionReveal(preds, { cycle: 1, innings: 1, over: 4, runs: 8 })).toEqual({
      cycle: 1,
      innings: 1,
      over: 4,
      bucket: '6-10',
      actualRuns: 8,
      points: 10,
      streak: 2,
      outcome: 'exact',
    });
  });
});
