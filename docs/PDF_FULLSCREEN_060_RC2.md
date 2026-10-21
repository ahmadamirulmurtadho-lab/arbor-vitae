# PDF fullscreen stabilization 060 RC2

## Evidence and cause

The Founder accepted production 060 RC1 at commit `cb3aefc191a92e80934f2b0f9911433170348b1c`, version `9223e27f-21a5-41ff-8bc1-4177aa635028`, deployment `fb8d67e9-ba23-49f5-8fff-08917a699998`, then reported that scrolling large PDFs in fullscreen could jump to the last page.

The reader resized every continuous-page placeholder when the viewport changed, but retained the old pixel scroll offset. Shrinking a long document could therefore clamp the offset to the document end. Background `getPage()` work also changed individual shell sizes before checking whether that work still belonged to the current document/layout. Fullscreen exit restored a snapshot of the whole-document scroll percentage, which explained the apparent return to the original page.

An isolated checkout of RC1 reproduced this with a controlled 180-page PDF: fullscreen entry changed page 135 to 115; after a short native scroll and reducing viewport height from 900 to 400, page 116 jumped to page 180. The intentional failing baseline probe is recorded in `/workspace/.cache/stabilization060/fullscreen-deep-baseline.log`. This reproduces a viewport/layout failure, not corruption of the PDF.

## Focused change

- Preserve the page-relative reading point while resizing all continuous-page placeholders. Account for the previous viewport height and responsive padding.
- Synchronize layout before selecting the visible page and before asynchronous page metadata changes a shell. Check document/render ownership before applying those metadata changes.
- Invalidate only the transient raster cache on a layout change, preventing previews made at the previous dimensions from resizing a newly laid-out shell.
- Restore the saved page-relative reading point on fullscreen exit. The existing behavior of returning to the pre-fullscreen page is retained.
- Identify the candidate consistently as `ARBOR-STABILIZATION-060-RC2` in HTML, Worker, reader, Service Worker, deployment verification and fixtures. Update the reader script URL to `stabilization-060-r2`.

PDF.js remains 5.6.205, runtime library-007. The hash-pinned runtime cache remains 060 because those engine/decoder bytes did not change. No storage migration, offline-document deletion, annotation deletion, source change, Notes encryption change, permission change or visual redesign is included.

## Validation

| Gate | Result |
| --- | --- |
| `npm run test:stabilization` | 36 passed, zero failed |
| `npm run test:stabilization:browser` with the authorized large PDF | 15 passed, zero failed, one explicit optional skip |
| PowerShell deployment fixtures | 66 passed; no actual deployment |
| Companion document harness | 38 checks passed |
| Wrangler production-config dry run | Passed; no upload |
| JavaScript syntax and `git diff --check` | Passed |

The new real-PDF browser case opens the 112,534,567-byte, 576-page authorized Kapita Selekta PDF, reads near page 432, enters native fullscreen, sends native wheel input, changes viewport dimensions in both directions, and exits fullscreen. It passes at widths 1366, 768 and 390; the 390 profile reads from offline storage with network access disabled. The original position on page 432 is restored. The private PDF remains outside Git.

The browser gate also verifies old/poisoned caches, bounded recovery, offline highlights, small/large PDF navigation and zoom, WASM/JS image decoding, Notes isolation and login assets. The skipped case is the optional original Logika PDF, which was not supplied. Chromium viewport tests do not establish physical Android/iOS acceptance.

The additional legacy `PDF_CONTINUOUS_SCROLL_040_browser.cjs` harness fails to open its synthetic document at line 18 on both RC1 and RC2, before exercising scroll. Its baseline failure is recorded in `rc1-continuous.log`, and its candidate failure in `rc2-continuous.log`; it is not reported as a passing gate. The new real-engine fullscreen case exercises the reported regression without that legacy fixture.

Evidence logs are under `/workspace/.cache/stabilization060/`: `rc2-browser.log`, `rc2-stabilization.log`, `rc2-deployment-fixtures.log`, `rc2-build.log`, and `fullscreen-kapita-rc2.log`.

## Scoped delivery review

- Hard gate PASS: no new controls, text, assets, colors or layout rules; native fullscreen and scrolling are exercised in the real browser.
- Purpose gate PASS: the change preserves reading position during layout changes; existing visual identity and interaction contracts are retained.
- Craftsmanship PASS: desktop/tablet/phone viewport paths, offline reads, annotations and Notes regression checks passed as listed above. Existing visual dials and motion are unchanged.

## Deployment and rollback

Production deployment remains a Founder PowerShell 7 action from `D:\arbor-vitae`, with development caches on D. Use the production version/source above as the pre-deploy guards; if either changes, reconcile a new read-only receipt. A dry run and browser fixtures are not production acceptance.

After deployment, confirm the script reports RC2 and its new Cloudflare version/deployment IDs. Repeat fullscreen scrolling on Kapita Selekta in the Founder's normal browser, including its saved offline copy. Do not clear site data.

If this focused patch regresses the reader, a reviewed forward revert of its reader changes can preserve all 060 Notes APIs and encryption support. Do not roll back to 059 after server-encrypted Notes writes. Do not rotate `AV_CONNECTOR_SESSION_KEY` or delete user storage as part of reader rollback.
