# Ark Manager Roadmap

Live app: [arkmanager.app](https://arkmanager.app) · Info: [myarkmanager.com](https://myarkmanager.com) · Discord: [discord.gg/AykRTQhrcF](https://discord.gg/AykRTQhrcF)

Release notes for every version are in [`site/changelog.json`](site/changelog.json) and in the app under **✨ What's New**.

## Recently Shipped

| Version | Milestone |
| --- | --- |
| `v20261225-30` | **PC Dino Export (Steam & Xbox/Game Pass), compact Server rows & members-only Tribe Manage.** Labels, tips, badges and Help that said "Steam Dino Export" now say **PC Dino Export (Steam & Xbox/Game Pass)** (or **PC Dino Export** on compact badges), since Dino Export `.ini` files work on PC in both the Steam and the Windows Xbox / Game Pass versions of ASA. The Help card lists both default Windows `DinoExports` folders (Steam and `C:\XboxGames\ARK- Survival Ascended\Content\ShooterGame\Saved\DinoExports`). The **Servers** tab now shows each server as a compact full-width horizontal row matching **My Tribes** (star, server name, badges, verify status and tribe on the left; compact action buttons on the right). The expanded **Manage** panel under **My Tribes** now focuses on members, roles and invites and ends after **Leave tribe**; shared items stay available through **Open vault**. |
| `v20261225-29` | **Beta approval notifications & Discord onboarding.** Approving someone in Admin now grants the **Beta Tester** role right away and sends them a Discord DM from Ark Manager with a link to arkmanager.app. If their DMs are closed, the bot pings them in `#general`. If they aren't in the server, nothing is posted publicly, and Admin shows "Not in Discord (couldn't DM)" with a **Copy invite message** button. The Pending Approval screen shows a Join Discord prompt (hidden if already in the server). Approved users who aren't in the Discord yet see a dismissible **Join Discord** banner in the app. `?invite=CODE` tribe invite links are kept across sign-in and pending approval. |
| `v20261225-28` | **Windows screenshot-only Watch Folder**, 1920px screenshot resize, **Dino ID** read from inventory screenshots for duplicate detection, and accurate AI provider error labels. |
| `v20261225-27` | **Per-tribe invite approval mode**: shareable invite links can auto-join or require the tribe Owner's approval. |
| `v20261225-26` | **Windows DinoExports folder import** and multi-file `.ini` dedupe. |
| `v20261225-25` | **Multi-language support**: 9 languages (English, Español, Português (BR), Français, Deutsch, Русский, 日本語, 한국어, 简体中文). |
| `v20261225-24` | **Google Gemini fallback** for AI scanning when Cloudflare Workers AI hits its daily cap. |
| `v20261225-22` | **Automatic Beta Tester role** on the Ark Manager Discord for signed-in members. |

## Vault & Scanning (Planned)

1. **Unified Proofs / Scan Types across all Vault categories.** Each item can keep several proof attachments, and the scan type is recorded for each one.
   - **Dinos:** Inventory, Cryopod, Tek Binoculars, Steam `.ini`. `✓✓` when a Final-Stats photo (Inventory or Cryopod) and Stat-Points proof (Tek Binoculars or `.ini`) both confirm the dino, so console players can earn `✓✓` with Tek Binoculars.
   - **Characters:** Implant, Character Stats, Tribe Manager. `✓✓` for Implant + Character Stats.
   - **Blueprints:** Blueprint Tooltip, plus an optional Crafted Result photo.
   - **Weapons, Armor & Saddles:** Item Tooltip, plus an optional Equipped / Inventory photo.
   - **Chibis:** Item Tooltip, plus an optional Equipped photo.
2. **Gear Source tagging.** A `Blueprint` / `Crafted` / `Looted` badge and filter on Weapons, Armor, and Saddles, plus extraction of **Crafting Skill Bonus %** and **Crafted By** from the tooltip.
3. **Dino Origin & Neutered tagging.** A `Tamed` / `Bred` / `Cloned` badge and filter, plus a `Neutered/Spayed` flag.

## Imports & Platform Sync (Planned)

4. **Discord Connected Accounts sync (first up for platform badges)** (Discord `connections` OAuth scope) so players can import verified **PlayStation (PSN)**, **Xbox**, **Steam**, **Twitch**, and **YouTube** badges in one click with zero extra OAuth apps.
5. **OneDrive cloud screenshot sync** (Microsoft Graph OAuth, read-only `Files.Read`) via a single shared Microsoft Entra app to import Xbox screenshots from OneDrive on iPhone, Android, or desktop.
6. **Xbox / Microsoft account linking** for a direct verified Xbox Gamertag badge (for players who haven't linked Xbox to Discord), riding on the same Microsoft Entra app as OneDrive sync.
7. **Android PWA Share Target** so installed Android users can tap **Share → Ark Manager** from the Xbox or OneDrive app to send screenshots straight to Scan.
8. **Steam account linking** (Steam OpenID) for a direct verified Steam profile badge and a one-click copyable `DinoExports` path helper.
9. **Optional Windows desktop tray watcher** that auto-discovers and syncs `DinoExports` (`.ini`) for both **Steam** and **Windows Xbox / Game Pass PC**, plus Xbox Game Bar `Captures`, in real time (for example as a Microsoft Store MSIX app).

## Servers & UI (Planned)

10. **Official Server Monitor, Outage Alerts & Live Event Rates.** Lightweight Cloudflare Worker cron check on Wildcard's public Official ASA feed and `dynamicconfig.ini` ($0 hosting cost):
    - Live online/offline dot, player count (`42/70`), and in-game day right on every Server row.
    - Automatic **Offline** (4+ min unreachable) and **Back Online** alerts to each server's Discord channel (or external webhook) plus optional alerts for users who `⭐` favorite a server.
    - Live Official event rates banner (such as 2x/3x EVO weekend multipliers) on the Servers tab.

11. **Tribe shared / favorite servers.** When a tribemate adds a server and marks it as a server the tribe plays on, make it automatically available to the rest of the tribe so tribemates can see and favorite it without searching for the server themselves.

12. **Align "Scan Server Info to Verify" / Verified badge across Server rows.** Keep the **Scan Server Info to Verify** button and `✓ Verified` badge consistently aligned across every Server row instead of wrapping onto a second line on longer server/map names (like `NA-PVE-LostColony6254` and `NA-PVE-ScorchedEarth5577`).

13. **Tribe Manage polish & ownership transfer.** Move the `On:` server pills out of the **My Tribes** card header and into the expanded Manage panel right before **Tribe Name** (keeping collapsed rows compact for multi-server tribes), keep **Tribe Name** editing Owner-only, and add an Owner-only **Transfer ownership** flow to hand a tribe to another member.

14. **Public Showcase cleanup, responsive card layout & privacy controls.** Remove the **Manage** button from public Showcase cards (item management stays in My Vault), hide map and server details, and standardize on the **My Vault** card style across everything except **Leaderboards** and **Servers** with consistent, clean responsive spacing for both desktop browsers and phone screens. Add a per-user preference (owner-editable only) to hide/show the owner handle on public Showcase cards, plus a matching hide/show option for the Tribe name with an Owner-set **tribe default preference** that any tribe member can hide or unhide.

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
