import { getSessionUser, getPendingUser } from './_session.js';

export async function onRequestGet({ request, env }) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  const s = await getSessionUser(request, env);
  if (s) {
    const user = { id: s.id, username: s.username, displayName: s.displayName, avatarUrl: s.avatarUrl, role: s.role };
    return new Response(JSON.stringify({ authenticated: true, user }), { status: 200, headers });
  }
  const p = await getPendingUser(request, env);
  if (p) {
    const pendingUser = { id: p.id, username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl };
    return new Response(JSON.stringify({ authenticated: false, pendingApproval: true, pendingUser }), { status: 200, headers });
  }
  return new Response(JSON.stringify({ authenticated: false }), { status: 200, headers });
}
