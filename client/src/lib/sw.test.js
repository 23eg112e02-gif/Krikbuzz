import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

function loadSwHelpers() {
  const code = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  const sandbox = {
    URL,
    Response,
    caches: { open: async () => ({}), keys: async () => [], match: async () => null, delete: async () => true },
    fetch: async () => new Response(''),
    self: {
      location: { origin: 'http://localhost:4000' },
      addEventListener: () => {},
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox;
}

describe('service worker caching policy', () => {
  const sw = loadSwHelpers();

  it('caches built assets and public match GET requests', () => {
    const req = (url, headers = {}, method = 'GET') => ({ method, headers: new Headers(headers), url });
    expect(sw.shouldCache(req('http://localhost:4000/'), new URL('http://localhost:4000/'))).toBe(true);
    expect(sw.shouldCache(req('http://localhost:4000/assets/index-abc123.js'), new URL('http://localhost:4000/assets/index-abc123.js'))).toBe(true);
    expect(sw.shouldCache(req('http://localhost:4000/assets/index-abc123.css'), new URL('http://localhost:4000/assets/index-abc123.css'))).toBe(true);
    expect(sw.shouldCache(req('http://localhost:4000/api/matches/demo'), new URL('http://localhost:4000/api/matches/demo'))).toBe(true);
  });

  it('never caches authenticated requests, mutations, or websockets', () => {
    const req = (url, headers = {}, method = 'GET') => ({ method, headers: new Headers(headers), url });
    expect(sw.shouldCache(req('http://localhost:4000/api/matches/demo', { Authorization: 'Bearer xyz' }), new URL('http://localhost:4000/api/matches/demo'))).toBe(false);
    expect(sw.shouldCache(req('http://localhost:4000/api/matches/demo/predictions/me'), new URL('http://localhost:4000/api/matches/demo/predictions/me'))).toBe(false);
    expect(sw.shouldCache(req('http://localhost:4000/api/auth/login', {}, 'POST'), new URL('http://localhost:4000/api/auth/login'))).toBe(false);
    expect(sw.shouldCache(req('http://localhost:4000/ws?matchId=demo'), new URL('http://localhost:4000/ws?matchId=demo'))).toBe(false);
  });

  it('extracts hashed asset URLs from index HTML for precaching', () => {
    const html = '<script type="module" src="/assets/index-111.js"></script><link rel="stylesheet" href="/assets/index-222.css">';
    expect(sw.extractAssetUrls(html)).toEqual(['/assets/index-111.js', '/assets/index-222.css']);
  });
});
