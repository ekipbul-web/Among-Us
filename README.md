# KÖR YÖRÜNGE V3.1.0

Node.js 20+, Express, Socket.IO and the existing local JSON / Supabase / optional Redis storage stack. V3.1.0 adds role-based admin authentication, slash commands and an Android release workflow. V3.0.0 is a substantial feature expansion on the actual V2.9.0 source archive.

## V3.0.0 release contents

### Game and maps
- Four distinct server-authoritative map layouts: Orbital Station, Cryo Base, Nebula Laboratory and Derelict Ship.
- Twenty task point types per preset and twenty corresponding client minigame interactions. Each player receives the configured number of randomized tasks.
- Added Guardian and Tracker crew roles alongside Doctor, Detective, Engineer, Security and Hacker. Guardian can block one nearby attack for 12 seconds; Tracker can scan one nearby living player once per match. Special-role count is capped to keep crew role density balanced.
- Added two impostor sabotages: gravity disruption (slows player movement) and hull breach (30-second repair deadline), each with a repair interaction.
- Four mode presets: Classic, Horror, Survival and Team Battle (experimental). Horror/Survival currently select different timed dynamic-event pools; these presets are not yet fully distinct rule-sets. Team Battle is exposed as an experimental preset and does not yet have a complete separate scoring / respawn loop.
- Dynamic events are announced to clients and expire after a short interval.
- Bot difficulty presets (Easy / Normal / Hard / Expert), nearest-task selection for higher difficulties and automatic bot fill to the four-player start minimum when room capacity permits.
- Dead players retain ghost movement / spectator visibility behavior from the existing game implementation.

### Account, progression and community
- 100-tier season progression, daily mission progress and achievement unlock tracking.
- Ranked leaderboard and server-side ELO adjustments for rooms explicitly marked as ranked.
- Clan create / join / leave APIs, tournament create / join APIs, and friend-only direct messages.
- Account-bound custom map draft editor at `/map-editor.html`. Drafts are validated and stored per account. They are not yet selectable as live match maps; the four built-in maps are the playable presets.
- Community hub at `/community.html` for season, ranked, clans, tournaments and direct messages.

### Admin and security
- Existing hardened moderation dashboard remains at `/admin.html`.
- V3 analytics at `/api/admin/v3/analytics`, plus suspicious-movement event review at `/api/admin/v3/security-events`.
- Encrypted admin backup export at `/api/admin/v3/backup` (AES-256-GCM). The encryption key is `BACKUP_ENCRYPTION_KEY` when set, otherwise `AUTH_SECRET`. Keep the key separately and securely; losing it makes the backup unreadable.
- Movement validation strike tracking on the authoritative server. It logs suspicious movement patterns in in-memory room state; it is a detection signal, not a complete anti-cheat or automatic ban system.
- Server-side validation remains authoritative for tasks, kills, account rewards, map editor input and ranked ELO.

## Android APK (GitHub Actions)

The repository includes a Capacitor Android wrapper and `.github/workflows/android-apk.yml`. The APK loads the deployed HTTPS game server; it does not bundle the Node.js multiplayer backend. See [MOBILE_BUILD.md](MOBILE_BUILD.md) for GitHub setup, the `GAME_SERVER_URL` variable, and APK artifact download steps.

## Setup

```bash
npm install
cp .env.example .env
# Set unique random AUTH_SECRET and ADMIN_TOKEN values (32+ characters)
npm start
```

- Game: `http://localhost:3000`
- Health: `/health`
- Admin: `/admin.html`
- Community: `/community.html`
- Map editor: `/map-editor.html`

## Production notes

Use HTTPS. Rotate any token that has appeared in chat, screenshots, source files or old deployment logs. Set a strong `AUTH_SECRET` and `ADMIN_TOKEN`; set `BACKUP_ENCRYPTION_KEY` to a separate high-entropy secret if you want backup encryption independent from session signing. Configure Supabase for durable accounts, appeals, clans, messages, tournaments, maps and backups. Redis is optional for room snapshot recovery and presence. Set `TRUST_PROXY=true` only behind exactly one trusted reverse proxy.

## Known limitations

- The four built-in maps are playable geometries. Custom maps created in the editor are saved as drafts only and are not yet loaded into live matches.
- Horror and Survival are event variants; Team Battle is experimental. These are not complete independent game rule systems yet.
- Bots use heuristic target/task selection and bounded A* navigation, not machine-learning or human-level reasoning.
- The season pass is XP progression and claims; there is no paid premium transaction provider or payment integration.
- Clans and tournaments are basic persistent community APIs; there is no full bracket automation, clan roles, or tournament match orchestration.
- Direct messages are available only between accepted friends; moderation/report tooling for DMs is not yet implemented.
- Movement anti-cheat is heuristic detection and logging; no client can be declared cheat-free and there is no automatic permanent ban.
- EN/TR coverage inherits the V2.9.0 dictionary and new feature pages. Dynamic server errors and some longer UI copy may remain Turkish; this is not a professionally reviewed 100% localization.
- Spectator/ghost behavior uses the existing dead-player visibility model; there is no separate broadcast observer client or stream overlay.
- Live multi-client Socket.IO testing requires `npm install` so `socket.io-client` is available. This local package test is not a penetration test or production deployment verification.

## Tests

```bash
npm test
```

See `TEST_REPORT.md` for this build's automated checks and skipped integration tests.
