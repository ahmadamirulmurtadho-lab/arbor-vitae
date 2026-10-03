# Encephalon Reader performance and usability 1.6.2

Date: 2026-10-03. PR #78. Founder final instruction authorizes merge/deploy after green QA. Production success requires a separate verified deployment record.

## Baseline and canonical owners

Main: `204fd6bd31686e10a915783a4c4f8adc5b349d7f`. Branch: `feature/pdf-first-render-performance-032`, continued from remote head `d8f378f6a2fbcab10afec1d7aa42d99f594ef7f9`.

Reader: public/assets/arbor-document-reader.js and its CSS; authenticated bridge: app.js; source proxy and temporary buffer: worker/learning-library-source.js and learning-library-buffer.js. Catalog and automatic covers use existing authorized endpoints. No database migration, auth, credentials, RLS, Finance or entitlement changes.

## Changes, evidence, risk and rollback

| ID | Verified problem and change | Risk / validation / rollback |
|---|---|---|
| PERF-PDF-001 | PR test had escaped template delimiters and failed CI with SyntaxError. Fix syntax; preserve canvas first paint before navigation hydration; stage actual reusable rendered pages 1–10; strict upstream 206. Use 256 KiB range candidate after comparisons. | Chunk performance depends on PDF layout. Browser benchmark; revert Reader/source/bridge together. |
| CACHE-PDF-002 | Buffer excluded files below 100 MiB. Enable strictly >50 MiB with post-paint heartbeat, independently retain warming at 100 MiB. | More objects; 5 GiB budget, one-hour TTL, five-minute idle cleanup, 16 MiB maximum chunk and user scope retained. Boundary/reuse/expiry tests; revert threshold and heartbeat. |
| UX-PDF-003 | Early loading lacked clear offline/error controls. Add namespaced cat, delayed caption, retry/back, and Simpan Offline before pdfDoc. Queue offline until first paint; bound first-page render to 30 seconds. | Loading must terminate and preserve safe ID. Reader UX browser; revert JS/CSS/index markers. |
| COVER-004 | Exhausted same-revision retry state permanently blocked covers. Allow two bursts of three attempts separated by 15 minutes, maximum six. Refresh on 409; cancellation is retry-neutral; pause Reader, cancel logout, check activity before upload. | Manual/nonactionable/403 are terminal. Retry harness and actual WebP browser test; revert auto-cover client. |
| TEXT-005 | Canvas lacked selectable native text. Add existing PDF.js TextLayer after canvas, aligned to viewport and cleared on navigation. | Scan-only pages remain images. Actual drag/Ctrl+C/zoom tests; revert text layer. |
| UI-LIB-006 | Variable metadata/title/tags shifted cards. Fixed zones, two labels +N, bottom-right menu, metadata in Info dialog. Cover refresh preserves card DOM/height. | Preserve permission/offline actions. Four-viewport browser test; revert catalog JS/CSS. |
| ACCESS-007 | Zoom stopped at 50%. Allow 25%, preserve initial fit; reduced motion stops cat loop. | Test 25/30/40/50%, default fit and mobile; revert clamps/component. |
| BUG-008 | Text layer intercepted mobile outline clicks in existing browser regression. Isolate the stage stacking context. | Verify outline/search/fullscreen; revert isolation only with tested replacement. |

## Architecture and prior findings

Old 64 KiB range becomes 256 KiB. Known files <=100 MiB retain PDF.js auto-fetch; larger files use on-demand ranges and explicit post-paint warming. Auto-fetch can still compete before first paint; no separate full browser downloader was added. Ten-page cache uses estimated bitmap budgets of 96 MiB desktop and 48 MiB mobile, replacing count-only 3/5-page limits. Small devices may evict pages rather than retain all ten. Rendering and warming each use concurrency one; navigation/offline pause background work. Foreground ranges do not trigger hidden warming. Metadata uses HEAD. Range timeout remains 25 seconds with one retry and <=100 MiB bounded full-file fallback. Large PDFs never use a full-file ArrayBuffer.

Temporary Cloudflare buffer is private ephemeral R2 storage, not virtual RAM. R2 source books already use canonical R2 range reads. Cache remains per user, not shared across readers. Persistent offline storage remains a separate user action. Closing/switching/logout cancels Reader work and pauses its offline download.

## Benchmarks and limitations

Generated native-text and scan-like 12-page PDFs at 20/50/90/100/120 MiB used unused padding to exercise file-size/range handling. Three network profiles compared 64 KiB baseline and 256/512/1024 KiB candidates. In the initial sequential size sweep, 256 KiB won among requested candidates in four of five sizes; 512 KiB won for 20 MiB. The simple first-page objects favored 64 KiB baseline. Later runs under concurrent local browser workload were noisier. There is no universal speedup claim.

Reports record click-to-first-page, first-ten readiness, requests and bytes. The ten rendered pages occupy about 19.98 MB in the synthetic desktop fixture, within the 96 MiB budget. Fixtures do not model complex medical scans. No real production corpus, authenticated live Drive/R2 before-after, browser heap measurement or 100-user load test was performed. Existing route harnesses exercise actual Drive validation/proxy and R2 helpers using controlled mocks.

## QA

44 local regression suites PASS, 0 FAIL, including retry harness and isolated SQL tests. 30 syntax checks PASS; tracked secret/size guards PASS. Catalog browser: 48 assertions. Reader UX: 22 assertions including actual mouse drag and Ctrl+C clipboard. Auto-cover browser: 19 assertions, synthetic 600×900 WebP 1,552 bytes. Existing Learning/catalog/offline/Reader suites run separately; final CI result is recorded in deployment evidence. Wrangler production dry-run PASS: 1,217.79 KiB, gzip 259.91 KiB. No production fixture writes.

## License and accessibility

Cat adapted from Aarzoo Animated Cat Loader. README declares MIT and permits use/modification; root LICENSE was absent at audit. Attribution and limitation are in READER_UX_033_NOTES.md. No global body/reset CSS copied. Existing Apache-2.0 PDF.js supplies TextLayer. No new runtime dependency. Native semantics, keyboard Info dialog, focus controls, polite loading status and reduced motion are preserved.

## Rollback and changelog

Revert PR #78 frontend/Worker changes and cache markers to baseline 204fd6b; run QA and deploy smoke. No DB rollback required. Temporary cache is noncanonical and expires. Stored PDFs, manual covers and offline format remain unchanged. Prior ownership migration remains installed.

Changelog 1.6.2: first-paint scheduling, reusable first-ten cache, >50 MiB buffer, early offline, cat loading/error retry, selectable native text, 25% zoom, cover retry reliability and normalized catalog. Deployment SHA, workflow and Cloudflare version are supplied only after verification.
