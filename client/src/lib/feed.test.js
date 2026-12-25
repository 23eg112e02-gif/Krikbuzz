import { describe, expect, it } from 'vitest';
import { mergeBalls, replaySince } from './feed.js';

describe('mergeBalls', () => {
  it('deduplicates by seq and keeps the highest sequence order', () => {
    expect(mergeBalls([{ seq: 2 }, { seq: 1 }], [{ seq: 2 }, { seq: 3 }]).map((b) => b.seq)).toEqual([1, 2, 3]);
  });

  it('never uses zero as a replay starting sequence', () => {
    expect(replaySince(0)).toBe(1);
    expect(replaySince(20)).toBe(1);
    expect(replaySince(100)).toBe(70);
  });
});
