// Ark Manager service worker: makes the app installable. Network only (cache: 'no-store' on navigations),
// so installed PWAs never get stuck on stale HTML or old app versions.
const SW_VERSION = '20261224-24';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // API calls (including the Discord login redirects) go straight to the network.
  if (event.request.mode !== 'navigate' || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070b12;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:64px 24px"><h2>Ark Manager is offline</h2><p>Reconnect and try again.</p><p><a style="color:#22d3ee" href="/">Retry</a></p>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )));
});
