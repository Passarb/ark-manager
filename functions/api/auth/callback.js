import {
  parseCookies, timingSafeEqualStr, isAllowedDiscordUser, signSession,
  sessionCookie, clearSessionCookie, pendingCookie, clearPendingCookie, clearStateCookie, redirect, PENDING_MAX_AGE, SESSION_MAX_AGE, STATE_COOKIE, OWNER_ID,
} from './_session.js';
import { upsertUser } from '../_helpers.js';

function defaultAvatar(id) {
  let idx = 0;
  try { idx = Number((BigInt(id) >> 22n) % 6n); } catch { idx = 0; }
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

export async function onRequestGet({ request, env }) {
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
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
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

    const meRes = await fetch('https://discord.com/api/users/@me', {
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

  if (!(await isAllowedDiscordUser(user.id, env))) {
    // Signed in with Discord, but not on the beta allowlist: remember who they are for 15 minutes
    // so the sign-in screen can show their Discord User ID. This never grants app access.
    const pendingToken = await signSession({
      id: String(user.id),
      username: user.username,
      displayName: user.global_name || user.username,
      avatarUrl,
      pending: true,
      iat: now,
      exp: now + PENDING_MAX_AGE,
    }, env.SESSION_SECRET);
    return redirect('/?auth_error=not_allowed', [clearStateCookie(), clearSessionCookie(), pendingCookie(pendingToken)]);
  }

  const payload = {
    id: String(user.id),
    username: user.username,
    displayName: user.global_name || user.username,
    avatarUrl,
    role: String(user.id) === OWNER_ID ? 'owner' : 'member',
    iat: now,
    exp: now + SESSION_MAX_AGE,
  };
  try {
    await upsertUser(env, payload);
  } catch (e) {
    console.error('user upsert failed', String((e && e.message) || e)); // requireAuth retries later
  }
  const token = await signSession(payload, env.SESSION_SECRET);
  return redirect('/', [sessionCookie(token), clearPendingCookie(), clearStateCookie()]);
}
