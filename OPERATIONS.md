# Prisma — Operations and Safe Deployment (0.3.0 candidate)

## Release policy — December 25, 2026
The developer approved release preparation only: **fresh characters/accounts**, archive existing data, and carry the creator's current local authored world into the friends alpha. Do not merge to main, change Render settings, start a deployment, or overwrite any live save without separate explicit approval. Stage 10 candidate is based on Homeboy's `6858fc0c73e4c0dd42cb228f78cb2599e4ae3002`.

## Repository and Render configuration
Historical configuration (must be checked against current Render Dashboard, not assumed): repo `shilohcuevas/prisma` (formerly network-practice-counter), branch main, build `npm install`, start `node server.js`, disk mount `/opt/render/project/src/data`, old save path `/opt/render/project/src/data/prisma`. Current main uses the legacy `characters.json` schema; do not infer that the actual deployed commit or save directory matches main.

Suggested release configuration after approval: one Node service/process; clean locked dependencies with `npm ci` (tests require dev dependencies), start `npm start`, `NODE_ENV=production`, health path `/healthz`. Keep auto-deploy disabled until a reviewed release. The health endpoint reports version and Render commit SHA if present. Set `PRISMA_DATA_DIR` to an explicitly prepared new directory on the verified persistent disk, for example `/opt/render/project/src/data/prisma-0.3.0` **only if the mount is confirmed**. Leave the old directory untouched. No horizontal scaling on shared JSON files.

## Prepare creator world (local Windows)
Stop the local server with Ctrl+C and confirm no other process writes to its save. Confirm the actual local save directory from the startup log or `PRISMA_DATA_DIR`. The example assumes `data/prisma`. Check local Git status; preserve uncommitted work before switching branches. Never add save packages to Git or send an account backup in chat.

```powershell
git fetch origin
git switch release/0.3.0-prep
npm ci
npm test
node scripts/save-tools.mjs backup .\data\prisma ..\Prisma-local-full-backup
node scripts/save-tools.mjs verify ..\Prisma-local-full-backup
node scripts/save-tools.mjs export .\data\prisma ..\Prisma-alpha-world-package
node scripts/save-tools.mjs verify ..\Prisma-alpha-world-package
node scripts/save-tools.mjs restore-copy ..\Prisma-alpha-world-package ..\Prisma-alpha-fresh-save
node scripts/create-alpha-admin.mjs ..\Prisma-alpha-fresh-save YourAdminName
```

For a first checkout when the branch does not exist locally, use `git switch --track origin/release/0.3.0-prep`. Destination directories must not already exist; choose new timestamped names when repeating. Run from the repository root. The last command is interactive, hides the password, hashes it with scrypt and refuses any existing account/character/session file. This new admin has no progress. Retain the original local world, backup and immutable world-package separately.

The **world export** includes only validated 256×256 terrain, player/NPC anchors, saved trial drafts and pinned published trial definitions. All ranked times are removed. Accounts, sessions, characters (legacy or new), and arbitrary other files are not copied. If the desired course is not already published in the current local data, publish it in the new staging save using the editor before go-live. The package manifest covers file names, byte lengths and SHA-256 hashes. The full backup copies all regular files in the given save directory, including nested files, verifies source stability and hashes, and is sensitive. The restore-copy command verifies hashes and creates a new directory only; it never overwrites an existing save. A failed package may leave an incomplete new destination; do not use it or delete the source.

Test the staged fresh save without touching original data:
```powershell
$env:PRISMA_DATA_DIR = (Resolve-Path ..\Prisma-alpha-fresh-save).Path
npm start
# Stop with Ctrl+C after checking fresh accounts and published course.
Remove-Item Env:PRISMA_DATA_DIR
```
Use disposable copy for testing if the final staged save must stay pristine. Do not transfer test accounts, test progress or trial times to the production clean save. Prefer creating the production admin in a separate pristine staging copy after checks.

## Live backup and deployment gates (not yet performed)
1. Verify actual Render service repository, linked branch, deployed SHA and recent successful deployment; disk mount, size, env variable path, Node version, instance count, commands, auto-deploy and health path. Do not expose secret env values. Confirm the actual files and directory on the disk without writing.
2. Schedule downtime/no active users; stop writes and make a complete, consistent **off-service** backup of the actual old save directory (including legacy accounts, sessions and every other file). If the old deploy lacks the scripts, use a verified consistent archive procedure, then use the new scripts against the extracted copy. Store securely outside Render and GitHub. Verify checksums and test extraction/restore in a separate, disposable directory with the old code; record deployment SHA and backup date. Render snapshots are additional recovery, not a substitute.
3. Verify creator export and fresh staging boot; test fresh non-admin account, admin permissions, course publication, simultaneous private attempts, logout/reload, saves after restart, and FPS at normal/wide zoom. Monitor Trial Keeper timeout. Test chosen world on actual infrastructure after approved deployment and before invitations.
4. Review security and dependency audit; confirm registration policy (open registration by default; sharing only with friends is not an access gate). Confirm acceptable limits and Render proxy behavior. Revalidate live-origin/cookie behavior over HTTPS. No real-money economy or public-scale claim.
5. Agree exact release commit/tag; obtain separate approval for any merge, Render configuration changes, data installation or deployment. Prepare fresh save in a separate persistent subdirectory, never overwrite the old directory. Point the service at that confirmed path only at go-live. Confirm health/commit logs, smoke test live as non-admin, verify persistence by controlled restart, then invite friends.

## Rollback
Record old deployed SHA and save path. Code rollback does not restore data or necessarily restore changed environment settings. If necessary, after separate approval, restore prior code **and prior data path** with writes stopped; keep new alpha saves and full archive separately. Never restore a snapshot over live data as a test or overwrite a directory without explicit approval. Do not force-push main.

## Security scope
Account passwords are scrypt-hashed; cookies are HttpOnly, SameSite=Strict and Secure on Render/production. HTTP mutations and socket handshakes check origin; socket packets and an idle check revalidate sessions, and logout disconnects matching active connections. Role and progression checks remain server-authoritative. Registration is open unless a future access control is approved. Single-process JSON saves, registration/login throttling behind Render's proxy, resource exhaustion, real infrastructure performance, and broader security review remain operational concerns. A passing dependency audit is not a guarantee of security. No secrets, backups or real game data belong in GitHub.
