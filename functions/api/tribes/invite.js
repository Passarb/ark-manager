import { requireAuth, json, fail, readJson, now } from '../_helpers.js';
import { str } from '../_items.js';
import { INVITE_DAYS, INVITE_MAX_USES, inviteLink, membershipOf, memberships, isManager } from './_tribes.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');

// tribe_id picks the tribe; omitted, it works only when the user manages exactly one tribe.
async function manager(request, env, tribeId) {
  const { user, response } = await requireAuth(request, env);
  if (response) return { response };
  let m;
  if (tribeId) m = await membershipOf(env, user.id, tribeId);
  else {
    const managed = (await memberships(env, user.id)).filter(isManager);
    if (managed.length > 1) return { response: fail(400, 'tribe_id is required') };
    m = managed[0];
  }
  if (!isManager(m)) return { response: fail(403, 'Only a tribe Owner or Admin can manage invites') };
  return { user, m };
}

export async function onRequestPost({ request, env }) {
  const b = (await readJson(request, 2000)) || {};
  const { user, m, response } = await manager(request, env, str(b.tribe_id, 60));
  if (response) return response;
  const code = newCode();
  const rawUses = Number(b.max_uses);
  const maxUses = Number.isInteger(rawUses) && rawUses >= 1 && rawUses <= 100 ? rawUses : INVITE_MAX_USES;
  const rawDays = Number(b.expires_days);
  const days = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 30 ? rawDays : INVITE_DAYS;
  const expires = new Date(Date.now() + days * 86400000).toISOString();
  await env.DB.prepare('INSERT INTO tribe_invites (code, tribe_id, created_by, expires_at, max_uses, uses, created_at) VALUES (?,?,?,?,?,0,?)')
    .bind(code, m.tribe_id, user.id, expires, maxUses, now()).run();
  return json({ code, tribe_id: m.tribe_id, link: inviteLink(request, code), expires_at: expires, max_uses: maxUses }, 201);
}

export async function onRequestDelete({ request, env }) {
  const b = (await readJson(request, 2000)) || {};
  const code = str(b.code, 16);
  let tribeId = str(b.tribe_id, 60);
  if (!tribeId && code) {
    const inv = await env.DB.prepare('SELECT tribe_id FROM tribe_invites WHERE code = ?').bind(code).first();
    tribeId = inv ? inv.tribe_id : '';
  }
  const { m, response } = await manager(request, env, tribeId);
  if (response) return response;
  await env.DB.prepare('DELETE FROM tribe_invites WHERE code = ? AND tribe_id = ?').bind(code, m.tribe_id).run();
  return json({ ok: true });
}
