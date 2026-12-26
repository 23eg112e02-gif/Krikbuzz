// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { formatCommentaryLine, readCommentaryLang, writeCommentaryLang } from './commentaryLang.js';

describe('template commentary languages', () => {
  beforeEach(() => localStorage.clear());

  it('persists valid language selection safely', () => {
    expect(readCommentaryLang()).toBe('en');
    writeCommentaryLang('te');
    expect(readCommentaryLang()).toBe('te');
    writeCommentaryLang('hi');
    expect(readCommentaryLang()).toBe('hi');
    writeCommentaryLang('invalid');
    expect(readCommentaryLang()).toBe('en');
  });

  it('renders grounded Telugu, Hindi, and English templates using only ball facts', () => {
    const four = { seq: 2, batter: 'Arjun Rao', bowler: 'Ajay Pillai', runsBatter: 4, totalRuns: 4, wicket: false, extraType: null };
    const wkt = { seq: 3, batter: 'Vikram Sen', bowler: 'Ajay Pillai', runsBatter: 0, totalRuns: 0, wicket: true, extraType: null };
    const wide = { seq: 4, batter: 'Arjun Rao', bowler: 'Ajay Pillai', runsBatter: 0, totalRuns: 1, wicket: false, extraType: 'wide' };

    expect(formatCommentaryLine(four, 'en')).toContain('FOUR');
    expect(formatCommentaryLine(four, 'te')).toContain('ఫోర్');
    expect(formatCommentaryLine(four, 'hi')).toContain('चौका');

    expect(formatCommentaryLine(wkt, 'te')).toContain('Vikram Sen');
    expect(formatCommentaryLine(wkt, 'hi')).toContain('विकेट');

    expect(formatCommentaryLine(wide, 'te')).toContain('వైడ్');
    expect(formatCommentaryLine(wide, 'hi')).toContain('वाइड');
  });
});
