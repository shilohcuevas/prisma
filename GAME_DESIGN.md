# Prisma — Game Design Document

**Status:** Design baseline, updated December 18, 2026. A design decision does not mean the feature is implemented.

## Vision
Seafight-style competitive PvP progression first; later Minecraft-like gathering, crafting, construction, settlements, and player economy. The game should be enjoyable before sandbox complexity is added.

## Long-term gameplay philosophy (agreed December 18, 2026)
**Early game — Adventure.** Guided introductory adventure naturally teaches every available major gameplay mechanic. Frequent rewards, discoveries and meaningful milestones; a significant achievement marks transition into midgame.

**Midgame — Progression and Discovery.** Slower, increasingly specialized character progression with diminishing returns on character and ability mastery. Freedom to pursue personal ambitions, hidden locations, rare encounters, easter eggs and undocumented discoveries; less developer-directed gameplay.

**Late game — Guilds and PvP.** Player-driven objectives and competition through guilds, alliances, rivalries, territorial control and collective economic and military power. Continued individual progression without unreasonable power disparities. Guild implementation remains deferred.

## Adventure Alpha quest book (proposed)
- Adventure Book: finite introductory objectives teaching game mechanics.
- Achievements: long-term accomplishments.
- Discovery Journal: records personal discoveries without revealing undiscovered secrets.

Quest structure, specific content, rewards, achievement marking the midgame transition and implementation require developer approval. See ROADMAP.md for provisional Stage 9–15 targets. Keep General Mastery, Ability Mastery and gold distinct; preserve persistent worlds and characters; reuse existing infrastructure and prioritize gameplay over art. No deployment or world expansion approved.

## World
One shared persistent world on one authoritative server initially. World generation occurs once; player and administrator changes should persist across sessions and restarts. The world should evolve through gameplay, not periodic wipes.

### Connected maps (planned)
Equal-sized maps connect in a Seafight-inspired grid. Initial expansion is **north only**: crossing the northern edge triggers a brief nostalgic loading transition into the next map; players can return south. No east/west expansion in the first iteration. Each map retains edits and state. Provide both a gameplay minimap and full-screen map, with approximately one terrain pixel per tile at native resolution, scaling for larger worlds.

## Combat and progression
Classless combat inspired by League of Legends ability combinations and persistent PvP progression. The existing ranged projectile is the first magic-like ability. Players may eventually learn every ability, but initially equip at most three (left click, right click, left Shift). Unequipping retains proficiency; swapping is restricted to safe or designated locations. Ability discovery is a gameplay achievement; acquisition and respec rules remain undecided.

### Hybrid mastery (approved)
- General Mastery: earned from NPC defeats, freely allocated to character-wide attributes such as health, stamina, mana capacity and mana regeneration as those systems become available.
- Ability Mastery: earned through effective use of the specific ability; thresholds grant points freely allocated to applicable attributes such as damage, cooldown, range and projectile speed. Offensive abilities reward valid damage; healing, defense, mobility, control and summons need appropriate effective-use rules rather than rewarding empty casts.
- Diminishing returns: long-term investment should remain rewarding without overwhelming skill-based PvP. Increasing upgrade costs combined with decreasing marginal power gains is the proposed approach; exact curves, costs, power gains and caps/soft ceilings remain to be designed and tested.
- Gold: economic currency, not direct NPC kill rewards or mastery spending. Occasional NPC item drops and selling items for gold are deferred.
- Existing generic shop upgrades are alpha mechanics. Preserve earned upgrades; Stage 6A transition approved below.

### Stage 6B test loadout (approved December 11)
Three fixed starter slots for framework testing: Magic Bolt (LMB, hold to repeat; existing stats and upgrades), Cleave (RMB, 18 damage, 80 world units, 120-degree arc, 2.2s cooldown), Dash (left Shift, 128 units over 180ms, 4.5s cooldown). Cleave can hit multiple targets with terrain line-of-sight checks. Dash follows aim, stops at blocked terrain, grants no invulnerability or damage. Independent server-authoritative cooldowns; no simultaneous casts during dash. New values are provisional. Temporary damage/cooldown purchases apply to Magic Bolt only. Learning, swapping and individual mastery are later stages; no save schema changes required for this fixed test loadout.

### Stage 6C individual mastery (approved December 18, 2026)
Each ability has persistent XP, earned levels and freely allocated one-point attribute ranks. Level 0 starts at 0 XP; the next level costs 100 + 50 × current level XP. Offensive abilities earn one XP per actual HP removed from a living NPC or other player, including each Cleave target, excluding overkill and misses. XP stored in hundredths. Dash awards 10 XP once after moving at least 64 units, changing distance to a living recent combat target by at least 32 units, within 192 units and line of sight at start or finish; combat with that target must have occurred within 8 seconds. These are provisional anti-farming rules, not a guarantee against collusion.
New ranks use gain × (1 − exp(−rank/20)): up to +50% damage, range, projectile/dash speed or Cleave arc width; up to −30% cooldown. Magic Bolt uses existing damage and cooldown levels as grandfathered baselines, retaining their exact pre-6C strength; new ability XP begins at zero. Existing gold, General Mastery and health levels remain unchanged. Health is the only General Mastery purchase and keeps its existing price/effect/cap for now. Fixed loadout remains until 6D. P opens mastery panel; movement/casting pauses locally while vulnerable. Back up character data before first local join. No production migration approved.

### Stage 6D loadouts and player spawn anchor (approved December 18, 2026)
Persist learned ability IDs separately from a three-slot loadout; all current starter abilities are learned by default for existing/new characters. Null slots are valid, duplicates rejected, selecting an equipped ability swaps its slots. Mastery remains accessible for unequipped abilities. Actual discovery/acquisition deferred. Cooldowns remain keyed by ability ID across loadout swaps; existing reconnect cooldown behavior unchanged.
A single typed player spawn anchor is stored separately from terrain in spawn-anchors.json. Default tile (128,128), spawn radius 0 tiles (original spawn), swap radius 10 tiles. Authorized admin/editor users can move the anchor and configure spawn radius 0–32 and swap radius 1–64 (at least spawn radius) via Creative Editor. Randomly select valid land tile centers within spawn radius for joins (including returning players, as before) and deaths. Protect last valid land tile from painting; reject invalid anchors. Green ring visible to players and on maps, purple anchor marker/editor spawn radius only rendered in creative mode. Server validates swaps within the circular ring; no PvP immunity or teleportation of already living players on move. This typed geometry and separate metadata are the basis for future NPC spawn anchors; NPC lifecycle and multi-anchor editor remain Stage 7. Training dummies remain at original locations. Back up local data before first run; production migration not approved.

## Wildlife
**First planned NPC: Bunny.** Nonaggressive; stationary unless a player is within awareness range. Developer direction: approximately 20 tiles of awareness, randomized nearby hops approximately once per second, quick sliding movement resembling a hop, and a 90-degree escape cone directed away from nearby players. With multiple players, use their average position as the threat center. Exact hop distance, timing, collision fallback, weighting and fatigue rules remain to be tested or agreed.

### NPC spawn anchors (approved December 9, 2026)
Replace rectangular habitat selection with movable, tile-aligned spawn anchors. An anchor appears as a special tile marker only to authorized creative/admin users in the editor; regular players see the original terrain. Store anchor metadata separately from terrain and send it only to authorized clients. Server-side permission checks govern placement, configuration, relocation and deletion. Persist anchor settings across restarts.
- Each anchor specifies NPC species, center tile, circular spawn radius, target population and respawn delay. Randomize valid spawn positions throughout the circle; avoid blocked terrain and preferably avoid spawning directly beside players.
- Habitats should be recognizable geographic hunting grounds. Multiple anchors may overlap and support different species.
- Proposed movement rule: the circle limits spawning, not movement; NPCs retain anchor association outside the circle so population counts remain correct. Return-to-habitat behavior and handling existing NPCs on move/delete remain open.
- Proposed first test settings (not final): 30 HP, 20-tile awareness, 90-degree cone, random 2–4 tile hops, 250 ms hop duration, roughly one-second cycle; anchor radius 25–30 tiles, population 15, respawn 15–30 seconds. Test terrain collision along the entire hop, retry blocked destinations, and handle coincident threat center or surrounded NPCs. Distance-weighted threat centers and fatigue are optional refinements.
- NPC defeats award General Mastery; effective ability use awards Ability Mastery. No direct gold reward; item drops deferred.

### Stage 7A–7B wildlife test implementation (December 18, 2026)
Bunnies use 30 HP, 20-tile awareness, random 2–4 tile hops in a 90-degree escape cone away from nearby living players' centroid, 250 ms movement and 1-second hop starts; idle without nearby players, finish an ongoing hop, retry up to 12 valid paths or remain still. Coincident centroid chooses random escape heading. Avoid water, blocked tiles and boundaries throughout movement. Spawn radius limits spawning only, not roaming. Current dummies remain unchanged.
NPC anchors share spawn-anchors.json and circular land candidate geometry with player anchors. No default bunny habitat is created; editor places one or more. Defaults 25-tile radius, 15 animals, 20-second per-death respawn; configurable radius 1–48, population 1–50, delay 1–300 seconds, maximum 20 habitats and 300 total animals. Prefer spawn positions at least 3 tiles from players, fall back to valid available land; retry if none. Runtime wildlife is transient; persisted anchor configuration repopulates on restart. Animals retain anchor membership beyond its radius. Editing/moving an anchor resets its population without rewards; deleting removes its animals and pending respawns. Overlap allowed. Orange markers/radii and full metadata restricted to authorized editors; regular players receive only animal state. Player spawn unchanged.
Existing shared combat pipeline supports bunny actual-damage XP, Dash combat targeting and 15 General Mastery per kill with no gold; 7C remains integration/acceptance verification, including exploit and performance testing. Numerical settings and reset behavior provisional.

### Stage 6A transition (approved December 11, 2026)
Convert legacy gold balances 1:1 to General Mastery exactly once on character join; preserve all existing upgrade levels. Spend mastery anywhere. Temporarily retain damage, health and cooldown upgrades with existing costs, effects and cap; dummies award 15 mastery. Gold remains separate. Confirm later damage/cooldown mapping and diminishing-return curves before Stage 6C. Back up local data before first run; no production migration or deployment approved.

## Accounts and creator tools
Planned permanent username/password accounts with server-side identity, persistent progression, and administrator-granted/revocable creative permissions. Creative editing is **not a character mode**: it is a free-camera top-down map editor supporting single-tile edits, drag painting, rectangle fill, and erasing. Undo/redo, edit history, and recovery safeguards should follow. Changes are visible to connected players and permanently saved.

## Regional rules (long-term concept)
- **Sanctuary:** safe social/shop space; no PvP or unauthorized destruction.
- **Frontier:** PvP and contested resources; conditional property protection.
- **Wildlands:** high-value resources, raiding, and territorial conflict, with safeguards against unreasonable offline destruction to be designed.

**Land claims are deferred.** A gold-funded physical claim structure is a tentative idea, not a finalized rule.

## Stage 8 interface direction (December 18, 2026)
Developer prioritizes GUI/HUD usability over sprite, player or voxel artwork. Stage 8 first pass: upper-left character health and currency, upper-right minimap, bottom-center ability cards with slot binding, name, mastery level and cooldown, lower-left navigation, Escape game menu with account actions and control reference, optional F3 diagnostics (browser-local preference), consistent dark panels, grouped mastery/character sections and collapsible editor anchor tools. World rendering and gameplay rules remain unchanged; menus pause local input but do not pause the multiplayer world or confer immunity. Existing keyboard and mouse controls preserved. Desktop keyboard/mouse remains primary; narrow/short viewport layout is provisional. No shop/inventory implementation or art overhaul in this pass.

## Stage 9 — NPC combat (December 18, 2026)
Developer approved proceeding with Wolf, Goblin and Stone Golem as provisional identities, and requires every new combat NPC to introduce a distinct attack type rather than repeat the same mechanic with different stats. Wolf establishes simple hostile pursuit and bite; Goblin ranged attack approved December 22, 2026; Golem heavy attack details remain subject to approval. Boss reserved for Stage 13. Stage 9A–9B implementation: behavior dispatch separates existing bunny flee from hostile state machine; editor species selector reuses existing persistent anchors, preserves bunny saves. Wolf provisional stats: 100 HP, 10-tile aggro, 4 tiles/s, 1.5-tile bite reach, 12 damage, 400 ms telegraphed fixed 120-degree arc targeting one player, 2-second recovery after impact, 40 General Mastery. Nearest visible player acquired, target retained while within 20 tiles of individual spawn/home and creature; retaliates against a valid attacker when untargeted. Disengage when target dies/disconnects/leaves leash or movement stalls for 5 seconds. Return home and heal; after 10 seconds blocked return, relocate to valid home or habitat land, otherwise retry. Local steering only, no full pathfinding. NPC attacks use existing player damage/death/respawn handling, no mastery loss or gold reward; eligible defensive Dash can use recent NPC hits as combat context. Spawn ring remains ability-swap area, not PvP or NPC immunity. Existing bunnies and dummies unchanged. No default wolf habitat. Values and return behavior provisional; broader neutral behaviors and other attacks not implemented yet.

### Stage 9C — Goblin ranged attack (approved December 22, 2026)
Provisional Goblin: 80 HP, 12-tile awareness, 3.5 tiles/s, 45 General Mastery per defeat. Inherits the Wolf's target selection, 20-tile leash, retaliation, return and recovery. Approaches outside 8 tiles; retreats below 4 tiles using terrain-aware local steering without crossing the home leash; if cornered, attempts to retreat rather than firing inside 4 tiles. Holds position in the 4–8 tile band when target is visible; moves toward an obscured target to regain line of sight. A 600 ms amber directional windup locks aim, then launches a non-homing projectile (12 tiles/s, 12-tile travel range, 15 damage) followed by 2.5 seconds recovery. Projectiles collide with blocked terrain and the first living player encountered, not other NPCs; active shots are discarded when their source dies, returns or is removed. No NPC-shot mastery or gold reward; actual hits update defensive Dash combat context under existing rules. Normal player abilities continue to award actual-damage Ability Mastery and kill General Mastery. Shared death/respawn remains unchanged. Goblin is a selectable persistent habitat species, with no automatic placement or save migration; placeholder green sprite and orange projectile contrast with Wolf bite and blue Magic Bolt. No new abilities or other species in this substage. All 22 developer-reported local acceptance checks passed December 22, 2026. Developer reported enjoyable Goblin group encounters and combining multiple abilities for efficient combat and farming. Preserve distinct attack patterns that reward ability combinations; no numerical balance changes approved. Production-scale validation and balancing remain pending.

## Design priorities
Performance and secure persistence first; then tools that enable the team to create content; then progression and wildlife; then broader sandbox systems. Avoid adding mechanics merely because they are possible.

