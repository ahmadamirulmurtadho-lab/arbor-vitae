> Subsequent release: the Founder later explicitly authorized production promotion. The main application now runs Worker version 1d1d3d73-063c-4fb3-aa96-8f365d089035. See STUDENT_TOOLS_066_PRODUCTION.md. The preview-only statements below describe the preceding preview release.

# Student Tools 066 preview deployment

Date: 25 October 2026 (Asia/Jakarta).

The Founder instructed “langsung deploy aja dulu deh”, authorizing preview publication before the remaining function-level browser QA. Student Tools production was not changed.

- Preview: https://mahasiswa-explore-preview.arborvitae.workers.dev
- Cloudflare Worker version: e0b8e643-afd0-4404-8686-258491f2140b
- Deployed code source commit: 79a4bbb29a986e2bd9cbf1d7c04646d018b5dad6
- Worker: mahasiswa-explore-preview
- Deployment command: node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.explore-preview.jsonc --keep-vars --minify --no-upload-source-maps
- Wrangler exit: 0
- Worker startup: 34 ms
- Worker upload: 9223.61 KiB, gzip 3469.01 KiB
- Six updated static assets uploaded; existing assets retained.

## Validation performed immediately before deployment

Syntax checks passed for the Worker, Student Tools integration, main application and portal scripts. The four pinned PDF.js runtime files verified. All ten Student Tools API/security/demo tests passed, including real demo dispatch, invalid-token denial and hard expiry.

The earlier 52-case affected regression run remains valid evidence for the implementation work, but was not repeated in this immediate deployment pass.

## Post-deploy verification

All six main changed assets returned HTTP 200 and were byte-for-byte identical to local source:

- public/index.html
- public/assets/app.js
- public/assets/arbor-portal.js
- public/assets/student-tools/integration.js
- public/assets/student-tools/catalog.json
- public/assets/student-tools/student-tools.css

The deployed index CSP includes both official embed origins. The new API status route returned HTTP 401 without authentication and HTTP 200 under a fresh isolated demo token. It returned the expected 5,000-character limit. The temporary demo session was ended successfully with HTTP 200.

Actual live provider configuration:
- DeepL: not configured
- LanguageTool: not configured

No real translation/proofreading success is claimed.

## Remaining review

The final browser workflow checks are still pending: completed PDF24 upload/merge/download correctness, MolView loaded molecular rendering and compound/style changes, the final diagrams.net explicit current-state XML export, and the four other embedded sites' complete primary functions. Prior local overlay browser results are documented in the checkpoint and integration report.

Provisioning the required API accounts/keys and verifying real provider processing remain separate setup work. API key values must stay out of chat, source, logs and command arguments.

## Disk handling

The first ordinary deployment attempt failed with ENOSPC before upload. The successful retry used minification and disabled source-map generation/upload to reduce temporary disk requirements. Only two obsolete, reproducible Playwright installer archives inside the agent's workspace were removed (about 4 MiB); installed packages and application data were preserved. No D-drive permission denial was bypassed.

Source maps affect diagnostics, not application functionality; the deployment flags are recorded so this tradeoff remains explicit. D still needs a writable workspace for the remaining larger browser QA and future builds.
