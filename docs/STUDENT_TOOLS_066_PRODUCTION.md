# Student Tools 066 production promotion

Date: 25 October 2026 (Asia/Jakarta).

## Authorization and release

The Founder explicitly requested: “dah langsun g deploy apa adanya seperi itu langsung ke utama”. This authorizes promoting the accepted preview as-is to the main application, replacing the earlier preview-only release restriction for this promotion. Remaining function-level QA was knowingly deferred; it was not represented as passed.

- Main application: https://mahasiswa.arborvitae.workers.dev
- Worker: mahasiswa
- Current Cloudflare Worker version: 1d1d3d73-063c-4fb3-aa96-8f365d089035
- Accepted preview version: e0b8e643-afd0-4404-8686-258491f2140b
- Deployed code source commit: 79a4bbb29a986e2bd9cbf1d7c04646d018b5dad6
- Command: node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.mahasiswa.jsonc --keep-vars --minify --no-upload-source-maps
- Wrangler exit: 0
- Worker startup: 38 ms
- Upload: 9223.61 KiB, gzip 3469.01 KiB
- Sixteen new/modified assets uploaded; existing assets retained.

Before promotion, the six changed main preview assets were compared byte-for-byte against the local package and all matched. No application code changes were introduced between preview acceptance and production deployment.

The production configuration retained the existing user-assets, Ami chat vault and system vault R2 bindings, Durable Objects, AI binding, origin and connector-enabled setting. All three cron triggers remain:
- * * * * *
- 23 * * * *
- 17 2 * * *

Existing runtime vars were preserved with --keep-vars; no credential/vault-key rotation was performed.

## Post-production verification

15 deployed assets returned HTTP 200 and matched local source bytes, including all nine official logos:

- public/index.html
- public/assets/app.js
- public/assets/arbor-portal.js
- public/assets/student-tools/integration.js
- public/assets/student-tools/catalog.json
- public/assets/student-tools/student-tools.css
- public/assets/student-tools/student-1.ico
- public/assets/student-tools/student-2.ico
- public/assets/student-tools/student-3.ico
- public/assets/student-tools/student-4.ico
- public/assets/student-tools/student-5.ico
- public/assets/student-tools/student-6.ico
- public/assets/student-tools/student-7.ico
- public/assets/student-tools/student-8.png
- public/assets/student-tools/student-9.ico

The index CSP includes both official embed origins. Unauthenticated Student Tools API access returned HTTP 401. A fresh isolated production demo obtained HTTP 200 from the new status route with the expected 5,000-character bound, then was ended successfully with HTTP 200.

The actual connected ChatGPT plugin arbor_get_runtime call succeeded after deployment. The inherited application build metadata still reports ARBOR-EXPLORE-064-RC2 / ARBOR-FOCUSED-062; it was not bumped by this feature release. Use the Cloudflare Worker version above and the verified deployed source assets to identify this deployment.

## Accepted current limitations

- DeepL and LanguageTool are deployed but their API credentials are not configured on production. Their panels show this status and processing is disabled; no live provider success is claimed.
- PDF24 complete upload/merge/download correctness, loaded MolView molecular rendering and compound/style changes, final diagrams.net current-state export, and the four other sites' full primary functions still need function-level validation.
- Prior local browser overlays verified the nine logos/order/responsive grid/portal behavior and diagrams.net initialization/import/render/XML download. Those checks are not a substitute for the remaining deployed workflow QA.
- The earlier immediate preflight verified syntax, pinned PDF.js runtime and ten API/security/demo cases. Full affected regression evidence is recorded separately with overlapping counts.

See STUDENT_TOOLS_066_DEPLOYMENT.md for the preceding preview deployment and disk-space workaround, and STUDENT_TOOLS_066_INTEGRATION.md for API setup. This release is the Founder-approved as-is version; do not interpret HTTP checks as full feature acceptance.
