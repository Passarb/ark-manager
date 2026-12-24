// Outbound webhook notifications for Ark Manager (Grok Bot webhook routine or Discord webhook).
import { now } from './_helpers.js';

const SETTING_KEYS = ['notify_webhook_url', 'notify_webhook_key', 'notify_on_access', 'notify_on_feedback'];

async function loadSettingsMap(env) {
  const map = {};
  if (!env || !env.DB) return map;
  try {
    const rows = (await env.DB.prepare(
      `SELECT key, value FROM app_settings WHERE key IN (${SETTING_KEYS.map(() => '?').join(',')})`
    ).bind(...SETTING_KEYS).all()).results || [];
    for (const r of rows) map[r.key] = r.value;
  } catch (e) {
    console.error('notify settings read failed', String((e && e.message) || e));
  }
  return map;
}

export async function getNotifyConfig(env) {
  const s = await loadSettingsMap(env);
  const url = String(s.notify_webhook_url || (env && env.NOTIFY_WEBHOOK_URL) || '').trim();
  const key = String(s.notify_webhook_key || (env && env.NOTIFY_WEBHOOK_KEY) || '').trim();
  const notify_on_access = s.notify_on_access !== 'false';
  const notify_on_feedback = s.notify_on_feedback !== 'false';
  return { url, key, notify_on_access, notify_on_feedback, from_env: !s.notify_webhook_url && !!(env && env.NOTIFY_WEBHOOK_URL) };
}

export function maskWebhookUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const tail = parts.length ? parts[parts.length - 1] : '';
    const shortTail = tail.length > 8 ? tail.slice(0, 4) + '…' + tail.slice(-4) : tail;
    const prefix = parts.slice(0, -1).join('/');
    return `${u.origin}/${prefix ? prefix + '/' : ''}${shortTail}`;
  } catch {
    return url.slice(0, 32) + '…';
  }
}

export async function getNotifyStatus(env) {
  const cfg = await getNotifyConfig(env);
  return {
    configured: !!cfg.url,
    url_preview: maskWebhookUrl(cfg.url),
    has_key: !!cfg.key,
    notify_on_access: cfg.notify_on_access,
    notify_on_feedback: cfg.notify_on_feedback,
    from_env: cfg.from_env,
  };
}

function isDiscordWebhook(url) {
  try {
    const u = new URL(url);
    return (u.hostname === 'discord.com' || u.hostname === 'discordapp.com' || u.hostname === 'ptb.discord.com' || u.hostname === 'canary.discord.com')
      && u.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

function formatDiscordContent(eventType, payload) {
  if (eventType === 'access_request') {
    return `🔐 **Ark Manager Access Request**\n**${payload.displayName || payload.username}** (@${payload.username}, ID \`${payload.discord_id}\`) tried to sign in.\nApprove in Account: https://ark.passaro.us/#account`;
  }
  if (eventType === 'feedback') {
    const icon = payload.kind === 'bug' ? '🐛' : '💡';
    const label = payload.kind === 'bug' ? 'Bug Report' : 'Suggestion';
    return `${icon} **Ark Manager ${label}** from @${payload.username}\n**${payload.title}**\n${String(payload.details || '').slice(0, 350)}\nTriage: https://ark.passaro.us/#account`;
  }
  return `✅ **Ark Manager** test notification connected (https://ark.passaro.us/#account).`;
}

export async function sendNotification(env, eventType, payload = {}) {
  const cfg = await getNotifyConfig(env);
  if (!cfg.url) return { ok: false, skipped: true, reason: 'not_configured' };
  if (eventType === 'access_request' && !cfg.notify_on_access) return { ok: false, skipped: true, reason: 'disabled' };
  if (eventType === 'feedback' && !cfg.notify_on_feedback) return { ok: false, skipped: true, reason: 'disabled' };

  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'ArkManager/1.0' };
  let body;
  if (isDiscordWebhook(cfg.url)) {
    body = JSON.stringify({ content: formatDiscordContent(eventType, payload) });
  } else {
    if (cfg.key) {
      headers['Authorization'] = `Bearer ${cfg.key}`;
      headers['X-Automation-Key'] = cfg.key;
    }
    body = JSON.stringify({
      event: eventType,
      app: 'Ark Manager',
      url: 'https://ark.passaro.us/#account',
      timestamp: now(),
      ...payload,
    });
  }

  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const errText = (await res.text().catch(() => '')).slice(0, 160);
      console.error('notify webhook failed', res.status, errText);
      return { ok: false, status: res.status, error: `HTTP ${res.status}${errText ? ': ' + errText : ''}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    const msg = String((e && e.message) || e);
    console.error('notify webhook error', msg);
    return { ok: false, error: msg };
  }
}
