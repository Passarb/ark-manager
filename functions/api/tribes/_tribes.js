import { now, newId } from '../_helpers.js';
import { UNOFFICIAL, sameCluster, sameServer, serverKeyFor, str } from '../_items.js';

export const INVITE_DAYS = 14;
export const INVITE_MAX_USES = 25;
export const TRIBE_ENVS = ['official_pve', 'official_pvp', 'unofficial_pve', 'unofficial_pvp'];
export const ENV_LABEL = { official_pve: 'Official PvE', official_pvp: 'Official PvP', unofficial_pve: 'Unofficial PvE', unofficial_pvp: 'Unofficial PvP', single_player: 'Single Player' };

export const inviteLink = (request, code) => `${new URL(request.url).origin}/join/${code}`;

// Every tribe the user belongs to.
export async function memberships(env, userId) {
  return (await env.DB.prepare(
    `SELECT m.tribe_id, m.role, m.joined_at, m.showcase_tribe_override, t.name, t.owner_id, t.environment, t.cluster_name, t.require_invite_approval, t.hide_tribe_on_showcase
     FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id WHERE m.user_id = ? ORDER BY m.joined_at`
  ).bind(userId).all()).results;
}
export async function membershipOf(env, userId, tribeId) {
  if (!tribeId) return null;
  return env.DB.prepare(
    `SELECT m.tribe_id, m.role, m.showcase_tribe_override, t.name, t.owner_id, t.environment, t.cluster_name, t.require_invite_approval, t.hide_tribe_on_showcase
     FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id WHERE m.user_id = ? AND m.tribe_id = ?`
  ).bind(userId, tribeId).first();
}
export const isManager = (m) => !!m && (m.role === 'Owner' || m.role === 'Admin');

// A tribe fits an item/character when the environment matches and, on unofficial servers, the cluster matches.
export const tribeFits = (tribe, mode, cluster) =>
  !!tribe && tribe.environment === mode && (!UNOFFICIAL.includes(mode) || sameCluster(tribe.cluster_name, cluster));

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
    tribe: { id: m.tribe_id, name: m.name, owner_id: m.owner_id, my_role: m.role, environment: m.environment, cluster_name: m.cluster_name || null,
      require_invite_approval: Number(m.require_invite_approval) ? 1 : 0,
      hide_tribe_on_showcase: Number(m.hide_tribe_on_showcase) ? 1 : 0, showcase_tribe_override: m.showcase_tribe_override === null || m.showcase_tribe_override === undefined ? null : Number(m.showcase_tribe_override), join_requests: m.role === 'Owner' ? await pendingJoinRequests(env, m.tribe_id) : [] },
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

/* ---------- the tribe you play with on each server ---------- */
// Every server link the user has, limited to tribes they still belong to.
export async function serverLinks(env, userId) {
  return (await env.DB.prepare(
    `SELECT s.server_key, s.server_mode, s.cluster_name, s.server_name, s.map, s.tribe_id, t.name AS tribe_name, t.environment, m.role,
       (SELECT COUNT(*) FROM tribe_memberships x WHERE x.tribe_id = s.tribe_id) AS member_count
     FROM server_tribe_memberships s
     JOIN tribe_memberships m ON m.tribe_id = s.tribe_id AND m.user_id = s.user_id
     JOIN tribes t ON t.id = s.tribe_id
     WHERE s.user_id = ? ORDER BY s.created_at`
  ).bind(userId).all()).results;
}
export const linkFor = (links, mode, cluster, name) => links.find((l) => sameServer(l, mode, cluster, name)) || null;
export async function activeLink(env, userId, mode, cluster, name) {
  if (mode === 'single_player') return null;
  return linkFor(await serverLinks(env, userId), mode, cluster, name);
}

// Leaving or switching tribes on one server: the user's items there that were shared with that tribe become
// private, and their characters there stop being shared. Nothing is deleted; other servers are untouched.
export async function revertOnServer(env, userId, link) {
  const here = (r, mode) => sameServer({ server_mode: mode, cluster_name: r.cluster_name, server_name: r.server_name }, link.server_mode, link.cluster_name, link.server_name);
  const items = (await env.DB.prepare('SELECT id, server_mode, cluster_name, server_name FROM items WHERE owner_id = ? AND tribe_id = ?').bind(userId, link.tribe_id).all()).results
    .filter((r) => here(r, r.server_mode));
  const chars = (await env.DB.prepare('SELECT id, environment, cluster_name, server_name FROM characters WHERE owner_id = ? AND tribe_id = ?').bind(userId, link.tribe_id).all()).results
    .filter((r) => here(r, r.environment));
  return {
    reverted: items.length,
    statements: [
      ...items.map((r) => env.DB.prepare("UPDATE items SET tribe_id = NULL, tribe_name = NULL, visibility = 'private', updated_at = ? WHERE id = ?").bind(now(), r.id)),
      ...chars.map((r) => env.DB.prepare('UPDATE characters SET tribe_id = NULL WHERE id = ?').bind(r.id)),
      env.DB.prepare('DELETE FROM server_tribe_memberships WHERE user_id = ? AND server_key = ?').bind(userId, link.server_key),
    ],
  };
}

// Sets (or replaces) the tribe the user plays with on a server. Callers revert the previous tribe first.
export const linkStatement = (env, userId, server, tribeId) =>
  env.DB.prepare(
    `INSERT INTO server_tribe_memberships (user_id, server_key, server_mode, cluster_name, server_name, map, tribe_id, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
     ON CONFLICT(user_id, server_key) DO UPDATE SET server_mode = ?3, cluster_name = ?4, server_name = ?5, map = ?6, tribe_id = ?7, created_at = ?8`
  ).bind(userId, serverKeyFor(server.server_mode, server.cluster_name, server.server_name), server.server_mode, server.cluster_name || '', server.server_name, server.map || '', tribeId, now());

// Adds the user to the roster from an invite code. Returns { tribe_id, already } or { error, status }.
export async function findInvite(env, code) {
  return env.DB.prepare(
    'SELECT i.code, i.tribe_id, t.name, t.environment, t.cluster_name FROM tribe_invites i JOIN tribes t ON t.id = i.tribe_id WHERE i.code = ? AND (i.expires_at IS NULL OR i.expires_at > ?) AND (i.max_uses IS NULL OR i.uses < i.max_uses)'
  ).bind(code, now()).first();
}
export async function joinByInvite(env, userId, invite) {
  if (await membershipOf(env, userId, invite.tribe_id)) return { tribe_id: invite.tribe_id, already: true };
  const claimed = await env.DB.prepare('UPDATE tribe_invites SET uses = uses + 1 WHERE code = ? AND (max_uses IS NULL OR uses < max_uses) RETURNING code').bind(invite.code).first();
  if (!claimed) return { error: 'That invite link has reached its limit', status: 404 };
  await env.DB.prepare("INSERT OR IGNORE INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Member',?)").bind(invite.tribe_id, userId, now()).run();
  return { tribe_id: invite.tribe_id, already: false };
}

/* ---------- per-tribe invite approval mode (v20261225-27) ---------- */
// Shareable invite links: auto-join when the tribe's require_invite_approval is 0, otherwise a pending join request
// that the tribe Owner approves or denies. Direct 1:1 invites never go through here.
export const defaultInviteApproval = (environment) => (String(environment || '').endsWith('_pvp') ? 1 : 0);

const missingApprovalSchema = (e) => /no such (column|table)/i.test(String(e && e.message));

export async function pendingJoinRequests(env, tribeId) {
  try {
    return (await env.DB.prepare(
      `SELECT r.id, r.user_id, r.invite_code, r.created_at, u.username, u.display_name, u.avatar_url
       FROM tribe_join_requests r LEFT JOIN users u ON u.id = r.user_id
       WHERE r.tribe_id = ? AND r.status = 'pending' ORDER BY r.created_at LIMIT 100`
    ).bind(tribeId).all()).results.map((r) => ({
      id: r.id, user_id: r.user_id, invite_code: r.invite_code, created_at: r.created_at,
      handle: '@' + (r.username || r.user_id), name: r.display_name || r.username || 'Player', avatar_url: r.avatar_url || null,
    }));
  } catch (e) {
    if (missingApprovalSchema(e)) return [];
    throw e;
  }
}

async function approvalRequired(env, tribeId) {
  try {
    const t = await env.DB.prepare('SELECT require_invite_approval FROM tribes WHERE id = ?').bind(tribeId).first();
    return !!(t && Number(t.require_invite_approval));
  } catch (e) {
    if (missingApprovalSchema(e)) return false;
    throw e;
  }
}

// Redeems a shareable invite link: joins right away, or files (or reuses) a pending join request.
// Returns { tribe_id, already } | { tribe_id, pending: true, request_id, tribe_name } | { error, status }.
export async function redeemInviteLink(env, userId, invite) {
  if (await membershipOf(env, userId, invite.tribe_id)) return { tribe_id: invite.tribe_id, already: true };
  if (!(await approvalRequired(env, invite.tribe_id))) {
    const joined = await joinByInvite(env, userId, invite);
    // Approval was switched off: close any request this user still had waiting.
    if (!joined.error) {
      try { await env.DB.prepare("UPDATE tribe_join_requests SET status = 'approved', decided_at = ? WHERE tribe_id = ? AND user_id = ? AND status = 'pending'").bind(now(), invite.tribe_id, userId).run(); } catch (e) { if (!missingApprovalSchema(e)) throw e; }
    }
    return joined;
  }
  const findPending = () => env.DB.prepare("SELECT id FROM tribe_join_requests WHERE tribe_id = ? AND user_id = ? AND status = 'pending'").bind(invite.tribe_id, userId).first();
  let existing = await findPending();
  if (!existing) {
    const id = newId('jrq');
    try {
      await env.DB.prepare("INSERT INTO tribe_join_requests (id, tribe_id, user_id, invite_code, status, created_at) VALUES (?,?,?,?,'pending',?)")
        .bind(id, invite.tribe_id, userId, invite.code, now()).run();
      existing = { id };
    } catch (e) {
      existing = await findPending();
      if (!existing) throw e;
    }
  }
  return { tribe_id: invite.tribe_id, pending: true, request_id: existing.id, tribe_name: invite.name };
}

// Leaving a tribe entirely: its shared items go back to private on every server.
export const detachItems = (env, userId, tribeId) =>
  env.DB.prepare("UPDATE items SET tribe_id = NULL, tribe_name = NULL, visibility = 'private' WHERE owner_id = ? AND tribe_id = ?").bind(userId, tribeId);
export const detachCharacters = (env, userId, tribeId) =>
  env.DB.prepare('UPDATE characters SET tribe_id = NULL WHERE owner_id = ? AND tribe_id = ?').bind(userId, tribeId);
export const detachServers = (env, userId, tribeId) =>
  env.DB.prepare('DELETE FROM server_tribe_memberships WHERE user_id = ? AND tribe_id = ?').bind(userId, tribeId);

// Works out which tribe an item is bound to, based on the server it is on.
// Private and Single Player items are always personal. Otherwise the tribe is the one you play with on that
// server. requested: undefined = keep/auto. moved = the item is changing servers, so the old tag is dropped.
export async function resolveItemTribe(env, userId, { visibility, mode, cluster, server, requested, current, moved }) {
  if (visibility === 'private' || mode === 'single_player') return { tribe: null };
  const mine = await memberships(env, userId);
  const link = await activeLink(env, userId, mode, cluster, server);
  const linked = link && mine.find((t) => t.tribe_id === link.tribe_id);
  const solo = 'You are Solo on this server, so this item can only be Private or Public. Add your tribe to it on the Servers tab first.';
  const kept = !moved && current ? mine.find((t) => t.tribe_id === current && tribeFits(t, mode, cluster)) : null;
  if (requested !== undefined) {
    const id = str(requested, 60);
    if (!id) return visibility === 'tribe' ? (linked ? { tribe: linked } : { error: solo }) : { tribe: null };
    const t = mine.find((m) => m.tribe_id === id);
    if (!t) return { error: 'You are not in that tribe' };
    if (!tribeFits(t, mode, cluster)) return { error: `"${t.name}" is in a different environment${UNOFFICIAL.includes(mode) ? ' or cluster' : ''}, so this item can't be shared with it` };
    if (kept && kept.tribe_id === id) return { tribe: kept };
    if (!linked || linked.tribe_id !== id) return { error: linked ? `On this server you are in "${linked.name}", so this item can't be shared with "${t.name}"` : solo };
    return { tribe: t };
  }
  if (moved) return { tribe: null };
  if (kept) return { tribe: kept };
  if (visibility === 'tribe') return linked ? { tribe: linked } : { error: solo };
  return { tribe: null };
}
