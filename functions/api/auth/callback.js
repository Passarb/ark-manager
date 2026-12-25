import {
  parseCookies, timingSafeEqualStr, isAllowedDiscordUser, signSession,
  sessionCookie, clearSessionCookie, pendingCookie, clearPendingCookie, clearStateCookie, redirect, PENDING_MAX_AGE, SESSION_MAX_AGE, STATE_COOKIE, OWNER_ID,
} from './_session.js';
import { upsertUser, now as isoNow } from '../_helpers.js';
import { sendNotification } from '../_notify.js';
import { guildMembershipCached, discordOAuthBase } from '../_discord.js';

function defaultAvatar(id) {
  let idx = 0;
  try { idx = Number((BigInt(id) >> 22n) % 6n); } catch { idx = 0; }
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const clear = [clearStateCookie()];
  const fail = (reason) => redirect(`/?auth_error=${reason}`, clear);

  if (url.searchParams.get('error')) return fail('cancelled');

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = parseCookies(request)[STATE_COOKIE];
  if (!code || !state || !timingSafeEqualStr(state, cookieState)) return fail('oauth_failed');
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET || !env.SESSION_SECRET) return fail('oauth_failed');

  let user;
  try {
    const oauthBase = discordOAuthBase(env, request);
    const tokenRes = await fetch(`${oauthBase}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${url.origin}/api/auth/callback`,
      }).toString(),
    });
    if (!tokenRes.ok) return fail('oauth_failed');
    const tok = await tokenRes.json();
    if (!tok || !tok.access_token) return fail('oauth_failed');

    const meRes = await fetch(`${oauthBase}/users/@me`, {
      headers: { Authorization: `Bearer ${tok.access_token}`, Accept: 'application/json' },
    });
    if (!meRes.ok) return fail('oauth_failed');
    user = await meRes.json();
  } catch {
    return fail('oauth_failed');
  }

  if (!user || !user.id) return fail('oauth_failed');
  const avatarUrl = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${String(user.avatar).startsWith('a_') ? 'gif' : 'png'}?size=128`
    : defaultAvatar(user.id);

  const now = Math.floor(Date.now() / 1000);
  const discordId = String(user.id);
  const displayName = user.global_name || user.username;

  if (!(await isAllowedDiscordUser(discordId, env))) {
    // Log or update a pending access request in D1 (deduped so retries never spam notifications).
    let shouldNotify = false;
    if (env && env.DB) {
      try {
        const t = isoNow();
        const existing = await env.DB.prepare('SELECT discord_id, status FROM access_requests WHERE discord_id = ?').bind(discordId).first();
        if (!existing) {
          await env.DB.prepare(
            `INSERT INTO access_requests (discord_id, username, display_name, avatar_url, status, first_requested_at, last_requested_at, request_count)
             VALUES (?1,?2,?3,?4,'pending',?5,?5,1)`
          ).bind(discordId, user.username, displayName, avatarUrl, t).run();
          shouldNotify = true;
        } else if (existing.status === 'approved') {
          // Was approved previously, then removed from allowlist -> put back into pending once and notify.
          await env.DB.prepare(
            `UPDATE access_requests SET username = ?1, display_name = ?2, avatar_url = ?3, status = 'pending', last_requested_at = ?4, request_count = request_count + 1, reviewed_at = NULL, reviewed_by = NULL WHERE discord_id = ?5`
          ).bind(user.username, displayName, avatarUrl, t, discordId).run();
          shouldNotify = true;
        } else {
          // Already pending or denied -> update profile/timestamp only, no duplicate alert.
          await env.DB.prepare(
            `UPDATE access_requests SET username = ?1, display_name = ?2, avatar_url = ?3, last_requested_at = ?4, request_count = request_count + 1 WHERE discord_id = ?5`
          ).bind(user.username, displayName, avatarUrl, t, discordId).run();
        }
      } catch (e) {
        console.error('access_request upsert failed', String((e && e.message) || e));
      }
    }

    if (shouldNotify) {
      const p = sendNotification(env, 'access_request', {
        discord_id: discordId,
        username: user.username,
        displayName,
        avatarUrl,
      });
      if (typeof waitUntil === 'function') waitUntil(p);
      else await p;
    }

    // Remember who they are for 15 minutes so the pending screen can show their profile and status.
    const pendingToken = await signSession({
      id: discordId,
      username: user.username,
      displayName,
      avatarUrl,
      pending: true,
      iat: now,
      exp: now + PENDING_MAX_AGE,
    }, env.SESSION_SECRET);
    return redirect('/?auth_error=not_allowed', [clearStateCookie(), clearSessionCookie(), pendingCookie(pendingToken)]);
  }

  const payload = {
    id: discordId,
    username: user.username,
    displayName,
    avatarUrl,
    role: discordId === OWNER_ID ? 'owner' : 'member',
    iat: now,
    exp: now + SESSION_MAX_AGE,
  };
  try {
    await upsertUser(env, payload);
  } catch (e) {
    console.error('user upsert failed', String((e && e.message) || e)); // requireAuth retries later
  }
  // v20261225-22: best-effort Beta Tester role for new sign-ins already in the Ark Manager Discord. Never blocks sign-in.
  try {
    const roleCheck = guildMembershipCached(env, request, discordId, { refresh: true }).catch(() => null);
    if (typeof waitUntil === 'function') waitUntil(roleCheck);
    else await roleCheck;
  } catch {}
  const token = await signSession(payload, env.SESSION_SECRET);
  return redirect('/', [sessionCookie(token), clearPendingCookie(), clearStateCookie()]);
}
