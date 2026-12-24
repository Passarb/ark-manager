// Shared helpers for protected /api/* routes (no onRequest export, so this is not a route).
import { getSessionUser, OWNER_ID } from './auth/_session.js';

export { OWNER_ID };

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
export const fail = (status, error, extra = {}) => json({ error, ...extra }, status);
export const now = () => new Date().toISOString();
export const newId = (prefix) => prefix + '_' + crypto.randomUUID();

export async function upsertUser(env, u) {
  const t = now();
  const role = String(u.id) === OWNER_ID ? 'owner' : 'member';
  await env.DB.prepare(
    `INSERT INTO users (id, username, display_name, avatar_url, role, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT(id) DO UPDATE SET username = ?2, display_name = ?3, avatar_url = ?4, role = ?5, last_seen_at = ?6`
  ).bind(String(u.id), u.username || 'user', u.displayName || u.username || 'user', u.avatarUrl || null, role, t).run();
}

// Returns { user } for an allow-listed session, or { response } to send back.
export async function requireAuth(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) return { response: fail(403, 'Cross-origin request refused') };
  }
  const s = await getSessionUser(request, env);
  if (!s) return { response: fail(401, 'Sign in required') };
  const row = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(s.id).first();
  if (!row) await upsertUser(env, s);
  const user = { id: s.id, username: s.username, displayName: s.displayName, avatarUrl: s.avatarUrl, isOwner: s.id === OWNER_ID };
  return { user };
}

export async function readJson(request, maxBytes = 3000000) {
  if (Number(request.headers.get('Content-Length') || 0) > maxBytes) return null;
  try {
    const text = await request.text();
    if (text.length > maxBytes) return null;
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export async function membership(env, userId) {
  return env.DB.prepare(
    'SELECT m.tribe_id, m.role, t.name, t.owner_id FROM tribe_memberships m JOIN tribes t ON t.id = m.tribe_id WHERE m.user_id = ?'
  ).bind(userId).first();
}

/* ---------- images ---------- */
export const MAX_IMAGE_BYTES = 1572864; // 1.5 MB

function sniff(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}
export function checkImage(bytes) {
  if (!bytes || !bytes.length) return { error: 'Empty image' };
  if (bytes.length > MAX_IMAGE_BYTES) return { error: 'Image is too large (max 1.5 MB)' };
  const contentType = sniff(bytes);
  if (!contentType) return { error: 'Only JPEG, PNG or WebP images are accepted' };
  return { bytes, contentType };
}
export function decodeDataUrl(dataUrl) {
  const m = typeof dataUrl === 'string' && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return { error: 'Expected a JPEG, PNG or WebP data URL' };
  if (m[2].length > MAX_IMAGE_BYTES * 1.4) return { error: 'Image is too large (max 1.5 MB)' };
  let bin;
  try { bin = atob(m[2]); } catch { return { error: 'Invalid base64' }; }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return checkImage(bytes);
}
export function toDataUrl(bytes, contentType) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:' + contentType + ';base64,' + btoa(bin);
}
export async function sha256Hex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function deleteImageIfUnused(env, imageId) {
  if (!imageId) return;
  const used = await env.DB.prepare('SELECT 1 FROM items WHERE image_id = ? LIMIT 1').bind(imageId).first();
  if (used) return;
  const implant = await env.DB.prepare('SELECT 1 FROM characters WHERE implant_image_id = ? LIMIT 1').bind(imageId).first();
  if (implant) return;
  await env.IMAGES.delete(imageId);
  await env.DB.prepare('DELETE FROM images WHERE id = ?').bind(imageId).run();
}
