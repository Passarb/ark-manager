import { requireAuth, json, fail, readJson, newId, now } from './_helpers.js';
import { str } from './_items.js';

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  if (!b) return fail(400, 'Invalid JSON body');
  const item = await env.DB.prepare("SELECT id FROM items WHERE id = ? AND visibility = 'public' AND (is_sample = 0 OR owner_id = ?)").bind(str(b.item_id, 60), user.id).first();
  if (!item) return fail(404, 'Public item not found');
  await env.DB.prepare("INSERT OR IGNORE INTO flags (id, item_id, reporter_id, reason, status, created_at) VALUES (?,?,?,?,'open',?)")
    .bind(newId('flg'), item.id, user.id, str(b.reason, 300) || 'Suspicious stats', now()).run();
  return json({ ok: true }, 201);
}

// Withdraw your own flag.
export async function onRequestDelete({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  await env.DB.prepare('DELETE FROM flags WHERE item_id = ? AND reporter_id = ?').bind(str(b && b.item_id, 60), user.id).run();
  return json({ ok: true });
}
