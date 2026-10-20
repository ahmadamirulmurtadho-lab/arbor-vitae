# Encephalon administration 053

Date: 2026-10-20. Prepared build: `ARBOR-ENCEPHALON-ADMIN-053-RC1`.

Revision 054 subsequently extends lesson HTML limits, metadata/covers and offline/stabilo support. See `LEARNING_LESSONS_054_CHECKPOINT.md`; the 053 boundaries below describe this revision's original state.

## Implemented behavior

This revision includes the previously committed lesson implementation 052. It extends the existing Learning catalog, reader, native administrator authorization, consent and cover services; it does not replace them.

- General Library keeps its heading and description above an adjacent cover icon, Informed Consent and add button. The management buttons require native `learning.manage`. The chosen book/butterfly motif is used in Encephalon and lesson toolbars. The transparent PNG is a generated reconstruction from the approved visual reference, not a copy of the original attachment's pixels or a generated cover for any PDF.
- Authorized administrators click the heading or description to edit plaintext in place. Enter or blur saves globally; Escape cancels. Client writes are serialized and server writes use actual R2 ETag conditions, so successive fields do not conflict with the editor's own preceding request and competing administrators cannot silently overwrite each other. Failed edits retain their draft text in the status message.
- Clicking Informed Consent as an administrator opens its label/title/text editor; the editor also provides a read action. Ordinary users can read and accept but cannot edit. Any actual consent label/title/text change creates a new version and server timestamp, displays WIB time, and records actor plus before/after history. An unchanged save does not invalidate acceptances. Header-only edits preserve the exact legacy consent hash.
- Everyone, including the editing administrator, must accept the latest general consent before subsequent online Encephalon/Thalamus entry or content access. The browser rechecks online acceptance rather than trusting an already-open session. Existing personal acceptance records are retained. Offline cached content cannot learn about a later server edit while disconnected; consent is not DRM and cannot retract already received content.
- The existing administrator source endpoint now returns an approved canonical Drive file URL or the validated original Microsoft sharing URL. The native editor displays it in a separate readonly field with Copy; saving metadata does not unintentionally replace the source. Ordinary contributors/users do not receive this field and the server denies their administrator-source and health requests. Account changes and permission loss clear the displayed link. Existing authorized page/text tools continue to supply content without returning private provider URLs.
- Cover management searches the loaded catalog by title, author or edition. Each match offers source/cover inspection, targeted cover recovery, the native reader, and book information editing. Inspection checks a bounded PDF prefix through the existing source proxy and audits the cover object. It distinguishes inaccessible, missing, unauthorized and invalid PDF responses. A valid header is explicitly not proof of complete PDF parsing, offline storage or browser success. Valid covers remain intact; existing queue, lease, validation, external-image approval and readback rules remain in force.
- All active catalog labels appear in one horizontally scrollable strip. Strip buttons and the symmetric checkbox grid share the same selection; clicking again deselects. Several labels can be selected together, retaining the existing AND filter. Semua clears labels. The Filter button opens/closes its panel without clearing selected labels.
- Connector registry adds `arbor_admin_check_library_book_health`, scoped to `learning:admin` and native `learning.manage`. Existing administrator source tool exposes the private link only after native authorization. No new wildcard permission, authentication bypass or subscription override is introduced.

## Multiple classes and storage

Classes continue to come from the canonical catalog managed by System Maintainer. There is no Bismillah-only hardcoded material list. A newly added active subject opens an empty catalog with its own consent and administration controls. Material, HTML, cover, history and acceptance keys include both block and subject: `__learning/lessons/<block>/<subject>/`. Identical subject IDs in different blocks remain separate, as do identically titled materials in different classes. Cross-class material IDs cannot retrieve another class's PDF or cover.

Lesson PDFs use the existing authenticated source adapter and ArborDocumentReader, including the 051 worker recovery. Lesson PDF size is initially bounded at 100 MiB in memory; lesson offline storage and annotations remain outside this increment. Interactive HTML is uploaded privately to the existing R2 bucket, up to 2 MiB, and opened through the existing short-lived cookie-bound sandbox grant. The original attachments are not included in Git or automatically published to a class. Administrators upload them through that class's plus icon after deployment. Details and the original attachment hashes remain in `LEARNING_LESSONS_052_CHECKPOINT.md`.

New global text records use `__learning/library/presentation/current.json` and immutable history intent/commit receipts. Defaults remain unchanged until an administrator edits. No SQL migration, dependency upgrade, new bucket, binding, secret, cron, package or billing change is needed. Existing books/PDFs, Finance, subscriptions, authentication, annotations and offline records are not rewritten. Bulk operations retain the native step-up rules already required by their existing endpoints; this change does not remove all System Maintainer safeguards.

## Verification performed

These results are development checks, not production provider acceptance:

- Canonical deployment backend gate: **73 tests passed**, including real workerd/R2 conditional writes, native MCP permissions, lifetime/scoped administrator checks, existing import/cover concurrency, dynamic consent and class isolation.
- Encephalon browser suite: **3 cases passed**, covering icon decoding; adjacent 44px controls with 8px gaps beneath the heading at 320/390/1024px; all 35 fixture labels and synchronized multi-select; plaintext edits, rapid successive field saves, global readback, administrator and ordinary-user reacceptance; title-based diagnostics; and administrator-only source visibility.
- Lesson browser suite: **5 cases passed with both actual supplied HTML attachments**, their original interactive controls, sandbox/session isolation, actual PDF.js rendering and stored image decoding, cancellation/worker recovery, additional canonical subjects and the same subject ID in a second block. PDF provider responses in these tests are controlled fixtures, not real Google authorization.
- Existing PDF reader browser suite: **71 checks passed**, including OPFS/offline and highlights. Existing cover and 051 recovery browser suites: **6 cases passed**. The legacy large-cover fixture was updated to include the current toolbar; its complete rendering/readback/review/revert assertions then passed.
- Existing consent browser behavior passed, including persistence, account isolation, keyboard trapping, failed saves, stale versions and offline cache. Consent readability passed **18 theme/size combinations**, with minimum measured contrast 6.36:1, plus 200% scaling.
- PowerShell deployment fixture suite: **40 cases passed**, including stale/wrong-MIME icon rejection. These fixtures perform no Cloudflare upload or real provider request.
- Pinned browser PDF.js runtime integrity, JavaScript syntax, Git whitespace and production-config Wrangler dry-run passed. Dry-run: 6038 public files, Worker 11369.05 KiB / 3672.85 KiB gzip. The renderer engine and pinned browser worker were not upgraded.

There is no dedicated lint/typecheck script in this repository. Historical broad Connector baseline failures recorded in 052 are not claimed fixed. The reported anatomy/physiology book is not diagnosed by fixture success; its actual source and full reader/offline behavior still need the new targeted diagnostics with an authorized account. No real SharePoint/Microsoft OAuth acceptance or catalog-wide cover backfill was performed. Shared Cloud 047 remains disabled. Cloudflare credentials never imply Google/Microsoft source authorization.

## Deployment and rollback

No 052/053 production deployment has been performed from this environment. Last verified production remains:

- Worker `mahasiswa`, `https://mahasiswa.arborvitae.workers.dev`.
- Version `18d55527-032b-455d-a0b1-0a5a77b6cf4a`.
- Deployment `59dd495b-7093-47d6-8f7f-ee849ec1bd5b`.
- Source `f87ed3e558df1431b75e838a63bf533e5da41efe`.

Use the existing Windows PowerShell 7 deployment script from the clean, committed, pushed branch on D:. Keep npm/TEMP/TMP/Playwright/node-gyp session paths on D:. Reuse a terminal credential or enter it through `Read-Host -AsSecureString`, never chat/Git. Run VerifyOnly and actual deployment with the same expected version/source above. Stop and reconcile any production change rather than replacing the guard with an unreviewed version.

The canonical script runs backend checks and dry-run before upload, rechecks production races, preserves settings/bindings/secrets/cron, verifies new source metadata and 100% active traffic, then checks public routes and SHA256/MIME for 15 assets including the icon, presentation and lessons. It does not prove authenticated rendering from an asset upload alone.

After deployment, record the actual commit/version/deployment and verify signed-in Encephalon and at least two real classes created through Maintainer. Upload the original HTMLs to the intended class, exercise them, open an authorized Drive PDF and recover its cover. Verify another class remains empty/unchanged and ordinary accounts have no management/source access. Edit one consent character and confirm reacceptance. Test the reported problem PDF in both reader and offline storage before calling that source healthy.

Rollback remains the previously verified 051 version. First reconcile the newly active version/source/settings. From the same Windows terminal use installed Wrangler `rollback 18d55527-032b-455d-a0b1-0a5a77b6cf4a --config wrangler.mahasiswa.jsonc --message "Rollback Learning 053 to verified 051"`, then verify the actual source/assets, bindings/cron and reader. Preserve all new lesson, text-history and consent records; no data/schema deletion is required. The old application cannot enforce new dynamic consent versions, so review that consequence before choosing rollback. This is a prepared procedure, not an executed rollback.
