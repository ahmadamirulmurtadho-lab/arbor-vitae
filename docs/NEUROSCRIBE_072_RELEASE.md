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
