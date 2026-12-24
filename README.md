# Ark Manager — ASA Dino & Blueprint Tracker (Test Mockup)

Interactive, mobile-first **test mockup** of Ark Manager, a tracker for *Ark: Survival Ascended* dinos and blueprints.

> **Demo notice:** all data is sample/demo data stored only in your browser's `localStorage`. AI scan parsing is simulated. Use **Reset Sample Data** in the top banner to restore the sample set.

Live test site: https://ark.passaro.us (app-level Discord login — allow-listed to the owner only, invite-only, sign-ups closed).

## What's in the mockup

- **My Vault** — Solo / Tribe toggle, search, filters (type, server, map, server mode, quality tier, visibility), one-tap **Move Server**, Private/Tribe/Public visibility toggle, detail modal with full stats and original scan proof.
- **Scan / Add Item** — Take Photo (`capture="environment"`), Upload Screenshot, drag-and-drop; images are resized to a compact JPEG in canvas. Sticky **Active Server** bar remembered across scans. **Run Mock AI Scan** (plus sample dino/blueprint scans) with a ~1s scan animation, then a **Confirm & Edit Card** that flags 1–2 low-confidence fields for tap-to-verify. Verification is automatic: `verified_scan` if saved unchanged, `edited_scan` if any extracted stat changed, `manual` for manual entry without an image.
- **Community Showcase** — public items as shareable stat cards with quality-tier accents, server-mode pill, verification badge, rank badge, proof viewer and **Copy Share Card Text / Link**. Server names are hidden unless `show_server_publicly` is on.
- **Leaderboards** — **Official PvE** and **Official PvP** tabs only; Unofficial, Small Tribes, Manual and non-public entries are excluded. Filter by species/blueprint item and stat; shows rank, value, player/tribe, verification, proof and Flag Entry.
- **Tribe Workspace** — mock invite link generator, member roster with Owner/Admin/Member roles, shared Tribe Vault.
- **Account** — Brian (`@Passarb`) as sole authorized **Owner**, **Invite-only · Sign-ups closed** badge, Discord identity (avatar, display name, @username) from the app session, disabled Discord/email sign-in placeholders, and a preview of the locked sign-in gate.

## Schema

Every Dino and Blueprint carries: `owner_id`, `owner_handle`, `tribe_name`, `visibility` (`private|tribe|public`), `server_mode` (`official_pve|official_pvp|small_tribes|unofficial`), `server_name`, `map`, `show_server_publicly` (default `false`), `source_image_url`, `verification` (`verified_scan|edited_scan|manual`).

- **Dino:** `species`, `nickname`, `level`, `sex`, `imprint_pct`, `capture_source` (`inventory|tek_binoculars|gene_scanner|cryopod`), `final_stats` (hp, stamina, oxygen, food, weight, melee), optional `stat_points` (wild + mutated), optional `traits`.
- **Blueprint:** `item_name`, `category` (`armor|saddle|weapon|tool`), `quality_tier` (Primitive → Ascendant), category-specific `stats`, optional `crafting_costs`, `clipped_tooltip`.

`owner_id` / `owner_handle` are included from day one so records can be tied to Discord OAuth or email magic-link accounts when sign-ups open.

## Run locally

The auth API lives in `functions/api/auth/` (Cloudflare Pages Functions), so run it with Wrangler:

```bash
cp .dev.vars.example .dev.vars   # fill in local values
npx wrangler pages dev site
```

A plain static server (`python3 -m http.server` in `site/`) has no `/api/auth/*`, so it only shows the sign-in gate.

## Auth

Discord OAuth2 (`identify` scope) handled by Pages Functions:

| Route | Purpose |
|---|---|
| `GET /api/auth/login` | sets `ark_oauth_state`, redirects to Discord |
| `GET /api/auth/callback` | validates state, exchanges code, checks the allow-list, sets signed `ark_session` (HMAC-SHA256, 7 days, HttpOnly/Secure/SameSite=Lax). If the Discord user is not allow-listed, clears `ark_session`, sets a 15-minute signed `ark_pending_user` cookie and redirects to `/?auth_error=not_allowed` |
| `GET /api/auth/me` | `{ authenticated: true, user }`; or `{ authenticated: false, pendingApproval: true, pendingUser }` for a valid pending cookie (never grants access); or `{ authenticated: false }` |
| `POST`/`GET /api/auth/logout` | clears `ark_session` and `ark_pending_user` |

Environment variables (Cloudflare Pages, production + preview): `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` (encrypted), `ALLOWED_DISCORD_IDS` (comma-separated), `SESSION_SECRET` (encrypted), optional `ALLOW_OPEN_SIGNUP`. Never commit real values.

### Who can sign in

- **Now (private beta):** `ALLOW_OPEN_SIGNUP` is unset/`false` and `ALLOWED_DISCORD_IDS` is just the owner's Discord User ID.
- **Add tribemates:** append their Discord User IDs to `ALLOWED_DISCORD_IDS`, comma-separated, e.g. `ALLOWED_DISCORD_IDS=434196554757177354,111111111111111111,222222222222222222` (Cloudflare dashboard → Workers & Pages → `ark-manager` → Settings → Variables and Secrets, for Production and Preview; takes effect on the next deployment). A tribemate who isn't listed yet signs in with Discord and sees a **Private Beta · Access Pending** card with their Discord User ID and a **Copy ID** button, so they can send it to you.
- **Open sign-ups to everyone later:** set `ALLOW_OPEN_SIGNUP=true` (or put `*` in `ALLOWED_DISCORD_IDS`). Any Discord account can then sign in.
- `/api/auth/me` re-checks the allow-list on every request, so a user removed from `ALLOWED_DISCORD_IDS` loses access on their next page load.

## Deploy

Cloudflare Pages project `ark-manager` (Direct Upload), custom domain `ark.passaro.us`:

```bash
npx wrangler pages deploy site --project-name ark-manager --branch main
```

Design reference mocks from Digital Creator are in `docs/`.
