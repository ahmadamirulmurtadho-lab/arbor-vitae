# NeuroScribe book groups and independent study sessions 072

This release completes the clarification in NEUROSCRIBE_072_SESSION_CHECKPOINT.md and retains Student Tools 069, touch editor/Loader.io 070 and multiple recall pairs 071.

## Book/session behavior

The source identity now groups notes rather than identifying one combined note. Opening capture from a book after saving starts an empty session with a blank manual page/range field. Every new saved session receives its own UUID. Explicit editing from a selected session retains that session's ID and body. Reopening an unsaved draft for the same source keeps that draft. Saving again after typing during a pending save updates the same session.

The NeuroScribe list has book/source details toggles containing session details. Each session shows its created date/time and its own manual page reference, a text preview and an Edit session action. Sessions sort by creation time. Equal book titles with different canonical document/source IDs stay separate. Manually written notes with manually added references stay personal. Existing combined source notes are kept intact as historical sessions; no guessed splitting or text deletion occurs.

The additive sourceGroupKey is preserved by backup and encrypted sync. Distinct sessions remain separate through merge, even when created concurrently in two tabs. Each session retains its own recall pairs and review schedules. Selecting a session immediately updates the editor while pending saves remain queued.

## Long-edit autosave repair

The expanded browser test exposed a false-conflict case: rapid multi-line input could exceed the 64-version ancestry window before saving. The actual stored version then disappeared from ancestry, causing an unnecessary conflict copy. The client now remembers acknowledged local versions per owner and carries that version into the persisted snapshot. Another tab's unseen version is not treated as acknowledged, so real concurrent conflicts remain protected. Account reset clears the acknowledged-version map.

## Verification

- Eighteen notes runtime cases pass across 001/068/071/072: manual ranges, legacy compatibility, independent sessions, equal-title separation, historical combined notes, 250-pair Q&A backup/encryption, owner isolation, concurrent session merge and malformed input rejection.
- Expanded browser suite covers one book with separate page-8/page-12 sessions, empty new capture, nested toggles, explicit old-session editing, four independently retained sessions after two-tab writes, offline save/reload, one-record autosave and a second rapid 100-edit burst without false conflict.
- The same suite retains Q&A add/delete/toggle/reload/practice, all-pair Markdown/print, PDF output, encrypted sync, account isolation, delayed-save draft preservation and native touch/fullscreen/keyboard-viewport checks.
- Student Tools server/API tests remain green; its browser suites and live 070 preview evidence are recorded in the earlier release docs.
- Production dry-run with the explicit mahasiswa configuration passed after the environment reconnected, despite the host reporting low free C-drive space. No user files, browser data or dependency directories were deleted.

## Scoped design gate

The book/session hierarchy follows the approved Arbor paper/green style, ENERGY 1 / RHYTHM 1 / MOTION 1. Native details expose real group/session hierarchy; 44px summaries and existing visible focus styles support touch and keyboard. Date/page labels identify sessions. Previews are bounded and Edit session opens the full editable note. Text uses the existing verified ink/muted paper pairings; controls use the previously verified boundaries. No new visual dependency or decorative asset was added. Mobile/desktop results are rendered for review before publication.

## Publication — completed 2026-10-27

Application source commit: `55245809ded118d6cfdd9a8063b1e9230a08cf88` (includes integrated 072 source `90b97073d5277795221ff5c7d635111ac8b20225`). The final small layout change makes the mobile book/session list a single full-width column, increases its bounded scroll area and changes the stylesheet URL to `neuroscribe.css?v=072a`. The expanded browser suite passed again after this change, including full-width aligned mobile rows. Mobile and desktop screenshots were inspected.

Deployment used the existing explicit target configurations with `--keep-vars --minify --no-upload-source-maps`:
- Preview: https://mahasiswa-explore-preview.arborvitae.workers.dev — Worker version `a4018915-2461-442a-b6de-1c9db6a0cdc2`.
- Production: https://mahasiswa.arborvitae.workers.dev — Worker version `4e6207ca-a63c-493d-83b0-9cbcc11f9fe4`.
- Both Wrangler commands completed successfully. Existing runtime variables, three Durable Objects, production R2 vault bindings and cron schedules `* * * * *`, `23 * * * *`, `17 2 * * *` were retained. No credential rotation, data migration or load test was performed.

At `2026-10-27T11:46:30.219Z`, direct HTTP checks verified all 24 release assets against local Git blob hashes in production; the same check passed in preview. The canonical production root returned HTTP 200, matched the release index bytes, and referenced the 072a stylesheet. Anonymous catalog/favorites requests returned HTTP 401 as expected. A prior request using the historical 072 query string returned cached previous stylesheet/index bytes; the canonical root and actual 072a release URLs serve the new bytes and were verified.

### Loader.io ready

PR #115 is merged to main as `45b5dfa95431d95342326565a14cc89b3fe9413e` and its exact file is included in this deployment.

Direct GET: https://mahasiswa.arborvitae.workers.dev/loaderio-3be80543fb4b4402e50964f2d3e4d24c.txt
- HTTP 200.
- Content-Type: `text/plain`.
- Exact 41-byte response, no trailing newline: `loaderio-3be80543fb4b4402e50964f2d3e4d24c`.
- No redirect, login or application HTML.

The founder can now press **Memeriksa** in Loader.io. This confirms the verification endpoint, not a completed Loader.io dashboard verification or successful stress test.

### Deployment recovery evidence

The original 070 production attempt failed on fetch. The Windows environment temporarily disconnected during the subsequent 072 preview, leaving its result unknown at that time. After reconnection the recovered log proved preview `e3d7a6c9-f441-4301-ba43-d3cfc6a2b7dc` succeeded. Integrated 072 production then completed as `9ac20116-3b68-4a6b-aaf0-24f3b0c29472` and passed all 24 asset/token checks before the final single-column layout deployment above. These earlier UUIDs are superseded by the final versions.

The old GitHub QA failure remains undiagnosed: its failed job had no recorded steps and job logs were unavailable. No billing or code root cause is asserted. The valid direct Wrangler path was used with the active mahasiswa target configuration. The Arbor runtime connector responds, but its unchanged legacy build label is not used to identify this release; Worker UUIDs and matching asset bytes provide that evidence.

### Limits

Some third-party services still block embedding through their own browser policies/challenges. Internal wrappers do not bypass those policies or open external fallback tabs. Real A Soft Murmur playback continuing across internal navigation was verified during 070 preview; the unchanged implementation remains included. DeepL/LanguageTool real credentials still require owner entry in the in-app configuration; fixture tests are not live credential validation. Touch/browser tests use Chromium device emulation rather than the founder's physical mobile device.
