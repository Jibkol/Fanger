// Privacy-first worker: all requests are handled by the browser/network, never Cache API.
// Version 2 cached every successful same-origin GET, including potentially private APIs.
// Remove only caches owned by this app; other applications on the origin are untouched.
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('fanger-shell-')).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
// No fetch handler: private responses, navigations, and offline failures are not intercepted.
