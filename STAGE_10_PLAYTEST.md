# Prisma Stage 10 — creator playthrough handoff

The implementation branch is homeboy/stage-10-completion, based on feature/accounts at a0f66d4. Your existing branch, world, accounts, progression and Render deployment are unchanged. Before switching branches, save any local uncommitted work and back up the local data/prisma directory (while server is stopped).

    git fetch origin
    git switch --track origin/homeboy/stage-10-completion
    npm install
    npm start

If the local branch already exists, use git switch homeboy/stage-10-completion instead. The first official public launch is a separate decision, not part of this implementation.

## Try the sample

1. Log in with an administrator or Creative Editor account. Press **E**, expand **Trial preview**, and click **Open Course Editor**.
2. Click **Load example**. **Homeboy's First Trial** is a fresh editable 32×32 draft. It does not replace any saved courses. Click **Save & preview** to save a new course to a free slot and enter practice. If all eight slots are occupied, saving a new course needs a free slot; don't delete existing designs just to test.
3. Practice starts with a countdown. Clear the Bunny, cross the ridge by Dash or take the longer dirt path, visit the first checkpoint, fight the Wolf, touch the second checkpoint, then enter the final two-wave arena (Goblin then Stone Golem). The gate to the finish opens only when its arena is cleared. Completing all objectives and reaching FINISH displays an unranked result. No trial mastery or rune rewards.
4. To race it, return to the overworld, reopen the editor, load the saved example and click **Publish saved**. This is explicit; publishing a draft revision makes it available in that server's Trial Keeper dialogue.
5. Leave Creative Mode, speak to the purple **Trial Keeper** near spawn and select the course. Race for a personal best. A revised course must be published separately; existing ranked records stay with their prior revision. Practice remains available to editors.

## Final human checks

- Login recovery with two tabs; declining leaves prior session alone.
- Natural editor feel: paint/brush, Fit Map, undo/redo, selected waves and contextual instructions. Try Save & preview, duplicate draft, publish/unpublish. No overworld paint should change.
- Actual play: Dash shortcut vs walking route, two checkpoints, encounters/waves, gate and timer. Restart, abandon, death and finishing before objectives are cleared should not award a ranked time. Check your overworld HP and equipped runes before and after.
- Two accounts: independent attempts; ranked PB and leaderboard reflect the same published revision. Reload server and confirm records remain.
- Check FPS fully zoomed out on your PC, especially while both players are online.

## Before a Render release

Verify production backup and restore/rollback; test a copy of existing save files; inspect authentication, permissions, abuse limits, and concurrent-instance capacity; confirm the release commit and tag; perform multiplayer performance and production smoke tests. Publishing a course inside an isolated local server does not publish Prisma to Render. No merge or deployment is included.


## Verification performed on the development branch

- npm test: 103 automated tests passed, including editor interaction wiring, sample map validation, linked gates, safe Dash landing, countdown, wave progression, failure/no-reward rules, personal bests and revision separation.
- npm run test:trials:network: disposable real-server smoke with two simultaneous private attempts, actual input and combat across the complete sample course using a synthetic upgraded test character, no reward changes, and record persistence across a server restart.
- Real Chromium with synthetic accounts: login session takeover, editor pointer painting/undo, checkpoints, encounter removal/undo, saved/published/unpublished revisions, save & preview, return to overworld, reopening and loading the saved draft; a ranked sprint completed through browser keyboard controls and displayed its result.
- Browser performance and subjective combat balance remain creator checks. No real account data or live save was used for verification.
