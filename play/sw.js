// Template: vite.config.ts fills in the version and the file list at build time.
const CACHE = 'slingline-a53ac664672d', FILES = ["./","assets/index-BowpvgUU.css","assets/index-CMVBVux5.js","assets/instrument-sans-latin-ext-wght-normal-B5bTHO_g.woff2","assets/instrument-sans-latin-wght-normal-BbzFLZTg.woff2","assets/unbounded-cyrillic-wght-normal-C627f1f8.woff2","assets/unbounded-latin-ext-wght-normal-D6H-S6MW.woff2","assets/unbounded-latin-wght-normal-D5afBTBx.woff2","assets/unbounded-vietnamese-wght-normal-rat7GD3o.woff2","icon-180.png","icon-192.png","icon-512.png","icon-mask-512.png","manifest.webmanifest"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('slingline-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  // The page itself comes from the network when there is one, so an update is never a visit late. Files with a hash in the name never change.
  if (r.mode === 'navigate') e.respondWith(fetch(r).catch(() => caches.match('./', { ignoreSearch: true })));
  else e.respondWith(caches.match(r).then((hit) => hit ?? fetch(r)));
});
