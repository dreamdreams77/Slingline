// Template: vite.config.ts fills in the version and the file list at build time.
const CACHE = 'slingline-__VERSION__', FILES = __FILES__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('slingline-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  // The page itself comes from the network when there is one, so an update is never a visit late. Files with a hash in the name never change.
  if (r.mode === 'navigate') e.respondWith(fetch(r).catch(() => caches.match('./', { ignoreSearch: true })));
  else e.respondWith(caches.match(r).then((hit) => hit ?? fetch(r)));
});
