const CACHE = 'krikbuzz-v2';
const SHELL_URLS = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

function isAuthenticatedRequest(request, url) {
  if (request.headers.has('authorization')) return true;
  if (url.pathname.startsWith('/api/auth')) return true;
  if (/^\/api\/matches\/[^/]+\/(predictions\/me|ask)(\/|$)/.test(url.pathname)) return true;
  return false;
}

function isStaticAsset(pathname) {
  return pathname.startsWith('/assets/')
    || pathname.startsWith('/icons/')
    || pathname === '/manifest.webmanifest'
    || /\.(?:js|css|svg|png|webp|woff2?)$/i.test(pathname);
}

function isPublicMatchRead(pathname) {
  return pathname === '/api/matches' || pathname.startsWith('/api/matches/');
}

function shouldCache(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/ws')) return false;
  if (isAuthenticatedRequest(request, url)) return false;
  return url.pathname === '/' || isStaticAsset(url.pathname) || isPublicMatchRead(url.pathname);
}

function extractAssetUrls(html) {
  const urls = new Set();
  const re = /(?:src|href)=["'](\/assets\/[^"']+)["']/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    urls.add(match[1]);
  }
  return [...urls];
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)));
    try {
      const response = await fetch('/', { cache: 'no-store' });
      if (response.ok) {
        const html = await response.clone().text();
        await cache.put('/', response);
        const assets = extractAssetUrls(html);
        await Promise.allSettled(assets.map((asset) => cache.add(asset)));
      }
    } catch {
      // Offline during install: rely on whatever is already cached.
    }
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/ws')) return;

  if (isAuthenticatedRequest(request, url)) {
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok && shouldCache(request, url)) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok && shouldCache(request, url)) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await caches.match('/');
        if (fallback) return fallback;
      }
      return new Response(JSON.stringify({ error: 'Offline' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
});
