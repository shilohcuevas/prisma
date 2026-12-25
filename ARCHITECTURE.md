# Prisma — Current Technical Architecture

## Active development addendum — Stage 10C.1 (unreleased)
The feature/accounts development branch uses authenticated account sessions and durable character/account/anchor saves, unlike the historical release baseline below. Simulation now separates overworld and in-memory private contexts: each has its terrain, players, wildlife, habitats, dummies, projectiles, combat events, local counters and Socket.IO room. A global connected-player registry enforces account uniqueness across contexts. At 30 Hz the server advances the overworld and each active private context independently; clients rebuild terrain and clear transient state on world snapshot transitions and reject mismatched state packets. Overworld-only editing, progression, quest, achievement and rune changes are server-guarded. Private previews clone character stats, suspend overworld participation, and discard temporary state on exit/death/disconnect; original saved character remains authoritative. No new persistence files are introduced. Stage 10C.2 adds separate atomic JSON course-template storage (trial-courses.json), validated by lib/courses.js. Authenticated editor-only Socket.IO requests list, fetch, save, delete and preview templates; writes require the current revision and are rate-limited per socket. Saved preview contexts pin a cloned revision and spawn only first-wave enemies; later edits do not alter active previews. The client course dialog uses its own canvas and local unsaved draft, never overworld tile editing. Authoritative timers, triggered wave scripting and ranked storage remain future 10C milestones.

## Stage 10C.3–10C.4 addendum
Private contexts now carry a pinned draft or published course, a server-only countdown and objectives, gate tile lookup and independent wave runtime. Course tile 5 is a non-walkable dash gap (not an overworld terrain option). Movement and combat remain server-authoritative. Objective advancement checks actual player position and remaining wave NPCs; no client completion event exists. lib/trials.js validates/publishes immutable snapshots and stores account personal bests in trial-ranked.json using atomic writes. The store is separate from characters, terrain and trial-courses.json; legacy drafts normalize absent checkpoints/gates to empty lists. Current revision records are exposed through a server-validated Keeper interaction. Retired revision records are preserved. public/trial-ui.js renders the Keeper dialog, countdown, objective status and results from server events; public/course-sample.js supplies an opt-in draft template only.

## 0.3.0 release preparation (unreleased)
Version and deployed commit reported by health endpoint; on Render, cookies use Secure. Session is checked at socket handshake, on each packet and periodically while connected; logout removes the matching runtime. World loading validates the full 256×256 tile grid. Offline tools in lib/alpha-data.js and scripts copy backed-up saves with SHA-256 manifests into new directories only, or export validated independent world/anchors/course layouts and published revisions without account, character or ranked data. No live migration or production deployment performed.

## Historical release baseline
**Source baseline:** inspected `Prisma-0.1.8-Performance-Alpha.zip` (the release reported deployed). This describes current code, not planned features.

## Runtime
Node.js ES modules, Express 4, Socket.IO 4. `server.js` serves `public/`, exposes `GET /api/world` and `GET /healthz`, and owns the game simulation. `public/game.js` handles browser input, rendering, and display. `public/index.html` hosts the game. One server process is assumed.

## World and physics
The current world is one **256 × 256 tile** map, tile size **32 world units**, generated deterministically with seed `847291` only if no saved world exists. World data is stored in `world.json`. Tile types are 0–4; type 2 slows player movement to 45%; types 3 and 4 are blocked. The server checks four corners of a player collision box and resolves X and Y separately. Current collision and network smoothing are the original 0.1.7 behavior; later experimental movement branches were not incorporated.

## Simulation and networking
The server receives `join`, `input`, `castQ`, and `upgrade` Socket.IO events and broadcasts `state` at approximately **30 Hz**. The server simulates movement and projectile hits; the browser is not authoritative for damage or upgrades. Basic movement speed is 185 units/second. Projectile speed 650, range 510. PvP damage is supported; defeated players respawn at town. Training dummies award 15 gold to the killer and respawn after approximately 2.5 seconds. No PvP gold reward is implemented.

## Current character progression
Browser local storage holds a random token that acts as character identity. The server stores gold and damage/health/cooldown upgrade levels in `characters.json`. Base damage 10, HP 100, cooldown 1500 ms. Shop costs scale with levels; each category caps at 18 upgrades. This is **not secure account authentication** and can be impersonated if a token is obtained.

## Persistence
`PRISMA_DATA_DIR` sets the save directory; otherwise `data/prisma/` under the project root. Files are `world.json` and `characters.json`. Character writes use a temporary file and rename; world creation writes once. The current game **does not yet provide player-driven world editing or multi-map persistence**. JSON files are not appropriate for multiple independent server writers without coordination.

## Rendering
Version 0.1.8 caches static terrain in **16 × 16 tile offscreen chunks**, retaining up to **48 cached chunks**. It displays FPS, draw time, zoom, and visible chunk counts. Dynamic entities still render each frame. Local testing reported 60 FPS at normal and maximum zoom on the same device/browser that previously slowed down; optimized multiplayer and long-session performance remain to be formally benchmarked.

## Security and scale limitations
No passwords, sessions, role-based access, anti-abuse rate limits, database, server-side edit authorization, or multi-instance persistence coordination yet. Never treat the browser token as an account credential. These limitations must be addressed before wider public access or creative editing.

