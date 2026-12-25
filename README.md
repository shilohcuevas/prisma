# Prisma

Prisma is a top-down, browser-based multiplayer progression game, designed to grow into a persistent player-shaped sandbox world.

## 0.3.0 Adventure Alpha — release candidate
Stage 10 Adventure Book, achievements, leaderboards and private timed trials are complete on the development candidate. The creator approved first-run gameplay and preparation for a friends alpha; **this version is not yet deployed**. See OPERATIONS.md for the deployment/backup gates and approved fresh-account/world-transfer policy.

## Run locally
Node.js and npm are required. In the repository root:
```powershell
npm ci
npm start
```
Open http://localhost:3000. `npm test` runs automated tests; `npm run test:trials:network` and `npm run test:release:network` run disposable server smoke tests. `npm run dev` watches source files.

## Default controls
WASD or arrows to move, mouse aim, left/right click and Left Shift for rune slots; Space recenter, M world map, P character, J Adventure Book, Escape settings, F3 performance, E Creative Editor (authorized users only). Speak to the Guide for the book and Trial Keeper for published timed courses. Settings support configurable keys.

## Repository guide
- `server.js`: authoritative simulation, accounts, room isolation, JSON saves.
- `public/`: browser controls, rendering, HUD, course editor and trial interface.
- `lib/`: progression, leaderboards, course/trial definitions and alpha data tools.
- `scripts/save-tools.mjs`: offline, non-overwriting backup, world-only export, verification and restore-copy.
- `scripts/create-alpha-admin.mjs`: interactive, offline first admin in a new save only.
- `ROADMAP.md`, `PRISMA_DEVELOPMENT_BACKLOG.md`, `GAME_DESIGN.md`, `ARCHITECTURE.md`, `CHANGELOG.md`: project decisions and history.
- `STAGE_10_PLAYTEST.md`, `OPERATIONS.md`: playtest and release procedures.

Do not commit saves, accounts, credentials or backup packages. Run only one process against a save directory. Friends-alpha release readiness and operational checks remain outstanding.
