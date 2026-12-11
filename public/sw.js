// Minimal AIGMS PWA Service Worker to support "Add to Home Screen" / Install App
const CACHE_NAME = 'aigms-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', () => {
  // Pass through to network so live operational data is always fresh
});
