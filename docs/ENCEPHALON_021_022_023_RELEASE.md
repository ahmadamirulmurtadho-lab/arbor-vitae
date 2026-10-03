# Arbor Vitae candidate 1.6.1 — UI-021 / Ownership-022 / Auto-cover-023

Date: 2026-10-03. Status: **NOT DEPLOYED**. No production merge or migration.
Baseline main: `d8d6c3b319a63dc4366b145046dee2d855d6feaf` (verified from GitHub).
Branch: `feature/scenic-encephalon-ownership-autocover-021-023`.

## Purpose and canonical owners

Learning header remains owned by `public/index.html`, `arbor-learning-dashboard.css`
and the existing Learning controller in `app.js`. The supplied scenic PNG was
converted deterministically to a 59,178-byte WebP; no new artwork was generated.
There is no established original-asset directory, so no redundant PNG was added.
The custom header Back element is removed; natural history/popstate is preserved.
Anime Senja sidebar, character picker, permanent video thumbnail and locked modules
retain their canonical owners. Minimum measured header metadata contrast: 4.644:1.

Encephalon catalog remains `arbor-library-catalog.js`, integrated through `app.js`.
Worker routing remains `worker/index.js`; source, cover, catalog cleanup and R2
multipart modules retain their existing responsibilities. A new scoped
`learning-library-ownership.js` calls the existing least-privilege Neon bridge.
The canonical PDF Reader is unchanged; its bridge gains no mutation function.
Auto-cover imports the same prepared local PDF.js 5.6.205 runtime independently.

## Authorization and privacy

| Action | Owner non-admin | Other non-admin | Learning Administrator |
|---|---|---|---|
| Read published books/covers | Yes | Yes | Yes |
| Add validated Drive PDF | Yes | Yes | Yes |
| Edit/delete/change Drive source | Own only | No | Any book |
| Manual/automatic cover write | Own only | No | Any book |
| Direct PDF/R2 multipart upload | No | No | Yes |
| Rename/delete global labels | No | No | Existing admin policy |
| Select existing active labels | Own book | No | Yes |

Anonymous and accounts without normal Encephalon access are denied. The Worker
resolves actor and Administrator permissions server-side before any storage write.
SQL rechecks ownership under a row lock. No owner/admin body parameter is trusted.
No Encephalon capability changes global Learning, Sinaps, block, Companion or Finance
authority. Reader APIs continue to read/render/warm; no catalog editor is added.

Catalog returns derived edit/delete/source flags, not owner UUIDs. Column SELECT
grants additionally protect book/label/mapping actor UUIDs from direct Data API.
Drive URL/ID, R2 key, private source pointer and database credentials are excluded.
Cover jobs expose an opaque source hash, update timestamp and cover version only.
The Drive validator accepts file URLs on drive.google.com, rejects folders,
credentials and arbitrary providers, requires a known size within 1 GiB and PDF
signature, and reads bounded multiple chunks so split signatures are supported.

## Database impact and source consistency

Candidate migration: `ACMS_ENCEPHALON_OWNERSHIP_022_AUTO_COVER_023.sql`.
No database role, service-role key or broad authenticated mutation grant is added.
Existing published-read RLS policies remain unchanged. Two book columns are added:

- `source_revision`: private UUID pointer to an immutable R2 source record.
- `cover_needs_generation`: safe catalog flag for a stale automatic cover.

Private bridge-only functions have explicit `search_path=pg_catalog`:
`library_mutate_book_v3`, `library_book_permissions_v3`, and
`library_source_revision_v3`. Public/authenticated/anonymous execution is revoked.
Existing v1/v2 remain for compatibility. Non-admin mutation uses existing active
labels only; Administrator retains the canonical label creation behavior.

A source edit stages `__learning/library/source-revisions/{book}/{revision}.json`,
then atomically commits metadata, pointer and cover flag with SQL update-time CAS.
Content/cover/warming resolve only the committed pointer. Legacy NULL pointers
continue reading the existing fixed source record. This prevents a concurrent
cover job from committing a cover for an uncommitted source. Cover CAS rejects a
changed book/source; source edits preserve monotonic cover versions and mark AUTO
covers for regeneration. MANUAL and unmarked legacy covers are preserved.

## Cover generation and backfill

`arbor-library-auto-cover.js` renders page 1 only, width 600 pixels, preserved aspect
ratio, WebP quality .78. It uses the authenticated internal content callback and
opens no Reader UI. No OCR or new Worker PDF rendering dependency is used.
PDF.js streaming/automatic fetching are disabled; range chunks are 64 KiB. Some
PDFs require additional structural ranges or the whole file if ranges are absent.

Generated covers use the canonical private R2 cover prefix
`__learning/library/covers/{book}/v{version}.webp` with AUTO/source/page metadata.
Manual covers use MANUAL; unmarked legacy covers are treated as manual. Exclusive
private version claims prevent cross-format writers from sharing one version.
A conditional private high-water counter prevents reusing old versions after
explicit cover removal; allocation retries at most 32 times on contention.
Cover reads use the authenticated cover endpoint independently of Reader opening.

New own books and Administrator-created Drive/R2 books enter the same queue.
Administrator catalogs incrementally backfill legacy missing covers; ordinary
owners only write their own covers. Concurrency is one, idle scheduling pauses in
hidden tabs, with three attempts and bounded exponential delays. Session storage
persists only account/book IDs, update revisions and retry counters. Reopening or
reloading the catalog resumes eligible work; changing a source resets its attempts.
The browser must be open: this is not an always-running Cloudflare rendering job.

Render failure does not roll back a valid book. The placeholder remains. PDF page,
document and canvas resources are released; rendering has a 45-second deadline,
2 MiB encoded ceiling and a pre-allocation 6000-pixel height guard. Maximum raw
canvas at that bound is 14.4 MB; PDF.js adds document-dependent memory.

## Validation and performance

Local core/static/runtime regression gate: 43 suites PASS, 0 FAIL, including the
isolated SQL runner. SQL: 30 synthetic assertions PASS plus fixture rollback,
active-pointer rollback guard, and migration rollback verification.
Focused backend security: 67 assertions PASS across wrappers, actual Worker
routes/matrix, storage concurrency and surface boundaries (fixture identity/DB/R2).
Learning browser: 244 assertions PASS; catalog/Reader/offline browser: 84 PASS;
auto-cover browser: 19 PASS; Finance admin-fee browser: 76 PASS.
Required sizes covered: 1440×900, 1024×768, 390×844, 360×640.
Reader benchmark passes native text, Drive proxy fixture, search, navigation,
zoom, scan-PDF and OCR; fixtures contain no customer data.
30 JavaScript syntax checks and Wrangler production dry-run PASS; dry-run deploys nothing.

Observed synthetic first-page cover: 600×900, 1,552 bytes, 195–1,059 ms across local
runs. This is a small colored/text PDF, not a typical scanned-medical-book estimate.
Live Drive contributions, authenticated production roles, R2 writes and realistic
large/scanned-book cover memory/performance remain unverified. Neon QA branch
creation hit the account branch quota; no existing branch was deleted/reused and
production was untouched. SQL was executed locally in PostgreSQL via PGlite.

Browser evidence and detailed JSON are under ignored `qa-local/`; CI uploads its
own evidence. See the UI and frontend release records for individual checks.

## Deployment gate, limitations and rollback

Merge, production migration and deployment require separate Founder authorization.
Apply the scoped migration before deploying this Worker/frontend together; the
candidate catalog/content bridge fails closed if v3 functions are unavailable.
PR CI deploy jobs remain limited to main push/dispatch, so a candidate PR cannot
deploy production. Smoke markers are updated for the eventual approved UI-021.

Each committed-source content request adds a private SQL pointer lookup. Ambiguous
infrastructure failures retain potentially committed assets rather than deleting
live content; unreferenced staged records/version claims can require operator
cleanup. No automatic destructive orphan cleanup is introduced in this scope.

Before first migration/deployment, rollback is simply discarding/reverting this
candidate. After immutable pointers exist, restore each committed private source
record to its legacy `__learning/library/sources/{book}.json` path under a controlled
maintenance window, preserve PDF/cover objects, then explicitly clear those DB
pointers. Only then run the candidate rollback SQL and deploy the baseline Worker
and frontend together. The rollback script refuses non-NULL source pointers to
prevent losing access to PDFs. Do not publish private source records in evidence.

Changelog 1.6.1: approved scenic header; scoped community Drive ownership; safe
catalog permissions/labels; immutable source revisions; automatic first-page
covers; incremental legacy backfill; migration/rollback and regression gates.
