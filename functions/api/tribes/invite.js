import { requireAuth, json, fail, readJson, membership, now } from '../_helpers.js';
import { str } from '../_items.js';
import { INVITE_DAYS, INVITE_MAX_USES, inviteLink } from './_tribes.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');

async function manager(request, env) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  const m = await membership(env, user.id);
  if (!m || (m.role !== 'Owner' && m.role !== 'Admin')) return { response: fail(403, 'Only a tribe Owner or Admin can manage invites') };
  return { user, m };
}

export async function onRequestPost({ request, env }) {
  const { user, m, response } = await manager(request, env);
  if (response) return response;
  const code = newCode();
  const expires = new Date(Date.now() + INVITE_DAYS * 86400000).toISOString();
  await env.DB.prepare('INSERT INTO tribe_invites (code, tribe_id, created_by, expires_at, max_uses, uses, created_at) VALUES (?,?,?,?,?,0,?)')
    .bind(code, m.tribe_id, user.id, expires, INVITE_MAX_USES, now()).run();
  return json({ code, link: inviteLink(request, code), expires_at: expires, max_uses: INVITE_MAX_USES }, 201);
}

export async function onRequestDelete({ request, env }) {
  const { m, response } = await manager(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  await env.DB.prepare('DELETE FROM tribe_invites WHERE code = ? AND tribe_id = ?').bind(str(b && b.code, 16), m.tribe_id).run();
  return json({ ok: true });
}
