// GET /api/official-servers: cached proxy of Studio Wildcard's live Official ASA server list.
import { requireAuth, json } from './_helpers.js';
import { MAPS, mapDisplayName } from './_items.js';

const FEED_URL = 'https://cdn2.arkdedicated.com/servers/asa/officialserverlist.json';
const CACHE_KEY = 'cache:official-servers:v1';
const CACHE_TTL = 1800; // 30 minutes

function shape(raw) {
  const seen = new Map();
  const mapSet = new Set(MAPS);
  for (const s of Array.isArray(raw) ? raw : []) {
    const name = String(s?.Name || '').trim();
    if (!name || seen.has(name)) continue;
    const map = mapDisplayName(s.MapName);
    if (map) mapSet.add(map);
    const pve = Number(s.SessionIsPve) === 1 ? 1 : 0;
    const cluster = String(s.ClusterId || '').trim();
    seen.set(name, { n: name, m: map || 'The Island', p: pve, c: cluster });
  }
  const servers = [...seen.values()].sort((a, b) => a.n.localeCompare(b.n));
  return {
    updated_at: new Date().toISOString(),
    count: servers.length,
    maps: [...mapSet],
    servers,
  };
}

export async function onRequestGet({ request, env }) {
  const { response } = await requireAuth(request, env);
  if (response) return response;

  const url = new URL(request.url);
  const bypass = url.searchParams.get('refresh') === '1';

  if (!bypass && env.IMAGES) {
    try {
      const cached = await env.IMAGES.get(CACHE_KEY, 'json');
      if (cached && Array.isArray(cached.servers) && cached.servers.length) {
        return json(cached, 200, { 'cache-control': 'private, max-age=300' });
      }
    } catch {}
  }

  try {
    const res = await fetch(FEED_URL, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('feed status ' + res.status);
    const payload = shape(await res.json());
    if (env.IMAGES && payload.servers.length) {
      try {
        await env.IMAGES.put(CACHE_KEY, JSON.stringify(payload), { expirationTtl: CACHE_TTL });
      } catch {}
    }
    return json(payload, 200, { 'cache-control': 'private, max-age=300' });
  } catch {
    return json({ updated_at: null, count: 0, maps: MAPS, servers: [] });
  }
}
