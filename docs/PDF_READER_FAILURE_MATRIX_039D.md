# PDF Reader Reliability 039D — Real-Book Failure Matrix

Status: **HARNESS READY / PRODUCTION RUNTIME NOT TESTED**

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
