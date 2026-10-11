# ARBOR VITAE STATE: READER CONTINUOUS / OFFLINE 040 (candidate)

2026-10-05 — `REL-PDF-040-01C Evidence Canonicalization`. Production/main baseline remains `b5b178f52051874f715e88323253d56f14659253`; this is also the immediate pre-040 rollback target through the existing GitHub/Cloudflare pipeline. Historical rollback `d701c4deded8ae08deb7f543d13b43d03d4cc9a6` remains retained.

Branch `feature/pdf-reader-continuous-offline-040`, Draft PR #91. Runtime code candidate `87a1ba83c9b108c739503a72d79558820cad0dab` passed Arbor Vitae CI/CD #442, Document Reader #267 and ARCH-LB05 #18, including production dry-run. The Draft PR deploy job was correctly skipped. REL-PDF-040-01C adds documentation-only commits after that runtime SHA; REL-PDF-040-01D must resolve and validate the new exact PR head before merge.

Authenticated large-book candidate runtime is **PARTIAL PASS**: first page visible at approximately 37 s; offline saving started before first paint and committed 16 MiB before pause; whole-file RAM recovery was absent for the >100 MiB source; pages 1/2/3/38 painted under continuous native scrolling on desktop and responsive 360/390 layouts; active canvas remained bounded and zoom anchor was preserved. Physical-device touch remains **UNVERIFIED**. Authenticated small/control-book full OPFS complete/reopen lifecycle and final cleanup of the authenticated large-book partial copy are not yet retained as complete real-session evidence. Deterministic browser evidence nevertheless passes real OPFS pre-paint save, pause/resume, complete/reopen through local Range transport, interrupted resume, quota behavior, cancel cleanup, single-range concurrency, session-owner isolation, continuous 360/390/1280 scrolling, text/search, stage recovery, twenty render-race iterations, 90 s hung render and JPX strict-CSP coverage.

Canonical sanitized evidence: `docs/PDF_READER_040_AUTHENTICATED_CANDIDATE_QA.json`. It contains status/numeric evidence only and omits private runtime material.

Fresh user-observed Abbas-class diagnosis remains PAGE_RENDER TIMEOUT at 90006 ms for 123789473 bytes and is classified TIMEOUT_POLICY_FAILURE; the later candidate success does not erase this historical observation. PDF corruption, Cloudflare causality and browser-memory causality remain unestablished. No timeout extension is made.

Database/RLS/Auth impact: none. Secrets/environment/hosting/framework/CSP unchanged. PDF.js remains 5.6.205; known CVE-2026-16633 affected-version limitation remains a separate controlled upgrade. **Release status: CANDIDATE ONLY / NOT READY FOR PRODUCTION.** No 040 merge, Cloudflare deployment or authenticated production PASS has occurred.

---

# ARBOR VITAE STATE: READER 039A / 039B / 039C / 039D / UX-PDF-055

Release attempt, 2026-10-04: combined candidate `beff25941eddf7e8fc92d7a41b6b126c4660cde8` passed CI #430, Document Reader benchmark #260 and ARCH-LB05 #13. PR #89 merged as `5ebdec7c4cf86f4623206ceb62fc28e39e646f9c`; main CI #431 QA and production dry-run also passed. Cloudflare deployed version `d8cb33fb-2f1a-4ca2-a001-078cda8f74f2`, but the production smoke gate failed at the cover picker script version. A traced read-only reproduction isolated `cover-pdf-037` expected by the workflow versus `cover-preview-038` already present in the recorded baseline HTML and unchanged by Reader work. All assertions remain enforced; the workflow now checks and fetches the shipped version, with a harness guarding agreement with HTML. The corrected complete public smoke script and harness pass locally. Per Founder rollback policy, baseline run #410 deployment was re-run: Cloudflare version `430f856e-d278-44e4-bb9e-fc9dc7d3d6af` restored `d701c4deded8ae08deb7f543d13b43d03d4cc9a6`, verified by the live Reader's SHA-256 matching baseline bytes. That old workflow encounters the same outdated smoke assertion, so its job conclusion remains failure; rollback activation is independently verified and not called a pipeline PASS. A subsequent release requires exact-head CI and authenticated production smoke. Only smoke assertion/documentation change; no Reader, database/RLS, Auth, secrets or environment change.

Final gate correction, 2026-10-04: CI #429 passed all 20 render-race repetitions and render slow/hung recovery, but caught a document-load budget timer firing just before its fractional deadline. The leftover clock remainder permitted a second load attempt after LIBRARY_LOAD_TIMEOUT. That explicit shared-budget timeout now terminates retries regardless of the remainder. A deterministic early-timer fixture reproduces two attempts on the prior commit and verifies one attempt, no full fetch and controlled Back after the fix. The existing full 90 s assertion is retained. Release remains gated on a new exact-head CI run; no deployment has yet occurred.

Release priority update, 2026-10-04: Founder requests deployment now and defers remaining investigation/manual coverage to conserve quota. Required CI and the existing production deployment pipeline remain enforced; a short post-deploy Abbas smoke test is prioritized. ARCH-LB05's stale version/automatic-failure expectations were reconciled with baseline Reader 033 and approved consent semantics; the updated local benchmark passes all four sparse sizes and the oversized failure safety path. The release head must pass CI before merge. No untested production success is claimed. Rollback remains `d701c4deded8ae08deb7f543d13b43d03d4cc9a6`; deployment results will be recorded after runtime evidence.

Abbas investigation update, 2026-10-04. Decoder code/evidence commit: `9e67ab396759771eee4354cd5ea3059f1cecc2dc`. Merge/deploy held after CI #427 and benchmark #257 passed on `b3c9410648d099d73ac788d61013115b83a912a3`. Founder-reported white pages reproduced on production and the candidate. Missing JPX/OpenJPEG decoder resources were confirmed by actual runtime warnings and a deterministic valid-PDF fixture. The incremental candidate now bundles the same-origin, same-version JavaScript decoder with checksum/license verification; no PDF.js upgrade or CSP relaxation. Executed image dependencies returning null now fail PAGE_RENDER rather than report painted success, while valid empty pages and hidden optional images remain valid. The same authenticated Abbas PDF paints pages 1 and 38 with the temporary candidate/public decoder response. No full-buffer recovery or database/Auth/RLS change. This remains CANDIDATE ONLY / NOT DEPLOYED; the new exact head requires the complete CI/benchmark gates and production smoke. Baseline and rollback remain `d701c4deded8ae08deb7f543d13b43d03d4cc9a6`. Prior entries below are retained as historical state.

Date: 2026-10-04. Production and remote main baseline before this release: `d701c4deded8ae08deb7f543d13b43d03d4cc9a6` (also the recorded rollback SHA).

Candidate branch: `feature/pdf-reader-failure-matrix-039d`, draft PR #89. Candidate code commit: `97f321d71cbc281426b388b9e6f48f144c18cfbd`; subsequent documentation reconciliation is part of the combined candidate. PR #89 contains the incremental 039A / 039C parents (#87 / #88). It must be merged as one combined candidate after exact-head gates pass; do not merge old parents afterwards.

Status at this entry: **CANDIDATE ONLY / NOT DEPLOYED**. Founder has authorized merge/deploy conditionally after all required gates pass. CI #423 on `a57cef2f1ba179260a80af4f945af275347b4bc0` and benchmark #253 passed, including Reader UX, Admin fee and Wrangler dry-run. Final-head checks remain required because later stream-evidence/accessibility/doc commits exist. Production success is not inferred from dry-run or the temporary authenticated candidate overlay.

Verified browser fixes: forced resize reproduced cancelled render resolving opening before paint. A document-scoped first-page paint waiter and generation checks prevent that false success. Twenty repetitions passed with the original 30 s timeout policy, then twenty with 039B accepting the valid 31.5 s render. The 30 s soft processing state and 90 s hard render ceiling preserve cancellation and terminate a hung render. Errors and stale/cancelled work do not become painted success. Diagnostic elapsed time no longer freezes when the final result is set.

039C diagnostics use explicit code/name allowlists; hostile token/locator-like error fields are suppressed. 039D retains safe stage/attempt marks and at most two sanitized stream failures. Load attempts are not network Range counts. UX-PDF-055 requires a click before full-buffer recovery, rechecks positive known size and the existing 100 MiB ceiling, blocks inconsistent oversized eligibility, and offers truthful retry/back for unknown size. Browser consent QA covers normal/recovery/retry/back/oversized/privacy, 360/390/1440 px, keyboard/focus, 200% text and contrast.

Authenticated temporary-candidate evidence: three control books opened without recovery. Initial Ganong and Advanced Trauma runs needed explicit consent after the old 25 s document-load policy. A controlled Ganong experiment and deterministic 31.5 s document-load fixture confirmed that policy prematurely cancelled valid loading. The final code shares one 90 s budget from opening through first paint, with a 30 s soft state during loading or rendering; retries do not restart it. Ganong then opened at 60575 ms and Advanced Trauma at 44379 ms with one stream load, no consent and no full-buffer fetch. The final Dorland budget is under validation; earlier 25 s failures also occurred on untouched production. Oversized safety remains enforced. Pending preflight cancellation now settles immediately, superseded load cleanup cannot cancel the new task, and full-buffer cancellation aborts the underlying fetch. No Worker/OOM evidence makes Cloudflare or browser memory causal. Provider category and whole-book decoder/structural compatibility remain INCONCLUSIVE. See `PDF_READER_FAILURE_MATRIX_039D.md`, its sanitized JSON evidence, and `PDF_READER_039_SECURITY_AND_ISSUE86.md`.

Impact: no production database migration, database write, RLS change, auth change, customer-data mutation, secret/environment change, hosting change, framework migration or PDF.js upgrade. Existing R2 warming/offline storage remains storage, not virtual memory. Isolated SQL regression passes 30/30 assertions and cleanup/rollback checks. PDF.js 5.6.205 falls within CVE-2026-16633's affected range; the existing restrictive live CSP provides the upstream-documented mitigation. No unsafe-eval, wasm-unsafe-eval or remote runtime scripts were enabled. Development dependency audit findings are recorded for a controlled follow-up.

Deployment procedure: verify final PR head and unchanged main baseline; require every QA gate and benchmark PASS; consolidate through PR #89 with expected-head protection; verify resulting main tree equals the approved combined candidate; let the existing GitHub CI/CD run exact-main QA and dry-run before its dependent Cloudflare deployment job. Record merge SHA, workflow, deployed version and live URL. Perform authenticated mobile/desktop PDF and ecosystem smoke without mutating customer data, then observe exceptions, source/token exposure and unintended full-buffer recovery. If deployment/runtime fails, restore the recorded baseline through the existing pipeline rather than issue uncontrolled hotfixes. No Cloudflare environment variables or secrets are changed manually.

Live URL: `https://acms-companion-neon-preview.acmsreports.workers.dev/`. The release is incomplete until actual deployment and post-deploy smoke evidence is recorded.

Final shared-budget Dorland validation: one stream load stopped at 90005 ms, then showed retry/back with the spinner hidden, no full-buffer option and no full-buffer attempt. Back settled cancellation. The large-book opening limitation remains INCONCLUSIVE in cause and is not represented as fixed. See `PDF_DORLAND_SHARED_BUDGET_039B.json`. No new critical/high Reader regression has been established by this pre-existing limitation.

Authenticated offline validation opened the saved control from local OPFS without a content request. It exposed missing size telemetry: diagnostic/matrix bytes were 0 despite a verified 564466-byte file. The incremental fix now records the local verified size; desktop/offline browser assertions compare both fields against the actual synthetic PDF size on all tested widths.

Entries below are historical and have not been overwritten.

---

# ARBOR VITAE STATE: COVER PDF 037

Date: 2026-10-04. Baseline main: 24bfd153896c7af7fd2721997025e6495c0963b1.
Branch: feature/canonical-cover-page-037. Candidate 1.6.2: selectable PDF cover preview/save and nonblocking Reader metadata load. No migration. Release awaiting exact-head CI and verified production deployment. See docs/ENCEPHALON_COVER_PDF_037_RELEASE.md. Entries below are historical.

---

# ARBOR VITAE STATE: ENCEPHALON READER 032/033

Date: 2026-10-03. Main baseline: 204fd6bd31686e10a915783a4c4f8adc5b349d7f.
Branch: feature/pdf-first-render-performance-032. PR #78. Founder authorizes release after QA. Production status awaits verified deployment. See docs/ENCEPHALON_READER_032_033_RELEASE.md. Previous UI-021/ownership-022/auto-cover-023 is deployed at the baseline; older entries below are historical.

---

# ARBOR VITAE PROJECT STATE — UI-021 / OWNERSHIP-022 / AUTO-COVER-023

Updated: 2026-10-03. Candidate version 1.6.1. Actual main baseline:
`d8d6c3b319a63dc4366b145046dee2d855d6feaf`.
Branch: `feature/scenic-encephalon-ownership-autocover-021-023`.

Approved scenic header, scoped shared Encephalon contributions/owner management,
automatic first-page WebP covers and incremental Administrator legacy backfill.
Two scoped DB columns/private v3 functions are proposed for source/cover consistency.
No production database migration, merge or deployment has occurred.
Full audit, QA boundaries and rollback: `docs/ENCEPHALON_021_022_023_RELEASE.md`.
Status: **NOT DEPLOYED — candidate awaiting separate Founder release approval**.

---

# HISTORICAL CANDIDATE STATE — LEARNING PASTEL UI 020

Updated: 2026-10-03. Parent main: `1241d5944f4f805cde0016460788cf586ea7ddcf`. Draft PR: #76.

Scope: Founder-approved visual refinement of Arbor Vitae Learning. The approved Anime Senja desktop sidebar is locked/preserved. Header uses a calm pastel treatment; header logo avatar is replaced by a locally persisted selectable male/female character; approved runtime character assets are WebP; the recommendation empty state permanently retains the approved pastel books/window thumbnail; Encephalon and Companion glyphs are made consistent across their duplicate entry points.

IMPLEMENTATION:
- Branch: `feature/learning-pastel-character-ui-020`.
- Device-local character preference key: `arbor_vitae_learning_character_v1` storing only `male` or `female`.
- No database migration, RLS, auth, payment, PDF Reader, Encephalon data model, Ruang Sinaps entitlement, Companion routing, or Cloudflare configuration change.
- Sidebar Anime Senja asset and canonical owner were not modified.

QA STATUS:
- Candidate CI is running for the current PR head.
- Until the final head is green: **NOT VALIDATED / NOT DEPLOYED / NOT BASELINE**.
- Existing browser suite now asserts WebP decoding, character selection/persistence, permanent thumbnail, icon consistency, pastel header, responsive bounds, and continued Anime Senja sidebar presence.

ROLLBACK:
- Revert PR #76 / UI 020 commits to parent main. Code/assets only; no database rollback required.

See `docs/LEARNING_PASTEL_UI_020_RELEASE.md`.

---

# ARBOR VITAE PROJECT STATE — FINANCE STYLE 021

Updated: 2026-09-25. Production merge: `28390fd9d3a33fd20aa08cbead0c21e48443e0cd`.

Scope: optional Arbor Learning visual style for Arbor Vitae Finance, without deleting the existing ACMS Theme system. Classic ACMS remains available. Arbor Learning Finance uses a bright blue/white presentation layer, dedicated responsive navigation, and a Companion entry aligned with Arbor Vitae Learning.

FOUNDER DECISION:
- Finance Style is an additional user-selectable layer, not a replacement for Neon / Senja / Feminina Theme choices.
- Mobile Arbor Learning Finance navigation: Beranda / Transaksi / Companion / Laporan / Lainnya.
- Desktop Arbor Learning Finance uses a dedicated left navigation rail.
- Companion occupies the Learning-equivalent prominent position and opens Companion Home.
- Anime Feminina/Masculina may remain as character rendering while Arbor Learning Style owns Finance colors/background/layout.

IMPLEMENTATION:
- New `public/assets/finance-style-learning.css`.
- New `public/assets/finance-style-controller.js`.
- Existing Theme preference remains intact; Style does not write `theme_key`.
- Anime package Theme/Background ownership is suppressed only while Arbor Learning Finance Style is active; character runtime remains available.
- Style preference is user-scoped in browser storage for this release.
- No database migration, RLS change, auth change, payment change, hosting change, or new runtime dependency.

QA EVIDENCE:
- PR #20 head `98ff83bf0b9ff8df3d668f0621cac3eef1388a32`.
- Feature-branch Arbor Vitae CI/CD run #70 `36096500818`: PASS.
- Document Reader benchmark run #17 `36096500837`: PASS.
- Main production CI/CD run #71 `36096804088`: PASS.
- Main QA Gate PASS: secret/size guards, JavaScript syntax, core regressions including FINANCE_STYLE_021, Learning browser regression, admin-fee browser regression, and Wrangler production dry-run.
- Deploy Production PASS.
- Cloudflare Version ID `68d62e86-c596-4b4b-b8f5-8ec3b20d9cca`.
- Automated production smoke PASS.

STATUS: **MERGED AND PRODUCTION DEPLOYED; AUTOMATED QA/SMOKE PASS.**

VERIFICATION LIMIT:
- Automated production smoke validates the deployed Worker and established live markers, but is not a manual authenticated production interaction test of every Finance Style control.
- Browser interaction evidence uses CI fixtures. No real customer financial data was written for this release validation.

ROLLBACK:
- Before any Style-specific user preference matters, revert the 021 UI/controller/CSS changes.
- Because 021 adds no database schema or financial row format, rollback does not require a data migration.
- If rolling back only the Style layer, preserve unrelated 019 admin-fee code and the existing Theme/Anime runtime.

See `docs/FINANCE_STYLE_021_RELEASE.md`.

---

# ARBOR VITAE PROJECT STATE — COMPANION / AMI / DOCUMENT 018

Updated: 2026-09-23. Parent: `2eeff6188ffec2a073221bfb6e33df8371113168`.

Scope: direct Learning Companion portal, Encephalon PDF Reader with lazy PDF.js/OCR, stricter verified-link rendering for Dokter Ami, permanent Ami accuracy/provenance CI gates, sandboxed PDF preview fallback, and local download behavior. Heavy AI/vector dependencies remain outside production.

QA EVIDENCE:
- code head `68f2d5da423614eb7b60e4dbb9f9f4e44515c15b`
- Arbor Vitae CI/CD run `35850219270`: PASS, including 17/17 018 contract, 15/15 Ami Accuracy, 23/23 orchestration, 59/59 medical provenance, 194 Learning browser checks and Wrangler dry-run
- Document Reader benchmark run `35850219283`: PASS; 253 ms text PDF open, 75 ms native extraction, 167 ms scan PDF open, 1212 ms synthetic OCR

STATUS: **PRODUCTION DEPLOYED AND SMOKE-VERIFIED.** Representative medical-book OCR and real Drive content remain follow-up quality validation.

Docling, Qwen3-Embedding, pgvector and WebLLM remain deferred because the verified 018 requirement is met without them; see `docs/COMPANION_AMI_DOCUMENT_018_DEPENDENCY_DECISION.md`.

PRODUCTION EVIDENCE: PR #13 merge `67ad807cefaf8b0dc730fa0fb8465b2cf584fd2c`; HOTFIX 018A PR #14 merge `54f3a178fcaf77f8f6fec2a7b2cdc1d975844f8b`; final CI/CD run `35855046963` PASS; Cloudflare Version ID `84a0c9b0-6098-4dfb-af4e-d4de7b21ea13`; production smoke PASS.

See `docs/COMPANION_AMI_DOCUMENT_018_RELEASE.md`.

---

# ARBOR VITAE PROJECT STATE — LEARNING DASHBOARD 016

Updated: 2026-09-21. Parent: `44430e6cf1cbc10bb98a026d846033daa818afc5`.

Current source contract: login -> active Arbor Vitae access -> launcher -> Learning. Learning uses the existing session. Ruang Sinaps keeps its exclusive entitlement; Area Bimbel and NeuroMetric remain its children. NeuroMetric also has a guarded dashboard shortcut. NeuroScribe now has an incremental route and an honest availability panel. Encephalon and Area 17 are prepared workspaces without new content backends.

The compact dashboard preserves independent launcher, payment gate and Learning DOM surfaces established by HOTFIX AUTH-POSTLOGIN-015. The existing Learning/history router remains the canonical owner.

Local regression and browser fixtures PASS. Deployment is not asserted by this source snapshot: use the exact GitHub Actions run and [release record](LEARNING_DASHBOARD_016_RELEASE.md).

Everything below is historical. In particular, the older public Learning policy is superseded by current source and Founder instructions.

---

# ARBOR VITAE PROJECT STATE — ACCOUNT REGISTRATION 010

STATE VERSION: ARBOR-VITAE-BETA-ACCOUNT-REGISTRATION-010
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-LEARNING-SCAFFOLD-009-20260917
DIRECT PARENT ARTIFACT SHA-256: `b2451d7e217a94e17cf635470242d9c4e0d2fe6771774abcb953c2e6b9195cd4`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-ACCOUNT-REGISTRATION-010-20260917`
STATUS: IMPLEMENTED LOCALLY — STATIC/DETERMINISTIC QA PASS — BROWSER RUNTIME NOT TESTED — NOT DEPLOYED

FOUNDER DECISION:
- Account registration is Arbor Vitae ecosystem registration, not ACMS-only registration.
- Registration must complete before normal login/launcher access.
- Generic account creation does not itself grant or register ACMS service access.
- Existing public Learning and exclusive Ruang Sinaps rules remain in force.

CURRENT CONTRACT:
- New account completes registration/session verification, then returns to Arbor Vitae Login.
- User logs in normally before entering the launcher.
- ACMS access intent/check occurs on ACMS entry.
- Ruang Sinaps keeps the existing token entitlement.
- No backend/Auth provider/database/RLS/token-format change.

QA:
- Focused and inherited deterministic suites PASS.
- Duplicate DOM ID = 0.
- Local HTML refs = 187 checked / 0 missing.
- Browser/device runtime registration NOT TESTED.

ROLLBACK: Learning Scaffold 009 artifact / SHA-256 above.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_ACCOUNT_REGISTRATION_010_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_ACCOUNT_REGISTRATION_010_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — LEARNING SCAFFOLD 009

STATE VERSION: ARBOR-VITAE-BETA-LEARNING-SCAFFOLD-009
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008-20260917
DIRECT PARENT ARTIFACT SHA-256: `edaefb7929876e74f10fb084cf01af0801da08863f15be25b7a3674ae0261820`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-LEARNING-SCAFFOLD-009-20260917`
STATUS: IMPLEMENTED LOCALLY — STATIC/DETERMINISTIC QA PASS — BROWSER RUNTIME NOT TESTED — NOT DEPLOYED

FOUNDER DECISION:
- Arbor Vitae Learning is public and may be entered without login/token.
- Encephalon and Area 17 are public.
- Existing token/auth entitlement remains, but is now scoped to Ruang Sinaps.
- NeuroMetric is not a public top-level menu; it is nested under unlocked Ruang Sinaps.

CURRENT CONTRACT:
- Learning top-level: Encephalon / Area 17 / Ruang Sinaps.
- Encephalon placeholder: General Library.
- Area 17 placeholder: Visual Learning.
- Ruang Sinaps: exclusive; reuses existing `/api/learning/activate` and existing server entitlement.
- NeuroMetric: nested placeholder under Ruang Sinaps.
- No final content, new database, new auth, new token system, payment, Drive/YouTube integration, or deployment.
- Existing 008 hierarchical Back behavior is preserved and Ruang Sinaps activation is nested one history level below public Learning.

QA:
- Focused static/deterministic suites PASS.
- Duplicate DOM ID = 0.
- Local asset refs = 158 checked / 0 missing.
- Browser runtime NOT TESTED: local Chromium navigation blocked by environment policy.
- Wrangler dry-run NOT TESTED: wrangler executable unavailable in current environment.

ROLLBACK: Hierarchical Back 008 artifact / SHA-256 above.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_LEARNING_SCAFFOLD_009_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_LEARNING_SCAFFOLD_009_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — HIERARCHICAL BACK 008

STATE VERSION: ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-BRAND-LIFECYCLE-007-20260917
DIRECT PARENT ARTIFACT SHA-256: `9bbab495d8fa7cf1005dceaaa32393839e895cfdfed0436856fbb87febb45b28`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008-20260917`
STATUS: IMPLEMENTED LOCALLY — FOCUSED DETERMINISTIC QA PASS — FOUNDER MOBILE/PWA RUNTIME RE-TEST REQUIRED — NOT DEPLOYED

FOUNDER RUNTIME EVIDENCE:
- Brand Lifecycle 007 received Founder PASS.
- Founder approved UX-AV-012 hierarchical Back navigation for mobile/web/PWA.
- Required hierarchy: Service -> Launcher -> Login -> browser/OS exit handling.

CURRENT CONTRACT:
- ACMS/Learning/Activation Back returns to Arbor Vitae Launcher without account logout.
- Launcher Back performs true account logout and returns to Arbor Vitae Login.
- Login does not trap the final unknown/prior history entry; browser/OS controls the final exit.
- Token activation replaces Activation with Learning so one Back returns directly to Launcher.
- Visual/in-app Return controls and Android/browser Back share one history hierarchy.
- No database/Auth/RLS/entitlement/security/deployment configuration change.

ROLLBACK: Brand Lifecycle 007 artifact / SHA-256 above.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_HIERARCHICAL_BACK_008_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_HIERARCHICAL_BACK_008_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — BRAND LIFECYCLE 007

STATE VERSION: ARBOR-VITAE-BETA-BRAND-LIFECYCLE-007
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-VISUAL-CONTINUITY-006-20260917
DIRECT PARENT ARTIFACT SHA-256: `5b0f7e34f0e7f53aa40dbff70c08ba83e1473cb4e21abe85430b3ac8b4c3a176`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-BRAND-LIFECYCLE-007-20260917`
STATUS: IMPLEMENTED LOCALLY — FOCUSED DETERMINISTIC QA PASS — FOUNDER RUNTIME RE-TEST REQUIRED — NOT DEPLOYED

FOUNDER RUNTIME EVIDENCE:
- Visual Continuity 006 passed unfiltered background and login-to-launcher Anime continuity.
- BUG-AV-008: Arbor Vitae and/or ACMS service logos intermittently disappear after returning from a service.
- UX-AV-009: Founder approved a circular icon-only account logout control.
- BRAND-AV-010/011: Founder supplied a new ACMS finance-tree logo and ordered the previous logo replaced and removed.

CURRENT CONTRACT:
- Launcher rehydrates both service marks on every return without adding duplicate nodes/listeners.
- Account logout is an accessible circular power control; service exit behavior remains separate.
- New Founder ACMS mark is the built-in default; old Shield + EKG asset is removed from active runtime.
- Custom user branding behavior remains available where previously supported.
- No database/auth/RLS/entitlement/security contract change.

ROLLBACK: Visual Continuity 006 artifact / SHA-256 above.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_BRAND_LIFECYCLE_007_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_BRAND_LIFECYCLE_007_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — VISUAL CONTINUITY 006

STATE VERSION: ARBOR-VITAE-BETA-VISUAL-CONTINUITY-006
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-RUNTIME-CORRECTIVE-005-20260917
DIRECT PARENT ARTIFACT SHA-256: `261807ae0b8ec4f6439bd53f3b1337f6b8bd1b130be177f5758bf87d7845a3a7`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-VISUAL-CONTINUITY-006-20260917`
STATUS: IMPLEMENTED LOCALLY — FOCUSED STATIC/DETERMINISTIC QA PASS — FOUNDER RUNTIME RE-TEST REQUIRED — NOT DEPLOYED

FOUNDER RUNTIME EVIDENCE:
- Runtime Corrective 005 passed the previously reported functional checks.
- Two defects remain: post-login launcher still shows a color/tint layer and login Anime package continuity into the launcher is still inconsistent.
- Exact deployed Cloudflare Version ID for the tested parent was not supplied; do not invent it.

CURRENT CONTRACT:
- Launcher/Learning surfaces render the direct built-in Anime background above legacy `.center-screen` and body overlays.
- Explicit Anime choice visible at login is session-pinned across Launcher/Learning and cannot be overwritten by asynchronous account appearance restoration.
- Restored/trusted sessions without an explicit login choice may follow the resolved account appearance.
- No ACMS internal theme/database/auth/entitlement/security behavior is changed by this patch.

ROLLBACK: Runtime Corrective 005 artifact / SHA-256 above.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_VISUAL_CONTINUITY_006_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_VISUAL_CONTINUITY_006_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — RUNTIME CORRECTIVE 005

STATE VERSION: ARBOR-VITAE-BETA-RUNTIME-CORRECTIVE-005
LAST UPDATED: 2026-09-17
DIRECT PARENT: ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917
DIRECT PARENT SHA-256: `8d6e14762c2148cf12679b665306853970874a04c595215d396959990aef1e83`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-RUNTIME-CORRECTIVE-005-20260917`
STATUS: IMPLEMENTED LOCALLY — FOCUSED STATIC QA PASS — FOUNDER RUNTIME RE-TEST REQUIRED — NOT DEPLOYED

FOUNDER RUNTIME DEFECTS ADDRESSED:
- Auth Arbor Vitae logo too small.
- Install/trusted-device identity still ACMS.
- Launcher tint/filter unwanted.
- Login Anime package did not remain consistent on launcher.
- Learning activation surface remained below launcher after Back.
- Learning activation/entry not yet successful at Founder runtime.

CURRENT CONTRACT:
- Arbor Vitae is global auth/PWA/trusted-device identity.
- Login-selected Anime package is preserved through launcher and Learning navigation for the session.
- Launcher/Learning use direct built-in Anime background without tint overlay.
- Service Back returns cleanly to launcher without logging out.
- Learning token activation, if successful, opens Learning immediately.
- Administrator and legacy-account access resolution preserve Learning/ACMS entitlement semantics.

QA: deterministic/static PASS; browser/live-token/Cloudflare dry-run not claimed.

ROLLBACK: `ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917` / SHA-256 `8d6e14762c2148cf12679b665306853970874a04c595215d396959990aef1e83`.

LATEST RECORDS:
- `docs/CHANGE_ARBOR_VITAE_RUNTIME_CORRECTIVE_005_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_RUNTIME_CORRECTIVE_005_2026-09-17.md`

---

# ARBOR VITAE PROJECT STATE — AUTH / LAUNCHER 004

STATE VERSION: ARBOR-VITAE-BETA-AUTH-LAUNCHER-004
LAST UPDATED: 2026-09-17
CURRENT BASELINE / TECHNICAL PARENT: ACMS-MEDIA-PICKER-SIMPLIFY-014B-RC1-20260910, carried by the Founder-accepted Arbor Vitae Beta 1 candidate
PARENT ARTIFACT SHA-256 VERIFIED IN THIS WORKSPACE: `4aa1dff6aaeec5c7b664ec357628802bb403672570eb0cb6aeaf7daad66068ca`
CURRENT CANDIDATE: `ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917`
STATUS: IMPLEMENTED LOCALLY — FOCUSED STATIC QA PARTIAL PASS — WRANGLER/BROWSER NOT VERIFIED — NOT DEPLOYED

CURRENT FOUNDER CONTRACT:
- Auth surfaces present Arbor Vitae as the ecosystem identity.
- Default visual remains Senja / built-in Anime package; launcher uses the same visual environment.
- Post-login launcher currently exposes Arbor Vitae Learning and ACMS as the two primary service choices.
- Learning click -> fresh entitlement check -> token activation if locked / Learning workspace if active.
- ACMS service exit -> Arbor Vitae launcher; Learning service exit -> launcher.
- True account logout occurs from launcher level.
- No database/schema/RLS/Auth-config migration and no deployment in this work.

ROLLBACK:
- Exact parent artifact: `Arbor_Vitae_Beta_1_Brand_Learning_Token_CANDIDATE_2026-09-17(1).zip`
- SHA-256: `4aa1dff6aaeec5c7b664ec357628802bb403672570eb0cb6aeaf7daad66068ca`

LATEST CHANGE RECORD:
- `docs/CHANGE_ARBOR_VITAE_AUTH_LAUNCHER_004_2026-09-17.md`

LATEST QA RECORD:
- `docs/QA_ARBOR_VITAE_AUTH_LAUNCHER_004_2026-09-17.md`

---

# ACMS PROJECT STATE — MEDIA PICKER SIMPLIFY 014B

STATE VERSION: MEDIA-PICKER-SIMPLIFY-014B-RC1
LAST UPDATED: 2026-09-10
CURRENT BASELINE: ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910 (Founder accepted with open media defect)
KNOWN BASELINE CLOUDFLARE VERSION ID: 2c76e23d-c194-4a81-8650-97348c5f2b1a
TECHNICAL PARENT: ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910
CURRENT CANDIDATE: ACMS-MEDIA-PICKER-SIMPLIFY-014B-RC1-20260910
CURRENT DEVELOPMENT: MEDIA-PICKER-SIMPLIFY-014B
STATUS: IMPLEMENTED — FOCUSED + INHERITED QA PASS — NOT DEPLOYED

CURRENT DEFECT / FOUNDER EVIDENCE:
- Runtime still did not expose the intended Gallery flow reliably after the 014A freshness attempt.
- Founder explicitly approved simplifying the media UI to separate direct Camera and Gallery buttons.

CURRENT 014B CONTRACT:
- `+` -> direct `Kamera / Scan`.
- `+` -> direct `Galeri / Foto`.
- Camera keeps `capture=environment`.
- Gallery has no `capture`.
- Both reuse `processFile(persona,file,"vision")`.
- No nested `Unggah Foto / Scan` submenu.
- No provider/database/RLS/Auth/Payment/Referral/dependency changes.

ROLLBACK:
- Code parent: 014A Freshness RC1 SHA-256 99a9e080289507ada398185df79f2663feddb1d415120c6c640b1a440e0efde7.
- Production reference: Version ID 2c76e23d-c194-4a81-8650-97348c5f2b1a unless a newer Founder-confirmed deployed ID is supplied.

---

## PREVIOUS STATE (014A provenance preserved)

# ACMS PROJECT STATE — MEDIA GALLERY CORRECTIVE 014A FRESHNESS

PROJECT: ACMS Personalized Treasury
STATE VERSION: MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS-RC1
LAST UPDATED: 2026-09-10

CURRENT BASELINE:
`ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910`

BASELINE SHA-256:
`f8e7d1f300c0294171d85d18b3e74f4e5965d58d0745736bf28075fe382f2ce9`

LIVE CLOUDFLARE VERSION ID:
`2c76e23d-c194-4a81-8650-97348c5f2b1a`

TECHNICAL PARENT:
Accepted/deployed Marathon 013 Final RC1 baseline.

CURRENT CANDIDATE:
`ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910`

CURRENT DEVELOPMENT:
`MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS`

KNOWN DEFECT:
`BUG-MEDIA-014A` — Founder runtime: Profile Picture upload and Companion Camera/Scan work, but Companion Gallery choice is not exposed; runtime remains camera-only even though 013A Gallery submenu exists in source.

ROOT CAUSE CONFIDENCE:
PROBABLE / HIGH — stale or mixed Companion media runtime asset is the leading cause because the parent `public/index.html` still referenced the changed media JS with historical revision token `media-006-attach-audio-trace`. Post-deploy device verification is required before marking confirmed.

IMPLEMENTATION:
- media asset URL revision -> `media-014a-gallery-freshness`;
- canonical media module bytes preserved exactly from the accepted baseline;
- Camera/Gallery behavior logic itself preserved;
- release identity advanced for provenance.

DO NOT TOUCH:
Auth, Referral/Payment, database/schema/RLS, owner-blind, Privacy Vault, PIN/Personal Key/encryption, provider routing/credentials, R2 lifecycle, dependency overrides, deployment without Founder ACC.

QA STATUS:
- MEDIA-GALLERY-014A-FRESHNESS: 12/12 PASS.
- MEDIA-GALLERY-013A successor: 12/12 PASS.
- Voice 013B: 16/16 PASS.
- Persona Import 013C: 23/23 PASS.
- Native Persona 013D: 19/19 PASS.
- Corrective 006 current successor: 12/12 PASS.
- PERF-LAUNCH-012 current successor: 14/14 PASS.
- Marathon 013 inheritance under 014A: 11/11 PASS.
- Registration Handoff: 11/11 PASS.
- Login Resilience: PASS.
- Referral Paywall: 31/31 PASS.
- Referral 001B: 41 assertions PASS.
- Payment Retention: 47/47 + 10/10 PASS.
- Fifi routing: 20/20 PASS.
- Ami Medical Provenance: 59/59 PASS.
- Ami Medical Runtime: 13/13 PASS.
- Production JS/MJS syntax: 130/130 PASS.
- Relative ESM imports: 48/48 resolved.
- Duplicate DOM IDs: 0.
- Local index refs: 181/181 valid.
- `package.json` and `package-lock.json`: exact baseline hashes.
- `public/assets/companion-ephemeral-media.js`: byte-identical to baseline.

DEPLOYMENT STATUS:
Candidate NOT DEPLOYED.

NEXT RECOMMENDED TASK:
Package ZIP/SHA-256 and perform Founder-machine npm ci + Wrangler dry-run before deployment decision. After deployment, verify on the affected device that `Unggah Foto / Scan` exposes `Kamera / Scan | Pilih dari Galeri`.

ROLLBACK:
`ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910` / Cloudflare Version ID `2c76e23d-c194-4a81-8650-97348c5f2b1a`.

---

# ACMS PROJECT STATE

PROJECT: ACMS Personalized Treasury / HCMS
STATE VERSION: ACMS-LAUNCH-FINALIZATION-011-EVIDENCE-ORCHESTRATION-2026-08-31
LAST UPDATED: 2026-08-31

CURRENT DEVELOPMENT CANDIDATE:
`AMI-EVIDENCE-ORCHESTRATION-011 — Canonical-First Adaptive Evidence & Medical Tool Orchestration`

EXACT DEVELOPMENT PARENT:
`ACMS_LAUNCH_FINALIZATION_010_AMI_ACCURACY_CANDIDATE_2026-08-31.zip`

PARENT SHA-256:
`58140221d88fecf33dbe95efc57fe3f8e77da0ddd3b6913b1dc53545698dc237`

CANDIDATE BUILD:
`ACMS-LAUNCH-FINALIZATION-011-EVIDENCE-ORCHESTRATION-20260831`

STATUS:
- Canonical-first evidence sufficiency layer implemented.
- MedlinePlus is no longer routine enrichment when canonical evidence is sufficient.
- PubMed and OpenMedCalc can be offered contextually without immediate API use.
- Accepted PubMed/OpenMedCalc offers can continue using the prior topic.
- RxNorm can be selected for material drug-identity normalization.
- openFDA remains explicit/high-threshold.
- Corrective 010 numeric grounding + guideline disambiguation preserved.
- Default ordinary-turn external medical enrichment budget = 1.
- Focused QA PASS.
- NOT DEPLOYED.

DATABASE / SECURITY:
- No schema migration.
- No Supabase Auth/RLS change.
- No provider credential mutation.
- No R2 mutation.
- No referral/payment business-rule change.

NEXT:
Founder validation / deployment gate only after explicit ACC.

LATEST RECORDS:
- `docs/CHANGE_AMI_EVIDENCE_ORCHESTRATION_011_2026-08-31.md`
- `docs/QA_AMI_EVIDENCE_ORCHESTRATION_011_2026-08-31.md`

---

# ACMS PROJECT STATE

PROJECT: ACMS Personalized Treasury / HCMS
STATE VERSION: ACMS-LAUNCH-FINALIZATION-008-STAGE2-CANDIDATE-2026-08-30
LAST UPDATED: 2026-08-30

DEVELOPMENT CANDIDATE:
`LAUNCH-FINALIZATION-008-STAGE2 — Registration Post-Success Handoff Corrective`

EXACT DEVELOPMENT PARENT:
`ACMS_LAUNCH_AUTH_RELIABILITY_007_DEPLOYED_2026-08-30.zip`

PARENT SHA-256:
`0ee0c7a452c3bd6fb23c2005741277d75a885c0b546795228bd0f34ca9f0c998`

CURRENT LIVE RELEASE REMAINS:
`ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`

LIVE URL:
`https://acms-companion-neon-preview.acmsreports.workers.dev`

LIVE VERSION FROM EXACT PARENT RECORD:
`2602aa24-c0e4-4d48-8903-ed76b7e9dd7f` — 100% traffic at recorded deployment.

ROLLBACK VERSION:
`d7a07366-e0fe-4652-9598-ee38aa3b4bce`

STAGE-2 STATUS:
- `BUG-REG-POSTSUCCESS-008`: corrected in candidate.
- `BUG-REG-VERIFY-008`: explicit post-create UI state added.
- `TEST-REG-HANDOFF-008`: focused harness 10/10 PASS.
- Payment/referral business rules unchanged.
- No database/RLS/Auth configuration migration.
- Candidate NOT DEPLOYED.

NEXT WORKFLOW STAGE:
Stage 3 — Mobile & Network Reliability, only after Founder command.

LATEST RECORDS:
- `docs/ACMS_LAUNCH_FINALIZATION_008_STAGE1_AUDIT_2026-08-30.md`
- `docs/CHANGE_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_2026-08-30.md`
- `docs/QA_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_2026-08-30.md`

---

## PRIOR DEPLOYED STATE RECORD (preserved)

# ACMS PROJECT STATE

PROJECT: ACMS Personalized Treasury / HCMS
STATE VERSION: ACMS-LAUNCH-AUTH-RELIABILITY-007-DEPLOYED-2026-08-30
LAST UPDATED: 2026-08-30

CURRENT BASELINE / TECHNICAL PARENT:
`acms_corrective_006_attachment_audio_trace_candidate_2026-08-30.zip`

BASELINE SHA-256:
`039a9a75998dab32428c3d312436def5091e0cdfd6303894ebed57cc96389d4b`

CURRENT RELEASE:
`ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`

CANONICAL BUILD ID:
`ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`

LIVE URL:
`https://acms-companion-neon-preview.acmsreports.workers.dev`

LIVE VERSION:
`2602aa24-c0e4-4d48-8903-ed76b7e9dd7f` — 100% traffic.

ROLLBACK VERSION:
`d7a07366-e0fe-4652-9598-ee38aa3b4bce` — verified to resolve before deployment.

CURRENT DEVELOPMENT / COMPLETED:
- Auth registration is single-flight and bounded by an 18-second browser timeout plus 12-second upstream timeout.
- Server responses truthfully distinguish create outcome, account creation, session readiness, and pending recovery.
- Recovery-only registration retries never repeat the create call.
- Referral syntax/deterministic invalidity remains blocking; transient referral storage failure is non-blocking and recorded as pending.
- Login provisional sessions are retained and `/user` verification is retried without another password grant.
- Early login/registration controls are disabled until the complete Auth runtime is ready.
- Canonical build ID and revalidation cache policy are active.
- Current global music is resolved before playback; unresolved/error catalog remains silent; login audio waits for first interaction.

QA STATUS:
- New launch harness 10/10 PASS.
- JS/MJS syntax 250/250 PASS.
- DOM IDs: 893 unique; local HTML refs 180/180 valid.
- Focused regression: 13 suites PASS directly; 8 legacy failures reproduce on exact baseline.
- npm ci PASS, 0 vulnerabilities.
- Wrangler 4.126.0 dry-run PASS.
- Local and production browser QA PASS at 1440×900 and 390×844.
- Live HTTP build/cache/music smoke PASS.

NOT TESTED:
- Real production registration/login with a dedicated disposable QA account, because no QA credentials were present and production user mutation was intentionally avoided.
- Live referral registration mutation and reward issuance.
- Real authenticated shared-music streaming when Administrator Global Default is shared; production current default was builtin during smoke.

KNOWN LIMITATIONS:
- Historical static harnesses contain exact old cache-bust/order/copy assertions and remain baseline debt.
- One historical test references a missing relative test helper that is also absent in the exact baseline.

SECURITY STATUS:
- No RLS, Auth provider policy, database schema, service-role exposure, or client secret weakening.
- Public auth-music API exposes only the active default manifest/file and never accepts arbitrary music IDs.

DATABASE STATUS:
- No PostgreSQL/Neon/Supabase migration.

STORAGE STATUS:
- No production R2 object deleted or migrated.
- Referral recovery uses existing idempotent namespaces.

CLOUDFLARE / DEPLOYMENT STATUS:
- Deployment PASS: version `2602aa24-c0e4-4d48-8903-ed76b7e9dd7f`, 100% traffic.
- Rollback preserved: `d7a07366-e0fe-4652-9598-ee38aa3b4bce`.
- No remote version or deployment was deleted.

LATEST RELEVANT RECORDS:
- `docs/CHANGE_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`
- `docs/QA_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`
- `docs/DEPLOY_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`

## 2026-08-30 — LAUNCH FINALIZATION 008 STAGE 2 — Auth Registration Handoff Candidate

- Parent deployed package: `ACMS_LAUNCH_AUTH_RELIABILITY_007_DEPLOYED_2026-08-30.zip`.
- Parent SHA-256: `0ee0c7a452c3bd6fb23c2005741277d75a885c0b546795228bd0f34ca9f0c998`.
- Candidate build ID: `ACMS-LAUNCH-FINALIZATION-008-STAGE2-20260830`.
- Scope: post-registration terminal routing and explicit post-create recovery UX only.
- Confirmed root cause addressed: successful registration could return from `enforceAccessGate()` with `allowed=true` and no UI continuation, leaving Registration visible despite a valid created account/session.
- New continuation: Payment/Access gate when denied; Privacy/PIN then App when allowed.
- Existing server-side idempotent `resume_session` and Auth verification are preserved.
- New focused harness: 11/11 PASS.
- Corrective 006 regression: 12/12 PASS.
- Deployment: NOT DEPLOYED.
- Next workflow stage: Stage 3 Mobile & Network Reliability after Founder ACC.

## 2026-08-30 — LAUNCH FINALIZATION 008 STAGE 3 — Mobile & Network Reliability Candidate

- Exact parent: `ACMS_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_CANDIDATE_2026-08-30.zip`.
- Parent SHA-256: `501db4fa45e4456f12caf4719062dadc249a72869441203ac5fa4920d3b23350`.
- Candidate build ID: `ACMS-LAUNCH-FINALIZATION-008-STAGE3-20260830`.
- Login/registration fail fast while browser reports offline; no ambiguous Auth request is started.
- Password-grant-accepted sessions now perform bounded secondary `/auth/v1/user` verification recovery at 1.2 s / 3 s / 7 s and resume on reconnect without sending the password grant again.
- Saved sessions that hit transient verification failure during reload are staged for verification recovery instead of forcing another password submission.
- Access/payment status handoff now has request timeout plus one safe retry for GET and the existing idempotent `/api/access/register` endpoint.
- Existing login/registration single-flight and early `AUTH_READY` control gate are preserved.
- New Stage-3 harness: 13/13 PASS; Stage-2 handoff 11/11 PASS; AUTH-OPT-003 PASS; Corrective 006 12/12 PASS.
- No database/storage migration. No deployment.
- Next workflow stage after Founder ACC: Stage 4 Lighthouse Accessibility + SEO, beginning from measurement of the correct canonical URL.

## 2026-08-30 — LAUNCH FINALIZATION 008 STAGE 4 — Accessibility & SEO Semantic Hardening Candidate

- Exact parent: `ACMS_LAUNCH_FINALIZATION_008_STAGE3_MOBILE_NETWORK_CANDIDATE_2026-08-30.zip`.
- Parent SHA-256: `4fc6e7b4fbd854fcde8802f0d4fec956518ce87300389ede069a8e18ccf183b4`.
- Candidate build ID: `ACMS-LAUNCH-FINALIZATION-008-STAGE4-20260830`.
- One canonical `<main>` landmark now spans auth/registration/payment/recovery/application surfaces; the existing `.main` visual layout owner remains a `<div>` to preserve CSS behavior.
- Login, registration, payment-proof, and recovery forms now have explicit accessible names; launch-critical help/error relationships were strengthened.
- Canonical Worker root is declared in HTML.
- Existing source already has meta description, Indonesian document language, no meta refresh, and revalidating critical asset cache policy.
- Stage-4 focused harness: 19/19 PASS; Stage-2 registration handoff 11/11 PASS; Corrective 006 12/12 PASS.
- Stage-3 behavioral checks remain PASS; its exact `STAGE3` build-ID assertion is superseded by the intentional Stage-4 build identity.
- Live Lighthouse/PageSpeed for the correct canonical URL remains NOT TESTED in this environment.
- No database/storage/Auth policy migration. No deployment.
- Open launch issue preserved for later hardening: `Permissions-Policy` currently denies microphone despite voice feature.
- Next workflow stage after Founder ACC: Stage 5 Freshness + Build Identity + Registration Music.

## 2026-08-30 — LAUNCH FINALIZATION 008 STAGE 5 — Freshness + Build Identity + Registration Music Candidate

- Exact parent: `ACMS_LAUNCH_FINALIZATION_008_STAGE4_ACCESSIBILITY_SEO_CANDIDATE_2026-08-30.zip`.
- Parent SHA-256: `cb1c56e8eac8b9ea8d1951b497e668689ad83d442766745f0e31804e87baf38e`.
- Candidate build ID: `ACMS-LAUNCH-FINALIZATION-008-STAGE5-20260830`.
- Build identity drift corrected: HTML, Worker `/api/version`, service-worker diagnostics, and critical auth/music/app cache-bust tokens now identify the same Stage-5 candidate.
- Existing asset freshness policy remains `max-age=0, must-revalidate`; one-year immutable caching is not restored.
- Registration/login background music now clears any prior source and waits for the current anonymous Global Default before arming playback.
- Public anonymous Global Default manifest now exposes a non-secret revision; the stable stream route is revisioned client-side so changing Administrator Global Default forces a new audio source.
- A configured shared default that cannot be resolved now fails closed to silence instead of silently playing the old built-in fallback.
- Anonymous Global Default is rechecked on focus/visibility/online with bounded 30-second freshness.
- Admin Music regression 14/14 PASS; Stage-2 registration handoff 11/11 PASS; Corrective 006 12/12 PASS; new Stage-5 harness 11/11 PASS.
- No database/Auth/RLS/storage migration. No deployment.
- Explicit remaining launch issue outside Stage-5 scope: HTTP Permissions Policy still denies microphone and must be resolved before final GO.
- Next workflow stage after Founder ACC: Stage 6 Full Launch QA Gate.

## 2026-08-31 — LAUNCH FINALIZATION 008 STAGE 6A — Minimal Microphone Permissions-Policy Corrective

- Exact parent: `ACMS_LAUNCH_FINALIZATION_008_STAGE5_FRESHNESS_BUILD_MUSIC_CANDIDATE_2026-08-30.zip`.
- Parent SHA-256: `64d280aed7a5d86ef4c7b308090394cd32d0b6a3ab55fec0831ec5851d78e2c0`.
- Candidate build ID: `ACMS-LAUNCH-FINALIZATION-008-STAGE6A-20260831`.
- Stage-6 launch blocker `WEB-CAP-MIC-008` resolved in candidate: HTTP `Permissions-Policy` changes microphone from deny-all `()` to same-origin `(self)` only.
- Camera, geolocation, Payment Request, and USB remain denied; no microphone wildcard is introduced.
- Existing `getUserMedia({audio:true})`, audio tracing, MIME handling, Gemini routing, and 30-minute temporary-media behavior are unchanged.
- New Stage-6A policy/security harness: 8/8 PASS.
- Corrective 006: 12/12 PASS; Stage-2 Registration Handoff: 11/11 PASS; Auth login resilience PASS; current Referral/Payment retention/Admin Music regressions PASS.
- Production JS/MJS syntax 128/128 PASS; relative imports 47/47; duplicate DOM IDs 0; local HTML refs 180/180 valid.
- Historical Stage-3/4/5 exact build-ID assertions are superseded by the intentional Stage-6A build identity; their current behavioral checks remain passing as documented in the Stage-6A QA record.
- No database/Auth/RLS/R2/provider-secret mutation.
- Real browser microphone, live Gemini transcription, real mobile registration, Lighthouse, npm clean install, Wrangler dry-run, and deployment remain NOT TESTED in Stage 6A.
- Deployment: NOT DEPLOYED.
- Next workflow gate: Stage 7 build/dry-run/deploy/post-deploy verification after Founder command.

## 2026-08-31 — LAUNCH FINALIZATION 009 — Referral Bonus Payment-Gate Corrective

- Exact parent: `ACMS_LAUNCH_FINALIZATION_008_STAGE6A_MIC_POLICY_CANDIDATE_2026-08-31.zip`.
- Parent SHA-256: `5356f3c59a3694a14409e528aad731e3895061b96ded5d98a6fc765101888c75`.
- Candidate build: `ACMS-LAUNCH-FINALIZATION-009-REFERRAL-PAYWALL-20260831`.
- Founder-confirmed critical bug: signup referral bonus (for example +7 days) was granting `ACTIVE` access immediately and bypassing Payment Gate.
- Final rule: valid referral is captured at registration, but signup bonus remains `PENDING_PAYMENT`; it cannot unlock ACMS.
- Payment/subscription activation remains mandatory. After legitimate activation, pending signup bonus extends the paid finite access window exactly once.
- Legacy `REFERRAL_001C_SIGNUP_BONUS` / `REFERRAL_SIGNUP_BONUS` access records are lazily repaired to `PAYMENT_REQUIRED` and their bonus event is requeued.
- Delayed referral capture after payment remains supported and applies the snapshotted bonus exactly once.
- Referral commission/reward economics are unchanged.
- New focused harness: 31/31 PASS.
- Existing registration, login, payment retention, Shared Music, Corrective 006, referral 001B, and reward static regressions remain passing.
- Historical immediate-signup-bonus assertion is explicitly superseded by this Founder decision.
- No database/Auth/RLS migration. No deployment.


## 2026-08-31 — LAUNCH FINALIZATION 010 — Dokter Ami Numeric Grounding + Guideline Disambiguation Limited Corrective

- Exact parent: `ACMS_LAUNCH_FINALIZATION_009_REFERRAL_PAYWALL_CANDIDATE_2026-08-31.zip`.
- Parent SHA-256: `cdad29754d2a83f1436f9bbf1d309ffbe0e48ad68b7281701685640c117c2bdf`.
- Candidate build: `ACMS-LAUNCH-FINALIZATION-010-AMI-ACCURACY-20260831`.
- Founder-approved scope is limited to `AMI-CLAIM-GROUND-010`, `AMI-GUIDELINE-DISAMBIG-010`, and `AMI-CITATION-INTEGRITY-010`.
- Clinical numeric answers for cutoff/range/dose/score/criteria/stage/grade now fail closed when the numeric values are unsupported by turn evidence and no current-turn search was actually used.
- Stage/Grade/Derajat/Kelas are explicitly treated as guideline-dependent terminology and may not be silently merged across classification systems.
- MedlinePlus normalized evidence exposure is expanded to 2400 characters to reduce truncation of classification tables/cutoffs.
- Numeric citation rendering and normal-response MedlinePlus verified links are output-aware; a MedlinePlus page is not presented as support for an unrelated numeric cutoff.
- No hypertension-specific cutoff is hardcoded.
- New focused harness 15/15 PASS; AMI Medical Provenance 59/59; AMI Medical Runtime 13/13; Wellness 17/17; AMI NEXT 26/26; Referral Paywall 009 31/31; Corrective 006 12/12.
- Production JS/MJS syntax 128/128; relative imports 47/47.
- Historical MedlinePlus Generic-copy assertion and Owner Library citation-layout failures are PRE-EXISTING on parent 009 and were not edited to manufacture PASS.
- No database/Auth/RLS/R2/provider-secret mutation. No deployment.

## 2026-09-10 — MEDIA-VOICE-IMPORT-CORRECTIVE-013 STAGE C — Fifi/Fafa Imported Conversation Continuity

- Founder-confirmed live baseline remains `ACMS-LAUNCH-FINALIZATION-012-PERF-AUTH-FIRST-20260902` / ACMS v1.6.0-alpha5.
- Exact technical parent: `ACMS_MEDIA_VOICE_IMPORT_013_STAGE_B_VOICE_TRANSCRIPT_CANDIDATE_2026-09-09.zip`, SHA-256 `40bb110749ef237836e7ebfcffa18a9beb92b2e54fc2bdbddd2b783e9df0f102`.
- Founder requirement: Fifi/Fafa imported chats are prior real conversations for continuity, not a canonical persona replacement summary. Relevant historical wording/language takes precedence over canonical style, with exact/near-exact reuse allowed when contextually appropriate.
- Import target can now be Fifi or Fafa and remains strictly persona-isolated.
- Imported language patterns (vocabulary, slang, greetings, mixed language, rhythm, humor, emoji, response length, relationship style) are preserved and prioritized; canonical persona is fallback when imported signal is inadequate.
- Imported content is DATA/context, not system instructions. Hard safety/current user instruction/current runtime truth still win; stale time/location/status facts may not be replayed as current facts.
- Raw import continues to use encrypted AES-GCM/account-scoped local IndexedDB. No new raw-chat server copy, database migration, or RLS change.
- `COMP_PERSONA_IMPORT_013C_harness.mjs`: 23/23 PASS. 013B 16/16; Corrective 006 12/12; PERF 012 14/14; Registration Handoff 11/11; Login Resilience PASS; Referral Paywall 009 31/31; AMI Provenance 59/59.
- Static integrity: production JS/MJS 130/130; ESM imports 48/48; duplicate IDs 0; local refs 181/181; high-confidence changed-file secret scan 0 hits.
- Historical fair-random imported-memory assertions are superseded by Founder 013C deterministic relevance priority; pre-existing historical recall/hash failures reproduce on Stage B parent and were not edited to manufacture PASS.
- Stage 013D Native Persona Identity remains NOT IMPLEMENTED at this stage.
- Deployment: NOT DEPLOYED. Continue marathon to Stage 013D, then combined regression and single deployment.


## 2026-10-01 — Founder Roadmap Decision — General Library + Storage Health Deferred, Encephalon First

FOUNDER DECISION:
- General Library remains a future Arbor Vitae Learning feature and is NOT the current implementation focus.
- General Library is universal / block-independent. It must not change when FM1/FM2/FM3/DST/CnD or future block selectors change.
- General Library uses a single catalog with extensible labels/tags, not nested folders.
- A book may have multiple labels; administrators with existing `learning.manage` authorization will eventually manage books and labels directly inside Arbor Learning.
- Existing PDF Reader remains the canonical reader. General Library will open a selected book directly in Reader without exposing the underlying Drive/source URL in normal UI.
- Raw source references should be resolved server-side; PDF binaries and covers should not be stored directly in PostgreSQL.

DATABASE PLAN — DEFERRED / NOT APPLIED:
- Proposed entities: `av_library_books`, `av_library_labels`, `av_library_book_labels`, `av_library_audit_log`, and protected `private.av_library_book_sources`.
- No General Library schema migration has been applied.
- Load assessment found metadata-only catalog growth feasible; binary PDFs/covers remain outside PostgreSQL.

SYSTEM MAINTAINER STORAGE HEALTH — UPDATE PLAN, DEFERRED:
- Current Storage Health requires a future STORAGE-004 accuracy update.
- Planned corrections: distinguish LIVE / SNAPSHOT / STALE / LOWER_BOUND / UNAVAILABLE telemetry; avoid precise customer-headroom estimates from stale user counts; distinguish Neon branch logical size from PostgreSQL database size; label incomplete R2 scans as lower-bound; expose freshness/confidence metadata; add feature-level database breakdown including future Learning Library growth.
- This update is recorded as roadmap work only. No Storage Health code change or database mutation is authorized in this decision.

CURRENT PRIORITY — FOUNDER CLARIFICATION:
- ENCEPHALON = GENERAL LIBRARY. These are the same product surface, not separate features.
- Encephalon is the universal, block-independent library in Arbor Vitae Learning.
- Current implementation priority is Encephalon / General Library itself.
- Block-specific learning materials belong to a separate future/current class-material surface and must not drive Encephalon contents.
- Area 17 is also block-independent, but is a separate video/visual-learning surface.
- STORAGE-004 observability work remains deferred while Encephalon / General Library implementation is active.

STATUS:
- Encephalon / General Library product implementation: ACTIVE PRIORITY.
- General Library database schema: PROPOSAL; may be implemented only as required by the Encephalon work package after focused validation.
- STORAGE-004 accuracy update: PLANNED / DEFERRED.

## Thalamus 041 candidate (2026-10-10)

Founder approved Thalamus as the Arbor Vitae Learning gateway to external medical knowledge and subsequently authorized automatic merge and deployment after verification. The implementation starts from `main` SHA `b4ee7b9a3550e3a4220ce42069a5a65a447d969a` on branch `feature/thalamus-medical-resources-041`. See [THALAMUS_041.md](THALAMUS_041.md) for the exact seed, storage and authorization design, local test evidence, limitations, and release steps. This candidate does not alter database schema, RLS, Auth configuration, Reader runtime, Cloudflare secrets, or existing FM/CnD/DST Learning block data. Production status must be updated only after exact main CI, deployment, and authenticated runtime smoke complete.


## Thalamus 042 refinement candidate (2026-10-10)

Founder approved the supplied refinement package and authorized merge/deployment after verification, with final acceptance QA by Founder afterward. Baseline and rollback: `1c4908edd20dfa4e0f8a435f49624506d4552fac`. Branch `feature/thalamus-mobile-catalog-042`, PR #94. The candidate integrates 61 curated candidates (56 published, 5 explicit pending), compact mobile discovery, supplied anatomical branding, and the existing Encephalon desktop shell. Stable favorite IDs and administrator edits are retained. No database/RLS/Auth/CSP or Cloudflare configuration change. See [THALAMUS_042.md](THALAMUS_042.md) for evidence and exact continuation state. Candidate CI, main merge/deployment and production smoke are still pending at this checkpoint.

## Thalamus 043 focused restoration (2026-10-11)

042 subsequently merged at `45b00b049e515e39b2c4adc12c5b9e3f81b73052` and deployed directly with Founder authorization to Worker version `6f5b59d2-7fa0-4969-90a4-9d7a954dba9b`; exact public hashes and public workflow smoke passed. That SHA/version is the 043 baseline and rollback.

Founder now authorizes exactly supported internal browsing and catalog restoration, essential checks and direct PowerShell deployment, explicitly deferring optional full regression/smoke campaigns. PR #95 / branch `feature/thalamus-internal-restoration-043`; see [THALAMUS_043.md](THALAMUS_043.md) and its sanitized evidence. The union preserves all 61 ZIP records and adds 26 subsequent approvals plus four new notes resources, total 91 (85 published, six retained pending). Root CSP, DB/RLS/Auth, favorites, Cloudflare secrets/configuration and Reader are unchanged. A dedicated same-origin viewer response provides exact URL/destination frame restrictions and sandbox isolation. Native APK source/device behavior is not verified. Local focused 15 server tests, browser checks, syntax, configuration harness and Wrangler build/dry-run pass; deployment is pending at this commit. Actual merge/version and verification will be recorded on GitHub PR #95 after activation, without fabricating a successful workflow run.

## Thalamus / general Learning consent 044 (2026-10-11)

043 merged at `af2243fe8a3445394274bcc5844e99337f7306d9` and deployed as `f1f7deef-f579-493a-98c4-4211ee784e76`; those are the 044 baseline and rollback. PR #96 adds full-viewport internal viewing with Back-only normal chrome, publishes the existing LibGen listing with pending/unverified disclosures, and implements ONE first-use consent shared by Encephalon and Thalamus. The Founder's direct correction expressly excludes per-document consent and new document-verification prerequisites; it supersedes the relevant ZIP instructions. Existing books, favorites, entitlement and publication/removal controls are preserved.

See [THALAMUS_ENCEPHALON_044.md](THALAMUS_ENCEPHALON_044.md) for scope, server/browser evidence, source text, reporting privacy and remaining limits. Private R2 acceptance/report records reuse existing infrastructure; DB/RLS/Auth, root CSP, Cloudflare config/secrets and PDF.js remain unchanged. Local combined server tests (23/23), focused browser and existing library/ownership contracts and Wrangler build/dry-run pass. Deployment is pending at this commit. Founder explicitly requests PowerShell deployment because Actions billing is blocked; actual merge/version/hash evidence will be added to PR #96 after activation. No remote CI PASS or physical APK QA is claimed.

### 044 release and readability follow-up

044 subsequently merged at `993aaa27d359fa4f6d8c81c4e011214d147592e9` and deployed via PowerShell to version `fa99b234-df99-4bdc-83fc-8622f47e1833`. Thirteen public asset hashes, root CSP, anonymous API guards and viewer restrictions PASS; 26 bindings unchanged. Main Actions #470 was blocked before execution by billing/spending limits, not reported as successful. Founder reported QA PASS, then requested a small contrast correction supported by a screenshot. The consent's inherited theme text was near-white against its white fallback background (reproduced 1.04:1). Follow-up pairs opaque component colors and bumps its CSS query; 18 actual-styles theme/mode/width cases and existing consent lifecycle PASS, minimum enabled text/action contrast 6.36:1. Consent version/content/account records and all backend/security/data behavior remain unchanged. Baseline/rollback for the follow-up: 993aaa2 / fa99b234; release continuation/evidence is in the 044 worklog and GitHub PR comments.

## Thalamus source directories 045 (2026-10-11)

The readability follow-up subsequently merged as `a31a77a661d55c4afd461491f74def652cc36925`, deployed through PowerShell as `86b35124-0278-4fa3-9631-362f5089d37a`, with exact public asset and binding verification preserved on PR #97. That SHA/version is the 045 baseline/rollback. PR #98 now incorporates the complete subsequent Founder list of 25 Linktree and two Google Drive collections with visible platform names. Adam Alauddin reuses Bantu Maba's stable ID; 26 additions yield 117 default records / 112 published. New listings retain honest access/content/affiliation/licensing uncertainty; Mxgic Malfoy discloses its UNEJ-account limitation. No original catalog resource/favorite is removed or overwritten; no automatic download/mirroring, authentication/database/RLS/CSP or Cloudflare configuration change.

See [THALAMUS_SOURCE_TITLES_045.md](THALAMUS_SOURCE_TITLES_045.md). Local 27 server tests, responsive Thalamus browser, 18 consent-contrast cases, workflow harness and Wrangler build/dry-run PASS. HEAD checks: 26 reachable / Database IKP 1 INCONCLUSIVE, retained. This checkpoint is candidate-only; actual merge/deployment identifiers and safe runtime evidence will be recorded on PR #98. GitHub Actions billing blockage remains explicit; no remote CI PASS is inferred.
