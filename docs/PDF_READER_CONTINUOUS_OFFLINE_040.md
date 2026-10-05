# Canonical PDF Reader 040: continuous scroll and offline recovery

## Continuation checkpoint — REL-PDF-040-01C Evidence Canonicalization

- Branch: `feature/pdf-reader-continuous-offline-040`.
- PR: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/91 (Draft).
- Runtime code candidate verified before documentation-only canonicalization: `87a1ba83c9b108c739503a72d79558820cad0dab`.
- Production/main baseline and immediate rollback: `b5b178f52051874f715e88323253d56f14659253`.
- Exact runtime-code candidate gates PASS: combined Arbor Vitae CI/CD #442, Document Reader #267 and ARCH-LB05 #18. Combined CI includes 040/039/055/JPX, twenty real 31.5 s render-race iterations, real-duration 90 s hung-render coverage, core/SQL/Companion/library/cover/Admin and Wrangler production dry-run. Draft-PR production deployment was correctly skipped.
- Authenticated candidate large-book runtime is PARTIAL PASS: first page became visible in approximately 37 s; offline saving began before first paint and committed one 16 MiB chunk before pause; the >100 MiB file did not expose whole-file RAM recovery; native continuous scrolling painted pages 1, 2, 3 and 38 on desktop and responsive 360/390 layouts; active canvas remained bounded and zoom anchor was preserved.
- Physical-device touch remains **UNVERIFIED**. Synthetic Chromium/CDP touch is PASS but is not represented as physical-device evidence.
- Authenticated small/control-book full OPFS complete/reopen lifecycle remains **PARTIAL / NOT RECORDED as real-session evidence** even though the exact-head real-browser OPFS fixture passes pre-paint save, pause/resume, complete, local-range reopen, interrupted resume, quota handling, cleanup and owner isolation.
- Final cleanup of the authenticated large-book partial copy is **UNVERIFIED** in the retained runtime evidence.
- Sanitized structured evidence: `docs/PDF_READER_040_AUTHENTICATED_CANDIDATE_QA.json`. It records no credentials, auth tokens, private source locators, PDF content/text, private screenshots, book IDs or user IDs.
- Release status remains **CANDIDATE ONLY / NOT READY FOR PRODUCTION**. No Reader 040 merge or production deployment has occurred.
- Because this canonicalization adds documentation-only commits, the PR head after this checkpoint is not the runtime-code SHA above. `REL-PDF-040-01D` must resolve the new exact PR head and re-run all required final-head release gates before any merge.

Next exact action: `REL-PDF-040-01D — Final Candidate Gate`. Resolve PR #91 exact head after these documentation commits, verify main has not moved incompatibly, run/require combined CI + Document Reader + ARCH-LB05 on that exact head, and keep merge/deploy blocked on any failed gate. Do not rewrite Reader code merely to close evidence gaps.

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

040 baseline reproduction / continuous desktop / mobile 360 / mobile 390 / native touch / rapid-scroll cancellation / virtualization / zoom / pre-first-page offline / OPFS lifecycle / stage-aware UX / privacy: **PASS locally** (synthetic fixtures). Native text/search remains PASS in the Document Reader benchmark. One real-duration forced-resize iteration PASS locally; twenty iterations remain required on the combined candidate CI.

Local PASS: UX-PDF-055, JPX, offline Reader, desktop library, first-render performance, full core (including Admin fee harness). Exact-head GitHub PASS on `59ca42e`: Document Reader benchmark #263, ARCH-LB05 #14 including sparse 100/350/700 MiB and 1 GiB. CI #438 syntax/secret/oversized/runtime setup PASS, core FAIL at stale asset contract; downstream gates did not run. All remaining combined CI gates must pass on the corrected head; no earlier pass substitutes for them.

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

## Extended measurement and CI reconciliation checkpoint

CI #438 ([run 37253133903](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37253133903)) failed because the Reader source contract expected `library=009`, while shipped HTML now has `library=010&continuous=040`. The contract now asserts the exact shipped version. The same outdated `library=009` production-smoke assertion was found before deployment and updated, with a new harness checking every Reader/offline HTML cache version against both the smoke assertion and fetched asset. No assertion was removed; no runtime failure was hidden.

Benchmarks on `59ca42e`: Document Reader #263 [run 37253133894](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37253133894) PASS; ARCH-LB05 #14 [run 37253133893](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37253133893) PASS.

Extended continuous-scroll evidence: `docs/PDF_READER_040_SCROLL_EXTENDED_SYNTHETIC.json`. Real CDP touch gestures scroll natively at 360/390. A visible page deliberately renders for 700 ms; a jump changes the viewport immediately (10/12/10 ms at 360/390/1280), before paint completes (711/722/717 ms). Rapid second jump cancels stale renders (2/2/1). Three or four canvases remain active, distant page canvas absent, raster counters 5.4–6.3 MiB below unchanged 48/96 MiB ceilings. Frame p95 approximately 16.7–16.8 ms in this headless synthetic run; this is not a physical-device or real-book FPS guarantee.

Extended OPFS evidence: `docs/PDF_READER_040_OPFS_EXTENDED_SYNTHETIC.json`. One offline Range request active across two books; cancellation removes a queued download without waiting for another held request. Quota exhaustion during a 48 MiB save retains 32 MiB durably and resumes the final 16 MiB after quota is restored. Initial quota failure commits zero bytes. Transport interruption, nonpersistent-storage copy, close-independent download, explicit cancellation cleanup and completed 64 KiB initial local range open all PASS. No whole-file fetch or ArrayBuffer.

Additional runtime changes in this checkpoint: background pre-render is suppressed while the retained failed opening document has no painted first page; actual QuotaExceededError is mapped to storage-insufficient feedback. Tests now use bounded polling that awaits asynchronous OPFS status, so a pending Promise cannot falsely satisfy the state assertion. Full local core regression and stage-aware browser test rerun PASS.

Next exact gate: fetch workflow runs for the new PR head, inspect any failed assertion rather than retrying blindly, wait for all required gates, then perform authenticated candidate QA. Main still `b5b178f52051874f715e88323253d56f14659253`; no 040 merge or deploy has occurred.

## Native-position regression discovered before release

Code review identified another native-scroll interaction and a deterministic 390 px test confirmed it before the fix: a 700 ms pending page render restored its old stage-position snapshot after a subsequent native wheel input, rewinding the viewport by exactly 65 px. Classification CONFIRMED; synthetic fixture only, no real-book claim. The foreground render now jumps before awaiting work and leaves ongoing native scrolling alone after paint. Explicit zoom anchors and horizontal-mode positioning remain supported. Updated 360/390/1280 suites PASS with 0 px rewind, 11/12/14 ms placeholder input and approximately 0.8 s deliberately slow painted completion. Reader UX (54 assertions), text/search/horizontal benchmark and one real 31.5 s forced-resize iteration rerun PASS. Wrangler local production dry-run exits 0; its restricted local log destination emitted a permission warning, so GitHub's clean dry-run remains the release gate.

Evidence JSON is updated to this regression-tested run. Current exact-head combined CI and authenticated QA are still required; production unchanged.

CI #439 [run 37254001302](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37254001302) on `b82c325` passed syntax, guards, full core, SQL, Companion and production PDF.js probe, then failed waiting for first-render cache neighbors. Investigation found that its minimal legacy HTML omitted the actual continuous page-shell CSS, so neighbor text layers could alter fixture geometry. The fixture now loads the production Reader CSS and uses the real stage class; fixed synthetic viewport dimensions are explicit. Its bounded-neighbor assertion waits for all wanted pages, includes a partially visible page and its neighbor, rejects nonviewport cache entries, keeps the seven-surface/raster ceiling, and checks page 2 remains active. Local rerun PASS. The previous fixed three-entry snapshot was timing dependent once partially visible neighbors became supported; the ten-page eager-render behavior remains forbidden. No timeout ceiling was increased and no failed assertion was discarded.

Document Reader #264 [run 37254001290](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37254001290) and ARCH-LB05 #15 [run 37254001244](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37254001244) PASS on `b82c325`. All three workflows must be checked again on the next exact head.

## Independent download owner isolation

A synthetic session-replacement test reproduced three foreign-owner manifest writes during an in-flight background download before this correction. The previous store resolved the current user again after asynchronous work; allowing downloads to outlive Reader close made this lifecycle boundary relevant. Classification CONFIRMED for the fixture, not a claim about a customer incident.

The store now binds each download, OPFS handle and manifest mutation to the owner captured at start. A changed/unavailable session stops further chunks and retains the original owner's durable partial as paused; old-owner progress events are suppressed, and a replacement owner cannot inspect, pause, remove or adopt the other owner's active task. Status/open/remove operations also capture ownership across awaits. Auth code and RLS are unchanged. A held transport may settle before the session change is noticed; no subsequent chunk or foreign manifest write is allowed.

PASS: real-browser OPFS test reports zero foreign writes, no third Range request, original owner's 16 MiB partial retained as paused, replacement-owner state none, explicit cleanup, plus every earlier storage lifecycle case. Existing offline store regression also PASS. See updated extended OPFS JSON. Candidate `898f806` benchmarks Document Reader #265 [run 37255054319](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37255054319) and ARCH-LB05 #16 [run 37255054504](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37255054504) PASS. CI #440 [run 37255054309](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37255054309) reached Reader UX after preceding gates passed; this store correction requires a new exact-head combined run.

Next exact action: push this stable correction, fetch PR #91 head and its three workflow results, wait for all required gates, then authenticated candidate QA. Main/production still b5; merge and deploy remain prohibited until gates/runtime pass.

## Per-page native text regression

The real PDF.js synthetic text fixture reproduced an empty text layer on previously active page 1 after scrolling to page 2. Activation cleared the previous global text layer rather than the destination neighbor layer; cached destination text could also be rendered twice. The fix preserves completed neighbor text, rebuilds interrupted/empty neighbor text from the cached surface, and clears only the newly active layer before rendering it. The benchmark now asserts every rendered page retains text and each span box is unique. After-fix counts are page 1: 5/5, page 2: 2/2, page 3: 2/2 (spans/unique boxes). Reader UX 54 assertions and search/highlight/OCR/horizontal benchmark PASS. Continuous suite now PASS at all three widths after the input investigation below. Evidence contains numeric counts only in `docs/PDF_READER_040_TEXT_SYNTHETIC.json`; no PDF text is committed there.

Reusable public deployment verification is now `node scripts/verify-reader-public-release.mjs <EXACT_40_CHARACTER_MAIN_SHA>`. It compares live index, Reader JS/CSS, offline store and app.js hashes with the specified Git commit; verifies strict CSP and the same-origin decoder's HTTP 200, 451777 bytes and pinned SHA-256. Running it against b5 confirms production remains the existing baseline. It reads only anonymous public assets, never credentials or books. After deploy run it against the actual merge SHA and commit its sanitized JSON to docs.

No 040 authenticated candidate or production PASS is claimed yet. The next pushed head must complete all three CI workflows before candidate QA.

## Mixed-input fixture investigation and bounded-hang reconciliation

During repeated mobile testing, a wheel immediately after a synthetic touch fling intermittently failed to move the native scroller. Instrumentation confirmed the wheel reached the stage without preventDefault; 90 animation frames held the same position, and the only scrollTop setter call was the test's initial jump. Reader code did not restore or overwrite that input. Browser/compositor cause remains INCONCLUSIVE; it is not labeled an unexplained flaky Reader failure. The pan test now ends with a stationary finger before lift, separating its fling from the following independent wheel/cancellation scenario. Every original scroll assertion remains, including 65 px native movement during pending paint and zero rewind afterward. Eight consecutive 390 px runs and a complete 360/390/1280 run PASS. This does not promise support for every mixed-input compositor edge case or physical-device FPS. Diagnostic tracing remains test-only.

CI #441 [run 37255598250](https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/37255598250) on `59a7513` passed the three 040 suites, 039A/C diagnostics, deadline test and all twenty 31.5 s forced-resize race iterations. It then failed the old bounded-hang assertion that pdfLoaded must become false. In 040, a parsed document is intentionally retained for render-only retry, proven by the stage recovery test's unchanged document-load count. The assertion now requires the parsed document to remain, while opening result is false, firstPageVisible false, opening false, zero shells/canvases, canvas/spinner hidden, TIMEOUT_POLICY_FAILURE and usable offline/render-retry controls. The same real 90 s ceiling and immediate error/cancel assertions remain. No deadline was extended and no false paint was accepted. A fresh full exact-head run remains required.

The local real-duration 90 s test PASS after using production Reader CSS/stage class. The fixture's old `#learningDocumentCanvas{display:block}` had overridden the browser's default hidden styling; actual `.learning-document-stage canvas[hidden]` is explicitly display:none. This strengthened visible-state assertion now exercises shipped CSS rather than treating a hidden attribute as visual proof. Remaining 039 parse-budget/consent/JPX/normalization and final main deployment gates must still run in CI.
