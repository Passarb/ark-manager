import { str, MAPS, cleanMap, MODES, UNOFFICIAL, clusterFor, sameCluster, sameServer, serverNameFor } from './_items.js';
import { memberships, membershipOf, tribeFits, serverLinks, linkFor, activeLink } from './tribes/_tribes.js';
import { cleanBosses, cleanNotes, cleanTekgrams, cleanChibi, levelCap } from './_progression.js';

export const CHAR_MOVE_ERROR = "Characters can't transfer between environments or clusters. Move them only between servers or maps in the same one.";

// Live ASA platforms. '' = not set (existing characters until the owner picks one).
export const PLATFORMS = ['steam', 'xbox', 'ps5', 'epic'];
// Returns '' for empty/null, the platform id, or null when the value is not a known platform.
export function cleanPlatform(v) {
  if (v === undefined || v === null) return '';
  const s = String(v).trim().toLowerCase();
  if (!s) return '';
  return PLATFORMS.includes(s) ? s : null;
}
export const PLATFORM_ERROR = 'Unknown platform. Choose Steam, Xbox / Windows, PlayStation 5, Epic Games Store, or Not set.';

const parse = (s, fallback) => { try { const v = JSON.parse(s); return v ?? fallback; } catch { return fallback; } };

export function toCharacter(row, viewerId) {
  const bosses = cleanBosses(parse(row.bosses_json, {}));
  const explorer_notes = cleanNotes(parse(row.explorer_notes_json, {}));
  const tekgrams = cleanTekgrams(parse(row.tekgrams_json, []));
  const cap = levelCap({ bosses, explorer_notes, chibi_bonus: row.chibi_bonus });
  return {
    id: row.id,
    owner_id: row.owner_id,
    owner_handle: row.owner_handle ? '@' + row.owner_handle : undefined,
    mine: row.owner_id === viewerId,
    name: row.name,
    sample_id: row.sample_id || '',
    platform: row.platform || '',
    environment: row.environment,
    cluster_name: row.cluster_name || null,
    server_name: row.server_name || '',
    map: row.map,
    tribe_id: row.tribe_id || null,
    tribe_name: row.tribe_name || null,
    role: row.role,
    level: row.level,
    chibi_bonus: row.chibi_bonus,
    explorer_notes,
    bosses,
    tekgrams,
    implant_image_id: row.implant_image_id || null,
    implant_image_url: row.implant_image_id ? '/api/images/' + row.implant_image_id : null,
    notes: row.notes || '',
    sample: !!row.is_sample,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ascensions: Object.keys(bosses).length,
    tekgram_count: tekgrams.length,
    ...cap,
  };
}

export const CHAR_SELECT = 'SELECT c.*, u.username AS owner_handle, t.name AS tribe_name FROM characters c LEFT JOIN users u ON u.id = c.owner_id LEFT JOIN tribes t ON t.id = c.tribe_id';

// Tribe badges come from the server: the tribe you play with on the character's server, or (no server set)
// every tribe you play with in its environment. The stored tag only controls sharing with tribemates.
export function withServerTribes(c, links) {
  const stored = c.tribe_id ? [{ id: c.tribe_id, name: c.tribe_name }] : [];
  let found = [];
  if (c.mine && c.environment !== 'single_player') {
    found = c.server_name
      ? [linkFor(links, c.environment, c.cluster_name, c.server_name)].filter(Boolean)
      : links.filter((l) => l.server_mode === c.environment && (!UNOFFICIAL.includes(c.environment) || sameCluster(l.cluster_name, c.cluster_name)));
  }
  const derived = [...new Map(found.map((l) => [l.tribe_id, { id: l.tribe_id, name: l.tribe_name }])).values()];
  return { ...c, tribes: derived.length ? derived : stored };
}
export const presentCharacter = async (env, row, userId) => withServerTribes(toCharacter(row, userId), await serverLinks(env, userId));

// Validates the tribe a character is tagged with: one of the owner's tribes in the same environment/cluster.
export async function resolveCharacterTribe(env, userId, tribeId, environment, cluster) {
  const id = str(tribeId, 60);
  if (!id) return { tribe: null };
  if (environment === 'single_player') return { error: 'Single Player is solo-only; characters there cannot join a tribe' };
  const t = await membershipOf(env, userId, id);
  if (!t) return { error: 'You are not in that tribe' };
  if (!tribeFits(t, environment, cluster)) return { error: `"${t.name}" is in a different environment${UNOFFICIAL.includes(environment) ? ' or cluster' : ''}` };
  return { tribe: t };
}

export async function checkImplantImage(env, userId, imageId) {
  const id = str(imageId, 60);
  if (!id) return { id: null };
  const row = await env.DB.prepare('SELECT id FROM images WHERE id = ? AND owner_id = ?').bind(id, userId).first();
  return row ? { id: row.id } : { error: 'Unknown implant image' };
}

export function cleanSampleId(v) {
  return String(v || '').replace(/^sample\s*#?:?\s*/i, '').replace(/^#/, '').trim().slice(0, 32);
}
export const sampleIdTakenMessage = (id, ownName) => 'Survivor ID ' + id + ' is already linked to ' + (ownName ? 'your character "' + ownName + '"' : 'another character') + '. Each Survivor ID can belong to only one character.';

// A Survivor ID is only accepted when one of this user's implant scans read it, and no other character holds it.
export async function checkSampleId(env, userId, sampleId, charId = '') {
  const scanned = await env.DB.prepare("SELECT 1 FROM scans WHERE user_id = ? AND json_extract(result_json, '$.sample_id') = ? LIMIT 1").bind(userId, sampleId).first();
  if (!scanned) return { status: 400, error: 'Survivor ID is set from an implant scan. Scan your Survivor Implant again.' };
  const other = await env.DB.prepare('SELECT owner_id, name FROM characters WHERE sample_id = ? AND is_sample = 0 AND id != ? LIMIT 1').bind(sampleId, charId).first();
  return other ? { status: 409, error: sampleIdTakenMessage(sampleId, other.owner_id === userId ? other.name : '') } : null;
}
export const isSampleIdConflict = (e) => /UNIQUE constraint failed: characters\.sample_id/i.test(String((e && e.message) || e));

export { str, MAPS, cleanMap, MODES, UNOFFICIAL, clusterFor, sameCluster, serverNameFor, cleanBosses, cleanNotes, cleanTekgrams, cleanChibi, memberships, serverLinks, activeLink, sameServer };
