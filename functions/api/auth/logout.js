import { clearSessionCookie, redirect } from './_session.js';

export async function onRequestPost() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': clearSessionCookie() },
  });
}

export async function onRequestGet() {
  return redirect('/', [clearSessionCookie()]);
}
