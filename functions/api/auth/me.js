import { getSessionUser, getPendingUser, OWNER_ID } from './_session.js';
import { readJson, fail } from '../_helpers.js';
import { getAiQuotaStatus } from '../_ai_quota.js';
import { guildMembershipCached, guildMembershipOnly } from '../_discord.js';

export async function onRequestGet({ request, env }) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  const s = await getSessionUser(request, env);
  if (s) {
    let defaultPublic = false;
    let hideShowcaseOwner = false;
    try {
      const row = await env.DB.prepare('SELECT default_public, hide_showcase_owner FROM users WHERE id = ?').bind(s.id).first();
      defaultPublic = !!(row && row.default_public);
      hideShowcaseOwner = !!(row && row.hide_showcase_owner);
    } catch {}
    const user = { id: s.id, username: s.username, displayName: s.displayName, avatarUrl: s.avatarUrl, role: s.id === OWNER_ID ? 'owner' : 'member', isOwner: s.id === OWNER_ID, default_public: defaultPublic, hide_showcase_owner: hideShowcaseOwner };
    const ai_quota = await getAiQuotaStatus(env);
    // v20261225-19: true / false / null (unknown). Never fails the request.
    let in_discord_guild = null;
    // v20261225-22: also auto-assigns the Beta Tester role to guild members (best-effort). ?refresh=1 bypasses the KV cache.
    const refresh = new URL(request.url).searchParams.get('refresh') === '1';
    try { in_discord_guild = await guildMembershipCached(env, request, s.id, { refresh }); } catch { in_discord_guild = null; }
    return new Response(JSON.stringify({ authenticated: true, user, ai_quota, in_discord_guild }), { status: 200, headers });
  }
  const p = await getPendingUser(request, env);
  if (p) {
    const pendingUser = { id: p.id, username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl };
    // v20261225-29: lets the Pending Approval screen hide its Join Discord prompt when already in the server. No role side effect.
    let in_discord_guild = null;
    try { in_discord_guild = await guildMembershipOnly(env, request, p.id); } catch { in_discord_guild = null; }
    return new Response(JSON.stringify({ authenticated: false, pendingApproval: true, pendingUser, in_discord_guild }), { status: 200, headers });
  }
  return new Response(JSON.stringify({ authenticated: false }), { status: 200, headers });
}

export async function onRequestPatch({ request, env }) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  const s = await getSessionUser(request, env);
  if (!s) return fail(401, 'Sign in required');
  const b = await readJson(request, 2000);
  // v20261225-31: per-user Showcase handle privacy, editable only by the signed-in user themself.
  if (b && typeof b.hide_showcase_owner === 'boolean' && b.default_public === undefined) {
    await env.DB.prepare('UPDATE users SET hide_showcase_owner = ? WHERE id = ?').bind(b.hide_showcase_owner ? 1 : 0, s.id).run();
    return new Response(JSON.stringify({ ok: true, hide_showcase_owner: b.hide_showcase_owner }), { status: 200, headers });
  }
  if (!b || typeof b.default_public !== 'boolean') return fail(400, 'default_public must be a boolean');
  await env.DB.prepare('UPDATE users SET default_public = ? WHERE id = ?').bind(b.default_public ? 1 : 0, s.id).run();
  return new Response(JSON.stringify({ ok: true, default_public: b.default_public }), { status: 200, headers });
}
