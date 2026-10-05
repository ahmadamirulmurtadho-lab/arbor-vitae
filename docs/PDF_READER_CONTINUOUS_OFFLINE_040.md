# Canonical PDF Reader 040: continuous scroll and offline recovery

## Continuation checkpoint

- Branch: `feature/pdf-reader-continuous-offline-040`.
- PR: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/91 (Draft).
- Current candidate: the GitHub PR head; this first commit contains the plan only.
- Last completed milestone: 040A `a704181`, 040B `84510c4`; 040C stage-aware recovery and regression reconciliation locally tested, candidate CI next.
- Tests: `PDF_CONTINUOUS_OFFLINE_040_baseline.cjs` PASS (baseline behavior assertions). Sanitized evidence: `docs/PDF_READER_040_BASELINE_REPRODUCTION.json`. Reader 039 results below are inherited release evidence, not new 040 tests.
- Active blocker: none at this checkpoint. Merge/deploy prohibited until all new and existing gates pass.
- Next exact action: fetch PR #91 exact-head workflow runs; require combined CI, Document Reader and ARCH-LB05 green. During CI, extend deterministic mobile-touch/rapid-scroll/storage-contention coverage and prepare authenticated candidate QA using public JS/CSS overlay only; no credentials or private PDF contents exported. Do not merge until all required runtime/gates pass.

## Verified baseline and rollback

Main fetched and GitHub main ref independently verified on 2026-10-05:
`b5b178f52051874f715e88323253d56f14659253`.
Production version supplied by Founder: `6548dd41-1555-4d2a-bde6-704827dc68d2`.
Live: https://acms-companion-neon-preview.acmsreports.workers.dev/.
Immediate pre-040 rollback candidate: the baseline SHA above, through the existing pipeline.
Historical rollback retained: `d701c4deded8ae08deb7f543d13b43d03d4cc9a6`.

Reader 039A/B/C/D, UX-PDF-055, same-origin JPX decoder, CI #433 and focused Abbas production smoke previously passed. This package preserves that implementation and does not repeat the old audit.

## Current user evidence

User supplied this privacy-safe diagnosis from another device/session:

```text
AVPDF039C|reader=ARBOR-DOCUMENT-READER-033|diag=PDF-READER-RELIABILITY-039A|stage=PAGE_RENDER|result=TIMEOUT|elapsed_ms=90006|bytes=123789473|page=1|code=LIBRARY_FIRST_PAGE_TIMEOUT|name=ERROR
```

Classification: **VERIFIED_CURRENT_FAILURE (user observed), TIMEOUT_POLICY_FAILURE**.
The document reached page render but did not finish within the 90-second hard budget.
PDF corruption, Cloudflare causality and browser OOM remain INCONCLUSIVE; there is no causal evidence for them. Earlier Abbas success does not invalidate this later timeout. No timeout increase is planned.

## Implementation plan and acceptance

1. Deterministic baseline reproductions, with sanitized JSON evidence in docs.
2. 040A: vertically stacked page shells with native scrolling; viewport-driven bounded rendering, cancellation and release. Preserve horizontal mode, active-page toolbar, jump, zoom anchor, text/search, fullscreen, keyboard and close. First page success requires active generation paint. Cache ceilings remain 48 MiB mobile/low-memory and 96 MiB desktop; account for displayed canvases as well as cache.
3. 040B: reuse chunked OPFS store and PDFDataRangeTransport. Start offline saving once safe content size is known, independently of first-page render. Pause/resume/cancel, resumable failures, quota/persistence feedback and completed offline open remain available. Never assemble the whole file in RAM. Bound network concurrency and measure contention.
4. 040C: stage-aware retry/offline/back actions. PAGE_RENDER timeout says processing was too slow, without calling the PDF corrupt or promising faster decoding offline. Whole-file RAM recovery remains secondary, explicit-consent only, and absent above the unchanged approximately 100 MiB safety ceiling. Abbas is 123789473 bytes and is ineligible for full-buffer RAM recovery.
5. Focused synthetic tests at 360/390 px and desktop, scroll responsiveness/cache/network measurements, 20 render-race iterations, and all inherited Reader, ecosystem, dry-run and benchmark gates. No assertion bypass.
6. Candidate CI and authenticated candidate QA, clean expected-head merge, main CI and existing production pipeline, public assets and authenticated production smoke. Roll back on actual deployment/runtime failure. Finance/Companion manual inspection remains Founder-deferred; automated regressions remain required.

## UI direction and decisions

Design read: a reading surface for Arbor Vitae learners, using the existing Reader visual identity; ENERGY 1 / RHYTHM 1 / MOTION 1. Native content movement is functional scrolling, not a decorative animation.
Colors and fonts remain the existing product tokens for identity and readability. Vertical spacing separates pages and keeps the document the focal point. Existing toolbar patterns are reused for familiar navigation. Copy uses Indonesian actions and distinguishes device storage from RAM. Antislop applies DURING per repository Founder decision; delivery gate still required.

## Security, data and privacy constraints

PDF.js remains pinned at 5.6.205. The known CVE-2026-16633 affected-version limitation is retained for a separate controlled upgrade; strict CSP remains unchanged. No unsafe-eval, wasm-unsafe-eval or new remote PDF scripts. No database, RLS, Auth, secrets, Cloudflare environment, hosting or framework changes.

OPFS is browser/device storage; rendering still needs bounded RAM for chunks, decoder, canvas and text layer. R2 is object storage. Reader streamAttempts/streamRetries count document-load attempts, not HTTP Range requests.

Do not commit/log tokens, auth headers, private locators, Drive/R2 identifiers, book/user IDs, PDF text/content or private PDF screenshots. Runtime evidence contains only safe timings, bytes, numeric page/canvas/cache counts, storage state, diagnostic stage and result. Preserve historical documentation.

## Gate ledger

040 baseline reproduction / continuous desktop / mobile 360 / mobile 390 / virtualization / zoom / search / first-paint resize / pre-first-page offline / OPFS lifecycle / stage-aware UX / privacy: **NOT RUN**.

039A/B/C/D / UX-PDF-055 / JPX / offline Reader / desktop library / first-render performance / cover / Companion / SQL / Admin fee / syntax / secret and oversized guards / Wrangler dry-run / Document Reader benchmark / ARCH-LB05 sparse 100/350/700 MiB and 1 GiB: **NOT RUN for 040**.

Candidate authenticated Abbas/control/text-book: **UNTESTED for 040**. Ganong and Dorland: **UNTESTED for 040**, Dorland optional. Deployment and new production smoke: **NOT RUN**.

## Changed files and milestones

Baseline milestone: this document only. Runtime unchanged. Push after every stable milestone and update this checkpoint with exact next action, test results and workflow links.

Reproduction milestone: `tests/PDF_CONTINUOUS_OFFLINE_040_baseline.cjs` and `docs/PDF_READER_040_BASELINE_REPRODUCTION.json`. Runtime still unchanged. Native boundary wheel is prevented and page 1 is replaced with page 2 while only one canvas exists. Offline click during a hung first render starts zero downloads and displays the queued message. Accelerated test-only hard deadline produces PAGE_RENDER timeout with no failure offline action. These are synthetic contract fixtures, not a new real-book measurement.

040A milestone: Reader JS/CSS plus `tests/PDF_CONTINUOUS_SCROLL_040_browser.cjs`. Sixty lightweight page shells, native browser wheel/touch permissions, dominant viewport page plus two neighbors, distant canvas/text release, three cache entries maximum. Raster cap includes displayed canvases and cache; per-page resolution reserves staging headroom within existing 48/96 MiB ceilings. Page-relative zoom anchor, immediate placeholder jump, retained horizontal path and document-scoped first-paint waiter. PASS locally: 360/390/1280 px wheel through page 3, toolbar, jump 38, zoom anchor, jump 55/offscreen release/cache bounds/close; JPX strict CSP, missing-decoder failure, valid blank and hidden optional content; one full 31.5 s forced-resize 039 iteration. Twenty repetitions and full regression remain required. Performance JSON is synthetic browser measurement, not a physical-device FPS promise. Actual touch gestures, search/real text, background error UX and complete gates remain pending.

040B milestone: Reader no longer queues offline until paint or pauses it on render reset/close. Known safe size gates the action; streaming info refresh enables it. Download and its durable chunks survive render cancellation; explicit pause/cancel remain store operations. Existing store keeps sequential 16 MiB requests, now rechecks quota between chunks and yields briefly for controls/rendering. Status reads do not remove a newer manifest after awaiting an older OPFS read. Explicit completed-copy open and truthful persistence/quota feedback added. Stage-aware controls are prepared; dedicated recovery QA remains next.

PASS: `PDF_OFFLINE_BEFORE_PAINT_040_browser.cjs` uses real Chromium OPFS with synthetic bytes. A hung first page commits 16 MiB before first paint, pauses and resumes the remaining 4 MiB; completed 20 MiB copy opens with PDFDataRangeTransport and only 65536-byte initial file read. A 120 MiB save begins before paint, continues after Reader close, pauses, then explicit cancellation cleans all partial data. Injected transport failure retains 16 MiB and resumes. Insufficient quota produces the correct message and zero committed bytes. No full-buffer fetch. Existing `ENCEPHALON_OFFLINE_BOOKS_001_runtime.mjs` and `READER_UX_033_browser.cjs` PASS (54 assertions, including selection/native text). The former queued UX assertion is replaced because deterministic pre-change evidence proves it conflicts with the authorized 040 behavior. Browser test storage is isolated and cleaned; no customer/server data changed. See `PDF_READER_040_OPFS_SYNTHETIC.json`.

040C milestone: dedicated timeout fixture PASS for Abbas-sized PAGE_RENDER timeout, offline action, same parsed-document re-render without another document load, zero full-buffer and privacy; transport failure exposes offline/retry/back and oversized full-buffer remains absent. Full-buffer button is secondary to offline in consent recovery. A global abortable offline chunk semaphore permits one active offline range request across books; pending downloads can pause/cancel without waiting for another book's transport. Per-chunk quota and event-loop yielding retained.

Additional local PASS: UX-PDF-055 consent/privacy/back/retry/oversized/unknown-size/200% text and 360/390/1440 layout/contrast; Document Reader benchmark native text, fuzzy search/highlight, zoom, horizontal mode, continuous wheel, scan/OCR; desktop library/OPFS at 390/768/1440; first-render performance fixture; core regression gates. A source-contract assertion now includes the intentional early offline UI refresh after safe content-info, with load-order/retry assertions otherwise preserved. First-render and benchmark assertions now verify viewport neighbors/native scroll instead of eager ten-page prefetch/boundary flip, because the new behavior is explicitly authorized and pre-change reproduction is committed.

Virtualization refinement: include all intersecting page shells plus bounded neighbors, up to seven displayed/cache surfaces at reduced zoom. Three alone omitted a partially visible next page. Resolution now reserves eighteen surface slots (display, cache, staging/bitmap creation) within unchanged 48/96 MiB raster budgets. Distant surfaces are released immediately on viewport activation and global canvas pixels cleared on reset. Normal-size fixtures have three or four active surfaces. Updated synthetic scroll suite PASS at 360/390/1280. Earlier three-surface measurement JSON is historical to the 040A commit, not the final implementation measurement. Actual decoder allocations are outside the raster counter and are not claimed as measured total browser memory.

Cache-busting query `continuous=040` added to Reader JS/CSS and offline store in HTML, so previously cached 039 assets do not mix with 040. No PDF.js runtime upgrade or CSP change. CI now explicitly runs the three 040 browser gates; ARCH-LB05 is triggered by Reader/store changes. Full exact-head CI, twenty race iterations, extended touch/contention coverage, authenticated candidate and production QA are still pending.

Release status: **CANDIDATE ONLY / NOT READY FOR PRODUCTION**.
