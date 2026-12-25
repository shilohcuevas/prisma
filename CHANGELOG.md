# Changelog

Version labels below distinguish **released public builds** from experiments. Dates are approximate where not verified from Git history.

## 0.1.8 — Performance Alpha (current public baseline)
- Built on 0.1.7 without gameplay/networking changes.
- Added offscreen cached terrain chunks and bounded chunk cache.
- Added FPS, draw-time, zoom, and chunk-count overlay.
- Local test reported 60 FPS at both zoom extremes; deployment reported successful.

## 0.1.7 — Online Alpha
- Render deployment and multiplayer using Socket.IO.
- Persistent JSON world and character data under configurable data directory.
- Public online PvP and dummy contesting tested by two players.

## 0.1.6 — Combat Feedback
- Floating damage, hit/death effects, and combat readability improvements.

## 0.1.5 — Gold Progression
- Dummy-kill gold and permanent shop upgrades for damage, HP, cooldown.

## 0.1.4 — Continuous Fire
- Hold left click to fire repeatedly subject to cooldown.

## 0.1.3 — Fluid Combat
- Straight-line ranged projectile with cooldown and movement while firing.

## Experimental builds — **not part of stable 0.1.8**
- 0.1.8 Responsiveness Alpha, 0.1.8 Collision Fix, 0.1.9 Movement Stability explored prediction/collision changes; user chose to return to 0.1.7 movement and build Performance Alpha from that baseline.

## 0.2.0 development — Stage 6A (unreleased)
- NPC dummy defeats award 15 General Mastery instead of gold.
- Legacy gold converts once at 1:1 on character join; existing upgrade levels retained.
- Mastery purchases available anywhere; temporary damage, health and cooldown costs, effects and caps unchanged.
- HUD shows mastery and gold separately. Unreadable character saves fail closed rather than silently resetting.
- All 11 local acceptance tests passed (developer reported December 11, 2026); production review pending.

## 0.2.0 development — Stage 6B (unreleased)
- Server-defined fixed test loadout, slot-based casting and independent cooldowns.
- Magic Bolt retains existing balance; Cleave and Dash introduced with provisional values.
- Shared NPC/PvP damage handling, terrain-aware cleave and swept dash collision, three cooldown bars.
- All 13 local acceptance tests passed (developer reported December 18, 2026); no production deployment.

## 0.2.0 development — Stage 6C (unreleased)
- Persistent individual ability XP and ranks; increasing level XP requirements, one point per level, diminishing marginal upgrades.
- Actual damage XP excludes overkill; conditional Dash XP requires recent combat, meaningful movement and proximity.
- Existing Bolt damage/cooldown levels grandfathered, health remains General Mastery purchase; no reset of existing balances or stats.
- P mastery panel and individual levels in cooldown HUD; server-validated ability upgrades.
- All 14 local acceptance tests passed (developer reported December 18, 2026); production review pending.

## 0.2.0 development — Stage 6D (unreleased)
- Persistent learned starter abilities and assignable three-slot loadouts; empty slots, swapping, retained mastery and ability-keyed cooldowns.
- Movable persistent player spawn anchor with configurable randomized land spawn radius and visible ability-swap ring; role-checked editor controls and protection of last valid spawn tile.
- No PvP immunity or automatic relocation of existing living players; NPC anchors remain Stage 7.
- All 16 local acceptance tests passed (developer reported December 18, 2026); Stage 6 core milestones total 54/54 reported local tests. No production deployment.

## 0.2.0 development — Stage 7A–7B (unreleased)
- Server-authoritative bunny wildlife: idle/alert hopping, player centroid escape cone, swept land collision and synchronized rendering.
- Persistent configurable bunny habitats using shared circular anchor geometry; authorized editor add/move/save/delete, per-animal respawn deadlines and population caps.
- Existing NPC combat and mastery integration, training dummies and player spawn retained; no automatic habitat placement.
- Stage 7A–7C passed all 21 developer-reported local acceptance tests December 18, 2026, including combat, mastery rewards, multiplayer, persistence and performance. Combined Stage 6–7 total: 75/75 reported local tests. No production deployment; production-scale validation remains outstanding.

## 0.2.0 development — Stage 8 GUI first pass (unreleased)
- Character HUD, bottom-center ability cards, minimap and compact navigation; optional F3 diagnostics and Escape menu with account actions and controls.
- Grouped mastery/character panels, collapsible editor anchor tools and common visual styles.
- Existing controls, sprites, terrain, combat and save schema preserved; no server changes.
- All 15 developer-reported local acceptance tests passed December 18, 2026, including resizing, input, multiplayer and FPS. Stages 6–8 total 90/90 reported local tests. Broader accessibility and production validation remain pending; no production deployment.

## 0.3.0 — Adventure Alpha planning (unreleased)
- Development direction approved December 18, 2026: guided early adventure, specialized midgame progression/discovery, player-driven late-game guilds and PvP.
- Proposed Stages 9–15 and provisional content targets documented; Stage 9 design discussion precedes implementation.
- 0.2.0 Foundations checkpoint `c98a8f6` retains 90/90 developer-reported local acceptance results across Stages 6–8.
- Documentation only; no package version bump, source change, save migration, merge or deployment. Release-readiness gates remain outstanding.

## 0.3.0 development — Stage 9A–9B (unreleased)
- Species-aware NPC anchors, Wolf pursuit and telegraphed melee bite, target retention, leash and return/reset, shared player damage and respawn.
- Existing bunny behavior, character progression, world and anchor schema retained; no automatic wolf placement.
- Wolf stats provisional; distinct Goblin/Golem attack designs pending. All 19 developer-reported local acceptance tests passed December 21, 2026; 109/109 across Stages 6–9B. No deployment.


## 0.3.0 development — Stage 9C (unreleased)
- Added Goblin habitat option, distance-maintaining ranged behavior, fixed-direction windup and traveling orange projectile; shared player damage, terrain collision, leash, rewards and respawn retained.
- Existing saves and default habitats unchanged; no deployment or package version bump.
- Nine automated simulation tests passed (`node --test tests/stage9c.test.js`); isolated server startup and health endpoint verified. All 22 developer-reported local acceptance checks passed December 22, 2026, including multiplayer and performance (131/131 across Stages 6–9C). Developer reported entertaining group encounters and useful ability combinations. Numerical values provisional; no production deployment.


## 0.3.0 development — Stage 9D (unreleased)
- Added Stone Golem habitat species, stationary ground-slam windup, area damage with terrain line of sight, recovery, and shared hostile behavior.
- Magic Bolt deals 25% damage outside the 4-tile slam radius; inside, full damage lands and one dodgeable purple projectile reflects toward its caster. Cleave remains unchanged. Actual damage mastery and separate General Mastery retained.
- 13 new automated simulation tests and nine Stage 9C regression tests passed (`node --test tests/stage9c.test.js tests/stage9d.test.js`); isolated server startup and health endpoint verified.
- All 27 developer-reported local acceptance checks passed December 22, 2026 (158/158 across Stages 6–9D); mixed-species balancing and production review pending. No save migration, default habitat, merge or deployment.


## 0.3.0 development — first earned rune (unreleased)
- Rune lore: three active runes, with persistent unlocked collection and spawn-ring swaps.
- Stone Slam unlocks once on first post-update Golem defeat for the final-hit player; no auto-equip or retroactive credit. Existing starter abilities, saved loadouts, and mastery retained. Quest reward integration may replace direct unlock later.
- Player Stone Slam uses rooted 1.2s cast, 30 damage in 4-tile area, 4s post-impact base recovery, actual-damage mastery, diminishing-return upgrades and shared combat rules. Gold charging ring and rune interface labels added.
- Eight new automated tests and 22 existing combat tests passed (`node --test tests/stage9-runes.test.js tests/stage9c.test.js tests/stage9d.test.js`); local client, multiplayer and FPS acceptance pending. No physical inventory, save reset, merge or deployment.


## 0.3.0 development — camera and configurable controls (unreleased)
- Space snaps the camera to the player at current zoom, clamped to world bounds.
- Escape menu Controls & hotkeys: movement (including alternate keys), rune slots (keyboard/mouse), camera, menus, health, diagnostics, editor and terrain shortcuts. Browser-local persistence, conflict rejection, reset defaults and dynamically updated labels. Escape remains a safe fallback.
- Seven automated controls tests and all 30 previous simulation checks passed (node --test tests/*.test.js); isolated server and static routes verified. All 16 developer-reported local controls acceptance checks passed December 22, 2026 (174/174 cumulative local checks).
- Client-only changes; no save migrations, production deployment or merge.

## 0.3.0 development — Stage 9E integration checkpoint (unreleased)
- Added three mixed-species integration tests for independent hostile attacks, multi-target Stone Slam rewards and save persistence, and independent habitat respawns. All 40 automated tests passed. No gameplay changes.
- Separate local rune acceptance, live mixed-species balancing, production review remain outstanding. Stage 10 Adventure Book design discussion next; no deployment.


## 0.3.0 development — Stage 10A Adventure Book (unreleased)
- Added server-owned, character-persistent quests with parallel objectives in sequential chapters, explicit once-only General Mastery rewards, and optional single-quest tracking.
- Adventure Book UI with progress, claim and track actions, HUD tracker and configurable J shortcut; existing custom bindings preserved. Five provisional quests exercise NPC combat and existing health progression.
- Ten new quest tests and one new controls migration test; all 51 automated tests passed. Existing mastery, currencies, rune acquisition, world and account data retained. Local acceptance, expanded content, achievements/discovery journal and final balance pending; no deployment or merge.

## 0.3.0 development — Stage 10B.1 Guide prototype (unreleased)
- Added a friendly, non-combat Guide near player spawn, clickable greeting, dialogue, gold map marker, and first-login HUD hints using configured keys. New characters may optionally receive an Adventure Book; ownership persists independently of quest progress, existing characters grandfathered.
- Guide placement derives from spawn and valid land; server checks range and line of sight at dialogue and acquisition. No terrain changes, auto-placement of hostile habitats, or production deployment. Existing randomized spawn retained.
- Five new Guide/ownership tests, all 56 automated tests passed; local browser, multiplayer and FPS acceptance pending. Future independent friendly NPC editor tools, expanded quest content and achievements deferred to later checkpoints.

## 0.3.0 development — Stage 10B.2 expanded Adventure Book (unreleased)
- Developer accepted Guide onboarding first version; refinements deferred by choice. Expanded from 5 to 14 objectives across five chapters, preserving existing quest progress and runes. Added validated effective NPC Dash, durable mastery/rune milestones and genuine spawn-ring loadout change tracking.
- Added separately claimable, once-only General Mastery chapter bonuses (20/25/35/50/75), including chapters previously completed. No gold or Ability Mastery rewards changed. Total quest/bonus reward 600 General Mastery, provisional.
- Collapsible chapters, overall completion bar, contextual ability/menu hints using current bindings, and temporary objective/chapter completion notifications. All 63 automated tests passed including seven new expanded-quest tests; local UI/playability and final numerical balance pending. No production deployment.

## 0.3.0 development — Stage 10B.3 achievements (unreleased)
- Added five persistent automatic achievements: total wildlife defeats, Wolf defeats, Golem defeats, level 10 Ability Mastery, and four unique runes. Lifetime counts begin at this update; verified existing mastery and runes credited on login. No achievement currency rewards.
- Added Achievements tab to existing book interface with progress and earned states; available even before Guide book acquisition while Adventure remains gated. Queued unlock notifications prevent simultaneous quest/achievement feedback from overwriting each other.
- Seven new achievement/migration/combat tests and 70 total automated tests passed. Developer indicated readiness to advance from Stage 10B.2 without an itemized checklist. Local UI, playability and final balancing pending. No production deployment.

## 0.3.0 development — Stage 10 leaderboard follow-up (unreleased)
- Developer requested a quick leaderboard addition before Stage 11. Five server-wide ranking categories: wildlife defeats, combined Ability Mastery XP, maximum HP, achievements, unspent General Mastery. Includes offline character records, shared ranks for tied scores, own rank outside top 50, and current usernames.
- Existing book Leaderboards tab, manual refresh and authenticated read-only API with five-second per-category cache. No progression changes or leaderboard rewards; no new save file. Six new automated tests; all 76 passed. Isolated API checks verified unauthorized 401, invalid category 400, authenticated offline rankings and own rank. Local UI/playability pending; no deployment.

## 0.3.0 development — Stage 10C.1 private trial foundation (unreleased)
- Developer approved trial rules: no mastery rewards, death immediately fails, equipped runes locked. Stage 11 exploration deferred as a separate content bundle.
- World-context isolation for terrain, player and NPC simulation, projectiles, combat events, room-scoped state and overworld edits. Separate global connection registry retains account uniqueness.
- Editor-only private preview with fixed small map and independent encounters, no rewards/respawns, locked progression, entry restrictions and return/cleanup on exit/death/disconnect. No timer, course template save, entrance NPC or ranked records yet. No persistent save schema changes or production deployment.
- Six new automated tests (82 total passing), plus real Socket.IO smoke test with two simultaneous editors and one unauthorized player against temporary saves. Developer local browser and performance checks pending.

## 0.3.0 development — Stage 10C.2 Creative Course Editor (unreleased)
- Developer approved 10C.1 advancement December 23, 2026 (no itemized local acceptance results).
- Added dedicated editor-only course map dialog, up to eight persistent named templates, 16–128 square maps, terrain/brush tools, start/finish markers, single enemy encounters and ordered multi-wave arenas.
- Server validation, separate atomic course storage, explicit save/delete and optimistic revision checking. Preview saved revision privately with first waves, start/finish and arena visualization; no rewards, no timer, no later waves or leaderboard.
- Six new tests, all 88 automated tests passed. Real Socket.IO permission, revision and course preview smoke passed using temporary saves. Headless browser unavailable (missing executable); local UI/performance acceptance pending. No production deployment.

## 0.3.0 development — Duplicate-session recovery hotfix (unreleased)
- Developer reported “account already online in another tab” blocking Stage 10C.2 local testing.
- An authenticated duplicate join now prompts the user to continue in this tab; declining leaves the existing connection untouched. Confirming disconnects the old socket, clears its runtime (including any private preview) and joins using the existing saved character under normal spawn/login rules. The displaced browser returns to sign-in; a revoked session cannot take over. One active player per account remains enforced.
- Four new automated tests, all 92 passing; live Socket.IO recovery smoke with previous private preview passed. Local browser retest pending; no deployment or save migration.

## 0.3.0 development — Stage 10C.3–10C.4 and course authoring improvements (unreleased)
- Added Trial Keeper, selectable published courses, authoritative countdown/timer, triggered successive waves, required checkpoint and finish verification, linked gates, course-only Dash gaps and safe landing, retry/abandon/failure cleanup.
- Explicit publishing pins a saved revision independently from edits; account-keyed persistent personal bests and tied rankings are isolated per published course revision. Practice never ranks. Old records survive republishing/unpublishing.
- Editor usability: opt-in example (Homeboy's First Trial), duplicate draft, undo/redo, fit map, contextual guidance, hover coordinates, validation, protected tiles, checkpoints/gates and Save & preview. Drafts are not installed into current saves.
- Corrected mouse-button chord handling to process individual press/release transitions. No main merge, Render deployment or modification of existing saves. Creator final playthrough pending.
- 103 automated tests passed; real Socket.IO concurrent attempts and complete sample run verified, including server restart and no progression rewards. Headless Chromium verified editor, preview and ranked sprint. Creator local FPS and final experience remain pending.

## 0.3.0 Adventure Alpha — release preparation (unreleased)
- Developer accepted Homeboy's first trial and local startup, approved fresh characters/accounts, legacy archive, and transfer of current local authored world; no approval to deploy/merge or modify live saves.
- Version 0.3.0 in package, browser and server health/logs; health reports Render commit SHA when available. Validate overworld terrain before starting, fail closed on malformed save.
- Live session revocation/expiry checks, logout disconnect, handshake origin check, Secure cookies on Render. Compatible dependency patches: Engine.IO 6.6.13, WebSocket 8.23.4, Socket.IO adapter 2.5.9; npm audit found zero known vulnerabilities at verification.
- Offline non-overwriting full save backup, world-only export (no accounts/progress/ranked times), SHA-256 manifest, verified restore-copy and first-admin creation. Updated operational runbook, 110 total automated tests and real server smoke checks. Actual creator data, Render configuration, production backup/restore and local performance remain pending.
