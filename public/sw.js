/* Abqi service worker — offline shell + stale-while-revalidate assets */
const CACHE = 'abqi-v4'
const SHELL = ['/', '/offline.html', '/manifest.webmanifest', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      // No skipWaiting here: the app shows "A new Abqi is ready"
      // and only then posts SKIP_WAITING (update-prompt.tsx), so a
      // deploy never swaps code mid-lesson/mid-payment.
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Never intercept the API — PDFs, streams and live data must stay fresh.
  if (url.pathname.startsWith('/api/')) return
  // Update detection must always see the network truth.
  if (url.pathname === '/version.json' || url.pathname === '/sw.js') return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
          return response
        })
        .catch(() =>
          caches
            .match(request)
            .then(
              (cached) =>
                cached ?? caches.match('/offline.html') ?? caches.match('/'),
            ),
        ),
    )
    return
  }

  // Cache-first only for immutable/hashed assets and images (fast on
  // slow phones, bounded cache). Everything else goes to network so
  // HTML/data can never go stale behind the worker.
  const cacheable =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/images/') ||
    /\.(?:png|jpe?g|webp|avif|svg|ico|woff2?)$/.test(url.pathname)
  if (!cacheable) return
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})
