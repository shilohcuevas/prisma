# Prisma

Prisma is a top-down, browser-based multiplayer PvP progression game, designed to grow into a persistent player-shaped sandbox world.

## Current release
**0.1.8 Performance Alpha** is deployed on Render from the GitHub repository `network-practice-counter` (`main`). The current release is a rendering optimization of the 0.1.7 Online Alpha, not the experimental movement builds.

## Run locally
Requires Node.js and npm. In the repository root:

```powershell
npm.cmd install
npm.cmd start
```

Open `http://localhost:3000`. For development, `npm.cmd run dev` uses Node watch mode.

## Controls
WASD to move; aim with mouse; hold left click to shoot. Near the spawn-town shop, press 1/2/3 to buy damage, health, or cooldown upgrades. Right-click and Left Shift are reserved.

## Repository guide
- `server.js` — authoritative game simulation, Socket.IO events, HTTP routes, and JSON persistence.
- `public/index.html` — game page.
- `public/game.js` — browser input, drawing, and HUD; includes 0.1.8 terrain caching and performance overlay.
- `package.json` / `package-lock.json` — dependencies and scripts.
- `GAME_DESIGN.md` — design decisions and deferred ideas.
- `ARCHITECTURE.md` — current implementation and limitations.
- `ROADMAP.md` — delivery sequence.
- `CHANGELOG.md` — release history.
- `OPERATIONS.md` — deployment, backup, and rollback.

## Important
The current browser-local character token is **not secure authentication**. Treat the live build as a trusted-testers alpha; do not store sensitive information or run a real-money economy. See `ARCHITECTURE.md` and `OPERATIONS.md`.
