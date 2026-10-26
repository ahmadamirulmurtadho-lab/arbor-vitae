# Student Tools 067 — administrator configuration and layout checkpoint

Date: 26 October 2026 (Asia/Jakarta).

## Status

Implementation checkpoint only. This update is NOT deployed. Last verified production remains Worker version 1d1d3d73-063c-4fb3-aa96-8f365d089035 (066). No real provider API keys have been supplied or configured by this update.

The Windows environment disconnected during the local admin.js write. The new catalog/config backend modules and root/API bridge hooks had been written locally. Completion of that pending local write is unknown. Remaining frontend changes and fixtures were prepared through GitHub after disconnection. Reconcile the branch with the workstation on reconnect; this is not a byte-verified local snapshot.

The original checkpoint had only parser checks. On 26 October, a Linux scratch workspace became available and the new backend suite was executed on Node v24.22.1: all 18 cases passed, including real WebCrypto encryption/decryption with synthetic credentials. Node syntax checks passed for the changed Worker/frontend modules, root worker/index.js, app.js and browser fixture. These results do not constitute workerd, real provider or browser verification.

The scratch source is a partial retrieval of the Git-backed project, with worker modules and selected frontend files. It is NOT a complete asset tree and must not be deployed from this directory. The complete GitHub branch preserves all base assets.

Commit a0a969e4c71797de2dd365d5829f20b715cf017a added further validation and a branch-scoped CI workflow that requires all its checks before preview/production deployment. Push run 40254502852 and pull-request run 40254506800 both failed before any step executed: runner_id was 0 and steps was empty. The dependent deploy jobs were skipped. The exact hosting/account cause is unavailable through the connected API; do not claim a billing error, failed test assertion or deployment credential problem without evidence. No Cloudflare deployment was attempted by those runs.

Local dependency installation and Chromium download are blocked by network policy (HTTP 403). Full regression execution also cannot currently load @neondatabase/serverless. Do not replace dependencies with stubs or report those blocked suites as passing. Windows and its Cloudflare login are still unavailable in this session.

Further fixes: restoring a built-in entry obeys the 50-service cap; malformed/null/negative API probe payloads produce structured errors; closing the credentials dialog while maintainer unlock is pending prevents a save; focus returns to the new admin trigger after catalog reload. The fixture now uses a routed HTTPS origin rather than about:blank, and covers keyboard Escape, narrow settings geometry and close-during-unlock. Those browser additions are syntax checked but have not executed.

Computed contrast for the selected fixture pairings: #234b3b on white 9.81:1; #665e55 on #f5f4ec 5.77:1; focus #176c5a on #f5f4ec 5.72:1. New input/button borders use #8b8278: 3.78:1 on white, 3.42:1 on #f5f4ec, 3.64:1 on #fffaf5 and 3.09:1 on #f1e7dc. The 3:1 check is for non-text component boundaries, not normal text. Full anti-slop/human/mobile delivery gates remain pending browser, resizing and real application checks; no complete design PASS is claimed.

Design direction retained: Student Tools for Arbor learners, existing Finance green/neutral language, ENERGY 1 / RHYTHM 1 / MOTION 1. Equal service cards make comparable destinations easy to scan; common left edges match the requested desktop alignment; inherited typography preserves the app identity; the small vertical ellipsis hides administrator actions while retaining a 44-pixel hit area; only the dropdown has an elevation shadow because it overlays content. No new logos or external UI libraries were introduced.

## Implemented source

- worker/student-tools-catalog.js: R2 catalog with optimistic revision/etag writes; admin add/delete/restore; separate preview/production catalog keys; HTTPS/public-name URL validation; public read-only internal browser wrapper resolved by service ID, strict CSP, sandbox, no website HTML proxy or popup/top-navigation permissions.
- worker/student-tools-config.js: DeepL and LanguageTool credentials encrypted with AES-GCM and a separate HKDF namespace using the existing master key. No master-key rotation. Fixed official probe endpoints, bounded responses, no plaintext readback, conditional writes and an encrypted disable marker that blocks environment fallback.
- worker/student-tools.js: authenticated catalog and settings routing, runtime resolution of vault credentials, public sandboxed browser route for published service destinations.
- worker/index.js: fresh native administrator permission lookup on catalog calls; global credential management reuses existing founder-only authorization and maintainer step-up/unlock.
- public/assets/app.js: allowlists catalog/settings bridge paths. Credential requests can use the existing maintainer unlock token; ordinary requests keep it omitted.
- public/assets/student-tools/admin.js: small top-right three-dot disclosure; admin add/delete dialogs; founder API configuration with package/email/key inputs, test/save/disable and existing maintainer password unlock. Credential inputs clear after successful actions/close. Client privilege visibility is not the authorization boundary.
- public/assets/student-tools/integration.js: authenticated catalog, safe static fallback with management disabled, root ownership/abort cleanup, admin module integration, original logo preservation and text initials for custom sites without a logo. Custom websites use the same-origin internal wrapper.
- public/assets/student-tools/student-tools.css: full-width, consistent left alignment for heading/search/category/grid, equal three-column desktop and two-column mobile cards; 44-pixel admin trigger with a small glyph; scoped dialogs/menu/focus styles.
- public/index.html: loads admin.js before integration.js and uses 067 query versions.

User-facing configuration intentionally stays inside Arbor. Valid owner-provided API credentials are still required to activate DeepL/LanguageTool. Never invent keys, substitute another provider while calling it DeepL/LanguageTool, or use the restricted LanguageTool public endpoint for automated traffic.

## Security and behavior

The catalog menu is limited to learning.manage administrators, respecting existing delegated permissions. Global credential management retains the existing founder-only requirement and server-validated maintainer unlock. GET status reveals booleans/revisions/source/plan, never key/email values. Key save performs an official connection probe before storing.

Catalog mutations change the shared list for that worker scope, not third-party accounts or user documents. Built-in entries can be restored from canonical defaults with their original logos. Custom entries are marked unverified. The wrapper does not bypass provider framing restrictions, and no automatic external-tab fallback is added.

Default integrations and provider processing continue in the internal shell. Complete functionality for every embedded provider remains unproven.

## Required verification before deployment

1. Restore workspace access and compare/apply the complete branch files. Local source may differ at the repaired await for browser-route errors, trailing-dot hostname rejection, strict response cap and busy-state UI fixes.
2. Run syntax checks and pinned PDF.js runtime verification.
3. Run:
   node --test tests/STUDENT_TOOLS_066.mjs tests/STUDENT_TOOLS_067.mjs
   node --test tests/CONNECTOR_065_validation.mjs tests/AI_CONNECTOR_001_security.mjs tests/AI_CONNECTOR_001_workerd.mjs tests/AI_CONNECTOR_005_learning.mjs tests/AI_CONNECTOR_010_delegation.mjs tests/AI_CONNECTOR_013_transport.mjs tests/ADMIN_CURATION_063.mjs tests/COMPANION_PROVIDER_CHOICE_063.mjs
4. Run tests/STUDENT_TOOLS_067_browser.cjs with a supported installed Playwright/Chromium pair. The fixture covers 320/390/768/1280/1920 widths, equal desktop columns and left edges, admin add, masked key save status/input clearing/focus return, and non-admin hiding. It mocks API responses; it does NOT verify real provider authentication.
5. Add/execute any missing cases: delegated administrator cannot manage global keys; credential ciphertext moved across provider namespaces fails; malformed response and provider quota remain safe; catalog races and empty/all-deleted states; real Node/workerd bundling of JSON imports; keyboard/200% text resizing and contrast checks.
6. Exercise the real application flow against preview, including actual authorized founder settings, server non-admin rejection, custom-site frame behavior, and no external popups. Use only synthetic test data; do not mutate production catalog or real credentials for arbitrary tests.
7. Valid API credentials must be entered by the owner through the finished UI; actual live provider testing is pending those credentials.
8. Deploy only after appropriate checks, preserve bindings/runtime vars and cron triggers, then record Worker version and post-deploy proof. Prior production approval does not make unexecuted tests pass.

The earlier unresolved 066 full-function QA remains: PDF24 completed merge/download, MolView loaded molecular rendering, final diagrams.net current-state export and the other sites' complete primary flows.

## Environment notes

Workspace was C:\Users\Infinix\Documents\Codex\2026-10-23\new-chat-2; complete source tree arbor-build. Do not deploy the partial arbor-integrated directory or overwrite D:\arbor-vitae.

D write access was denied in the prior session and was not bypassed. C free space was about 8 MiB on entry. NTFS compression was applied only to verified, link-free, workspace-owned public/assets/vendor/pdfjs and public/assets/ami-owner-library-v1 directories. This preserved file contents and freed space to about 91 MiB; no source/user data was deleted. Do not confuse filesystem compression with application source changes.

Attached screenshot image(20261025-220718).png was resolved/read through the file service with extracted screenshot text; pixel-level visual comparison remains pending. Do not publish the image itself.

Official API references checked:
- https://developers.deepl.com/api-reference/usage-and-quota/check-usage-and-limits (GET /v2/usage and usage contract)
- https://languagetool.org/http-api/swagger-ui/
- https://dev.languagetool.org/public-http-api.html (public endpoint restrictions)

