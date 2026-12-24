import { requireAuth, json, fail, readJson, decodeDataUrl, sha256Hex, newId, now } from '../_helpers.js';

const DAILY_LIMIT = 200;

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request);
  if (!b) return fail(400, 'Invalid or oversized JSON body');
  const img = decodeDataUrl(b.dataUrl);
  if (img.error) return fail(400, img.error);
  const since = new Date(Date.now() - 86400000).toISOString();
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM images WHERE owner_id = ? AND created_at > ?').bind(user.id, since).first();
  if (used.n >= DAILY_LIMIT) return fail(429, 'Daily upload limit reached');
  const id = newId('img');
  await env.IMAGES.put(id, img.bytes, { metadata: { contentType: img.contentType } });
  await env.DB.prepare('INSERT INTO images (id, owner_id, content_type, sha256, bytes, created_at) VALUES (?,?,?,?,?,?)')
    .bind(id, user.id, img.contentType, await sha256Hex(img.bytes), img.bytes.length, now()).run();
  return json({ id, url: '/api/images/' + id }, 201);
}
