// Service worker: network first (always the newest local version), cache as a fallback so the
// installed app still opens if the local server is not running yet.
// GitHub Pages apps share an origin. Only read and maintain this app's cache.
const ROOT = new URL(self.registration.scope);
const PREFIX = 'nova-daw:' + ROOT.pathname + ':';
const CACHE = PREFIX + '0.9.2-web.1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add('./index.html')).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const file = url.pathname.slice(ROOT.pathname.length);
  if (!/^(?:(?:art|icons|js|css|library|models|songs)\/|(?:manifest\.webmanifest|index\.html)?$)/.test(file)) return;
  const key = new URL(file || 'index.html', ROOT).href;
  event.respondWith(
    fetch(request)
      .then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(CACHE).catch(() => null);
          await cache?.put(key, response.clone()).catch(() => {});
        }
        return response;
      })
      .catch(async () => (await (await caches.open(CACHE)).match(key)) ?? Response.error()),
  );
});
