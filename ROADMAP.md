# Ark Manager Roadmap

Live app: [arkmanager.app](https://arkmanager.app) · Info: [myarkmanager.com](https://myarkmanager.com) · Discord: [discord.gg/AykRTQhrcF](https://discord.gg/AykRTQhrcF)

Release notes for every version are in [`site/changelog.json`](site/changelog.json) and in the app under **✨ What's New**.

## Recently Shipped

| Version | Milestone |
| --- | --- |
| `v20261225-35` | **Gemini 3 Flash fallback & live model auto-discovery.** Updated the Google Gemini fallback list to current Gemini 3 Flash models (`gemini-3.6-flash`, `gemini-3.8-flash`, `gemini-3.1-flash-lite`) after Google returned HTTP 404 for `gemini-2.5-flash`, and added automatic `/v1beta/models` discovery if Google renames or retires a Flash model in the future. |
| `v20261225-34` | **Capture & Crop stays on top, more reliable Gemini scans, redacted scan failure diagnostics.** On desktop, **✂️ Capture & Crop Screen** now passes a `CaptureController` and sets `no-focus-change`, so Ark Manager stays focused on top after you pick the ARK window or screen and the crop box is ready right away (falls back without the controller if the browser rejects it). When a scan falls back to **Google Gemini**, Gemini 2.5 thinking is turned off (`thinkingBudget: 0`, retried without it if rejected), thought parts are ignored so the stats JSON parses cleanly, and overload (500/502/503/504), timeout and bad-JSON errors now try `gemini-2.5-flash-lite` before giving up. Failed scans record a short, redacted reason (provider, model, status) in `scans.result_json`. |
| `v20261225-33` | **Watch Folder Crop & Scan, saved auto-crop region, Ark Manager screenshot filter.** Each image in the Watch Folder **New Captures Queue** has a **✂️ Crop & Scan** button that opens the same crop box as Capture & Crop Screen, shows the cropped size in pixels live, and scans only the cropped area, which uses fewer AI Neurons. **Auto-crop Watch Folder images** (off by default) crops queued images before Scan or Auto-scan to **Saved Custom** (updated whenever you crop) or a layout preset: **Center Tooltip**, **Left Inventory**, **Right Inventory**, or **Cryopod / Center Box**. Dino Export `.ini` files are never cropped. With **ARK filenames only** on, Watch Folder now skips Windows Game Bar screenshots of the Ark Manager window itself. |
| `v20261225-32` | **Device-tailored Scan page, desktop Capture & Crop Screen, Android share target, Dino Origin & Neutered, Gear Source.** The Scan page now fits the device: on Windows/desktop PCs the phone **Take Photo** and **Guided Camera** buttons are hidden and **Watch Folder**, **✂️ Capture & Crop Screen**, **Upload Screenshot** and the PC Dino Export imports come first, with a `Win+Shift+S` → `Ctrl+V` snip tip; on phones/tablets **Watch Folder**, **Import DinoExports Folder** and Capture & Crop are hidden and **Guided Camera**, **Take Photo** and **Upload Screenshot** stay front and center. **Capture & Crop Screen** uses the browser Screen Capture API to grab the ARK window or screen, stops sharing immediately, and opens a crop modal with a draggable/resizable box (remembering the last crop) plus **Scan Cropped Area**, **Use Full Frame** and **Cancel**, sending only the cropped area to scan. Installed Android PWAs appear in the **Share** menu, so sharing a screenshot or Dino Export `.ini` from Xbox, Photos or Files opens it straight in Scan. Dinos can be tagged **Tamed / Bred / Cloned** plus **Neutered / Spayed** (PC Dino Exports detect neutered and bred dinos automatically; imprint > 0% defaults to Bred). Weapons, armor, saddles and blueprints can be tagged **Blueprint / Crafted / Looted** with **Crafting Bonus %** and **Crafted By**, read by AI scans when shown. Both show badges on My Vault and Showcase cards and have quick filters in My Vault. |
| `v20261225-31` | **Guided camera scans, server verify alignment, tribe ownership transfer, Showcase privacy & tribe servers.** Scan has a **Guided Camera** with a live rear-camera viewfinder, QR-style corner brackets and **Tooltip / Cryopod**, **Dino Inventory** and **Wide / Full** frames; only the framed area is cropped and scanned, which uses fewer AI Neurons. **Scan Server Info to Verify** and `✓ Verified` line up at the right edge of every Server row. In **My Tribes**, the `On:` server pills moved into the expanded Manage panel, right before **Tribe Name** (still Owner-only), and the Owner can **Transfer ownership** to another member. Public **Showcase** cards use the **My Vault** card style and grid, without **Manage**, map or server. Each user can hide their `@handle` on Showcase (Account → Item Preferences); a tribe Owner sets whether the tribe name is hidden by default, and any member can hide or show it on their own items. Hidden handles and tribe names are omitted from `/api/showcase` for other viewers. Servers a tribemate links to the tribe now appear on every member's **Servers** tab so they can favorite them. |
| `v20261225-30` | **PC Dino Export (Steam & Xbox/Game Pass), compact Server rows & members-only Tribe Manage.** Labels, tips, badges and Help that said "Steam Dino Export" now say **PC Dino Export (Steam & Xbox/Game Pass)** (or **PC Dino Export** on compact badges), since Dino Export `.ini` files work on PC in both the Steam and the Windows Xbox / Game Pass versions of ASA. The Help card lists both default Windows `DinoExports` folders (Steam and `C:\XboxGames\ARK- Survival Ascended\Content\ShooterGame\Saved\DinoExports`). The **Servers** tab now shows each server as a compact full-width horizontal row matching **My Tribes** (star, server name, badges, verify status and tribe on the left; compact action buttons on the right). The expanded **Manage** panel under **My Tribes** now focuses on members, roles and invites and ends after **Leave tribe**; shared items stay available through **Open vault**. |
| `v20261225-29` | **Beta approval notifications & Discord onboarding.** Approving someone in Admin now grants the **Beta Tester** role right away and sends them a Discord DM from Ark Manager with a link to arkmanager.app. If their DMs are closed, the bot pings them in `#general`. If they aren't in the server, nothing is posted publicly, and Admin shows "Not in Discord (couldn't DM)" with a **Copy invite message** button. The Pending Approval screen shows a Join Discord prompt (hidden if already in the server). Approved users who aren't in the Discord yet see a dismissible **Join Discord** banner in the app. `?invite=CODE` tribe invite links are kept across sign-in and pending approval. |
| `v20261225-28` | **Windows screenshot-only Watch Folder**, 1920px screenshot resize, **Dino ID** read from inventory screenshots for duplicate detection, and accurate AI provider error labels. |
| `v20261225-27` | **Per-tribe invite approval mode**: shareable invite links can auto-join or require the tribe Owner's approval. |
| `v20261225-26` | **Windows DinoExports folder import** and multi-file `.ini` dedupe. |
| `v20261225-25` | **Multi-language support**: 9 languages (English, Español, Português (BR), Français, Deutsch, Русский, 日本語, 한국어, 简体中文). |
| `v20261225-24` | **Google Gemini fallback** for AI scanning when Cloudflare Workers AI hits its daily cap. |
| `v20261225-22` | **Automatic Beta Tester role** on the Ark Manager Discord for signed-in members. |

## Vault & Scanning (Planned)

1. **Capture & Crop: pick once per session (Keep ARK Linked) & picker hint.** Add a **Keep ARK Linked** mode to **Capture & Crop Screen** so you pick the ARK window (or Entire Screen) once per play session and every subsequent click snaps a fresh frame immediately with no picker dialog until you disconnect, plus a `displaySurface` hint so the picker opens straight on the Window or Entire Screen tab.
2. **Local in-browser OCR (Server Info & clean tooltips first, AI fallback).** Run lightweight on-device OCR directly in the browser (zero cloud AI Neurons, instant results) for crisp text captures like Server Info, clean dino/blueprint tooltips, and cropped stat panels, automatically falling back to cloud vision AI whenever confidence is low or the screenshot is angled or noisy.
3. **Unified Proofs / Scan Types across all Vault categories.** Each item can keep several proof attachments, and the scan type is recorded for each one.
   - **Dinos:** Inventory, Cryopod, Tek Binoculars, Steam `.ini`. `✓✓` when a Final-Stats photo (Inventory or Cryopod) and Stat-Points proof (Tek Binoculars or `.ini`) both confirm the dino, so console players can earn `✓✓` with Tek Binoculars.
   - **Characters:** Implant, Character Stats, Tribe Manager. `✓✓` for Implant + Character Stats.
   - **Blueprints:** Blueprint Tooltip, plus an optional Crafted Result photo.
   - **Weapons, Armor & Saddles:** Item Tooltip, plus an optional Equipped / Inventory photo.
   - **Chibis:** Item Tooltip, plus an optional Equipped photo.
4. **Expanded character progression (Explorer Notes, Skill Trees, etc.).** Track additional ASA character progression details alongside levels, Ascensions, and Chibis — including Explorer Notes completion, Skill Trees / milestones, and other bonus-level or unlock progress per character.
5. **Tribe mate read-only character view.** Clicking a tribe mate's character opens a read-only view with the same detailed progression breakdown shown on your own personal characters (levels, Ascensions, Chibis, Explorer Notes, Skill Trees, etc.), with no editing.
6. **Character Showcase.** Allow players to showcase and feature selected characters publicly in Showcase with their progression details (respecting the same Showcase privacy controls for owner handle and tribe name).

## Imports & Platform Sync (Planned)

7. **Discord Connected Accounts sync (first up for platform badges)** (Discord `connections` OAuth scope) so players can import verified **PlayStation (PSN)**, **Xbox**, **Steam**, **Twitch**, and **YouTube** badges in one click with zero extra OAuth apps.
8. **OneDrive cloud screenshot sync** (Microsoft Graph OAuth, read-only `Files.Read`) via a single shared Microsoft Entra app to import Xbox screenshots from OneDrive on iPhone, Android, or desktop.
9. **Xbox / Microsoft account linking** for a direct verified Xbox Gamertag badge (for players who haven't linked Xbox to Discord), riding on the same Microsoft Entra app as OneDrive sync.
10. **Steam account linking** (Steam OpenID) for a direct verified Steam profile badge and a one-click copyable `DinoExports` path helper.
11. **Optional Windows desktop tray watcher** that auto-discovers and syncs `DinoExports` (`.ini`) for both **Steam** and **Windows Xbox / Game Pass PC**, plus Xbox Game Bar `Captures`, in real time (for example as a Microsoft Store MSIX app), with an optional **global hotkey region-snip capture** that grabs a preset area directly from the ARK window without alt-tabbing, plus automatic ARK window (or active fullscreen monitor) detection for zero-picker global-hotkey capture and preset region-snipping without alt-tabbing.

## Servers & UI (Planned)

12. **Official Server Monitor, Outage Alerts & Live Event Rates.** Lightweight Cloudflare Worker cron check on Wildcard's public Official ASA feed and `dynamicconfig.ini` ($0 hosting cost):
    - Live online/offline dot, player count (`42/70`), and in-game day right on every Server row.
    - Automatic **Offline** (4+ min unreachable) and **Back Online** alerts to each server's Discord channel (or external webhook) plus optional alerts for users who `⭐` favorite a server.
    - Live Official event rates banner (such as 2x/3x EVO weekend multipliers) on the Servers tab.

13. **Tribe members Discord status & 1-click invite.** In **Servers → My Tribes** under the Members list, flag tribe members who haven't joined the Ark Manager Discord server yet and provide a one-click action to send or share a Discord invite directly from the app.

14. **Scan page grouping: Local Files vs. Live Capture.** Group file and folder import actions (**Import Dino .ini**, **Import DinoExports Folder**, and likely **Upload Screenshot**) with the **Watch Folder** section, while keeping **Capture & Crop Screen** on its own as the dedicated live-capture action.

## Discord Expansion (Post-Beta)

15. **Discord `#directory`, slash commands & live server rosters** (serverless Discord HTTP Interactions on Cloudflare Pages — zero always-on server cost):
    - **Read-only `#directory` channel (Yellow Pages):** Auto-updated index of active Official servers, Unofficial clusters, tribes, and breeders (built around cluster admins, breeders, and tribes, and easy to tune later).
    - **Auto-updated pinned server/cluster roster embeds (White Pages):** Keep a single pinned roster embed refreshed inside each verified server or cluster channel (such as `#na-pve-dragontopia6575`) whenever players verify or join/leave a tribe.
    - **`/roster [server]` & optional `/whois`:** Quick Discord lookups (private/ephemeral by default so they don't clutter chat; individual `/whois` kept optional and adjustable).
    - **Optional Gateway bot later:** Only if real-time presence or chat event listeners are ever needed.
16. **"Add to your Discord"** for external tribe and cluster servers, using scoped multi-guild commands kept separate from the main Ark Manager Discord.

## Unofficial Cluster Features (Post-Beta)

17. **Cluster profiles & grouped maps.** Bundle all maps in an unofficial cluster under one profile card (rates, mod list, wipe schedule, and Discord invite) so players can favorite the whole cluster at once instead of adding each map separately.
18. **Cluster-scoped leaderboards & season archives.** Keep boosted or modded clusters on their own leaderboards separate from Official 1x, and let cluster owners snapshot a **Season Hall of Fame** before a wipe so ended-season Vault dinos automatically archive cleanly.
19. **Modded creature & custom cap support.** Let cluster owners declare their mod list (Paleo Ark, Additions Ascended, etc.) and custom level/stat caps so AI scans and `.ini` imports recognize modded dinos cleanly.
20. **Cluster-scoped verified trade board.** Let players list verified (`✓✓`) dinos, eggs, and blueprints strictly within their cluster, backed by Discord `/whois` and `/roster` lookups so buyers and admins can confirm stats before trading.
21. **Live server status & optional RCON / Nitrado hooks.** Show live player counts, uptime, and restart alerts on the cluster card, with optional RCON / BattleMetrics hooks for cluster owners who want deeper tribe verification or log automation.
