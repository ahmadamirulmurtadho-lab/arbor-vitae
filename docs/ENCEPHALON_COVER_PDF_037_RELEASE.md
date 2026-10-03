# Encephalon cover PDF 037 — candidate 1.6.2

Date: 2026-10-04. Baseline main: `24bfd153896c7af7fd2721997025e6495c0963b1`.
Branch: `feature/canonical-cover-page-037`. Founder approved the selectable PDF cover feature and a focused Reader opening improvement. Prior request to manually repair existing covers was cancelled; this release does not perform bulk cover writes.

## Changes and evidence

| ID | Files | Problem and change | Validation / risk |
| --- | --- | --- | --- |
| COVER-PDF-037 | cover-picker JS/CSS, app.js, library-catalog.js, index.html | Add/upload/edit can opt into “Gunakan cover PDF”, select page (default 1), preview, then save through existing manual-cover create/PATCH flow. | Native PDF.js selected-page rendering and picker state tests. Failure leaves the form/book unchanged. Existing manual cover changes only on explicit save. |
| SOURCE-PREVIEW-037 | worker/index.js, app.js | New Drive source needs authorized preview before a book exists. Canonical Drive validation and internal Range proxy are reused. | Actual route harness: authentication, same origin, contribution capability, actor-scoped opaque ticket, expiry, no locator response, explicit bounded Range, deletion. Validator/proxy are mocked in this new harness and covered separately by existing tests. |
| READER-PERF-037 | arbor-document-reader.js | Verified code waited for source HEAD metadata alongside PDF.js before starting document load. It also enabled PDF.js automatic background fetch for PDFs <=100 MiB. Remove this initial metadata wait and disable hidden auto-fetch. | Runtime test: metadata stall does not block rendering; late metadata starts warming only after first paint. Existing first-ten rendering and explicit post-paint warming stay intact. This is not proof of the specific production Harper failure. |

## Canonical architecture and limits

- Reuse the existing PDF.js 5.6.205 cover renderer; render only the selected page, using explicit authenticated ranges (256 KiB). Reusable PDF.js transport, not a second Reader.
- Preview performs no book or cover mutation. Saving uses existing owner/admin mutation authorization and revision conflict checks. Chosen snapshots are MANUAL covers, protected against automatic replacement.
- Output: width 600 px, original aspect ratio, WebP quality 0.78, <=2 MiB. Existing source ceiling 1 GiB, byte budgets 256 MiB unique/wire, stall 135 s and hard timeout 10 minutes remain.
- Direct PDF upload stays admin-only. Local upload preview reads file slices. Drive preview uses a private opaque draft source record, one per actor, expires after 15 minutes; client deletes it after preview. An abandoned metadata record remains bounded to one per actor until next overwrite/access; no source PDF is copied into this record. Two tabs can invalidate each other's draft preview and must retry.
- Preview queue serializes rendering and source preparation, yields to Reader, cancels on form close/source/page change/session change; releases canvas/document and object URL. Selected page/source must still match at save time.
- No DB migration, RLS/auth/entitlement change, new dependency, Finance change, toolbar/header/catalog layout redesign, or bulk production cover repair.

## Local QA

- Preview routes: 24 assertions PASS; application bridge: 17 assertions PASS; picker browser DOM: 20 assertions PASS (390 and 1440 px, mocked renderer/bridge).
- Actual PDF.js cover browser: 57 assertions PASS, including selected page 2, actual decoded red page pixel, invalid page, Range failure/cancellation, large native/scan-like fixtures.
- Retry harness: 29 PASS; ownership matrix: 26 PASS; ownership routes: 11 PASS; cover validation/storage: 21 PASS.
- Reader open runtime incl stalled/late metadata, Reader contract, ephemeral buffer/warming regression PASS.
- Desktop/offline library browser: 390/768/1440 PASS; Reader UX: 54 assertions PASS.
- First-render benchmark PASS: synthetic 12-page native/scan-like PDFs around 20 MiB. First ten ready in 1212 ms in local run; not a real Drive/R2 textbook benchmark. Chunk size stays 256 KiB; a smaller synthetic chunk scored better in this run, insufficient evidence to retune production.
- Synthetic sparse cover fixtures 100/200/500/near-1024 MiB: 2 ranges, 448–512 KiB received, 168–472 ms, WebP 1552 bytes. These deliberately simple pages do not predict complex real scans or Google Drive latency.
- JS syntax, diff whitespace, Wrangler production dry-run PASS. Repository CI must still pass at exact PR head before release.

## Limitations, release and rollback

Production Harper and private textbook sources were not exercised with a signed-in user. The changes remove verified avoidable waits; they do not guarantee fast loading on every PDF/upstream/network. PDF structure can require bytes outside the chosen page. The existing bounded small full-file Reader recovery remains; cover preview never silently downloads an entire large PDF.

Release uses repository QA → Wrangler production deploy → production smoke. Candidate status until actual deployment evidence exists. Rollback code to baseline above (or revert this PR). No database rollback; preserve existing PDF and manual cover objects. Private expired preview metadata can be removed independently without affecting books.

## Changelog

Release gate correction: main workflow #406 correctly blocked deployment when the picker test's mocked `image/webp` blob contained invalid text bytes and image visibility became timing-dependent. Replace that mock with the existing valid WebP fixture and await actual decoding before visibility assertion. This changes test data/synchronization only, keeps all assertions, and does not modify product code. Two focused reruns passed before submitting the follow-up PR.

1.6.2 candidate (2026-10-04): explicit selectable PDF cover preview/save; bounded actor-scoped Drive draft preview; remove Reader metadata startup wait and hidden automatic file fetching; preserve staged first-ten rendering.
