// Discord REST v10 helpers for private per-server channels. No onRequest export, so not a route.
import { serverKey as slug } from './_serverinfo.js';
import { now } from './_helpers.js';

const API = 'https://discord.com/api/v10';
const BOT_USER_ID = '1585679691732226130';
const DENY_VIEW = '1024';
const ALLOW_CHAT = '68608'; // VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY
const CATEGORY_LIMIT = 50;
const CATEGORY_NAMES = { 'Official PvE': 'Official PvE Servers', 'Official PvP': 'Official PvP Servers', Unofficial: 'Unofficial Servers' };

export const slugifyServerChannel = (serverName) => slug(serverName);
export const discordReady = (env) => !!(env.DISCORD_BOT_TOKEN && env.DISCORD_GUILD_ID);
const botId = (env) => env.DISCORD_BOT_USER_ID || BOT_USER_ID;

export class DiscordError extends Error {
  constructor(status, detail) { super(`Discord ${status}: ${detail}`); this.status = status; }
}

async function call(env, method, path, body, retry = true) {
  if (!discordReady(env)) throw new DiscordError(0, 'bot is not configured');
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      'User-Agent': 'DiscordBot (https://arkmanager.app, 1.0)',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 429 && retry) {
    const wait = Number((await res.json().catch(() => ({}))).retry_after) || 1;
    if (wait <= 5) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      return call(env, method, path, body, false);
    }
  }
  if (!res.ok) throw new DiscordError(res.status, (await res.text()).slice(0, 200));
  return res.status === 204 ? null : res.json();
}

export async function isGuildMember(env, discordUserId) {
  try {
    await call(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/members/${discordUserId}`);
    return { inGuild: true };
  } catch (e) {
    if (e.status === 404) return { inGuild: false };
    throw e;
  }
}

const privateOverwrites = (env) => [
  { id: env.DISCORD_GUILD_ID, type: 0, deny: DENY_VIEW },
  { id: botId(env), type: 1, allow: ALLOW_CHAT },
];

const SERVER_CATEGORY = new RegExp(`^(${Object.values(CATEGORY_NAMES).join('|')})( \\d+)?$`, 'i');
const ANCHOR_CATEGORY = 'product & beta';
// Discord shows categories by position, then by id (snowflakes: shorter is older).
const byPosition = (a, b) => (a.position - b.position) || String(a.id).length - String(b.id).length || String(a.id).localeCompare(String(b.id));

// Keeps every "<Environment> Servers" category directly above "Product & Beta" (so between Community and it).
// Returns the [{ id, position }] list to PATCH, or [] when nothing has to move or there is no anchor.
export function planCategoryPositions(channels) {
  const cats = channels.filter((c) => c.type === 4).sort(byPosition);
  const rest = cats.filter((c) => !SERVER_CATEGORY.test(c.name));
  const at = rest.findIndex((c) => c.name.trim().toLowerCase() === ANCHOR_CATEGORY);
  if (at < 0) return [];
  const order = [...rest.slice(0, at), ...cats.filter((c) => SERVER_CATEGORY.test(c.name)), ...rest.slice(at)];
  if (order.every((c, i) => c === cats[i])) return [];
  return order.map((c, i) => ({ id: c.id, position: i }));
}

// The first managed category with room (creating "<Name>", "<Name> 2", ... as needed).
async function findOrCreateCategory(env, channels, base) {
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    const cat = channels.find((c) => c.type === 4 && c.name.toLowerCase() === name.toLowerCase());
    if (!cat) {
      const made = await call(env, 'POST', `/guilds/${env.DISCORD_GUILD_ID}/channels`, { name, type: 4, permission_overwrites: privateOverwrites(env) });
      // Best effort: a category in the wrong place must not stop the channel being created.
      try {
        const plan = planCategoryPositions([...channels, made]);
        if (plan.length) await call(env, 'PATCH', `/guilds/${env.DISCORD_GUILD_ID}/channels`, plan);
      } catch (e) {
        console.error('discord category order failed', String((e && e.message) || e));
      }
      return made;
    }
    if (channels.filter((c) => c.parent_id === cat.id).length < CATEGORY_LIMIT) return cat;
  }
}

// Returns the server_channels row for a server, creating (or recreating) the Discord channel if needed.
export async function ensureServerChannel(env, db, { serverKey, serverName, environment, mapName }) {
  const select = () => db.prepare('SELECT * FROM discord_server_channels WHERE server_key = ?').bind(serverKey).first();
  const row = await select();
  if (row) {
    try {
      await call(env, 'GET', `/channels/${row.discord_channel_id}`);
      return row;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }

  const name = slugifyServerChannel(serverName);
  const base = CATEGORY_NAMES[environment] || CATEGORY_NAMES.Unofficial;
  const channels = await call(env, 'GET', `/guilds/${env.DISCORD_GUILD_ID}/channels`);
  const managed = new Set(channels.filter((c) => c.type === 4 && c.name.toLowerCase().startsWith(base.toLowerCase())).map((c) => c.id));
  // Reuse a channel left behind by an earlier attempt rather than making a twin.
  let channel = channels.find((c) => c.type === 0 && c.name === name && managed.has(c.parent_id));
  let created = false;
  if (!channel) {
    const category = await findOrCreateCategory(env, channels, base);
    channel = await call(env, 'POST', `/guilds/${env.DISCORD_GUILD_ID}/channels`, {
      name,
      type: 0,
      parent_id: category.id,
      topic: `Verified Ark Manager channel for ${serverName} (${environment}${mapName ? ' · ' + mapName : ''})`,
      permission_overwrites: privateOverwrites(env),
    });
    created = true;
  }

  if (row) {
    await db.prepare('UPDATE discord_server_channels SET discord_channel_id = ?, discord_category_id = ?, discord_channel_name = ?, created_at = ? WHERE server_key = ? AND discord_channel_id = ?')
      .bind(channel.id, channel.parent_id, channel.name, now(), serverKey, row.discord_channel_id).run();
  } else {
    await db.prepare('INSERT OR IGNORE INTO discord_server_channels (server_key, server_name, environment, discord_channel_id, discord_category_id, discord_channel_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(serverKey, serverName, environment, channel.id, channel.parent_id, channel.name, now()).run();
  }
  const saved = await select();
  // Another request won the race: remove the duplicate made here.
  if (created && saved.discord_channel_id !== channel.id) await call(env, 'DELETE', `/channels/${channel.id}`).catch(() => {});
  return saved;
}

export const grantChannelAccess = (env, channelId, discordUserId) =>
  call(env, 'PUT', `/channels/${channelId}/permissions/${discordUserId}`, { type: 1, allow: ALLOW_CHAT, deny: '0' });

export async function revokeChannelAccess(env, channelId, discordUserId) {
  try {
    await call(env, 'DELETE', `/channels/${channelId}/permissions/${discordUserId}`);
  } catch (e) {
    if (e.status !== 404) throw e;
  }
}

export const channelUrl = (env, channelId) => `https://discord.com/channels/${env.DISCORD_GUILD_ID}/${channelId}`;

// Creates the channel if needed and lets the user in. Never throws: the verified record must survive Discord trouble.
export async function syncServerAccess(env, userId, server, member) {
  const out = { serverKey: server.server_key, serverName: server.server_name, discordStatus: 'error', channelName: slugifyServerChannel(server.server_name), channelUrl: null, message: '' };
  if (!discordReady(env)) return { ...out, message: 'Discord is not connected yet. Your server is saved; try Sync later.' };
  try {
    const row = await ensureServerChannel(env, env.DB, { serverKey: server.server_key, serverName: server.server_name, environment: server.environment, mapName: server.map_name });
    out.channelName = row.discord_channel_name;
    const { inGuild } = member || await isGuildMember(env, userId);
    if (!inGuild) return { ...out, discordStatus: 'not_in_guild' };
    await grantChannelAccess(env, row.discord_channel_id, userId);
    return { ...out, discordStatus: 'unlocked', channelUrl: channelUrl(env, row.discord_channel_id) };
  } catch (e) {
    console.error('discord sync failed', server.server_key, String((e && e.message) || e));
    return { ...out, message: 'Discord did not respond as expected. Your server is saved; try Sync again shortly.' };
  }
}
