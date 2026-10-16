# Server delegation implementation work log

Owner instruction, 16 October 2026: persistent opt-in plugin grants, Finance server processing without user-PIN encryption, offline/local-first app cache with two-way sync, explicit legacy-vault migration, and backend reading of authorized books. This supersedes the previous requirement that all Finance results remain owner-blind/device-only and every administrative operation require UI unlock. Existing legacy mode must remain compatible; there is no blanket removal of global auth, legacy encryption or native logout.

Baseline source: `4a49aec`, branch feat/arbor-ai-connector, initially clean. Production baseline version `07576788-411c-4cef-ab97-9ffb5c932526` on mahasiswa. No deployment of this new architecture has occurred yet.

Audit findings:

- Existing OAuth access/refresh lifetime is bounded by the original Supabase session. Existing grant store is a SQLite-backed Durable Object; original namespaced reminder and connector resources must be preserved.
- Production already has ACMS_SUPABASE_SECRET_KEY, ACMS_SUPABASE_PUBLISHABLE_KEY and ACMS_SUPABASE_URL. Only names/readiness were inspected. Supabase Admin APIs can create a separate server-owned normal-user session after explicit persistent consent; it must retain the user's ordinary RLS identity. Never expose server credentials, generated verification hashes, access tokens or refresh tokens in MCP output/logs/URLs.
- Finance is in encrypted Neon tables, not solely IndexedDB. Native AcmsHybridDataClient wraps table/RPC traffic with privacy-vault.js. Native functions for transactions/Treasury/categories/balances and finance-planning.js are the business reference. Migration must retain encrypted Neon originals and export all relevant tables/classification/period/planning metadata.
- Actual tables include accounts, categories, transactions, recurring transfers, settings, periods, period balances, treasury plans/adjustments, debt summaries, spending characters, planning statuses, category/transaction classifications and period closure provenance. Focus notes are separate from Finance and must retain their existing privacy behavior.
- Native maintainer handlers recheck current permissions; validateMaintainerUnlock can recognize an internal WeakMap-bound delegated request after grant and tool permission validation. Never accept a delegation header from HTTP clients.
- Encephalon uses RLS-visible av_library_books plus versioned R2/Drive sources; native requireVisibleLearningLibraryBook and /books/:id/content preserve access and consent. Sources may be up to 1 GiB. Backend text extraction must use bounded/range reads, source-version caches, pagination and native access checks before returning cache hits. PDF.js already exists under public/assets/vendor/pdfjs.
- No Telencephalon product module was found. The founder subsequently clarified "thalamus maksudnya"; implementation follows actual Thalamus routes and sources.

Changes started, unverified at this checkpoint:

- worker/connector/delegation.js: internal request WeakMap, current account verification, separate normal-user Supabase session mint/refresh using existing backend credentials.
- store.js: optional persistent grant metadata and encrypted independent session, selected scopes, persistent resolve/refresh and connection listing.
- oauth.js: optional persistent/admin/server_finance choices, current administrator check for admin delegation.
- admin.js/index.js: delegated direct native admin execution using original snapshot, schema, idempotency and handler contracts; payment approval stays blocked without stored verified amount/evidence.
- worker/index.js: internal-only maintainer unlock recognition. Native public unlock/auth behavior remains unchanged.

Next implementation: correct persistent lifetime/revocation details, grant-management UI and tests; typed per-account Finance storage with atomic idempotency/OCC and migration/pull/push APIs; app transport/cache/outbox adapter and one-time migration; MCP Finance schemas and server execution; backend PDF reading/cache and explicit unsupported/OCR outcomes; delta/security/browser tests; explicit production deploy and binding/health verification. Do not claim these are complete based on metadata alone.


## Implemented checkpoint (pre-deployment)

- Persistent explicit grants, selected scopes/reduction/revocation/activity, encrypted independent normal-user Auth sessions, account checks and server-side refresh.
- Direct delegated native admin execution with live role/founder and revision checks. Native public HTTP clients cannot spoof delegation. Uncertain admin outcomes retain serialization locks. Payment approval requires independently confirmed stored amount; claimant uploads are insufficient.
- Existing SQLite namespace now supports per-account Finance objects, stable IDs, atomic receipts and CAS revisions, 15-table staged migration with exact manifest/count checks and retained legacy backups, bounded pull/push and a durable IndexedDB outbox. No new cloud resources or SQL installer.
- App Finance transport selects server only after verified account opt-in; old encrypted Finance and other vault modules remain compatible. Default settings, activity, revocation and recovery exports are available. Offline pending/conflict receipts do not mean server completion.
- Canonical native period rules have server adapters for ensure, split, finalize, reopen and deletion, bounded to 100 changed records. Linked admin fees and classification relationships are preserved. Budget/Potential Income/adjustments, internal recurring configuration and valuation have typed server handlers.
- Actual PDF range text/TOC/page labels, bounded embedded raster image MCP delivery and explicitly uncertain vision OCR adapter. Full-page/vector rendering is not implemented. Existing Worker AI binding used; direct AI REST fixture authorization returned 401 (not a proxy denial and not evidence about the binding path).
- Actual Thalamus public supported source IDs/hosts, text/topic pagination, access-gate refusal and no arbitrary URL dispatch. Private collections/unavailable transcripts/unsupported providers remain explicit errors.
- PDF.js backend pinned to patched 6.4.299 after GHSA-hq66-cqwq-w95j was found in 5.6.205. Native existing renderer remains on its pinned version/CSP, with explicit no-eval/no-scripting options; this continuation does not claim a full native viewer upgrade.

Executed before deployment: 59 core tests passed, including real workerd/SQLite/PDF fixtures; browser final result recorded below after completion. Native offline-book harness: 6 checks; cover harness: 21/21; immutable source/cover: 8/8. Production dependency audit after backend patch: zero reported vulnerabilities. Dry-run candidate: 6027 assets; 5374.17 KiB upload, 1074.63 KiB gzip. All tests use fixtures; no production Finance transaction, payment approval, user migration or real account grant was created.

Current authenticated pre-deploy Cloudflare snapshot: deployment 9bace5a7-eab0-4fd3-89b1-61607069f869, version 07576788-411c-4cef-ab97-9ffb5c932526 at 100%. All 30 original bindings are retained for post-deploy comparison. Reminder namespace a7f78b0ce37242b4b77cd9c9236873ac; connector namespace c02f9d7c2fc3489794d340921132885a. R2 buckets and all three cron schedules are unchanged.


## Final verified deployment

The 0.4 implementation and final non-Finance privacy asset correction are deployed. Active version `4127d7ab-a04b-4b16-9eb1-6263a8d6c887`, deployment `3e7a1423-2519-4a82-b164-024e46ee25c3`, Worker mahasiswa, 100%, connector enabled. All 30 bindings and original cron schedules preserved. Final verification: 60 core tests, 6 Chromium fixture tests, 1 hosted HTTPS browser test passed; protected endpoints reject anonymous callers. See DEPLOYMENT-0.4-2026-10-16.md and VALIDATION-0.4-2026-10-16.json for capabilities, limitations, deployment transport, activation and server-aware rollback. No real user migration, production financial test or ChatGPT publication is claimed.
