# ENCEPHALON AUTO-COVER 036 — LARGE PDF RANGE TRANSPORT

Date: 2026-10-03  
Change ID: AUTO-COVER-036  
Base main: `6b97e36913c9a473f165d9af09f009c3a2f54d66`  
Branch: `feature/large-pdf-auto-cover-036`

## Scope

Scoped repair of Encephalon first-page automatic cover generation for large PDF sources. No Reader replacement, UI redesign, database migration, auth/RLS/entitlement change, Finance change, OCR/AI vision, external runtime dependency, or PDF limit increase.

## Verified defects

1. The previous auto-cover implementation used one absolute 45-second timer and destroyed the PDF.js loading task when the timer expired. The timer was not tied to real Range progress, so a large/slow PDF could be terminated while still making useful progress. This is a confirmed architectural defect; it is **not** proof that every historical production cover failure had this cause.
2. A catalog record with `cover_version > 0` could fall back to the placeholder when the corresponding protected cover object returned HTTP 404. The catalog cleared its cache but did not request repair.

## Change

- Use PDF.js `PDFDataRangeTransport` with the existing authenticated canonical HEAD and exact-Range callbacks.
- Mark the initial 256 KiB data as `progressiveDone=true`: auto-cover supplies no progressive stream after that initial chunk, only explicit ranges. `PDFDataTransportStream` owns `transportReady()` after its listeners are attached; auto-cover does not call it early/redundantly.
- 256 KiB Range chunks; Range response remains subject to the app callback's exact `206` and `Content-Range` validation. A non-`206` response is cancelled without buffering its body.
- Stall timeout: 135 s, reset only after non-empty Range bytes are received. Auto-cover requests a scoped 140 s canonical Range deadline so the cover stall policy, not the pre-existing 120 s offline-download default, remains authoritative for this flow.
- Hard deadline: 10 min.
- Range budget: at most 256 MiB unique intervals **and** at most 256 MiB transferred bytes, preventing repeated/overlapping requests from bypassing the cap.
- Reader activation, logout/user change, and activity-epoch changes abort the active HEAD/Range/PDF/render work without recording a normal retry failure.
- Exhausted transient retries become eligible again after 6 hours; source/book revision changes clear prior retry state.
- Page 1 only, 600 px width, WebP quality 0.78, maximum cover size 2 MiB remain unchanged.
- Owner/admin 404 cover loads emit a deduplicated `arbor-library-cover-missing` event and re-queue the book for the existing protected cover-job flow. Unauthorized viewers do not trigger repair.
- Cache markers: `arbor-library-catalog-036`, `encephalon-auto-cover-036`.

## Validation

The browser suite uses sparse/virtual, structurally valid PDFs whose xref/trailer is located near the end of the declared file, so first-page rendering must request non-initial ranges. Synthetic targets are 100 MiB, 200 MiB, 500 MiB, and near 1 GiB. The report records Range count, transferred bytes, unique Range bytes, render time, and WebP bytes.

Additional contracts cover Range ignored/HTTP 200, wrong `Content-Range`, stalled Range, hard timeout, Reader pause/resume, retry after revision/cooldown, manual-cover protection, owner/admin versus viewer, session change, missing-cover repair, and canonical Drive/R2-style route mocks.

**Limitations:** benchmarks are synthetic virtual/sparse fixtures. They do not constitute a production Google Drive/R2 benchmark, authenticated production-user exercise, or representative real scanned textbook benchmark. Any test not actually executed remains NOT TESTED.

The first virtual fixture used large uncontained whitespace, causing parser scans and candidate CI #400 failure. Padding now belongs to a length-declared unused stream object; xref remains near EOF. Local synthetic benchmarks fetched 512 KiB for 100/200/500 MiB and 448 KiB near 1 GiB, using two Range requests and producing 1,552-byte native covers (600 x 900). Initial measured renders were 145–197 ms on the local test machine; these timings do not predict production Drive latency.

Local focused validation after fixture repair: automatic-cover browser 51/51; retry/queue harness 29/29; catalog/404 repair browser 51/51; cover backend 21/21; ownership route matrix 26/26; 1 GiB source-limit harness PASS; JavaScript syntax and diff checks PASS; Wrangler dry-run PASS. Browser coverage includes asynchronous post-initial Range rejection, Reader interruption during HEAD, and logout during a pending Range.

## Database / security

Database migration: none.  
RLS/auth/entitlement: unchanged.  
Private Drive locator, R2 key, token, and storage UUID are not exposed by this change.

## Rollback

Revert this scoped change set to main commit:

`6b97e36913c9a473f165d9af09f009c3a2f54d66`

No database rollback is required. Do not delete source PDFs or manual covers.

## Changelog

- AUTO-COVER-036: explicit PDF.js Range transport for large-source cover generation.
- AUTO-COVER-036: progress-aware stall timeout plus independent hard timeout.
- AUTO-COVER-036: bounded unique/wire Range accounting and abort cleanup.
- AUTO-COVER-036: 6-hour retry recovery for exhausted transient failures.
- AUTO-COVER-036: repair queue for missing protected cover objects.
- AUTO-COVER-036: synthetic large-PDF benchmark and failure-mode regression coverage.
