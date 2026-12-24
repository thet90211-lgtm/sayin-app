/* စာရင်းမှတ် service worker — caches the app shell only.
   User data and Supabase / CDN requests are never cached here. */
const CACHE_NAME = 'sayin-shell-v27';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './brand/favicon.svg',
  './favicon-32.png',
  './favicon-48.png',
  './favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Never handle or cache non-GET requests.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only handle our own origin. Cross-origin requests (Supabase, CDN, ...)
  // go straight to the network and are never cached.
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });

    // Background refresh: fetch from network and update the cache.
    const network = fetch(request)
      .then(async (response) => {
        if (response && response.ok) {
          const copy = response.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, copy);
        }
        return response;
      })
      .catch(() => null);

    // Cache-first for instant open, refresh in the background.
    if (cached) {
      event.waitUntil(network);
      return cached;
    }

    const response = await network;
    if (response) return response;

    // Offline and nothing cached for this request: navigations fall back
    // to the cached app shell so the app still opens.
    if (request.mode === 'navigate') {
      const shell = await caches.match('./index.html', { ignoreSearch: true });
      if (shell) return shell;
    }
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  })());
});

/* Update flow: the page shows a "new version" banner and, when the user
   taps reload, posts SKIP_WAITING so this worker activates. LocalStorage
   data is untouched by service worker updates. */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
