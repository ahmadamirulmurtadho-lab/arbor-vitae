# Connector reliability and Encephalon covers 049

Deployed build: `ARBOR-CONNECTOR-RELIABILITY-COVERS-049-RC1`.
Status: Windows deployment and public assets verified; **authenticated cover repair/backfill and full production acceptance remain incomplete**.
Deployed source: `69ffe2c4c6afaa0e95d64deb038ca1bf926a7375`.
Base: `b3cd865bd2c1bcf7bdf328e2726c2019309e04f2` on `feat/arbor-final-implementation`.

## Production evidence

Baseline Cloudflare API read on 2026-10-18 returned HTTP 200:

- Worker `mahasiswa`, account `be3b4d7ec6dec24de1474c8dfe2045bc`.
- Active version `b56280aa-d019-46ca-a1fe-41c46197340a`, 100% traffic.
- Deployment `adbe32db-229d-4a15-a4c4-66e353aa5485`.
- Source message `Arbor final implementation f21da8748c78eba03c21317d5d29894045529c91`.
- URL https://mahasiswa.arborvitae.workers.dev.
- At that baseline observation, production reported its older MEDIA-PICKER build identifier.
- Live administrator/access tools already report active lifetime founder administration while regular Learning is REVOKED. Revoked Learning is **not established as the cause** of connector failures.

The founder subsequently deployed from Windows through portable PowerShell/Wrangler and supplied successful final verification output on 2026-10-19:

- Active version `93dfbd41-25a3-4a39-8928-a453e3957052`, deployment `50e72db4-4112-488e-bdbd-1f0ec5f22494`, source metadata matching the deployed source above.
- Public routes `/`, `/copyright-report.html` (canonical `/copyright-report`), `/assets/arbor-pdf-highlights.js` and `/.well-known/oauth-protected-resource` reached HTTP 200 with their expected content types.
- SHA256 equality for highlights JS, catalog CSS and JS, document-reader JS and PDF.js against the Windows checkout.
- Successful completion of the guarded script establishes the before/after settings, binding/secret-name and cron comparisons and final active deployment read. Secret values are neither exposed nor compared directly.
- The authenticated AI Connector independently reports build `ARBOR-CONNECTOR-RELIABILITY-COVERS-049-RC1`. Its access response confirms active lifetime founder administration while regular Learning remains REVOKED.

The cloud executor's follow-up Cloudflare API request returned HTTP 401, so the new Version/Deployment IDs above are attributed to the founder's Windows verification, not an independent successful cloud API read. Windows credentials remain separate; no replacement token was requested through chat.

Subsequent continuation: client cover tools became available, and actual production audit/search/status calls were performed. The results, independent catalog changes and the not-yet-deployed 050 recovery implementation are recorded in `ENCEPHALON_COVER_RECOVERY_050_CHECKPOINT.md`.

No production imports, cover repairs, role changes, billing changes or secrets changes were performed by the agent during this checkpoint. Shared Cloud remains disabled. The existing connector can list the catalog and read PDF pages, but this session still exposes its previous tool list: none of the eight new registry tools is callable here yet. Plugin discovery did not find a refresh operation. Refreshing the client's tool list and authenticated native cover/browser acceptance remain outstanding; backend deployment alone does not establish these results.

## Findings and implementation

The legacy implementation reproducibly has a per-user/per-tool mutation lock lasting 24 hours, a request namespace keyed by connection/request ID without tool, and a pending record surviving an interrupted execution. Its finish path also lacks owner/fence checks. Tests reproduce both reported conflict classes from this source. Historical production lock contents/logs have not been read; their specific owners and crash times remain unknown.

Protocol 2 uses connection/tool/request ID plus a canonical payload digest, explicit QUEUED/VALIDATING/EXECUTING/COMPLETE/FAILED/UNCERTAIN phases, renewable execution leases, resource-specific locks and owner/fence checks. Validation interrupted before dispatch can requeue. Uncertain execution remains quarantined for its own resource until native readback establishes completion. Unrelated source/book resources and Thalamus can proceed independently. Terminal results are encrypted and retained rather than expiring into a second execution. Legacy records and active locks are preserved; ambiguous legacy status is UNCERTAIN.

Exact retries replay a terminal response. Changed payload under the same tool/request ID is rejected. FAILED is a recorded outcome, not an instruction to repeat a write; known failures before publication release their resource. Database/response uncertainty requires readback. Positive readback for source imports, completed batch imports, Thalamus and cover operations reconciles without repeating the mutation. Inconclusive readback remains UNCERTAIN; there is no blind lock reset.

Drive imports use provider/file identity, a derived private R2 source index and deterministic book IDs enforced by the existing catalog primary key. Existing legacy entries are checked before creating a book. Source index updates are conditional, bounded at 600 changed source reads per call and resumable on retry. The index is disposable derived state; catalog metadata remains canonical in Neon. Title/edition alone no longer blocks a distinct source. Different Drive file IDs are not automatically assumed byte-identical. No existing book or PDF is replaced during deduplication.

`arbor_import_library_batch` processes at most 10 individual sources sequentially, reports each result and confirms entries through catalog readback. Failed cover work does not fail publication. A 25-second batch budget leaves remaining items QUEUED for a subsequent bounded batch. Safe source identity checks still apply across different batch IDs. Authentication to Google/Microsoft is not inferred from Cloudflare credentials; the existing anonymous source adapters cannot bypass a restricted file.

Founder authority remains the canonical server-resolved role, independent of subscription dates. Delegated roles now honor their stored permission subset. Founder-created invitations can explicitly choose a subset through the native invitation/acceptance path; wildcard is rejected for delegated roles. Legacy invitations/roles without an explicit subset preserve the existing native permission set. Authenticated current account/role checks, explicit revocation and native unlock policy remain in force. Valid connector delegation reuses the existing trusted request context.

## Covers and tools

The canonical R2 bucket and existing catalog cover-version CAS are reused. Covers are immutable versions. Old cover objects remain available when a replacement is saved. Storage readback, image decoding, bounded dimensions/aspect ratio, nonblank pixels and catalog readback are required before a repair reports COMPLETE. Cover jobs distinguish validation from execution, use conditional owner updates, retry limits/backoff and explicit uncertainty. Expired validation can be reclaimed; its late old owner cannot commit. A proven catalog CAS conflict fails cleanly and removes only the uncommitted replacement. A job with a matching committed operation token can reconcile from storage/catalog readback.

Priority is existing valid cover, validated Drive thumbnail, then actual PDFium page-one rendering. `@hyzyla/pdfium` 3.0.0 is instantiated from a bundled WASM module without a CDN fetch; `@jsquash/webp` 1.5.0 decodes WebP, `fast-png` decodes/encodes PNG and `jpeg-js` 0.4.4 decodes JPEG. PNG is already a canonical stored-cover format. Source PDFs remain unchanged. Workers rendering is bounded at 12 MiB input, 4 million pixels and 2 MiB output. Larger PDFs retain the existing browser-rendering option. Legacy AVIF without a configured decoder is COVER_UNVERIFIED and is preserved rather than declared corrupt or automatically replaced.

Audit status distinguishes READY/MISSING/PENDING/FAILED/SOURCE_UNAVAILABLE/CORRUPTED/UNVERIFIED. Revision comparisons currently cover the **canonical source record**, not a newly queried provider generation. An in-place provider overwrite retaining the same recorded identity/size is not proven unchanged; responses explicitly state `provider_revision_verified:false`. Browser visibility remains a separate acceptance check.

New registry tools:

- `arbor_get_operation_status`
- `arbor_import_library_batch`
- `arbor_list_library_cover_status`
- `arbor_admin_render_library_cover`
- `arbor_admin_batch_render_library_covers`
- `arbor_admin_get_cover_operation_status`
- `arbor_admin_search_external_book_cover`
- `arbor_admin_apply_external_book_cover`

External search uses bounded Google Books metadata and saved candidates. Apply accepts only saved, unexpired candidates for an unchanged book, allowlisted HTTPS image locations with no redirects, matching title/author/edition/publisher/year, known candidate language, and explicit candidate-specific identity/language/copy-rights approval with a license and rights reference. Unknown identity/edition or copying rights fails closed. Provenance and administrator approval are recorded. Search does not assert a reuse license, and URL-only image rights do not authorize an R2 copy. No external image has been approved or copied in production.

The catalog now uses `object-fit:contain` with a versioned CSS reference so the original page remains visible. Existing component IDs, navigation, reader, auth, annotations, Finance, subscription and Ruang Sinaps flows are preserved.

No SQL migration, new bucket, new binding, new provider secret, or cron change is required. Existing internal v3 catalog functions remain authoritative. Software notices are in `public/licenses/arbor-cover-renderers.txt`.

## Validation and actual sources

Cloud validation:

- Focused acceptance command: 51 tests passed, including native MCP/permission paths, first-page rendering in actual workerd, real SQLite Durable Object restart, source identity, lease fencing and native R2/browser cover serving.
- PowerShell deployment fixture suite: 34 cases passed; no Cloudflare deployment/provider operation is performed by these fixtures.
- Existing reader/catalog browser harness: 71 checks passed, including actual PDF.js canvas, annotations, offline behavior, responsive toolbar, login and copyright form.
- Broad connector suite on both unchanged base and candidate: 60 tests, 42 passed and 18 failed with the same failing test names. These include obsolete device/review/refresh fixture assumptions and existing Finance fixture failures; this is **not an all-green regression result**.
- Eight older native/contract harnesses on base and candidate: 15 tests, 11 passed and four existing failing harness/test names. Source-sliced VM harnesses are not substitutes for the passing new native route integration; they remain unresolved.
- JavaScript syntax checks and `git diff --check` passed. No configured TypeScript or ESLint pipeline is introduced.
- The complete Wrangler output also booted in local workerd with both compiled WASM modules and returned HTTP 200 with the candidate build ID.
- `npm audit --omit=dev`: zero reported vulnerabilities at this checkpoint.
- Wrangler build dry-run succeeded with bundled PDFium/WebP WASM. Upload is approximately 11 MiB uncompressed / 3.57 MiB gzip. The subsequent actual Windows deployment succeeded; no package or billing change was made by the agent.

Connected Google Drive enumeration found 53 FDI PDFs in three folder levels, 53 distinct file IDs and 52 normalized titles. The two HKEK Forensik file IDs were subsequently downloaded and have identical 535,703-byte content: SHA256 `9dffda4db00b786a3a69ccdbc43b486fad099086cd80d26198ff3434d0edaf9c`. Their redundant copy can be excluded from the import plan without deleting either Drive file. Other PDFs have not all been compared by content hash. Two Nuclear PDFs were listed by the connected account. No sharing permission was changed. Detailed file inventory and downloaded source bytes remain outside Git.

Two legitimate PDFs were downloaded via the connected Drive account and rendered locally with the actual renderer (the duplicate-pair comparison was a separate download):

| Actual source | PDF bytes | Page-one PNG | Dimensions | Decode |
| --- | ---: | ---: | --- | --- |
| SOAL TO FDI 1 BATCH I 2021.pdf | 2,581,525 | 53,581 | 799 x 1129 | passed |
| 99208_Nuclear Medicine.pdf | 4,214,246 | 686,580 | 799 x 1191 | passed |

Both outputs were visually inspected and retain the original full-page appearance. These are real-source local tests, **not production storage or reader acceptance**. Four previously listed FDI books remain known catalog entries; the remaining imports and two Nuclear publications have not been reconciled with the new production code. Fourteen FDI PDFs exceed the Worker renderer's 12 MiB limit and need a valid provider thumbnail or the existing browser renderer.

The post-deployment authenticated catalog read reported 403 books, 367 with a nonzero cover version and 36 with zero (the earlier snapshot was 365/38). These are metadata counts, not a count of decoded/accessible covers. No cover write was performed by the agent between these observations, so the change is not attributed to this repair pipeline. Production repaired by the agent: zero operations. Production failed/invalid-cover totals: not yet measured.

An authenticated production `arbor_read_library_pages` call for the existing SOAL TO FDI 1 BATCH I 2021 book successfully parsed a 46-page PDF and examined page 1. That page reported `ocr_required`, with no extracted text and no visual rendering. This proves authorized source fetching/parsing for that book at observation time, not successful OCR, cover rendering, a complete book read or browser reader acceptance.

## Windows continuation and rollback

Continue from `D:\arbor-vitae` with `D:\Programs\PowerShell\7\pwsh.exe`. Put npm, TEMP/TMP, node-gyp, Playwright downloads and Wrangler logs on D:. Preserve the npm-cache junction already established from C:. Install with `npm.cmd ci` because the lockfile now includes renderer dependencies.

First fetch without merge, inspect local changes and exact remote SHA, then fast-forward only if clean and compatible. The release is already deployed; no repeat deployment is needed for this verification/documentation update. Use `Deploy-ArborFinal.ps1 -VerifyAssets` to read the reconciled 93df/69ffe production pair and compare assets; this stage is read-only for production.

Future activation remains through PowerShell/Wrangler with before/after version, source, bindings, variables, secret names and cron checks. The script includes new reliability/cover tests and verifies the catalog CSS hash as well as the previous JS/PDF.js assets. Its default production baseline now pins the verified 93df/69ffe pair; never bypass a mismatch. Complete registry availability, actual authenticated catalog cover display and PDF reading, then run authorized imports/backfill in batches of at most 10 with per-entry readback. SharePoint/OAuth acceptance is still outstanding and Shared Cloud must remain disabled.

Rollback is conditional. Before new writes/scoped delegations, the previous verified version is the b562 version above. After 049 operations or scoped roles exist, a blind rollback to legacy code is unsafe: it ignores v2 operation records and ignores the new delegated permission subset. Preserve all catalog/source/cover/role data, stop new connector writes while reconciling uncertain operations, and use a compatible forward fix or an explicitly reviewed rollback retaining v2 coordination and scoped authorization. Do not delete locks, restore an old database snapshot, delete cover history, rotate secrets, or run an automatic rollback merely because a post-deploy asset check failed. Re-read the active deployment first.

## Anti-slop delivery gate for this patch

- Hard gate PASS for changed UI: one scoped image-fit change and CSS cache version, no new visual assets or controls; browser test verifies decoded image, keyboard activation and no horizontal overflow at 320/390/768/1440 px.
- Purpose gate PASS: containment preserves every part of the PDF page; existing palette, typography, spacing, components, navigation and decoration are retained.
- Liveliness PASS within preserved design scope: ENERGY/RHYTHM/MOTION retain 1/1/1; the book cover remains the existing card focal point, with no added animation or redesign.
- Craftsmanship PASS for changed behavior: generated source images are validated and labelled in tests; fixture and actual provider evidence are separate, and production completion is not claimed. Existing reader regression has 71 passing browser checks.
- Comment gate PASS for added comments: short explanations address interrupted rendering, known pre-publication failure classification and source-index safety; no decorative banners or narrated workflow comments are introduced.
