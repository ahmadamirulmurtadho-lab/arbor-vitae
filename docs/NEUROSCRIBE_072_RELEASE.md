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

## Publication

The first 070 production attempt failed on a Cloudflare fetch and did not verify the token at the production URL. This integrated 072 release supersedes that attempt and the temporary environment-disconnection checkpoint. Final preview and production UUIDs, exact token verification and asset checks will be appended after publication. Existing variables, R2/DO bindings and cron schedules must be preserved. No load/stress test is initiated.

### 2026-10-27 publication interruption

Tested application source is commit `90b97073d5277795221ff5c7d635111ac8b20225` (tree `5f9594e1c6864cd01791cd2534b350136e34be47`). A final expanded browser run with added session-list screenshots was started after two passing runs; its final output could not be collected after the environment disconnected. The last code-bearing browser run had passed, including the 100-edit burst.

The integrated preview deployment was started using:
`node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.explore-preview.jsonc --keep-vars --minify --no-upload-source-maps`.
Its final log/exit status was not obtained. Do not assume either success or failure. Recover `work/release072-preview.log` in the original workspace and verify served files against this source commit before retrying or advancing.

The selected Windows environment subsequently became unavailable and the Node/terminal transport closed. The remaining GitHub and Arbor connectors do not provide Cloudflare deployment execution. The Arbor runtime connector responded successfully, but its unchanged build label does not establish publication of 072. The web retrieval service could not access either the production Loader token URL or the preview JavaScript URL; that result is not HTTP status/body proof.

**Production 072 is not confirmed. Loader.io is not yet declared ready.** Last directly verified production Worker was 068 UUID `ba53c11b-1bb0-45c6-93a2-a68ad1e66584`. The earlier 070 preview UUID and live audio evidence remain historical evidence only.

Resume in the existing complete `arbor-build` workspace; do not overwrite the user's D-drive checkout. Inspect the preview log and final browser output, verify the 24 release assets/token/auth guards in preview, then deploy using `wrangler.mahasiswa.jsonc` with the same keep-vars/minify/no-upload-source-maps options. Preserve existing R2/DO bindings and three cron schedules. Verify the production Worker UUID and matching release asset bytes. Directly GET `https://mahasiswa.arborvitae.workers.dev/loaderio-3be80543fb4b4402e50964f2d3e4d24c.txt`: require HTTP 200, exact 41-byte body `loaderio-3be80543fb4b4402e50964f2d3e4d24c`, no login/SPA redirect. Only then report that the founder can press Memeriksa. No further founder permission is required for this already-authorized release.

PR #115 is merged as `45b5dfa95431d95342326565a14cc89b3fe9413e`; the token is included in the integrated source. The old QA run's root cause remains unproven: failed job had no recorded steps and job logs were unavailable. Do not present that as a diagnosed code or billing problem.
