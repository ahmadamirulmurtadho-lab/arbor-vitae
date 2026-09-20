# DEPLOY — LAUNCH AUTH RELIABILITY 007

Date: 2026-08-30  
Worker: `acms-companion-neon-preview`  
Live URL: `https://acms-companion-neon-preview.acmsreports.workers.dev`

## Pre-deploy inventory

- Active version: `d7a07366-e0fe-4652-9598-ee38aa3b4bce` at 100%.
- Rollback target resolution check: PASS.
- Evidence: `LAUNCH_007_PRE_VERSIONS.json`, `LAUNCH_007_PRE_DEPLOYMENTS.json`.

## Commands and result

- `npm ci`: PASS, 0 vulnerabilities.
- `npm run dry-run`: PASS.
- `npm run deploy`: PASS.
- Static assets: 5 new/modified uploaded; 5,549 reused.
- Worker startup time: 23 ms.

## New deployment

- Version: `2602aa24-c0e4-4d48-8903-ed76b7e9dd7f` (version number 140).
- Deployment: `fb1771ba-05fc-45ad-8965-85c8d0d48490`.
- Traffic: 100% to the new version.
- Created on: `2026-08-30T13:50:06.081489Z`.
- Evidence: `LAUNCH_007_POST_VERSIONS.json`, `LAUNCH_007_POST_DEPLOYMENTS.json`.

## Post-deploy verification

- `/`: 200, no-store/must-revalidate/no-cache/max-age=0.
- `/api/version`: 200, build `ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`.
- `/api/auth-music/default`: 200, state READY.
- `app.js`, `settings-music.js`, `auth-early-startup.js`: 200, ETag present, max-age=0/must-revalidate.
- Desktop 1440×900: PASS.
- Mobile 390×844: PASS.
- Console error/warning: 0.
- Audio resource before first interaction: 0.

## Cleanup

- No remote Cloudflare version, deployment, R2 object, user, or production data was deleted.
- Rollback version remains present.
- Only generated local audit/extraction/build artifacts are eligible for cleanup.

## Auto-rollback

Not triggered. Deployment and all post-deploy mandatory smoke gates passed.

## Manual rollback procedure

Redeploy Cloudflare Worker version `d7a07366-e0fe-4652-9598-ee38aa3b4bce`, then verify `/api/version`, HTML, and critical asset headers. No schema or R2 migration reversal is needed.
