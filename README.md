# Ark Manager — ASA Dino & Blueprint Tracker

A mobile-first web app for tracking *Ark: Survival Ascended* dinos and blueprints: vault, AI stat-screen scanning,
tribes with invite links, public share cards, Official PvE/PvP leaderboards, and installable as a home-screen app.

Live: https://ark.passaro.us (Discord sign-in, invite-only beta).

## Stack
- Static front end in `site/` (vanilla JS), Cloudflare Pages Functions in `functions/api/`
- Cloudflare D1 (`ark-manager-db`, binding `DB`), KV for proof photos (`ark-manager-images`, binding `IMAGES`),
  Workers AI (binding `AI`)

## Access
Sign-in is Discord OAuth. A user gets in if any of these is true: they are on the allowlist (managed by the owner in
**Account → Beta Allowlist & Access**, stored in D1), their ID is in `ALLOWED_DISCORD_IDS`, or open sign-ups are on.

## Scanning
`POST /api/scan` takes `{ dataUrl, hintType }` or a multipart `image` upload. Provider order:

1. `XAI_API_KEY` → xAI Grok (`XAI_VISION_MODEL`, default `grok-4.7`)
2. `GEMINI_API_KEY` → Google Gemini (`GEMINI_VISION_MODEL`, default `gemini-3.8-flash`)
3. `AI` binding → Cloudflare Workers AI (`CF_VISION_MODEL`, default Llama 4 Scout, then Mistral Small 3.1)
4. Otherwise manual entry

An item is **Verified Scan** only when the server has a record of an AI scan of that exact photo and the stats match it;
changed stats make it **Edited Scan**; anything typed by hand is **Manual** and never ranks.

## Environments
Official PvE, Official PvP, Unofficial PvE, Unofficial PvP (optional cluster name) and Single Player. Items never
transfer between environments or clusters: Move Server only changes server and map. Edit can correct a mistaken
environment, but that entry becomes **Edited Scan** and no longer ranks. Only the two Official environments have leaderboards.

## Privacy
Cluster names and server names are removed from showcase and leaderboard responses unless the owner opts in per item.
A screenshot used as proof is shown as uploaded, so crop out anything you don't want public.

## Deploy
```sh
npx wrangler d1 migrations apply ark-manager-db --remote   # each migration runs once
CLOUDFLARE_ACCOUNT_ID=<account> npx wrangler pages deploy site --project-name ark-manager --branch main
```
Secrets (`DISCORD_CLIENT_SECRET`, `SESSION_SECRET`, optional API keys) live only in the Pages project settings.
`wrangler.toml` deliberately has no `pages_build_output_dir`, so a deploy never overwrites dashboard settings.
