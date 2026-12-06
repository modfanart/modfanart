/* MOD service worker — offline fallback + static/image caching.
 *
 * Rules (keep them this conservative):
 *  - Page navigations always go to the network. Only when the network fails do
 *    we show the cached /offline page. HTML is never served from cache, so no
 *    one sees a stale signed-in page, price or contest status.
 *  - /_next/static/* (content-hashed) and our own brand/icon files: cache-first.
 *  - Artwork images (/_next/image and the image CDNs): stale-while-revalidate,
 *    capped so the cache can't grow without bound.
 *  - Everything else — the API (api.modfanofficial.com), Firebase auth, Stripe,
 *    any non-GET request — is not touched at all.
 *
 * Bump VERSION to drop every old cache on the next visit.
 */
const VERSION = 'v1';
const STATIC_CACHE = `mod-static-${VERSION}`;
const IMAGE_CACHE = `mod-images-${VERSION}`;
const OFFLINE_URL = '/offline';
const IMAGE_CACHE_MAX = 150;

const PRECACHE = [
  OFFLINE_URL,
  '/brand/mod-logo-dark.png',
  '/brand/mod-mark-dark.png',
  '/icons/icon-192.png',
];

// Image CDNs used for artwork (see next.config.js images.remotePatterns).
const IMAGE_HOSTS = [
  'res.cloudinary.com',
  'media.modfanofficial.com',
  'pub-bc028dede49c432da3e40f2c5fd199f4.r2.dev',
  'amzn-artwork-images.s3.eu-north-1.amazonaws.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('mod-') && k !== STATIC_CACHE && k !== IMAGE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  // 1. Page navigations: network only, offline page as the fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((r) => r || Response.error())
      )
    );
    return;
  }

  // 2. Hashed build assets and our own static brand files: cache-first.
  if (
    sameOrigin &&
    (url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/brand/') ||
      url.pathname.startsWith('/icons/'))
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // 3. Artwork images: stale-while-revalidate.
  if (
    (sameOrigin && url.pathname.startsWith('/_next/image')) ||
    (!sameOrigin && IMAGE_HOSTS.includes(url.hostname) && request.destination === 'image')
  ) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  // 4. Anything else: let the browser handle it normally.
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      // Opaque (no-CORS) image responses have status 0; they're still usable.
      if (res.ok || res.type === 'opaque') {
        cache.put(request, res.clone()).then(() => trim(cacheName, IMAGE_CACHE_MAX));
      }
      return res;
    })
    .catch(() => hit);
  return hit || network;
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
