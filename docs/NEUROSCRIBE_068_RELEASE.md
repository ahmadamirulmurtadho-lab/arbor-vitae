# NeuroScribe 068: manual page references and floating editing

Date: 27 October 2026, Asia/Jakarta.

## Behavior

Page references are user-entered and optional. Single pages and ranges such as `8`, `1 sd 10`, `1 s.d. 10`, `1 sampai 10` and `1–10` are accepted. Reversed, zero, incomplete and excessively large page values are rejected without discarding the draft. PDF Reader capture no longer supplies its current page number. Source identity remains independent of page ranges, so notes from the same source still consolidate.

Existing source records retain their page numbers. The additive `pageEnd` field survives validation, merge, backup and encrypted synchronization. References in Markdown, print/PDF output and Companion note context include the range. Page references can also be edited in the note's source list.

The source editor can be moved and resized with pointer or keyboard controls, enlarged, reduced and maximized/restored. The text editor remains editable at each supported size; fields scroll within the floating window. Selected private notes can open using the new Jendela melayang button without creating a duplicate note.

Autosave now reads and writes only modified note records, merging each against its stored version in the same IndexedDB transaction. It no longer clones, merges and rewrites the complete collection on every save. List rendering is debounced and an empty search does not concatenate every note body. Database opening and transactions have bounded waits and retain drafts on failure.

Saving captures stable source, note and session snapshots. Edits typed while saving remain visible for the next save. Completion of an older save cannot close a newly opened draft. Opening capture again for the same source preserves the open draft.

## Validation

- NeuroScribe/Companion runtime suites: 13 cases passed.
- Manual-range and Student Tools 066/067 runtime suites: 31 cases passed.
- Affected Connector/administrator regressions: 32 non-workerd cases passed; both original workerd tests then passed when launched with the explicit project working directory through the Node runtime. The shell launcher rejected an ancestor-directory lookup; no access permissions were changed and the regression assertions were not weakened.
- NeuroScribe browser regression passed: manual ranges, floating edits of existing notes, pointer/keyboard movement and resizing, 320/390/768/1440 widths, increased text size, delayed-save draft preservation, source consolidation across tabs, offline editing, backup/restore, PDF/print, synchronization and account isolation. The write counter verifies that editing one note does not rewrite unrelated notes.
- Student Tools 067 browser fixture passed for responsive alignment, admin-only disclosure, configuration state/input clearing, focus, keyboard Escape and closing during unlock. This fixture uses synthetic credentials, not live provider accounts.
- Pinned PDF.js verification and production Wrangler dry-run passed. No database migration or provider-vault master-key change is required.

The actual user's intermittent hang has not been reproduced with their private dataset. The identified full-collection save and redraw paths were removed, and delayed storage is covered by synthetic browser tests.

## Scoped UI delivery gate

Design read: a calm Arbor learning editor using the existing paper/green palette and inherited typography, ENERGY 1 / RHYTHM 1 / MOTION 1. The resize controls serve editing alongside reading; scrolling is confined to editor fields so actions remain reachable. No new logo, decorative image or UI dependency was introduced.

Hard gate PASS for the changed editor: real controls exercised in the browser fixture; invalid/empty/error paths retain drafts; narrow layouts and larger text remain editable; keyboard move/resize and visible focus work; visible copy contains no invented claims or metrics.

Purpose gate PASS: the floating-window shadow indicates elevation above the reader; the diagonal resize glyph indicates its action; existing typography and green accent preserve product identity. No decorative animation, glow or background pattern was added.

Human gate PASS for changed control pairings, calculated using WCAG luminance: ink/paper 11.64:1, muted text/paper 5.98:1, control boundaries/paper 3.64:1, focus/paper 5.98:1, white/primary button 8.05:1. Floating views were rendered and inspected at mobile and desktop widths.

Craftsmanship gate PASS for this scope: existing note IDs, source grouping, role checks, encrypted sync, PDF export and owner isolation are covered by regressions. No claim is made about unrelated providers' complete third-party workflows.

## Release scope and deployment

This source is based on the saved 067 implementation, whose administrator catalog/API configuration is now locally validated. Real DeepL/LanguageTool credentials still require owner entry through the in-app settings.

Favorites, catalog archive/reorder, additional curated websites, butterfly visibility and persistent ambient audio remain in the separately discussed Student Tools plan; they are not represented as implemented by this notes repair.

Production preflight matched the 066 application assets and Worker version `1d1d3d73-063c-4fb3-aa96-8f365d089035`. Publish preview first, verify the exact changed assets, then publish production with existing variables, R2 bindings, Durable Objects and cron triggers preserved. Deployment completion is recorded below.


## Deployment completion

Deployed source commit: 463bb1aac417f41a86233cbff865114e4f6c8ff4. Source files were byte-compared with the tested Windows tree before publication; the temporary checkpoint reconstruction differences were corrected.

- Preview: https://mahasiswa-explore-preview.arborvitae.workers.dev
- Preview Worker version: 933e319a-52a7-4cc7-8a11-f549b20b4443
- Production: https://mahasiswa.arborvitae.workers.dev
- Production Worker version: ba53c11b-1bb0-45c6-93a2-a68ad1e66584
- Both Wrangler deploy processes exited 0, each uploading 11 changed static assets.
- Postflight on both origins: all 11 checked frontend assets (including HTML, app bridge, Student Tools assets, note core/output/window/editor/CSS and Reader JS) returned HTTP 200 and matched local Git blob hashes exactly.
- Anonymous Student Tools catalog access returned HTTP 401 on both origins.
- The authenticated Arbor connector runtime tool responded successfully after deployment.
- Production preserved all three R2 buckets, all three Durable Object bindings, AI/assets bindings, existing runtime variables and all three cron triggers using --keep-vars. No credentials were inserted or rotated by this update.
- The connector's inherited build_id/work_package strings still refer to older packages. Identify this deployment by the Worker UUID and verified asset hashes, not those inherited strings.

The final expanded browser rerun completed and passed, including the range-specific Markdown/print assertions. The scoped editor delivery gate is complete for this release. Real provider-key authentication still requires owner credentials and was not simulated as a successful live provider call.
