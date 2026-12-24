// Shared auth helpers for Ark Manager (not a route: files starting with "_" are ignored by Pages routing).

const enc = new TextEncoder();

export function b64urlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('bad base64url');
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function signSession(payload, secret) {
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(body));
  return body + '.' + b64urlEncode(sig);
}

export async function verifySession(token, secret) {
  if (!token || !secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), b64urlDecode(parts[1]), enc.encode(parts[0]));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
    if (!payload || typeof payload !== 'object') return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(request) {
  const out = {};
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

export function isOpenSignup(env) {
  return String((env && env.ALLOW_OPEN_SIGNUP) || '').trim().toLowerCase() === 'true';
}

export const OWNER_ID = '434196554757177354';

export function envAllowlist(env) {
  return String((env && env.ALLOWED_DISCORD_IDS) || '').split(',').map((s) => s.trim()).filter(Boolean);
}

// Access: open sign-up (env or D1 setting), env allow-list, or the D1 allow-list. Fails closed.
export async function isAllowedDiscordUser(discordId, env) {
  if (!discordId) return false;
  if (isOpenSignup(env)) return true;
  const allowed = envAllowlist(env);
  if (allowed.includes('*') || allowed.includes(String(discordId))) return true;
  if (!env || !env.DB) return false;
  try {
    const open = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'open_signup'").first();
    if (open && open.value === 'true') return true;
    return !!(await env.DB.prepare('SELECT 1 FROM allowlist WHERE discord_id = ?').bind(String(discordId)).first());
  } catch (e) {
    console.error('allowlist lookup failed', String((e && e.message) || e));
    return false;
  }
}

export function randomHex(bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const SESSION_COOKIE = 'ark_session';
export const STATE_COOKIE = 'ark_oauth_state';
export const PENDING_COOKIE = 'ark_pending_user';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
export const PENDING_MAX_AGE = 60 * 15;

export const sessionCookie = (token) => `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}`;
export const clearSessionCookie = () => `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
export const stateCookie = (state) => `${STATE_COOKIE}=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`;
export const pendingCookie = (token) => `${PENDING_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${PENDING_MAX_AGE}`;
export const clearPendingCookie = () => `${PENDING_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
export const clearStateCookie = () => `${STATE_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;

export function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

// Returns the verified, allow-listed session payload or null.
export async function getSessionUser(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  const payload = await verifySession(token, env.SESSION_SECRET);
  // A pending-approval token must never act as a session, even if pasted into ark_session.
  if (!payload || payload.pending === true || !(await isAllowedDiscordUser(payload.id, env))) return null;
  return payload;
}

// Returns the verified pending (not allow-listed) Discord user, or null.
export async function getPendingUser(request, env) {
  const token = parseCookies(request)[PENDING_COOKIE];
  const payload = await verifySession(token, env.SESSION_SECRET);
  if (!payload || payload.pending !== true || !payload.id) return null;
  return payload;
}
