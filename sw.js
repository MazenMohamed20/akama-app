/* أكمة service worker: shell cache-first, API network-first with offline fallback. */

const VERSION = 'akama-v89';
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'css/fonts.css',
  'css/redesign.css',
  'js/app.js',
  'js/brand.js',
  'js/util.js',
  'js/store.js',
  'js/api.js',
  'js/quranenc.js',
  'js/hadeethenc.js',
  'js/prayer.js',
  'js/ui.js',
  'js/views/home.js',
  'js/views/prayer.js',
  'js/views/quran.js',
  'js/views/hadith.js',
  'js/views/adhkar.js',
  'js/views/wird.js',
  'js/views/tasbih.js',
  'js/views/settings.js',
  'js/views/footer.js',
  'js/share.js',
  'js/match.js',
  'js/views/scan.js',
  'data/surahs.js',
  'data/cities.js',
  'data/adhkar.js',
  'data/corpus.js',
  'data/hadith-ids.js',
  'fonts/AmiriQuran-400-arabic.woff2',
  'fonts/Amiri-700-arabic.woff2',
  'fonts/Amiri-400-arabic.woff2',
  'fonts/PlexArabic-400-arabic.woff2',
  'fonts/PlexArabic-500-arabic.woff2',
  'fonts/PlexArabic-600-arabic.woff2',
  'fonts/PlexArabic-700-arabic.woff2',
  'fonts/PlexArabic-400-latin.woff2',
  'fonts/PlexArabic-600-latin.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'manifest.webmanifest',
];

const API_HOSTS = [
  'api.aladhan.com', 'api.alquran.cloud', 'api.quran.com', 'nominatim.openstreetmap.org',
  'quranenc.com', 'hadeethenc.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // navigations: network first, fall back to the cached shell
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put('index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // data: network first, then whatever we last saw
  if (API_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh.ok) {
          const cache = await caches.open(VERSION + '-data');
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch {
        const cached = await caches.match(req);
        if (cached) return cached;
        return new Response(JSON.stringify({ offline: true }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  // same-origin assets: cache first
  if (url.origin === location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const fresh = await fetch(req);
      if (fresh.ok) {
        const cache = await caches.open(VERSION);
        cache.put(req, fresh.clone());
      }
      return fresh;
    })());
  }
});
