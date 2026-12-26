// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readJson, readStorage, removeStorage, safeJsonParse, writeJson, writeStorage, matchCacheKey } from './storage.js';

describe('safe storage helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('writes and reads JSON values safely', () => {
    expect(writeJson('k', { runs: 12 })).toBe(true);
    expect(readJson('k')).toEqual({ runs: 12 });
    expect(readJson('missing', 'fallback')).toBe('fallback');
  });

  it('returns fallback on malformed JSON instead of throwing', () => {
    localStorage.setItem('broken', '{bad json');
    expect(readJson('broken', { ok: false })).toEqual({ ok: false });
    expect(safeJsonParse('{oops', null)).toBe(null);
    expect(safeJsonParse(null, 'none')).toBe('none');
  });

  it('swallows quota or security errors when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('SecurityError'); });
    expect(writeStorage('a', '1')).toBe(false);
    expect(writeJson('a', { x: 1 })).toBe(false);
    expect(readStorage('a', 'def')).toBe('def');
    expect(readJson('a', null)).toBe(null);
    expect(removeStorage('a')).toBe(false);
  });

  it('scopes cache keys by matchId', () => {
    expect(matchCacheKey('balls', 'demo')).toBe('krikbuzz-balls:demo');
    expect(matchCacheKey('balls', 'real-123')).toBe('krikbuzz-balls:real-123');
    expect(matchCacheKey('match', 'demo')).not.toBe(matchCacheKey('match', 'other'));
  });
});
