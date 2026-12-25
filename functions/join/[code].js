import { now } from '../api/_helpers.js';
import { ENV_LABEL } from '../api/tribes/_tribes.js';

const escHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestGet({ request, env, params }) {
  const raw = String((params && params.code) || '').trim().toUpperCase();
  const code = /^[A-Z0-9]{4,16}$/.test(raw) ? raw : '';
  const origin = new URL(request.url).origin;
  const target = code ? `/#join=${code}` : '/#servers';

  let title = 'Join a Tribe on Ark Manager';
  let desc = 'Sign in with Discord to join your tribe on Ark Manager and share dinos, blueprints, and server vaults.';
  if (code) {
    try {
      let inv = await env.DB.prepare(
        'SELECT t.name, t.environment, t.cluster_name FROM tribe_invites i JOIN tribes t ON t.id = i.tribe_id WHERE i.code = ? AND (i.expires_at IS NULL OR i.expires_at > ?) AND (i.max_uses IS NULL OR i.uses < i.max_uses)'
      ).bind(code, now()).first();
      if (!inv) {
        const d = await env.DB.prepare(
          "SELECT t.name, t.environment, t.cluster_name FROM tribe_direct_invites i JOIN tribes t ON t.id = i.tribe_id WHERE i.token = ? AND i.status = 'pending' AND i.expires_at > ?"
        ).bind(code, now()).first();
        if (d) inv = d;
      }
      if (inv) {
        const envText = (ENV_LABEL[inv.environment] || inv.environment) + (inv.cluster_name ? ` · ${inv.cluster_name}` : '');
        title = `Join "${inv.name}" on Ark Manager`;
        desc = `You're invited to join ${inv.name} (${envText}) on Ark Manager. Sign in with Discord to join the tribe vault.`;
      }
    } catch {}
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#22d3ee">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ark Manager">
<meta property="og:title" content="${escHtml(title)}">
<meta property="og:description" content="${escHtml(desc)}">
<meta property="og:url" content="${escHtml(origin + (code ? '/join/' + code : '/'))}">
<meta property="og:image" content="${escHtml(origin + '/og-preview-1200x630.png')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escHtml(title)}">
<meta name="twitter:description" content="${escHtml(desc)}">
<meta name="twitter:image" content="${escHtml(origin + '/og-preview-1200x630.png')}">
<noscript><meta http-equiv="refresh" content="0;url=${escHtml(target)}"></noscript>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b12;color:#e2e8f0;font-family:Inter,system-ui,sans-serif;text-align:center;padding:24px}a{color:#22d3ee;font-weight:700}</style>
</head>
<body>
<div>
  <h1 style="font-size:20px;margin:0 0 8px">${escHtml(title)}</h1>
  <p style="color:#94a3b8;font-size:14px;margin:0 0 16px">Opening Ark Manager…</p>
  <a href="${escHtml(target)}">Continue to Ark Manager</a>
</div>
<script>location.replace(${JSON.stringify(target)});</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
