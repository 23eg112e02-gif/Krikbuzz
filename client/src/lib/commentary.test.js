import { describe, expect, it } from 'vitest';
import { ballChipInfo, buildFeedEntries, filterBalls } from './commentary.js';

const mk = (seq, over, opts = {}) => ({
  seq,
  cycle: 1,
  innings: 1,
  over,
  label: `${over - 1}.${((seq - 1) % 6) + 1}`,
  battingTeam: 'Hyderabad Hawks',
  bowler: 'Ajay Pillai',
  batter: 'Arjun Rao',
  runsBatter: 1,
  extras: 0,
  extraType: null,
  totalRuns: 1,
  wicket: false,
  isLegal: true,
  overComplete: false,
  score: { runs: seq, wickets: 0, overs: `${Math.floor(seq / 6)}.${seq % 6}` },
  ...opts,
});

describe('commentary helpers', () => {
  it('filters all, wickets, and boundaries accurately', () => {
    const balls = [
      mk(1, 1, { runsBatter: 0, totalRuns: 0 }),
      mk(2, 1, { runsBatter: 4, totalRuns: 4 }),
      mk(3, 1, { runsBatter: 6, totalRuns: 6 }),
      mk(4, 1, { runsBatter: 0, totalRuns: 0, wicket: true }),
    ];
    expect(filterBalls(balls, 'all')).toHaveLength(4);
    expect(filterBalls(balls, 'wickets').map((b) => b.seq)).toEqual([4]);
    expect(filterBalls(balls, 'boundaries').map((b) => b.seq)).toEqual([2, 3]);
  });

  it('inserts an over summary row above the completed over with runs, wickets, score, and bowler figures', () => {
    const balls = [
      mk(1, 1, { runsBatter: 4, totalRuns: 4, score: { runs: 4, wickets: 0, overs: '0.1' } }),
      mk(2, 1, { runsBatter: 0, totalRuns: 0, wicket: true, score: { runs: 4, wickets: 1, overs: '0.2' } }),
      mk(3, 1, { runsBatter: 1, totalRuns: 1, overComplete: true, score: { runs: 5, wickets: 1, overs: '1.0' } }),
    ];
    const entries = buildFeedEntries(balls, 'all');
    expect(entries[0].type).toBe('summary');
    expect(entries[0].summary).toMatchObject({
      over: 1,
      runs: 5,
      wickets: 1,
      bowlerFigures: { name: 'Ajay Pillai', overs: '0.3', runs: 5, wickets: 1 },
    });
    expect(entries.slice(1).map((e) => e.ball.seq)).toEqual([3, 2, 1]);
  });

  it('formats colored chip labels for 4, 6, W, wide, and no-ball', () => {
    expect(ballChipInfo({ runsBatter: 4, wicket: false })).toEqual({ label: '4', className: 'chip-4' });
    expect(ballChipInfo({ runsBatter: 6, wicket: false })).toEqual({ label: '6', className: 'chip-6' });
    expect(ballChipInfo({ runsBatter: 0, wicket: true })).toEqual({ label: 'W', className: 'chip-w' });
    expect(ballChipInfo({ extraType: 'wide', totalRuns: 1, wicket: false })).toEqual({ label: 'Wd', className: 'chip-extra' });
    expect(ballChipInfo({ extraType: 'noball', runsBatter: 2, totalRuns: 3, wicket: false })).toEqual({ label: '2Nb', className: 'chip-extra' });
  });
});
