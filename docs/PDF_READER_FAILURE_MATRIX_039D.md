# PDF Reader failure matrix: 040 continuation

2026-10-05: Reader 039 is deployed at main `b5b178f52051874f715e88323253d56f14659253`. Historical candidate and failure entries below remain preserved. Work package 040 is Draft PR #91 and is not yet deployed.

New user-observed Abbas runtime: 123789473 bytes, page 1, PAGE_RENDER / TIMEOUT, elapsed 90006 ms, LIBRARY_FIRST_PAGE_TIMEOUT. Classification **VERIFIED_CURRENT_FAILURE (user observed), TIMEOUT_POLICY_FAILURE**. This does not establish PDF corruption, Cloudflare transport causality or browser OOM, and coexists with earlier focused production success. Native continuous scrolling and chunked offline-first recovery are the authorized 040 response; no hard-timeout increase.

No new authenticated 040 real-book results yet. Abbas/control/text book: UNTESTED for this candidate. Ganong: UNTESTED for 040. Dorland: INCONCLUSIVE in cause historically, optional and UNTESTED for this release. Sanitized synthetic/runtime evidence and exact continuation actions are maintained in `PDF_READER_CONTINUOUS_OFFLINE_040.md`; streamAttempts/streamRetries remain document-load attempts, never HTTP Range counts.

---

# PDF Reader Reliability 039D — Real-Book Failure Matrix

Status: **CANDIDATE RUNTIME TESTED / RELEASE GATES PENDING**

## Authenticated candidate runtime update, 2026-10-04

### Abbas white-page decoder investigation

Founder reported Imunologi Dasar Abbas displaying only white. The untouched production baseline and the prior combined candidate both reproduced this: page 38 had 266 native text spans but zero non-white pixels among 40808 opaque sampled pixels. The candidate page 1 also reported SUCCESS despite an all-white canvas. This is VERIFIED_CURRENT_FAILURE, not evidence of a corrupted source.

A test-only fake-worker probe exposed the actual pinned PDF.js warnings: missing `wasmUrl`, an invalid `nullopenjpeg_nowasm_fallback.js` import, and OpenJPEG initialization failure. The valid synthetic JPEG2000 fixture independently reproduced the same false success before implementation. Missing JPX decoder resources are CONFIRMED for this failure. No causal Cloudflare or browser-memory evidence was obtained.

The incremental fix bundles the same-version 5.6.205 OpenJPEG JavaScript fallback and its licenses, verifies the decoder SHA-256 during preparation, and supplies a same-origin decoder directory with `useWasm:false` to all Reader document loads, including offline. CSP remains unchanged. A pinned render adapter checks executed visible image dependencies for PDF.js's null failure result before accepting a painted page. It does not use a white-pixel heuristic: valid empty pages and hidden optional images still succeed. Missing decoder tests now fail as PAGE_RENDER / ERROR / LIBRARY_IMAGE_DECODE_FAILED and PAGE_RENDER_FAILURE.

Authenticated A/B validation retained the same 123789473-byte, 357-page Abbas PDF and normal PDF worker. Only the candidate Reader and the public pinned decoder response were supplied temporarily in the test browser. Page 1 then painted 41182 non-white samples of 42179; page 38 painted 13748 of 40808 and retained 266 native text spans. One Reader stream attempt, zero retries, no consent and no full-buffer attempt. The measured first paint at 31267 ms includes time waiting for the test decoder response and must not be treated as production performance. This establishes successful decoding for the tested pages, not whole-book integrity. See `PDF_ABBAS_DECODER_039_RUNTIME.json` and `PDF_JPX_DECODER_039.json`.

These are candidate observations, NOT DEPLOYED. CI #427 and benchmark #257 passed on predecessor `b3c9410648d099d73ac788d61013115b83a912a3`; merge was held for Abbas. The decoder candidate must pass all exact-head release gates and receive a fresh production smoke test.

### Shared first-page budget update

Code `27d13cb1c3547f2eba3916061d4e2c7396f79759` replaces the separate 25 s stream deadline with ONE 90 s budget from Reader opening to active first-page paint. The soft state appears at 30 s during loading or rendering. A retry consumes the same budget; explicit full-buffer consent starts a new bounded recovery budget. Waiting for the decision displays actionable controls with no spinner. Preflight, module and offline-operation deadlines remain bounded within this budget. Close/back also aborts the actual full-buffer fetch.

The old document-load policy was independently reproduced with a valid 31.5 s parse fixture before this change (`PDF_SLOW_DOCUMENT_LOAD_039B_BEFORE.json`). The final fixture passes slow parsing, hung parsing, pending preflight cancellation, superseded parsing, and a 60 s parse followed by hung rendering that terminates at 90 s total, rather than 150 s (`PDF_SLOW_DOCUMENT_LOAD_039B_AFTER.json`). Existing assertions were retained. An authenticated Ganong 25-to-90 s test-only experiment painted at 48789 ms without full buffer. With the shared-budget implementation Ganong painted at 60575 ms and Advanced Trauma at 44379 ms, one stream attempt each, no consent/full fetch. See `PDF_READER_GANONG_LOAD_POLICY_EXPERIMENT_039.json` and `PDF_READER_GANONG_SHARED_BUDGET_039B.json`. These are temporary-candidate observations, not deployed runtime claims.

Final shared-budget Dorland did not paint: its one stream load terminated at 90005 ms and displayed the safety decision with spinner hidden. The 297284065-byte PDF had no full-buffer option and no full-buffer attempt; Back completed cancellation. This is VERIFIED_CURRENT_FAILURE for bounded opening and PASS for oversized safety. Root cause remains INCONCLUSIVE; the existing large-book limitation also occurred on the unchanged baseline. See `PDF_DORLAND_SHARED_BUDGET_039B.json`. No uncontrolled >100 MiB fetch was introduced.

The table immediately below preserves the earlier render-only 039B / 25 s document-load observations. Deployment results will be recorded separately when verified.

Founder supplied a browser session directly. No credentials were copied into the repository, CI, chat, or evidence. These tests used the production backend with a temporary candidate Reader overlay in one browser tab, not a deployed candidate. The original DOM was preserved; the existing mobile-toolbar initializer was reused to avoid duplicate observers. A discarded earlier overlay detached controls and is not evidence of a book failure.

Detailed sanitized stage marks, diagnostic codes, device/viewport, consent decisions and observed HTTP headers are in `PDF_READER_REAL_BOOK_039_RUNTIME.json`. The table below records current candidate observations. The older sections below retain historical context and the initial pre-test state.

| Title | Current bytes | First-page result | Load attempts / retries | Consent / full buffer | Classification |
| --- | ---: | --- | --- | --- | --- |
| Kode Etik Kedokteran Indonesia | 564466 | visible at 7042 ms | 1 / 0 | neither | VERIFIED_CURRENT_SUCCESS, CONTROL |
| DENGUE GUIDELINE WHO | 1527661 | visible at 9418 ms | 1 / 0 | neither | VERIFIED_CURRENT_SUCCESS, CONTROL |
| Pemeriksaan Fisik FK UI | 2186227 | visible at 9773 ms | 1 / 0 | neither | VERIFIED_CURRENT_SUCCESS, CONTROL |
| Ganongs Review of Medical Physiology 24th Ed (1).pdf | 27113895 | visible after explicit recovery, about 27 s after click | 2 / 1 | shown / explicitly used | VERIFIED_CURRENT_SUCCESS; original stream cause INCONCLUSIVE |
| Advanced Trauma Life Support | 14754243 | visible after explicit recovery, about 10.2 s after click | 2 / 1 | shown / explicitly used | VERIFIED_CURRENT_SUCCESS; original stream cause INCONCLUSIVE |
| Kamus Dorland | 297284065 | no first page after two bounded streaming loads | 2 / 1 | safety prompt / no full buffer | VERIFIED_CURRENT_FAILURE for opening; oversized safety PASS; cause INCONCLUSIVE |

Ganong and Advanced Trauma success elapsed times include time awaiting the explicit consent decision. Their page renders themselves took about 164 ms and 142 ms. They do not reproduce the historical 44 s or >180 s first-page observations on this run. Ganong page 2 navigation, 110% zoom, native text layer (58 spans) and available OCR entry were also observed without recording document text.

Dorland also failed to display page 1 on the untouched production baseline, documented in `PDF_READER_DORLAND_BASELINE_039.json`. This establishes an observed pre-existing limitation, not its root cause. An initial candidate Dorland attempt was cancelled at about 27 s with an unobserved initiating action; that attempt is INCONCLUSIVE and is retained separately.

Provider category remains INCONCLUSIVE: requests used the authenticated same-origin proxy and private source metadata was not exported. Several measured Range responses were HTTP 206 on controls. Browser debugger events also reported ERR_ABORTED even for successfully rendered pages; those events cannot establish a transport failure. Some event buffers were truncated. Exact HTTP counts and unique delivered range bytes are therefore unavailable for those rows. No Cloudflare-causal or browser-memory-causal claim is made.

A separate final-candidate Dorland retry used a test-only fetch response/read wrapper, which retained no URL, header values or PDF data. It directly counted 2270 HTTP Range requests across two Reader loads, 516 completed ranges, 109952985 bytes read including partial/repeated reads, and 71053793 unique bytes covered by completed ranges. The non-range initial GET bodies contributed zero bytes. A separate bounded 256 KiB range probe returned HTTP 206 with exactly 262144 bytes in 739 ms. See `PDF_READER_DORLAND_RANGE_039.json`. These are measured network counts and are not `streamAttempts`. High fanout is CONTRIBUTING; structural cause, Cloudflare pressure and browser memory causality remain INCONCLUSIVE. The original broad telemetry limitation above still applies to the earlier runs.

The final matrix additionally retains at most two allowlisted `streamFailures`, with attempt, fixed stage, safe code and elapsed time, plus attempt timing marks. This preserves a failed load's evidence while the user decides on consent. These remain document-load attempts, not HTTP request counts.

## Current deterministic validation

Offline runtime validation exposed a missing size field (known local file reported as 0 bytes). Code `97f321d71cbc281426b388b9e6f48f144c18cfbd` copies only the verified local size into diagnostics/matrix, with a browser assertion against the actual OPFS fixture size. It does not add identity, content or source telemetry.

- Original race reproduced: forced resize cancels render 1, stale completion returns success around 214 ms without visible paint. See `PDF_RENDER_RACE_039_BEFORE.json`.
- Fixed original 30 s policy: 20 forced-resize repetitions correctly timed out; pre-039B slow-valid timeout evidence remains in `PDF_READER_039A_PREFIX_POLICY.json` and `PDF_RENDER_RACE_039_AFTER.json`.
- 039B policy: 30 s soft processing state, 90 s hard first-page-render ceiling; valid 31.5 s render succeeds. Twenty sequential forced-resize repetitions passed (`PDF_RENDER_RACE_039B_AFTER.json`). No arbitrary progress percentage is displayed.
- Active cancellation, cancel during grace, superseded opening, render error and canvas-paint error terminate correctly. A truly hung render fails at the 90 s ceiling (`PDF_SLOW_RECOVERY_039B_LOCAL.json`).
- 055: no full-buffer request before click, explicit recovery, retry, back, oversized/inconsistent eligibility, unknown size, sanitized matrix, 360/390/1440 widths, keyboard activation, 200% text and contrast checks pass. Consent never overrides the 100 MiB ceiling.

The earlier render-only 90 s ceiling and separate 25 s stream deadlines described in this historical run were superseded by the shared-budget update above. Full-buffer parse retains its 30 s sub-deadline within the new recovery budget. Waiting for explicit consent is a user decision state with retry/back controls, not an infinite spinner.

---

## Initial pre-runtime record (historical)

This work package separates current facts, historical stress evidence, and untested hypotheses. It does not treat Reader failure as proof of Cloudflare, browser-memory, PDF.js, or source failure without stage-specific evidence.

## Current catalog evidence

Read-only Neon catalog inspection on 2026-10-04 found **52 published books**. The following historical stress titles are still present in the current catalog:

| Book | Current catalog presence | 039D classification | Runtime result |
| --- | --- | --- | --- |
| Advanced Trauma Life Support | present | HISTORICAL_STRESS_CASE | NOT TESTED in authenticated production |
| Kamus Dorland | present | HISTORICAL_STRESS_CASE | NOT TESTED in authenticated production |
| Ganongs Review of Medical Physiology 24th Ed (1).pdf | present | HISTORICAL_STRESS_CASE | NOT TESTED in authenticated production |
| Kode Etik Kedokteran Indonesia | present | UNTESTED control candidate | NOT TESTED |
| DENGUE GUIDELINE WHO | present | UNTESTED control candidate | NOT TESTED |
| Pemeriksaan Fisik FK UI | present | UNTESTED control candidate | NOT TESTED |

Historical observations must not be promoted to VERIFIED_CURRENT_* until the current authenticated Reader path is exercised.

## Historical stress evidence carried forward

- Advanced Trauma Life Support previously exceeded 180 s in a real-book stress run. A 1 MiB range strategy completed in about 56 s only by effectively downloading the full ~14.7 MiB source. This is historical evidence only; the current source revision was not re-measured in 039D.
- Kamus Dorland previously behaved as a very large source (~297 MiB historical estimate) and did not complete first-page work in the earlier time window. Current source size/revision is not re-verified here.
- Ganong previously rendered page 1 in roughly 44 s in a real-book test. This is historical timing, not a current success claim.

## Required failure pipeline

Each runtime row must distinguish:

1. PDF source
2. Drive / R2 origin
3. Cloudflare transport
4. Range request
5. PDF.js document parse
6. getPage(1)
7. page.render()
8. canvas paint
9. first page visible

Allowed failure classes:

- SOURCE_FAILURE
- CLOUDFLARE_TRANSPORT_FAILURE
- RANGE_FAILURE
- DOCUMENT_PARSE_FAILURE
- PAGE_GET_FAILURE
- PAGE_RENDER_FAILURE
- CANVAS_PAINT_FAILURE
- BROWSER_MEMORY_PRESSURE
- TIMEOUT_POLICY_FAILURE
- USER_CANCELLED
- INCONCLUSIVE

Cloudflare causality remains **INCONCLUSIVE** unless supported by Worker/runtime or HTTP evidence. Browser OOM/memory pressure remains **INCONCLUSIVE** unless supported by browser/device evidence.

## 039D client evidence

The candidate Reader exposes only a sanitized matrix snapshot through:

`ArborDocumentReader.getFailureMatrixSnapshot()`

No book ID, title, source URL, Drive locator, R2 key, auth token, user ID, or PDF content is included.

Tracked fields:

- total bytes when available
- Reader-level stream/document-load attempts and retry count
- full-buffer eligibility
- whether informed consent was shown
- user recovery decision
- whether full-buffer recovery was actually attempted
- stage timing marks relative to Reader open
- final Reader result
- stage-derived failure class

The matrix deliberately does **not** claim Cloudflare failure or browser memory pressure on inference alone.

Important telemetry boundary: `streamAttempts` / `streamRetries` count Reader-level PDF.js document-load attempts. They are **not** HTTP Range-request counts. Actual network Range-request count, HTTP Range statuses, and unique Range bytes require authenticated browser/network instrumentation and remain NOT TESTED in this package.

## UX-PDF-055 behavior

After two failed Range/stream attempts, full-file recovery is no longer automatic.

For an eligible file, the user receives a clear warning that the whole PDF would be loaded into device memory and RAM usage can exceed file size, then chooses:

- Coba pemulihan penuh
- Coba streaming lagi
- Kembali

For a file above the existing full-buffer safety limit, the full-recovery button is hidden. The user can retry streaming or go back. The safety limit is not weakened by consent.

Offline download is intentionally not offered in this recovery prompt yet because the existing offline action queues until first-page readiness; presenting it here would be misleading without a separate offline-path change.

## Production runtime limitation

The current production Reader path requires an authenticated Arbor Vitae session. This repository/CI run does not possess or persist Founder login credentials, bearer tokens, or browser session storage. Therefore no current book is classified VERIFIED_CURRENT_SUCCESS or VERIFIED_CURRENT_FAILURE by this package.

A future authenticated runtime pass should fill one row per book with:

| Title | Size | Provider | Browser/device | Content info | Parse | getPage | Render | Canvas | First page | Range attempts | Unique range bytes | Retry | Full-buffer consent | Full-buffer attempted | Final result | Diagnostic | Failure class |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- | --- |

Do not record tokens, private URLs, Drive IDs, R2 keys, user identity, or document contents.

## Rollback

Revert the 039D/UX-PDF-055 branch commits. No database migration, RLS change, source mutation, or deployment cleanup is required.
