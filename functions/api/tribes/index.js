import { requireAuth, json, fail, readJson, newId, now } from '../_helpers.js';
import { str } from '../_items.js';
import { tribeState, TRIBE_ENVS, cleanCluster, membershipOf, defaultInviteApproval } from './_tribes.js';

export async function onRequestGet({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  return json(await tribeState(request, env, user));
}

// Creates a tribe in one environment (optional unofficial cluster). Link it to servers with /api/servers/tribe.
export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const name = str(b && b.name, 40);
  if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
  const environment = b.environment === undefined || b.environment === '' ? 'official_pve' : b.environment;
  if (environment === 'single_player') return fail(400, 'Single Player is solo-only; tribes live in Official or Unofficial environments');
  if (!TRIBE_ENVS.includes(environment)) return fail(400, 'Unknown tribe environment');
  const id = newId('trb');
  const t = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tribes (id, name, owner_id, created_at, environment, cluster_name, require_invite_approval) VALUES (?,?,?,?,?,?,?)').bind(id, name, user.id, t, environment, cleanCluster(environment, b.cluster_name), defaultInviteApproval(environment)),
    env.DB.prepare("INSERT INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Owner',?)").bind(id, user.id, t),
  ]);
  return json({ ...(await tribeState(request, env, user)), created_id: id }, 201);
}

// Renames a tribe (tribe Owner only): { tribe_id, name }.
export async function onRequestPatch({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  const m = await membershipOf(env, user.id, str(b && b.tribe_id, 60));
  if (!m) return fail(404, 'Tribe not found');
  const flag = (v) => [true, false, 1, 0, '1', '0'].includes(v);
  const on = (v) => (v === true || v === 1 || v === '1' ? 1 : 0);
  // v20261225-31: Owner-only transfer of tribe ownership to another existing member: { tribe_id, transfer_owner_to }.
  if (b.transfer_owner_to !== undefined) {
    if (m.role !== 'Owner' || m.owner_id !== user.id) return fail(403, 'Only the tribe Owner can transfer ownership');
    const targetId = str(b.transfer_owner_to, 32);
    if (!targetId) return fail(400, 'Choose a tribe member to transfer ownership to');
    if (targetId === user.id) return fail(400, 'You already own this tribe');
    const target = await env.DB.prepare('SELECT user_id, role FROM tribe_memberships WHERE tribe_id = ? AND user_id = ?').bind(m.tribe_id, targetId).first();
    if (!target) return fail(404, 'That member is not in this tribe');
    await env.DB.batch([
      env.DB.prepare("UPDATE tribe_memberships SET role = 'Member' WHERE tribe_id = ? AND user_id = ? AND role = 'Owner'").bind(m.tribe_id, user.id),
      env.DB.prepare("UPDATE tribe_memberships SET role = 'Owner' WHERE tribe_id = ? AND user_id = ?").bind(m.tribe_id, targetId),
      env.DB.prepare('UPDATE tribes SET owner_id = ? WHERE id = ? AND owner_id = ?').bind(targetId, m.tribe_id, user.id),
    ]);
    return json({ ...(await tribeState(request, env, user)), transferred_to: targetId });
  }
  // v20261225-31: Owner-only tribe default for hiding the tribe name on public Showcase cards.
  if (b.hide_tribe_on_showcase !== undefined && b.name === undefined) {
    if (m.role !== 'Owner') return fail(403, 'Only the tribe Owner can change the tribe Showcase default');
    if (!flag(b.hide_tribe_on_showcase)) return fail(400, 'hide_tribe_on_showcase must be true or false');
    await env.DB.prepare('UPDATE tribes SET hide_tribe_on_showcase = ? WHERE id = ?').bind(on(b.hide_tribe_on_showcase), m.tribe_id).run();
    return json(await tribeState(request, env, user));
  }
  // v20261225-31: any member's own override for their items: { tribe_id, showcase_tribe_override: 'default'|'hide'|'show' }.
  if (b.showcase_tribe_override !== undefined && b.name === undefined) {
    const v = b.showcase_tribe_override;
    const map = { default: null, inherit: null, hide: 1, show: 0 };
    if (!(typeof v === 'string' && v in map) && v !== null) return fail(400, "showcase_tribe_override must be 'default', 'hide' or 'show'");
    await env.DB.prepare('UPDATE tribe_memberships SET showcase_tribe_override = ? WHERE tribe_id = ? AND user_id = ?').bind(v === null ? null : map[v], m.tribe_id, user.id).run();
    return json(await tribeState(request, env, user));
  }
  // Owner-only invite approval toggle: { tribe_id, require_invite_approval: true|false|1|0 }.
  if (b.require_invite_approval !== undefined && b.name === undefined) {
    if (m.role !== 'Owner') return fail(403, 'Only the tribe Owner can change invite approval');
    const v = b.require_invite_approval;
    if (![true, false, 1, 0, '1', '0'].includes(v)) return fail(400, 'require_invite_approval must be true or false');
    await env.DB.prepare('UPDATE tribes SET require_invite_approval = ? WHERE id = ?').bind(v === true || v === 1 || v === '1' ? 1 : 0, m.tribe_id).run();
    return json(await tribeState(request, env, user));
  }
  if (m.role !== 'Owner') return fail(403, 'Only the tribe Owner can rename the tribe');
  const name = str(b.name, 40);
  if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
  await env.DB.batch([
    env.DB.prepare('UPDATE tribes SET name = ? WHERE id = ?').bind(name, m.tribe_id),
    env.DB.prepare('UPDATE items SET tribe_name = ? WHERE tribe_id = ?').bind(name, m.tribe_id),
  ]);
  return json(await tribeState(request, env, user));
}
