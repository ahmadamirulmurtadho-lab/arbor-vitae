# Release 064 RC2 checkpoint — 24 October 2026

Production Worker has NOT been deployed. Preview remains version 01d4bee6-7dba-47d8-805b-1aa05074aee8 (RC1).
Windows execution disconnected again during end-page stylesheet diagnostics. Source checkpoint reconstructed from the exact recorded edits against 95436746a38c299313967f28edd851ecdecf8ea0; compare with arbor-build after reconnection before deployment.

## Requested changes
- Period header closed by default; keep explicit saved preference.
- Demo reads same published Encephalon/Pelajaran, supports normal offline reading, erases session data after five minutes.
- End page matches active Finance palette/background, no contrasting white card.
- External AI available to demo participants.

## Implemented and verified
- New narrow SECURITY DEFINER read function av_internal.explore_published_catalog_v1(), only published book public metadata + active labels. No customer/creator IDs, keys or source locators returned. Execution restricted to existing bridge role.
- Migration validated on existing isolated QA branch br-patient-silence-aztploa5 (new branch creation failed due branch limit), then applied transactionally to production br-billowing-mud-azfhzrnz, project small-term-68708547.
- Read as restricted bridge verified production counts: 536 published books, 61 active labels. No table grants or existing RLS changed.
- Demo published lesson reads native handler, keeps consent and view tickets under session R2 prefix, cannot mutate published content.
- OPFS getDirectory redirected into av-explore-SESSIONID; end cleanup removes only demo directory. Active downloads cancelled. Cleanup failures retain partition registry for retry.
- Existing private customer OPFS sentinel preserved after demo cleanup.
- Local native browser test passed mobile widths 320–1440, provider font/icons/consent all three personas, notes, PDF upload/read, butterfly menu, no page errors.
- Updated workerd test passed published lesson content, consent separation between sessions, denied global mutation, server timer/expiry, cleanup retries/orphan cleanup. Exact local expanded test remains in arbor-build/tests/EXPLORE_064_workerd.mjs; checkpoint contains original test unless later restored.
- Production-config wrangler dry-run exit 0.
- RC2 end-page browser test confirmed OPFS demo removal and customer preservation, but FAILED body height: 380.859375 vs viewport720. Transparent card and sole registration link passed. Fix this before deployment. Diagnostics running at disconnection may contain styles/head output in work/explore-offline-end-r2.log.
- Desktop screenshot supplied by user showed header period initially open; personalization calls now use saved default false even before auth settles; root initially false.

## Unfinished / constraints
- Production deployment and remote end-to-end books/PDF/offline/lessons not performed.
- End-page height/style issue still unresolved.
- API AI demo has existing 8-request quota and shared configured providers; Gemini/NVIDIA BYOK remains registration-only. Automatic approval review rejected a bundled attempt to remove demo quota and add session BYOK, citing cost and isolation risk without sufficiently specific authorization. The rejected action made no edits; subsequent safer edits preserved AI limits. Do not bypass rejection.
- User explicitly wants time and retention as only differences; this remains unmet while quota/BYOK restrictions remain.
- Existing demo upload/storage caps remain as well. Do not claim exact feature parity.
- No live NVIDIA/Grok/private-key or physical camera/mic test.

## Resume
Workspace arbor-build has full dependency-linked production source; do not deploy partial arbor-integrated package.
Read work/explore-offline-end-r2.log and fix end page. Compare checkpoint against local files and recover expanded tests.
Then run relevant regression, production deploy:
node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.mahasiswa.jsonc --keep-vars
OAuth encrypted in Windows Credential Manager was valid; do not export secrets or rotate ACMS_PROVIDER_VAULT_KEY.
User already authorized deployment; no new deployment confirmation needed.
Record actual Worker version and verify /api/version ARBOR-EXPLORE-064-RC2, books, lessons, demo expiry and cleanup.
