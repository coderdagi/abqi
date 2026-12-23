/* Abqi service worker — offline shell + real stale-while-revalidate assets.
 *
 * Phase 4 fixes vs the old cache-first-forever worker:
 *  - static assets are stale-while-revalidate: serve cache immediately,
 *    then fetch in the background and update the cache (actually
 *    revalidates, as the old comment claimed but the code never did);
 *  - only OK (200) same-origin GET responses are cached;
 *  - navigations are network-first and only the app shell ('/') is kept
 *    as the offline fallback, so authenticated page HTML is not stored
 *    on shared devices;
 *  - API, cross-origin and non-GET requests are never intercepted;
 *  - bump CACHE on every shell-affecting release; old caches are deleted
 *    on activate.
 */
const CACHE = 'abqi-v3'
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

function cacheIfOk(request, response) {
  if (response && response.ok && response.status === 200) {
    const copy = response.clone()
    caches.open(CACHE).then((cache) => cache.put(request, copy))
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Never intercept the API — PDFs, streams and live data must stay fresh.
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Keep only the shell fresh for offline fallback.
          if (url.pathname === '/') cacheIfOk('/', response)
          return response
        })
        .catch(() => caches.match('/'))
    )
    return
  }

  // Stale-while-revalidate for static assets.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => cacheIfOk(request, response))
        .catch(() => cached)
      return cached || network
    })
  )
})
