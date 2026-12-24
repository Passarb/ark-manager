import { clearSessionCookie, clearPendingCookie, redirect } from './_session.js';

export async function onRequestPost() {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', clearSessionCookie());
  headers.append('Set-Cookie', clearPendingCookie());
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
}

export async function onRequestGet() {
  return redirect('/', [clearSessionCookie(), clearPendingCookie()]);
}
