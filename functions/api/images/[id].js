import { requireAuth, fail, membership } from '../_helpers.js';

export async function onRequestGet({ request, env, params }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const meta = await env.DB.prepare('SELECT owner_id, content_type FROM images WHERE id = ?').bind(params.id).first();
  if (!meta) return fail(404, 'Image not found');
  if (meta.owner_id !== user.id) {
    // Others only see an image attached to an item they are allowed to see.
    const m = await membership(env, user.id);
    const ok = await env.DB.prepare(
      "SELECT 1 FROM items WHERE image_id = ?1 AND is_sample = 0 AND (visibility = 'public' OR (visibility = 'tribe' AND tribe_id = ?2)) LIMIT 1"
    ).bind(params.id, m ? m.tribe_id : '').first();
    if (!ok) return fail(404, 'Image not found');
  }
  const bytes = await env.IMAGES.get(params.id, 'arrayBuffer');
  if (!bytes) return fail(404, 'Image not found');
  return new Response(bytes, {
    headers: {
      'Content-Type': meta.content_type,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
