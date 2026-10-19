# Encephalon automatic cover recovery 050

Candidate build: `ARBOR-AUTOMATIC-COVER-RECOVERY-050-RC1`.
Status: implemented and tested in the cloud checkout; **050 has not been deployed or accepted in production**.
Deployment must continue from `D:\arbor-vitae` through portable PowerShell 7 and Wrangler. Do not use GitHub Actions.

## Production baseline and actual audit

The founder's completed Windows deployment established source `69ffe2c4c6afaa0e95d64deb038ca1bf926a7375`, Version ID `93dfbd41-25a3-4a39-8928-a453e3957052`, Deployment ID `50e72db4-4112-488e-bdbd-1f0ec5f22494`, public asset hashes, settings/binding/secret-name snapshots and unchanged cron expressions. URL: https://mahasiswa.arborvitae.workers.dev.

Authenticated connector reads on 2026-10-19 still report build `ARBOR-CONNECTOR-RELIABILITY-COVERS-049-RC1`. The cloud executor's Cloudflare credential returned HTTP 401 in the preceding verification; Windows credentials remain separate. The new deployment IDs cannot be inferred before a real Windows deployment succeeds.

The 049 cover tools are now available in the client. Actual production audit calls covered 391 distinct books from a 407-book inventory; another 16 books returned MCP internal errors even after single-book status calls. Those 16 are unknown, not presumed missing or corrupt. A later catalog read confirmed the same 407 IDs, with one changed book, Basic Clinical Neuroscience. Its authenticated storage/decode readback now passes. That change was not performed by this agent.

| Measurement | Initial observation | Latest readback |
| --- | ---: | ---: |
| Catalog books | 407 | 407 |
| Stored cover passes decoding | 352 | 353 |
| Missing | 34 | 33 |
| Corrupt/blank | 4 | 4 |
| Render failed | 1 | 1 |
| Internal error; unverified | 16 | 16 |

These are production storage observations, not authenticated browser appearance. They do not establish current provider generations. Detailed IDs, raw results and a 407-row CSV report remain outside Git in the cloud execution cache. No production import, cover repair, external-image copy, role change or source/PDF modification was performed by this agent in this work package. Status reads can reconcile operational metadata; that is separate from writing a cover/catalog entry.

## Priority book report before activation

| Book title | Previous cover | Recovery method | New cover | Source | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Kapita Selekta Kedokteran, IV, Jilid 1 | Version 1, blank | Provider thumbnail, then browser PDF page 1 if over the Worker limit | Not written | Existing canonical PDF | `COVER_IMAGE_BLANK` | Production repair pending |
| Kapita Selekta Kedokteran, IV, Jilid 2 | Version 1, blank | Provider thumbnail, then browser PDF page 1 if over the Worker limit | Not written | Existing canonical PDF | `COVER_IMAGE_BLANK` | Production repair pending |
| Ilmu Bedah Saraf Satyanegara, V | Missing | Authenticated browser PDF page 1 | Not written | Existing canonical PDF | Persisted failure `COVER_PDF_RENDER_SIZE_LIMIT` | Production repair pending |
| Basic Clinical Neuroscience | Missing initially | Keep the independently changed valid cover | Current version 1, not written by this agent | Existing stored object | Decode passes, 600 x 858; browser not checked | Keep; visual review pending |
| Buku Ajar Neurologi FKUI, Jilid 1 | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |
| Buku Ajar Neurologi FKUI, Jilid 2 | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |
| Merritt's Neurology | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |
| Gray's Anatomy for Students (English) | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |
| Robbins Basic Pathology (English) | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |
| Guyton and Hall Textbook of Medical Physiology, 15th | Missing | Thumbnail, bounded server render, then browser | Not written | Existing canonical source | `COVER_MISSING` | Production repair pending |

New production covers by this work package: PDF 0, provider thumbnail 0, approved external image 0. Newly deployed labelled placeholders: 0, because activation is pending. The actual number of placeholders visible in production browsers has not been measured. Existing AUTO metadata without a stored method cannot prove whether a thumbnail or browser render produced it; 050 reports `legacy_auto` instead of guessing `drive_thumbnail`.

## Findings and implementation

- The 049 resource selector resolves a batch with `book_ids` and no `book_id` to `library:book:undefined`. A test reproduces the shared key for unrelated batches. 050 gives batch identities explicit keys and uses independent command identities for queue steps; per-run/per-book R2 ownership and catalog CAS coordinate actual writes. Existing active/uncertain locks are not deleted.
- The 049 synchronous batch only returns QUEUED items after its time budget; it does not persist an inventory for those items. 050 registers a stable inventory and stores per-book progress, retries, bounded reconciliation attempts and dead-letter outcomes. Saved command receipts reconcile an interrupted response without repeating a completed step. An ambiguous write without positive readback remains UNCERTAIN.
- Runs can pause/resume without discarding an in-flight write. Lease heartbeats preserve concurrent pause changes. Expired precommit cover work is fenced; an ambiguous catalog commit stays quarantined. One unavailable/deleted book does not cancel the other results. Large-PDF waits do not consume the uncertain-operation retry allowance.
- Background processing uses the existing once-per-minute cron and canonical R2 bucket. A cursor discovers persisted runs directly, so a missing secondary index cannot lose a job. Each invocation processes one run, at most 10 books sequentially, with a 20-second budget checked between books. Source I/O and provider calls have separate bounds. Existing Worker CPU/memory enforcement still applies; synchronous PDFium work cannot be preempted by a JavaScript timer.
- Background connector runs resolve the existing persistent connection internally and check its current account, scopes, native administrator permission, general consent and catalog visibility. Credentials are not copied into run records. Revoked/banned accounts or removed scopes stop processing. Website-created runs use the current authenticated tab to continue; they do not create an extra permanent delegation.
- Worker PDF input remains capped at 12 MiB, with bounded pixels/output and one renderer per isolate. Larger sources get `needs_browser`, including after a failed server retry budget. The management UI uses the existing PDF.js range transport: at most 1 GiB source, 256 MiB transfer budget, bounded canvas/output, stall/hard timeouts, cancellation and authenticated internal URLs. It does not expose a private provider locator/token. Browser output now crosses the same full decoding, versioned storage, owner checks, catalog CAS and readback as server output.
- Audit pagination saves a user-bound one-hour snapshot of book IDs. Each call processes at most five books and yields earlier after its elapsed-time budget, advancing by the actual number returned. Removed/unavailable entries are explicit unverified rows. Metadata-only diagnostics skip the decoder and never return READY. Snapshot expiry is an explicit error requiring a fresh audit.
- The native Encephalon dialog supports audit, selected batches up to 10, Repair All, saved run IDs (including plugin runs), pause/resume, old/current image previews, native upload/replace, visual acceptance and verified-version revert. The UI pauses its current run before reverting. Image versions and PDFs remain intact. Source-stale or undecodable history cannot be silently restored.
- Catalog rendering keeps a title placeholder under the image and labels it `Sampul sementara`. Browser decode/blank checks retain that fallback when an image is invalid. It is never counted as a genuine READY cover. Existing navigation, component IDs, Finance, subscriptions, auth and annotations are preserved.

No SQL migration, new bucket, new binding, new secret or cron-expression change is required. R2 run/receipt/proof records are private; native SQL v3 cover CAS remains authoritative. Reports and image history are retained; there is no broad automatic purge.

## External provider and image rights

The production search tool returned `COVER_OPERATION_UNAVAILABLE` 503. Source inspection establishes that unclassified exceptions collapse to that response; historical Worker logs were not available, so the specific upstream cause of that production request is not proven.

Independent real network reads from the cloud executor returned Google Books HTTP 429 with `RESOURCE_EXHAUSTED` / `rateLimitExceeded`, and Open Library HTTP 200 with two metadata results containing cover references for the controlled query. These are real metadata reads from a different execution environment, not proof of production Worker network access, licensing or successful image installation.

050 distinguishes provider timeout, unavailable/HTTP status, malformed content, absent candidates, insufficient identity, unverified rights, download and storage failure. Bounded retry/backoff and separate persisted provider circuits prevent repeated failure loops; 429 respects a retry window. Google Books failure falls back to Open Library metadata. Work-level Open Library data does not establish edition, edition year or an ISBN match. Candidates receive auditable matching checks/scores; strict identity checks still gate installation.

Search never copies images. Installation requires native administrator evidence review, a license/authorization reference and excerpt, an immutable private evidence event, and the exact validated image SHA256. AI boolean approval parameters are accepted only for client compatibility and ignored for authorization. The backend rechecks identity, current book fingerprint, proof event and image hash. Rights references are recorded, not fetched through an arbitrary-URL proxy. Known allowlisted image endpoints are fetched without redirects. URL-only or unclear copying rights do not authorize an R2 copy. No external image was approved/copied in this work package.

## Connector registry

Existing single-cover/search/apply/status tools remain. Batch rendering now returns a persisted `run_id`: enqueue completion proves registration, not repaired covers. Audit adds `snapshot_id`; status adds optional metadata-only diagnosis. New tools:

- `arbor_admin_repair_all_library_covers`
- `arbor_admin_get_cover_repair_report`
- `arbor_admin_continue_cover_repair`
- `arbor_admin_pause_cover_repair`
- `arbor_admin_retry_cover_repair`
- `arbor_admin_revert_library_cover`

After activation, refresh client tool definitions if stale. Native permissions remain required. A run receipt without a positive cover result is not PDF/cover acceptance.

## Validation

Controlled tests cover queue inventory/idempotency, concurrent drains, late-owner fencing, pause races, exact receipt replay, precommit recovery versus ambiguous commits, per-book failures, provider retry/circuits/429/fallback, snapshot pagination, banned/scope-revoked accounts, external identity/rights/hash changes, storage failure and native HTTP/MCP permissions. Native cron integration uses the real application handler with mocked upstream/auth/database/storage fixtures. It is not a real production scheduler acceptance.

Browser tests render an actual generated PDF over 12 MiB using real PDF.js byte ranges, decode/persist/read back WebP through the canonical cover manager, display it through authenticated fixture serving, compare versions, accept/revert and retain the original PDF/old image. They exercise 320/768/1440-pixel layouts and a dark browser preference. Existing reader regression separately covers canvas, offline/annotations, responsive toolbar and login. These are browser fixtures, not an authenticated production browser.

Final checks passed: 50 release-gate tests; two cover browser tests; 34 PowerShell deployment fixtures; 71 existing reader/browser checks; syntax checks on 20 changed/new JavaScript files; and `git diff --check`. The complete Wrangler build also boots with both compiled WASM modules, returns runtime 050 and denies unauthenticated cover management. Production-config dry-run succeeds at approximately 11.1 MiB uncompressed / 3.58 MiB gzip. These checks do not activate production.

The broad 60-test connector suite reports 42 passing and 18 failing test names, identical to the unchanged baseline. No new failing name was observed, but this is not an all-green regression result. The known older Finance/device/review fixture failures remain unresolved. No dependency, SQL schema, package or billing change was made.

Anti-slop delivery: native dialog follows existing green/neutral controls and typography; no visual asset, UI library, global navigation redesign or decorative animation was added. Measured contrast: body text 12.87:1, green links/focus on white 5.34:1, control borders on white 3.45:1 (non-text). Keyboard/Escape, responsive images, non-admin entry hiding and authenticated image delivery are covered by browser/native tests. Fixture, metadata, decoding and production visual acceptance are explicitly separate.

## Windows continuation and rollback

Use PowerShell 7 at `D:\Programs\PowerShell\7\pwsh.exe`. Keep npm cache, TEMP/TMP, node-gyp, Playwright, Wrangler logs and optional XDG directories under `D:\ArborVitae-Development-Cache`. Preserve the existing npm-cache junction. No dependency was added in 050; if installed dependencies are inconsistent, use `npm.cmd ci` against the committed lockfile.

Fetch and inspect the exact release commit without overwriting local changes; fast-forward only. First run the deployment fixtures and `Deploy-ArborFinal.ps1 -VerifyOnly` against the verified 93df/69ffe pair. **Do not run pre-deployment VerifyAssets against changed 050 local assets and 049 production.** A version/source mismatch requires reconciliation, not a guard bypass.

After that output has been checked, deploy with `Deploy-ArborFinal.ps1` through PowerShell/Wrangler. The script reruns release tests, dry-run, exact remote-head/clean-worktree/source-ancestry checks and before/after version/settings/binding/secret-name/cron checks. Public SHA checks now include app JS, automatic-cover JS and management JS. Record the actual new Version ID, Deployment ID and source message. Then verify runtime 050 and tools, process the priority batch, inspect authenticated image/reader appearance, and only then extend recovery over the catalog. Re-audit including the 16 unknown books; use metadata-only diagnostics and safe Worker logs if decoder/transport errors remain.

No verified staging deployment is available. Local workerd/build evidence is not a staging or production deployment. Cloudflare authorization does not grant Google/Microsoft file access. Restricted SharePoint/OAuth reader acceptance remains incomplete and Shared Cloud remains disabled. No unresolved private-source success is claimed.

Rollback baseline is the verified 049 version above. Pause every active 050 run, retain receipts/proof/image/source/catalog data, and reconcile in-flight/UNCERTAIN commits before a rollback decision. 049 does not understand all 050 job stages, scheduled runs or native evidence requirements; a blind rollback can reintroduce concurrency and rights-policy bugs. Prefer a compatible forward fix. A reviewed rollback must verify active source, traffic, bindings and cron again, preserve v2/scoped authorization and all data, and clearly disclose those regressions. No automatic rollback, lock deletion, database restore or cover-history deletion is authorized by this checkpoint.
