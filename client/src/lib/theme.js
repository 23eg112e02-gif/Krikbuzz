import { readStorage, writeStorage } from './storage.js';

const THEME_KEY = 'krikbuzz-theme';

export function getInitialTheme() {
  const saved = readStorage(THEME_KEY, null);
  if (saved === 'dark' || saved === 'light') return saved;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#f4f7f8' : '#09131c');
  }
  writeStorage(THEME_KEY, next);
  return next;
}
