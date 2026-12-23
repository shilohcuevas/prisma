# Prisma — Development Backlog

Last updated: December 22, 2026

## Purpose
A shared record of deferred features. Deferred does not mean cancelled. Revisit items when gameplay or technical needs justify them, rather than automatically following stage numbers.

## Stage 5 — World Expansion
**Status: Deferred by developer decision.**

Current world: one persistent 256 × 256 tile region. Expand northward when additional territory becomes useful.

### Agreed direction
- Add a persistent adjacent northern region, initially 256 × 256 tiles.
- Travel north from the original region and return south, with a brief loading transition.
- Generate each region once; preserve subsequent terrain edits.
- Synchronize gameplay by region on the same server.
- Support the Creative Editor, minimap and world map in both regions.
- Preserve existing terrain, accounts and character progression; never regenerate the original world as part of expansion.

### Revisit when
More territory is needed for resource distribution, wildlife, PvP, exploration, housing or other gameplay. These are suggested triggers, not deadlines.

## Stage 3 — Advanced Creative Editor
**Status: Deferred.** Basic persistent terrain painting is working.

Proposed improvements: larger brushes (3 × 3 and 5 × 5), undo, detached editor camera. Revisit when building larger areas becomes cumbersome. Exact controls and camera behavior remain undecided.

## NPC loot and economy
**Status: Proposed Stage 14 of Adventure Alpha; implementation deferred until that milestone is approved.** NPC defeats award General Mastery rather than gold. Occasional item drops may be collected and sold for gold; gold is reserved for economic activities. Inventory, drop rates, sale prices and merchant details remain open.

## Wildlife refinements
Stage 7 uses movable circular spawn anchors rather than rectangular habitats. The core anchor system is implemented and passed developer-reported local acceptance; refinements below remain optional. Optional refinements include distance-weighted threat centers, fatigue, return-to-habitat behavior, additional species and more elaborate spawn rules. See GAME_DESIGN.md for approved direction and unresolved decisions.

## Development checkpoint
- Stages 1–4 functionally complete in local testing; Stage 4 passed all eight reported tests.
- Branch: `feature/accounts`; confirmed world map commit: `a2459e1`.
- GitHub now contains the world map commit and subsequent package metadata cleanup (pre-documentation branch tip `46f0aa6`); developer reported synchronizing after commit 355a15e; subsequent documentation commits require another pull. Local unpushed changes remain unknown.
- Production security review and deployment remain outstanding.
- Stages 6–8 core implementation accepted locally; Stage 5 remains intentionally deferred. 0.3.0 Adventure Alpha is now the active development phase by developer direction; Stage 9A–9B hostile NPC framework and Wolf bite implemented; all 19 developer-reported local acceptance tests passed December 21, 2026: species selector, appearance, idle, aggression, target selection, collision, windup, damage, dodging, cooldown, pursuit limit, return/recovery, player death, mastery rewards, Dash XP, habitat persistence, multiplayer, regression and performance. Stages 6–9B total 109/109 reported local tests. Stage 9C Goblin ranged attack approved and implemented December 22, 2026; nine automated simulation tests passed and isolated server startup verified; all 22 developer-reported local acceptance checks passed December 22, 2026 (131/131 across Stages 6–9C). Developer reported genuinely entertaining group combat and useful ability combinations for efficient fighting and farming. Stage 9D Stone Golem approved and implemented with a multi-player area slam, ranged Magic Bolt resistance outside the 4-tile slam radius and projectile reflection inside. Thirteen new automated simulation tests and nine Stage 9C regressions passed; isolated server startup verified; all 27 developer-reported local acceptance checks passed December 22, 2026 (158/158 across Stages 6–9D). Developer approved rune lore (three active runes) and a first-Golem-defeat Stone Slam unlock. Implemented the simple server-side unlock using the existing learned-ability collection and mastery; all eight new and 22 existing simulation tests passed. Local rune acceptance pending. Future quest reward integration (Stage 10/12) may replace the direct unlock, without revoking already earned runes. Developer requested camera recentering (Space) and editable hotkeys before Adventure Book. Implemented browser-local preferences, conflict detection, live labels, restore defaults, and a Controls section in existing Escape menu; seven automated control tests plus 30 existing simulation tests passed, isolated static route smoke passed. All 16 developer-reported controls local acceptance checks passed December 22, 2026 (174/174 cumulative reported local checks). Stage 9E added three automated mixed-species integration checks: simultaneous attacks, multi-target reward persistence and independent habitat respawns. All 40 automated tests passed. Separate local rune checklist and live mixed-species balancing remain outstanding and must not be presumed passed. Stage 10A Adventure Book framework approved and implemented; local acceptance pending; live combat tuning can continue alongside quest testing. Every future combat species should have a distinct attack type. Wolf/Goblin/Golem identities provisional; 9D attack design approved; numerical balancing remains open. No deployment to Render or merge to main authorized. Production security, backup verification, rollback, balancing and release readiness remain outstanding gates for any future release.
- Stage 8 GUI/HUD first pass passed all 15 developer-reported local acceptance tests December 18, 2026: character HUD/health, currency, ability positioning, cooldowns/empty slots, character/mastery, swapping, Escape menu, rename/logout, F3, maps, editor sections, keyboard/mouse, resizing/overlap, combat/wildlife regression and multiplayer/FPS. Stages 6–8 total 90/90 reported local tests. Broader accessibility/device coverage remains open. Developer prioritizes interface usability over sprite/voxel artwork; art overhaul remains deferred; basic inventory and merchant systems are proposed for Stage 14. Stage 7A–7C passed all 21 reported local acceptance tests December 18, 2026: appearance, idle, awareness, escape direction, multiple players, terrain collision, anchor placement, population, respawn, roaming, multiple habitats, relocation, deletion, permissions, persistence, combat, General Mastery, Ability Mastery, multiplayer, regression and performance. Combined Stage 6–7 reported total is 75/75. Final balance and production-scale performance validation remain open. Stage 6D passed all 16 reported local acceptance tests on December 18, 2026: assignment, empty slots, mastery retention, swap restrictions, cooldown protection, loadout persistence, spawn marker, spawn and ring relocation, login/death/randomized spawning, terrain protection, permissions, anchor persistence, regression and performance. Stage 6 core milestones passed 54/54 reported local tests. Typed anchor geometry prepares Stage 7B; the first earnable rune is introduced by the Stage 9D follow-up; wider discovery remains deferred. Stage 6C implemented; all 14 local acceptance tests passed (developer reported December 18, 2026): legacy progression, mastery interface, Bolt XP, Cleave XP, actual damage, Dash XP, empty dash, level advancement, point allocation, spending restrictions, General Mastery, persistence, multiplayer and performance. Tuning and collusion prevention remain open. Stage 6B implemented; all 13 local acceptance tests passed (developer reported December 18, 2026), including all three abilities, area and directional accuracy, collision, cooldowns, rewards, PvP, synchronization, interface restrictions, persistence and performance. Stage 6A implemented and all 11 local acceptance tests passed (developer reported December 11, 2026): login, conversion, existing progression, NPC rewards, purchases, remote purchases, insufficient mastery, persistence, conversion protection, regression and multiplayer. Diminishing returns approved; exact balancing remains open.

## Adventure Alpha planning
Agreed adventure → progression/discovery → guild/PvP philosophy is recorded in GAME_DESIGN.md. Proposed Stages 9–15 and provisional content targets are in ROADMAP.md. Expanded ability discovery is proposed Stage 12; first earnable Stone Slam rune implemented early as a direct kill reward, with possible quest integration later. Physical rune items, trading, storage UI and mana mechanics remain deferred. Basic loot/economy moves to proposed Stage 14. World expansion, housing, farming, crafting and guild implementation remain deferred. All numerical/content decisions remain subject to developer approval. Preserve all existing persistent data.

## Adventure Book follow-ups
Stage 10A introduces five provisional quests, sequential chapters, character-persistent server-owned progress, once-only manual General Mastery rewards and one tracked quest. All 51 automated tests passed; developer reported favorable local experience without an itemized checklist. Stage 10B.1 implements the Guide prototype, initial key hints, persistent book acquisition for new characters, and existing-character grandfathering. All 56 automated tests passed; developer accepted onboarding first version, with refinements deferred (no itemized local checklist supplied). Stage 10B.2 expanded Adventure Book to five chapters/14 quests with separately claimable chapter bonuses, contextual instructions, overall progress, collapsible chapters and notifications. All 63 automated tests passed; developer indicated readiness to advance (no itemized local checks supplied). Stage 10B.3 implemented five automatic persistent commemorative achievements, per-species lifetime defeat tracking, verified existing mastery/rune credit, and an Achievements tab. All 70 automated tests passed; developer requested leaderboards before Stage 11. Stage 10 leaderboard follow-up implemented five read-only ranking categories with offline records, top 50 and own rank; all 76 automated tests and isolated API smoke passed. Local UI acceptance pending. Independent friendly NPC editor placement and refinements to first-login guidance, dialogue, and presentation remain optional deferred follow-ups by developer direction. Advanced leaderboard categories (PvP, guilds, economy), seasonal rankings and rewards remain optional future decisions; no competitive reward systems implemented. Further achievements and Discovery Journal remain planned; avoid revealing undocumented secrets. Achievement rewards, new species counters and expanded milestone catalog remain optional future decisions. Final introductory milestone, rune reward migration, and numerical reward balancing remain open. Existing Stone Slam unlock and three-slot rune loadout remain unchanged.

## Deferred Stage 11 bundle
Developer deferred exploration to a dedicated session combining new Creative terrain blocks, additional procedural maps and discoverable locations/Discovery Journal. Do not treat world expansion as a prerequisite for the private obstacle trial.

## Stage 10C — Timed obstacle trial (active)
Approved: overworld entrance NPC, private solo course designed in Creative mode, timed traversal/combat with isolated encounters and sequential waves, persistent leaderboard/personal bests. No trial mastery or other progression rewards, immediate failure on death, locked equipped runes. Stage 10C.1 introduces an editor-only temporary preview alongside existing overworld; authoring, ranked gameplay and leaderboard persistence remain outstanding. See ROADMAP.md for subdivision.

## Maintenance rule
When a feature is postponed, add its status, intended behavior, unresolved decisions and reason to revisit. When resuming, review current source code and roadmap before implementation. Keep this file current and reconcile it with the repository ROADMAP.md when practical.





