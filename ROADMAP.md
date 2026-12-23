# Prisma — Delivery Roadmap

**Baseline:** 0.1.8 Performance Alpha. **0.2.0 Foundations** is a program milestone, not a promise that every item ships in one release. Checkboxes indicate implementation, not merely discussion.

## Stage 0 — Stabilize baseline
- [x] Multiplayer, PvP, projectiles, training dummies, shop progression
- [x] Terrain rendering cache; local 60 FPS normal and fully zoomed out reported
- [x] Performance Alpha deployed to Render (user confirmed)
- [ ] Formal online benchmark of optimized build and long-session test
- [ ] Verified backup of Render persistent data
- [ ] Tag deployed release

## Stage 1 — Documentation and release discipline
**Status:** Foundation documentation completed; release discipline follow-ups remain open.
- [x] Draft README, design, architecture, roadmap, changelog, and operations notes
- [ ] Review docs against deployed GitHub commit
- [ ] Commit docs on a separate branch and merge after review
- [ ] Establish issue/bug template and acceptance checklist
- [ ] Verify backup and rollback drill

## Stage 2 — Permanent accounts and roles
**Status:** Functionally complete in reported local testing; production security review remains open.
- [x] Choose storage and migration strategy (fresh account test; no legacy migration required)
- [x] Implement permanent account authentication and persistent character progression (reported local testing)
- Not required: legacy browser-token character migration was intentionally waived.
- [ ] Add admin/editor roles with server-side permission checks
- [ ] Test security and save recovery

## Stage 3 — Persistent world editor
**Status:** Basic persistent terrain painting functionally complete in local testing; advanced tools deferred.
- [ ] Define tile edit model, permissions and save strategy
- [x] Basic single-tile and drag terrain painting with persistence (reported local testing)
- [ ] Advanced editor tools: larger brushes, undo, detached camera (deferred; see backlog)
- [ ] Review rectangle fill, erase, audit logging and backup requirements

## Stage 4 — Maps and navigation
**Status:** Functionally complete in reported local testing; all eight reported tests passed. World map commit `a2459e1` is present on GitHub.
- [x] Terrain minimap and full-screen map (reported local testing)
- [ ] Efficient incremental map updates after edits
- [ ] Display player location and current map

## Stage 5 — Northward expansion
**Status:** Deferred until gameplay requires more territory; not the next mandatory milestone. See backlog.
- [ ] Map identifiers and equal-sized persistent map storage
- [ ] Add a map to the north
- [ ] North/south boundary transitions with brief loading screen
- [ ] Test transition, save, and multiplayer correctness

## Stage 6 — Hybrid mastery and character progression
**Status:** Selected; design direction approved December 9, 2026. General Mastery from NPC defeats improves character-wide attributes; individual Ability Mastery from effective use improves that ability. Progression uses diminishing returns. Gold is reserved for economic activities.
- [x] 6A: General Mastery implemented; all 11 local acceptance tests passed (developer reported December 11, 2026). Convert legacy gold once at 1:1, spend mastery anywhere, retain existing upgrades and temporary damage/cooldown purchases. Existing costs and cap unchanged until balancing.
- [x] 6B: Reusable ability framework with fixed test loadout Magic Bolt (LMB), Cleave (RMB), Dash (left Shift); all 13 local acceptance tests passed (developer reported December 18, 2026).
- [x] 6C: Individual Ability Mastery implemented; all 14 local acceptance tests passed (developer reported December 18, 2026). Per-ability effective-use XP, one point per level, diminishing returns, grandfathered Bolt stats, health-only General Mastery purchases and P mastery panel; validate rewards, save migration and anti-exploit rules.
- [x] 6D: Persistent learned starter abilities and three-slot loadouts, retained mastery, server-validated swaps inside movable player spawn ring; all 16 local acceptance tests passed (developer reported December 18, 2026). Actual discovery was deferred at this stage; first unlock introduced in Stage 9.
- [ ] Confirm numerical curves, caps/soft ceilings, acquisition and respec rules; test persistence, multiplayer and performance.
- [ ] Future: occasional NPC item drops and sale for gold, mana/stamina systems and expanded ability library.

## Stage 7 — Bunny wildlife and spawn anchors
**Status:** Core wildlife and habitat implementation complete in developer-reported local testing on December 18, 2026; all 21 acceptance tests passed. Balance and production-scale verification remain open.
- [x] 7A: Bunny lifecycle and server-authoritative idle/hop behavior with terrain collision and multiplayer state; all six reported local behavior tests passed.
- [x] 7B: Persistent bunny anchors and editor place/move/configure/delete with shared player-anchor geometry; all nine reported local anchor tests passed.
- [x] 7C: General Mastery kill rewards and effective-use Ability Mastery integrated; all six reported local integration tests passed, including combat, both mastery systems, multiplayer, regression and performance.
- [ ] Confirm test parameters, movement boundary/return behavior and existing NPC handling when anchors move or are deleted. See GAME_DESIGN.md.

## Stage 8 — GUI consistency
**Status:** First interface pass accepted locally; all 15 developer-reported tests passed December 18, 2026. Broader accessibility and device testing remain open.
- [x] 8A: Unified visual language and HUD (character, health, currency, bottom-center abilities, minimap); initial implementation accepted locally.
- [x] 8B–8D: Character/mastery grouping, Escape menu, account controls, optional F3 diagnostics and collapsible editor sections; initial implementation accepted locally; optional refinements remain.
- [x] 8E: Reported local keyboard/mouse, window resizing, UI overlap, FPS and multiplayer regression checks passed. Broader accessibility/device coverage and formal production benchmarks remain open. Shop/inventory and sprite/voxel artwork deferred.

## 0.3.0 — Adventure Alpha (active development plan)
**Status:** Development phase authorized December 18, 2026; not a release or deployment authorization. Builds on the locally accepted 0.2.0 Foundations checkpoint `c98a8f6`. Stages 9–15 are proposed milestones; detailed designs and content quantities require developer approval before implementation.

- [ ] Stage 9 — Expanded NPC combat and behavior.
- [ ] Stage 10 — Persistent quest book.
- [ ] Stage 11 — Landmarks and exploration.
- [ ] Stage 12 — Discoverable abilities.
- [ ] Stage 13 — World boss and cooperative combat rewards.
- [ ] Stage 14 — Basic inventory, item drops and merchant economy.
- [ ] Stage 15 — Balancing and multiplayer adventure playtest.

### Provisional content targets
Five NPC species including a boss; seven total abilities; six to eight discoverable landmarks; fifteen to twenty introductory quests; three to five undocumented secrets; five to ten item drops; one merchant; two to four hours of guided introductory gameplay. Targets are not approved commitments or release gates. Existing bunny counts toward the proposed species total; treatment of training dummies and exact roster remain open.

### Stage 9 — Expanded NPC combat
Developer approved placeholder enemy identities and distinct attacks for each combat species.
- [x] 9A–9B: Species-aware anchors, reusable hostile behavior and Wolf chase/bite implemented; all 19 developer-reported local acceptance tests passed December 21, 2026.
- [x] 9C: Goblin ranged attack implemented after developer approval December 22, 2026; nine automated simulation tests passed; all 22 developer-reported local acceptance checks passed December 22, 2026. Developer reported enjoyable group encounters and effective ability combinations.
- [x] 9D: Stone Golem area slam and distance-based Magic Bolt resistance/reflection implemented following developer approval; 13 new simulation tests and nine Stage 9C regression tests passed; all 27 developer-reported local acceptance checks passed December 22, 2026.
- [x] 9D follow-up: first earnable rune (Stone Slam) from first recorded Golem defeat; existing three-slot rune loadout and mastery reused; eight new automated tests plus 22 existing combat tests passed. Developer local acceptance pending.
- [x] Pre-Adventure Book controls follow-up: Space camera recentering and browser-local, editable keyboard/mouse bindings in Escape settings; seven control tests plus 30 existing simulation tests passed; all 16 developer-reported local acceptance checks passed December 22, 2026.
- [x] 9E automated integration: mixed-species simultaneous attacks, multi-target rewards and independent habitat respawns; three new tests plus 37 previous tests passed.
- [ ] 9E live mixed-species playtest and tuning (can continue alongside Adventure Book planning; final numerical balancing Stage 15).

### Stage 10 — Adventure Book (active)
- [x] 10A: Developer-approved persistent introductory quest framework implemented: server-owned progress, chapter unlocks, once-only General Mastery claims, book UI, single tracked quest and configurable J shortcut. Five provisional test quests across two chapters; 51 total automated tests passed. Developer reported favorable local experience with 10A; no itemized acceptance results supplied.
- [x] 10B.1: Guide and first-login onboarding prototype implemented at developer request. New characters receive the Adventure Book by speaking to a friendly NPC; existing character books retained. 56 total automated tests passed; developer accepted the first onboarding experience, with later refinements deferred (no itemized local checklist supplied).
- [x] 10B.2: Expanded to five chapters/14 objectives, optional once-only chapter bonuses, collapsible sections, overall progress, contextual hotkey/strategy hints and objective/chapter notification feedback. Existing quest IDs/progress retained; 63 automated tests passed. Developer reported ready to advance (no itemized local acceptance results supplied).
- [x] 10B.3: Persistent independent achievement framework, five initial commemorative achievements, automatic server-verified unlocks, per-species lifetime kill counters, book tab and notification feedback. 70 total automated tests passed; developer requested a leaderboard follow-up before Stage 11 (no itemized local acceptance report). Discovery Journal remains planned for Stage 11; friendly NPC independent editor placement remains deferred.

- [x] Stage 10 follow-up: Lightweight read-only server leaderboards, requested before Stage 11. Five categories, online/offline saved characters, top 50 plus own rank, competition ties, authenticated cached API, existing J book tab. 76 automated tests passed and isolated API smoke verified; local UI acceptance pending.

### Stage 10C — Timed obstacle trial (developer-approved)
Stage 11 is deferred for a separate session combining additional terrain blocks, procedural maps, discoveries and Discovery Journal. Prioritize a replayable solo competitive trial using existing character upgrades and abilities.
- [x] 10C.1: Isolated world contexts, room-scoped simulation, editor-only temporary private preview, progression suppression, locked runes/attributes, immediate death failure and safe return. 82 automated tests and an isolated real Socket.IO room smoke test passed; developer approved advancement December 23, 2026 (no itemized local results supplied).
- [x] 10C.2: Creative Course Editor with separate revisioned persistent templates, terrain brushes, configurable start/finish, single encounters, arena areas and ordered enemy waves. Saved-layout first-wave private preview. 88 automated tests and real Socket.IO authoring/preview smoke passed; local UI/FPS acceptance pending.
- [ ] 10C.3: Overworld trial NPC, private timed attempts, authoritative course objectives, dash shortcuts, sequential waves, death/abandon handling and return.
- [ ] 10C.4: Persistent personal best and ranked completion times, course revision separation, leaderboard UI and end-to-end tests.

## Deferred
World expansion (Stage 5), crafting, farming, housing, guild implementation, land claims, siege/raiding, advanced player economy, equipment systems, additional content beyond Adventure Alpha scope, regional server deployments and graphical overhaul. Basic inventory/loot/merchant economy and discoverable abilities are proposed Stages 12–14, no longer indefinite backlog items.

## Development workflow
- GitHub is authoritative for committed code and finalized documentation; use `feature/accounts` for the current development checkpoint until a new branch is explicitly selected.
- At the start of a development session, read this roadmap and [development backlog](PRISMA_DEVELOPMENT_BACKLOG.md), verify the branch and latest commit, and inspect relevant code before proposing changes.
- Local uncommitted or unpushed changes, test results and Render runtime data are not visible through GitHub; confirm these with the developer as needed.
- Record decisions and test results in the relevant documentation; distinguish reported local tests from production verification. Do not deploy, merge to main, or modify persistent data without explicit approval.
- Production security review and deployment remain outstanding. Stages 6–8 core implementation passed all 90 reported local acceptance tests. Active core roadmap locally accepted (Stage 5 intentionally deferred). Active phase: 0.3.0 Adventure Alpha, Stage 10C.2 implemented; local acceptance pending, then 10C.3. Stage 11 is deferred. Controls acceptance complete; cumulative 174/174 developer-reported local acceptance tests (158 previous plus 16 controls); separate rune acceptance and live mixed-species playtest not explicitly reported. All 88 automated tests passed, including Stage 9E integration, 10A quest/control tests, 10B.1 Guide tests, 10B.2 expanded quest tests, 10B.3 achievement tests and leaderboard checks. Release-readiness review remains required before any explicitly approved online deployment; developer has expressly declined deployment for now. Balance, acquisition, respec, wildlife refinements, broader accessibility and production review remain open.

## Release gate for every feature
Local behavior correct; no regressions to movement/combat/saves; FPS measured at maximum zoom; multiplayer smoke test; backup and rollback available; documentation and changelog updated.





