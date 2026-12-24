import { requireAuth, json } from './_helpers.js';
import { catalog } from './_progression.js';

// GET /api/progression: the ASA level-cap / boss / explorer note / Tekgram catalog.
export async function onRequestGet({ request, env }) {
  const { response } = await requireAuth(request, env);
  if (response) return response;
  return json(catalog());
}
