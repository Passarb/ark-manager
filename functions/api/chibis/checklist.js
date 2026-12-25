// GET: catalog plus this user's manual "Owned" ticks. POST { chibi_id, owned }: toggle one.
import { requireAuth, json, fail, readJson, now } from '../_helpers.js';
import { CHIBIS, CHIBI_XP, chibiIds } from '../_chibis.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const rows = (await env.DB.prepare('SELECT chibi_id FROM chibi_checklist WHERE user_id = ? AND owned = 1').bind(user.id).all()).results;
  return json({ chibis: CHIBIS, xp_thresholds: CHIBI_XP, owned: rows.map((r) => r.chibi_id) });
}

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  if (!b || typeof b.owned !== 'boolean') return fail(400, 'chibi_id and owned (true or false) are required');
  if (!chibiIds.has(b.chibi_id)) return fail(400, 'Unknown Chibi');
  await env.DB.prepare(
    'INSERT INTO chibi_checklist (user_id, chibi_id, owned, updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id, chibi_id) DO UPDATE SET owned = excluded.owned, updated_at = excluded.updated_at'
  ).bind(user.id, b.chibi_id, b.owned ? 1 : 0, now()).run();
  return json({ ok: true, chibi_id: b.chibi_id, owned: b.owned });
}
