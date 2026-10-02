# Encephalon desktop library

Encephalon is the universal General Library. Its query, labels, sorting, covers, offline state and Reader do not depend on the selected Learning block. Area 17 and the other Learning surfaces keep their existing navigation.

## Design and behavior

Design Read: a quiet academic medical library, with covers as the focal point. ENERGY 1 / RHYTHM 1 / MOTION 1. A single dark teal accent identifies selection and focus. Repeated 2:3 covers create a bookshelf rhythm; muted author/edition lines preserve hierarchy. Serif text on an honest title placeholder evokes a book cover; controls use the Learning sans-serif family. Cover shadows distinguish the book from the page. No generated cover artwork or invented catalog content is supplied.

The catalog expands to five columns on desktop and two on phones. Protected cover blobs load near the viewport, reserve dimensions and fall back to a title placeholder. Search includes title, author, description and label names. Categories, multiple labels and completed offline copies combine with five stable sorts. The authenticated endpoint retrieves published rows in batches of 100 instead of silently truncating the catalog at 100.

A book opens directly into the existing Reader with its title and author, an immersive viewport shell, page/zoom controls, contents, text search, offline action and fullscreen. Closing restores the catalog query, sort, scroll and focus. Background content becomes inert while reading. Native fullscreen retains an accessible exit control. Source URL/file controls remain available in the generic Reader and are hidden in library reading mode.

## Administration and storage

The catalog returns `can_manage` from the server's existing `learning.manage` decision. This controls Add Book and per-book management menus; all writes independently enforce that permission and same-origin requests. Add Book keeps the existing resumable private R2 PDF upload and optional Drive source. New catalog metadata is validated before source writes. Editing covers metadata, publisher/year/subtitle, descriptions, label assignments, and cover replacement/removal. JPG/PNG convert locally to WebP; AVIF/WebP use the existing bounded binary validation. The cover limit remains 2 MiB.

Edits and confirmed deletes require the exact `updated_at` value. Concurrent changes return 409. A provisional cover gets a unique version and is removed if the database mutation fails. Canonical metadata and label assignments commit in one database transaction.

Migration: `database/ACMS_ENCEPHALON_DESKTOP_LIBRARY_001.sql` adds subtitle, publisher and publication year to the existing book table. The mutation and existence functions are executable only by the existing Worker bridge role. Authenticated/anonymous SQL execution and direct table deletion are not enabled. Existing RLS stays in force.

Delete semantics: remove book-label mappings and the book atomically; keep reusable labels. Each deletion attempt queues its own private cleanup job before commit, so a failed concurrent attempt cannot erase an earlier committed job. Cleanup verifies that the canonical book is absent before removing its owned R2 PDF, source, cover versions and upload session. Failed cleanup retains the job for the existing scheduled retry. External Drive originals are not removed. The deleting browser removes its OPFS copy; already downloaded copies on other devices cannot be remotely erased.

## Preservation and rollback

The PDF engine, Range/206 delivery, OPFS local-first open, 16 MiB offline chunks/warming, existing storage budget, bounded render cache, adjacent pre-render and double buffering are preserved. Text search uses the current PDF.js document. No second PDF engine is introduced.

Deployment order: validate the migration on a temporary Neon branch; run its fixture test; apply the additive migration to production; merge only after all PR checks pass; use the existing main CI/CD deployment and smoke gate. Reverting application code is compatible with the additive columns/functions, which can remain installed. Do not drop existing library tables or erase user content as rollback.

## Validation evidence

- All 36 CI core regression groups pass locally, including existing upload/resume, source, warming, offline and Reader contracts.
- Existing Learning browser: 230 checks across 360, 390, 430, 768, 1024 and 1440 pixels. Existing Admin Fees browser: 76 checks.
- New browser fixture: 390, 768 and 1440 pixels; permission visibility, protected cover fallback, responsive grid, no overflow, block independence, search/filter/sort, native fullscreen/exit, focus containment, navigation/zoom/contents/text search, bounded cache, restored catalog state, OPFS open without a network PDF probe, admin Add dialog, metadata/labels, PNG conversion/cover replacement and confirmed deletion. Fixtures are labeled QA and do not enter production.
- Existing synthetic Reader benchmark: native and Drive PDF text extraction, zoom/navigation/sidebar/cache and scanned-page OCR pass. Synthetic measurements are not production performance claims.
- Neon QA branch: `br-patient-silence-aztploa5`. `tests/ENCEPHALON_DESKTOP_LIBRARY_001_database.sql` verifies bridge-only execution, transactional create/edit/labels, stale-write rejection and canonical deletion. Its fixtures roll back.
- Wrangler production dry-run and existing production PDF.js module/worker probe pass. CI repeats the core, browser and deployment checks. Browser screenshots and JSON evidence are retained as CI artifacts.

## Anti-slop delivery gate

Scope is the redesigned catalog, dialogs and library Reader shell. Existing unrelated app surfaces are covered by their regressions.

| Rules | Result | Evidence or purpose |
| --- | --- | --- |
| R-02, R-03 | PASS | Plain product copy; no new em dash. Browser geometry verifies no horizontal overflow; screenshots cover phone, tablet and desktop. |
| R-17, R-18, R-23, R-36, R-38 | PASS | No invented statistics, people, testimonials, cover art or performance/security claims. QA fixtures are explicit. |
| R-24, R-26, R-27, R-35 | PASS | Existing navigation retained. Controls call actual search/filter/editor/Reader/storage actions. Loading, empty and retry/error states exist. Browser click-through and runtime failure/permission tests are recorded. |
| R-25, R-32, R-34 | PASS | Dark teal/white selected categories, dark text/neutral surfaces, visible focus; tested against global theme overrides. Reader focus trap and Escape/back are exercised. |
| R-28, R-33, R-37 | PASS | No FAQ. Features authored in source. User direction and dials declared before implementation. |
| R-01, R-04, R-07, R-08, R-09, R-10, R-13, R-22 | PASS | No added gradient/glow/glass, pattern, decorative arrows, marketing capsule, generic illustration or decorative icon set. Existing search/navigation icons retain their functions. |
| R-06, R-12, R-14, R-19 | PASS | Academic placeholder typography, shallow book elevation and consistent cover proportions have stated purposes. Motion is limited to a small hover displacement and respects reduced motion. |
| Liveliness | PASS | Dials and Design Read explicit; covers/PDF are the focal points; structural whitespace, one teal accent and repeated bookshelf proportions provide identity. |
| C-1 through C-5, R-05, R-11, R-15, R-16, R-20, R-21, R-29, R-30, R-31 | PASS | Composition serves catalog/reading tasks, uses specific action labels and a restricted palette. No marketing template, forced dark surface or fabricated content. |

## Current limits

Text search needs a PDF text layer; scanned books retain the existing generic Reader OCR capability. No automatic first-page cover extraction or PDF replacement flow is added. Cover selection/removal uses the editor. The catalog returns an explicit error above 10,000 rows rather than returning a partial library. Remote devices may retain their already downloaded offline copies after canonical deletion.
