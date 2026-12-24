# Ark Manager — ASA Dino & Blueprint Tracker (Test Mockup)

Interactive, mobile-first **test mockup** of Ark Manager, a tracker for *Ark: Survival Ascended* dinos and blueprints.

> **Demo notice:** all data is sample/demo data stored only in your browser's `localStorage`. AI scan parsing is simulated. Use **Reset Sample Data** in the top banner to restore the sample set.

Live test site: https://ark.passaro.us (protected by Cloudflare Access — owner only, invite-only, sign-ups closed).

## What's in the mockup

- **My Vault** — Solo / Tribe toggle, search, filters (type, server, map, server mode, quality tier, visibility), one-tap **Move Server**, Private/Tribe/Public visibility toggle, detail modal with full stats and original scan proof.
- **Scan / Add Item** — Take Photo (`capture="environment"`), Upload Screenshot, drag-and-drop; images are resized to a compact JPEG in canvas. Sticky **Active Server** bar remembered across scans. **Run Mock AI Scan** (plus sample dino/blueprint scans) with a ~1s scan animation, then a **Confirm & Edit Card** that flags 1–2 low-confidence fields for tap-to-verify. Verification is automatic: `verified_scan` if saved unchanged, `edited_scan` if any extracted stat changed, `manual` for manual entry without an image.
- **Community Showcase** — public items as shareable stat cards with quality-tier accents, server-mode pill, verification badge, rank badge, proof viewer and **Copy Share Card Text / Link**. Server names are hidden unless `show_server_publicly` is on.
- **Leaderboards** — **Official PvE** and **Official PvP** tabs only; Unofficial, Small Tribes, Manual and non-public entries are excluded. Filter by species/blueprint item and stat; shows rank, value, player/tribe, verification, proof and Flag Entry.
- **Tribe Workspace** — mock invite link generator, member roster with Owner/Admin/Member roles, shared Tribe Vault.
- **Account** — Brian (`@Passarb`) as sole authorized **Owner**, **Invite-only · Sign-ups closed** badge, session info (reads the Cloudflare Access identity on `ark.passaro.us`), disabled Discord/email sign-in placeholders, and a preview of the locked sign-in gate.

## Schema

Every Dino and Blueprint carries: `owner_id`, `owner_handle`, `tribe_name`, `visibility` (`private|tribe|public`), `server_mode` (`official_pve|official_pvp|small_tribes|unofficial`), `server_name`, `map`, `show_server_publicly` (default `false`), `source_image_url`, `verification` (`verified_scan|edited_scan|manual`).

- **Dino:** `species`, `nickname`, `level`, `sex`, `imprint_pct`, `capture_source` (`inventory|tek_binoculars|gene_scanner|cryopod`), `final_stats` (hp, stamina, oxygen, food, weight, melee), optional `stat_points` (wild + mutated), optional `traits`.
- **Blueprint:** `item_name`, `category` (`armor|saddle|weapon|tool`), `quality_tier` (Primitive → Ascendant), category-specific `stats`, optional `crafting_costs`, `clipped_tooltip`.

`owner_id` / `owner_handle` are included from day one so records can be tied to Discord OAuth or email magic-link accounts when sign-ups open.

## Run locally

Static site, no build step:

```bash
cd site && python3 -m http.server 8787
# open http://localhost:8787
```

## Deploy

Cloudflare Pages project `ark-manager` (Direct Upload), custom domain `ark.passaro.us`:

```bash
npx wrangler pages deploy site --project-name ark-manager --branch main
```

Design reference mocks from Digital Creator are in `docs/`.
