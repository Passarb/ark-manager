import { now } from '../_helpers.js';
import { UNOFFICIAL, sameCluster, str } from '../_items.js';

export const INVITE_DAYS = 14;
export const INVITE_MAX_USES = 25;
export const TRIBE_ENVS = ['official_pve', 'official_pvp', 'unofficial_pve', 'unofficial_pvp'];
export const ENV_LABEL = { official_pve: 'Official PvE', official_pvp: 'Official PvP', unofficial_pve: 'Unofficial PvE', unofficial_pvp: 'Unofficial PvP', single_player: 'Single Player' };
const OFFICIAL_ENVS = ['official_pve', 'official_pvp'];

export const inviteLink = (request, code) => `${new URL(request.url).origin}/#join=${code}`;

// Every tribe the user belongs to.
export async function memberships(env, userId) {
  return (await env.DB.prepare(
    `SELECT m.tribe_id, m.role, m.joined_at, t.name, t.owner_id, t.environment, t.cluster_name
     FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id WHERE m.user_id = ? ORDER BY m.joined_at`
  ).bind(userId).all()).results;
}
export async function membershipOf(env, userId, tribeId) {
  if (!tribeId) return null;
  return env.DB.prepare(
    `SELECT m.tribe_id, m.role, t.name, t.owner_id, t.environment, t.cluster_name
     FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id WHERE m.user_id = ? AND m.tribe_id = ?`
  ).bind(userId, tribeId).first();
}
export const isManager = (m) => !!m && (m.role === 'Owner' || m.role === 'Admin');

// A tribe fits an item/character when the environment matches and, on unofficial servers, the cluster matches.
export const tribeFits = (tribe, mode, cluster) =>
  !!tribe && tribe.environment === mode && (!UNOFFICIAL.includes(mode) || sameCluster(tribe.cluster_name, cluster));

// Official PvE / PvP: one tribe each. Returns an error message or null.
export async function slotError(env, userId, environment, exceptTribeId = null) {
  if (!OFFICIAL_ENVS.includes(environment)) return null;
  const hit = (await memberships(env, userId)).find((m) => m.environment === environment && m.tribe_id !== exceptTribeId);
  return hit ? `You are already in "${hit.name}" on ${ENV_LABEL[environment]}. Each player can be in only one tribe per Official environment.` : null;
}

export const cleanCluster = (environment, v) => (UNOFFICIAL.includes(environment) ? str(v, 60) || null : null);

async function tribeDetail(request, env, m) {
  const members = (await env.DB.prepare(
    `SELECT m.user_id, m.role, m.joined_at, u.username, u.display_name, u.avatar_url FROM tribe_memberships m LEFT JOIN users u ON u.id = m.user_id
     WHERE m.tribe_id = ? ORDER BY CASE m.role WHEN 'Owner' THEN 0 WHEN 'Admin' THEN 1 ELSE 2 END, m.joined_at`
  ).bind(m.tribe_id).all()).results.map((r) => ({
    user_id: r.user_id, role: r.role, joined_at: r.joined_at,
    handle: '@' + (r.username || r.user_id), name: r.display_name || r.username || 'Member', avatarUrl: r.avatar_url,
  }));
  let invites = [];
  if (isManager(m)) {
    invites = (await env.DB.prepare(
      'SELECT code, expires_at, max_uses, uses FROM tribe_invites WHERE tribe_id = ? AND (expires_at IS NULL OR expires_at > ?) AND (max_uses IS NULL OR uses < max_uses) ORDER BY created_at DESC LIMIT 10'
    ).bind(m.tribe_id, now()).all()).results.map((i) => ({ ...i, link: inviteLink(request, i.code) }));
  }
  return {
    tribe: { id: m.tribe_id, name: m.name, owner_id: m.owner_id, my_role: m.role, environment: m.environment, cluster_name: m.cluster_name || null },
    id: m.tribe_id, name: m.name, environment: m.environment, cluster_name: m.cluster_name || null, my_role: m.role,
    members, invites,
  };
}

// { tribes: [...] } plus the legacy single-tribe shape (first tribe) for older clients.
export async function tribeState(request, env, user) {
  const ms = await memberships(env, user.id);
  const tribes = [];
  for (const m of ms) tribes.push(await tribeDetail(request, env, m));
  const first = tribes[0];
  return { tribes, tribe: first ? first.tribe : null, members: first ? first.members : [], invites: first ? first.invites : [] };
}

// Leaving/removal: the member's items shared with that tribe go back to private; other tribes are untouched.
export const detachItems = (env, userId, tribeId) =>
  env.DB.prepare("UPDATE items SET tribe_id = NULL, tribe_name = NULL, visibility = CASE visibility WHEN 'tribe' THEN 'private' ELSE visibility END WHERE owner_id = ? AND tribe_id = ?").bind(userId, tribeId);
export const detachCharacters = (env, userId, tribeId) =>
  env.DB.prepare('UPDATE characters SET tribe_id = NULL WHERE owner_id = ? AND tribe_id = ?').bind(userId, tribeId);

// Works out which tribe an item is bound to.
// Private items are always personal (tribe_id null). Tribe items must be bound to one of the owner's tribes in the
// same environment (and cluster); public items may optionally be bound to one. requested: undefined = keep/auto.
export async function resolveItemTribe(env, userId, { visibility, mode, cluster, requested, current }) {
  if (visibility === 'private' || mode === 'single_player') return { tribe: null };
  const mine = await memberships(env, userId);
  const fitting = mine.filter((t) => tribeFits(t, mode, cluster));
  if (requested !== undefined) {
    const id = str(requested, 60);
    if (!id) return visibility === 'tribe' ? { error: 'Pick the tribe to share this item with' } : { tribe: null };
    const t = mine.find((m) => m.tribe_id === id);
    if (!t) return { error: 'You are not in that tribe' };
    if (!tribeFits(t, mode, cluster)) return { error: `"${t.name}" is in a different environment${UNOFFICIAL.includes(mode) ? ' or cluster' : ''}, so this item can't be shared with it` };
    return { tribe: t };
  }
  const kept = current && fitting.find((t) => t.tribe_id === current);
  if (kept) return { tribe: kept };
  if (visibility === 'tribe') {
    if (fitting.length === 1) return { tribe: fitting[0] };
    if (!fitting.length) return { error: 'You are not in a tribe in this environment' + (UNOFFICIAL.includes(mode) ? ' / cluster' : '') + ', so this item can only be Private or Public' };
    return { error: 'Pick which tribe to share this item with' };
  }
  return { tribe: null };
}
