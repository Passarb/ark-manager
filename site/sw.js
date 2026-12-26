// Ark Manager service worker: makes the app installable. Network only (cache: 'no-store' on navigations),
// so installed PWAs never get stuck on stale HTML or old app versions.
const SW_VERSION = '20261225-33';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
// v20261225-33: Android share target. Shared screenshots / .ini exports are parked in a short-lived
// cache, then the Scan tab picks them up from /#scan?shared=1.
const SHARE_CACHE = 'ark-share-target-v1';
async function handleShareTarget(request) {
  try {
    const form = await request.formData();
    const files = form.getAll('media').filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function');
    const cache = await caches.open(SHARE_CACHE);
    for (const k of await cache.keys()) await cache.delete(k);
    let n = 0;
    for (const f of files.slice(0, 10)) {
      if (f.size > 25000000) continue;
      const headers = new Headers();
      headers.set('Content-Type', f.type || (/\.ini$/i.test(f.name || '') ? 'text/plain' : 'application/octet-stream'));
      headers.set('X-Filename', encodeURIComponent(f.name || 'shared'));
      await cache.put('/__share-target/' + String(n++).padStart(2, '0'), new Response(f, { headers }));
    }
  } catch (e) {}
  return Response.redirect('/#scan?shared=1', 303);
}
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(handleShareTarget(event.request));
    return;
  }
  // API calls (including the Discord login redirects) go straight to the network.
  if (event.request.mode !== 'navigate' || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070b12;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:64px 24px"><h2>Ark Manager is offline</h2><p>Reconnect and try again.</p><p><a style="color:#22d3ee" href="/">Retry</a></p>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )));
});
