# Prisma — Delivery Roadmap

**Baseline:** 0.1.8 Performance Alpha. **0.2.0 Foundations** is a program milestone, not a promise that every item ships in one release. Checkboxes indicate implementation, not merely discussion.

## Stage 0 — Stabilize baseline
- [x] Multiplayer, PvP, projectiles, training dummies, shop progression
- [x] Terrain rendering cache; local 60 FPS normal and fully zoomed out reported
- [x] Performance Alpha deployed to Render (user confirmed)
- [ ] Formal online benchmark of optimized build and long-session test
- [ ] Verified backup of Render persistent data
- [ ] Tag deployed release

## Stage 1 — Documentation and release discipline **(current)**
- [x] Draft README, design, architecture, roadmap, changelog, and operations notes
- [ ] Review docs against deployed GitHub commit
- [ ] Commit docs on a separate branch and merge after review
- [ ] Establish issue/bug template and acceptance checklist
- [ ] Verify backup and rollback drill

## Stage 2 — Permanent accounts and roles
- [ ] Choose storage and migration strategy
- [ ] Implement registration, login/logout, password hashing and sessions
- [ ] Safely migrate browser-token characters where feasible
- [ ] Add admin/editor roles with server-side permission checks
- [ ] Test security and save recovery

## Stage 3 — Persistent world editor
- [ ] Define tile edit model, permissions and save strategy
- [ ] Implement free-camera top-down editor
- [ ] Single-tile paint, drag paint, rectangle fill, erase
- [ ] Broadcast edits and persist across restart
- [ ] Audit log, backups, undo/redo approach

## Stage 4 — Maps and navigation
- [ ] Terrain minimap and full-screen map
- [ ] Efficient incremental map updates after edits
- [ ] Display player location and current map

## Stage 5 — Northward expansion
- [ ] Map identifiers and equal-sized persistent map storage
- [ ] Add a map to the north
- [ ] North/south boundary transitions with brief loading screen
- [ ] Test transition, save, and multiplayer correctness

## Stage 6 — Ability mastery
- [ ] Per-ability XP from valid damage
- [ ] Mastery points allocated freely to ability attributes
- [ ] Upgrade UI, balance limits, persistence, exploit tests

## Stage 7 — Bunny wildlife
- [ ] Idle, flee on approach/attack, short hops, recovery
- [ ] Server-authoritative movement, obstacle avoidance, rewards
- [ ] Test against multiplayer and ability mastery

## Stage 8 — GUI consistency
- [ ] Visual language and menu hierarchy
- [ ] HUD, ability, character, map, shop, account, settings screens
- [ ] Accessibility, screen sizes, rendering benchmarks

## Deferred
Crafting, farming, housing, guilds, land claims, siege/raiding, player economy, equipment, more abilities, east/west map expansion, regional server deployments.

## Release gate for every feature
Local behavior correct; no regressions to movement/combat/saves; FPS measured at maximum zoom; multiplayer smoke test; backup and rollback available; documentation and changelog updated.
