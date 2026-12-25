// POST /api/servers/tribe: set which tribe you play with on one server.
// { action: 'create' | 'attach' | 'join' | 'leave', server_mode, cluster_name, server_name, map, name?, tribe_id?, code? }
import { requireAuth, json, fail, readJson, now, newId } from '../_helpers.js';
import { str, serverNameFor, clusterFor } from '../_items.js';
import { TRIBE_ENVS, ENV_LABEL, tribeState, tribeFits, membershipOf, defaultInviteApproval, activeLink, revertOnServer, linkStatement, findInvite, redeemInviteLink } from '../tribes/_tribes.js';
import { findDirect, acceptDirect } from '../tribes/_direct.js';
import { listUserServers, trackServer } from '../_servers.js';

export async function onRequestPost({ request, env }) {
  const { user, response } = await requireAuth(request, env);
  if (response) return response;
  const b = await readJson(request, 2000);
  if (!b) return fail(400, 'Invalid JSON body');
  const action = b.action;
  if (!['create', 'attach', 'join', 'leave'].includes(action)) return fail(400, 'action must be create, attach, join or leave');
  const mode = b.server_mode;
  if (mode === 'single_player') return fail(400, 'Single Player is solo-only');
  if (!TRIBE_ENVS.includes(mode)) return fail(400, 'Unknown environment');
  const server = { server_mode: mode, cluster_name: clusterFor(mode, b.cluster_name) || '', server_name: serverNameFor(mode, b.server_name), map: str(b.map, 60) || 'The Island' };
  if (!server.server_name) return fail(400, 'Server name is required');
  const current = await activeLink(env, user.id, mode, server.cluster_name, server.server_name);
  const mismatch = (name) => `"${name}" is not a tribe for this server. It has to be ${ENV_LABEL[mode]}${server.cluster_name ? ' · ' + server.cluster_name : ''}.`;

  let tribeId = null;
  let create = null;
  if (action === 'create') {
    const name = str(b.name, 40);
    if (name.length < 2) return fail(400, 'Tribe name must be at least 2 characters');
    tribeId = newId('trb');
    create = { name };
  } else if (action === 'attach') {
    const t = await membershipOf(env, user.id, str(b.tribe_id, 60));
    if (!t) return fail(404, 'You are not in that tribe');
    if (!tribeFits(t, mode, server.cluster_name)) return fail(400, mismatch(t.name));
    tribeId = t.tribe_id;
  } else if (action === 'join') {
    const raw = str(b.code, 120);
    const m = /(?:#join=|\/join\/)([A-Za-z0-9]{4,16})/i.exec(raw);
    const code = (m ? m[1] : raw).toUpperCase();
    const direct = await findDirect(env, { token: code });
    const invite = direct || await findInvite(env, code);
    if (!invite) return fail(404, 'That invite link is invalid or has expired');
    if (!tribeFits(invite, mode, server.cluster_name)) return fail(400, mismatch(invite.name));
    const joined = direct ? await acceptDirect(env, user.id, direct) : await redeemInviteLink(env, user.id, invite);
    if (joined.error) return fail(joined.status, joined.error);
    // Approval required: a pending request was filed, so nothing on this server changes yet.
    if (joined.pending) return json({ ok: true, pending_approval: true, request_id: joined.request_id, tribe_id: joined.tribe_id, tribe_name: joined.tribe_name, reverted: 0, servers: await listUserServers(env, user.id), ...(await tribeState(request, env, user)) });
    tribeId = joined.tribe_id;
  }

  // Leaving, or switching to another tribe: revert this server's shared items first (one atomic batch).
  const statements = [];
  let reverted = 0;
  if (current && current.tribe_id !== tribeId) {
    const r = await revertOnServer(env, user.id, current);
    statements.push(...r.statements);
    reverted = r.reverted;
  }
  if (create) {
    const t = now();
    statements.push(
      env.DB.prepare('INSERT INTO tribes (id, name, owner_id, created_at, environment, cluster_name, require_invite_approval) VALUES (?,?,?,?,?,?,?)').bind(tribeId, create.name, user.id, t, mode, server.cluster_name || null, defaultInviteApproval(mode)),
      env.DB.prepare("INSERT INTO tribe_memberships (tribe_id, user_id, role, joined_at) VALUES (?,?,'Owner',?)").bind(tribeId, user.id, t),
    );
  }
  if (tribeId) {
    await trackServer(env, user.id, server);
    statements.push(linkStatement(env, user.id, server, tribeId));
  }
  if (statements.length) await env.DB.batch(statements);
  return json({ ok: true, tribe_id: tribeId, reverted, servers: await listUserServers(env, user.id), ...(await tribeState(request, env, user)) });
}
