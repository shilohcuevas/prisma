# Prisma — Operations and Safe Deployment

## Production reference
GitHub repository folder (Windows): `C:\Users\Shiloh\network-practice-counter`. Render tracks `main`; build `npm install`; start `node server.js`; disk mounted at `/opt/render/project/src/data`; `PRISMA_DATA_DIR=/opt/render/project/src/data/prisma`. Confirm these settings in Render before changes. Health endpoint: `/healthz` (currently reports version `0.1.7` even on the performance build).

## Documentation-only branch workflow
```powershell
cd C:\Users\Shiloh\network-practice-counter
git status
git switch -c docs/stage-1
# Copy the documentation files from the downloaded docs pack into this repository.
git status
git add README.md GAME_DESIGN.md ARCHITECTURE.md ROADMAP.md CHANGELOG.md OPERATIONS.md
git commit -m "Document Prisma architecture and roadmap"
git push -u origin docs/stage-1
```
Review the branch before merging to `main`. Do not blindly overwrite the current README without comparing its deployment instructions. A docs-only branch will not affect the deployed game until merged.

## Persistent data backup
The Git repository **does not back up Render's persistent disk**. Before migrations or risky deployments, stop writes or take a consistent snapshot and securely copy both `world.json` and `characters.json` from `PRISMA_DATA_DIR` using a method supported by the Render service. Verify the files can be read and that a restore procedure is documented. Do not commit tokens or character saves to GitHub.

## Release procedure
1. Verify `git status` is clean and identify the exact release commit.
2. Back up persistent data separately.
3. Test locally and in two browsers; check maximum zoom FPS, PvP, dummy gold, shop and saves.
4. Merge reviewed feature branch into `main` and push; confirm Render deploy success.
5. Hard-refresh public client and check `/healthz`, console, performance and progression.
6. Record release commit/tag and changelog entry.

## Rollback
The branch `backup/prisma-0.1.7` was created at commit `2c29c61`. Before any rollback, preserve the **current** state and data. Prefer a new rollback commit or a reviewed revert rather than force-pushing shared `main`. Code rollback does not automatically restore disk state; avoid reverting data schemas without a migration plan.

## Known limitations
Browser-local token identity is insecure; only trusted testers should have access. Existing code is one-process JSON persistence; do not scale horizontally against the same files. Performance of 0.1.8 has been confirmed locally by the user but online stress and long sessions need formal verification.
