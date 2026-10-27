# NeuroScribe book sessions 072: accepted specification and checkpoint

Founder clarification, 2026-10-27 (Asia/Jakarta): one book is a group containing separate notes per study session. Opening capture from the same book after saving must start a blank new session, not preload the old text. The NeuroScribe list opens the book group with native details toggles and exposes the individual session notes and their manual page ranges. Editing an explicitly selected session must still reopen that session. An unsaved open draft for the same source must remain safe.

## Preserved completed work

- Release 070 source: ac4b7787dfd15727852c15ae5438ded67fbcd411.
- Release 071 exact tested snapshot: c355c2c0af3cbb3f686cfb69da911f1c19847d0e.
- PR #116 and branch feat/student-tools-notes-loader-070 contain Student Tools favorites, archives/global order, 15 additions, API dialog cancellation guard, persistent audio, visible disabled butterflies, mobile note gestures and the Loader.io file.
- Multiple Q&A work is implemented and tested: 13 notes runtime cases, expanded browser add/delete/toggle/reload, independent practice of questions 2 and 3, all-pair exports/print and Companion context. A 250-pair backup and owner-bound encrypted sync test passed.
- Reader fullscreen capture hosting, native-dialog editing, real touch tap/type/pinch, reduced keyboard viewport and continuing after Reader close passed.
- Five Encephalon browser tests and the scoped Lessons test passed.
- This clarification supersedes the previous single combined note body per source. Do not delete or inventively split old combined text.

## Concrete implementation changes still required

1. Capture without an explicit note ID starts with empty body, blank manual page range and no existing note binding. Only explicit edit actions reuse a note.
2. Save new captures with unique note/session IDs; remove fallback lookup by source key and deterministic source-only note IDs. Keep same-source grouping separate from note identity.
3. Group the sidebar by canonical source key/document ID, not book title. Keep personal notes separate. Book details show count; session details show created time and manual page references with an edit action.
4. Keep existing grouped/source notes intact as historical sessions. Do not infer old session boundaries from prose.
5. Repeated saves of the same still-open session update that session, including typing during a delayed save. A later capture after closing/saving starts a new session.
6. Extend source/context/export/backup paths to preserve independent session notes. Recall pairs and schedules belong to each individual session.
7. Update tests that previously asserted one record/body per source: now assert one visible book group with multiple independently editable session records.

## Required browser/runtime acceptance

- Book A session 1, pages 1–5, save; reopen A -> empty session 2, pages 6–10; both saved independently under one A group.
- Book B with the same displayed title stays a separate group when source identity differs.
- Old combined note remains readable and editable.
- Per-session Q&A stays separate; all pairs survive backup/encrypted sync and print.
- Unsaved draft reopened for same source survives; explicit old-session edit works.
- Two tabs create separate sessions without overwriting either. Offline save/reload and account isolation hold.
- Native fullscreen, mobile touch editing/pinch and Reader close continuity still pass.

## Deployment evidence and blocker

- 070 preview: https://mahasiswa-explore-preview.arborvitae.workers.dev, Worker aff221c7-3e59-4a8c-9ca8-be0ed9e9bebe.
- All 22 checked preview assets matched source bytes. Loader token returned 200 text/plain and exact 41-byte body.
- Live preview demo favorites worked without admin controls. The real A Soft Murmur loaded internally and audio currentTime advanced while its same frame was parked after returning to Arbor. The demo was ended.
- First production 070 attempt uploaded 22 assets but exited 1 on fetch failed before reporting deployment success. Direct production token still returned 404 afterward.
- Last confirmed production remains the earlier 068 deployment, ba53c11b-1bb0-45c6-93a2-a68ad1e66584; do not claim 070/071/072 production success.
- Windows execution environment subsequently disconnected (node_repl transport closed, selected environment unavailable, exec_command: No usable execution environment). Files and tests cannot currently be run there, and the authenticated Wrangler CLI is unavailable. This is not an approval rejection.
- Resume in the complete arbor-build checkout, not arbor-integrated or the user's D drive checkout. Source files of 071 were saved before the disconnection.
- Publish a final integrated preview, verify exact current assets, then deploy with explicit wrangler.mahasiswa.jsonc --keep-vars --minify --no-upload-source-maps. Preserve all existing bindings/secrets/schedules.
- Production verification target: https://mahasiswa.arborvitae.workers.dev/loaderio-3be80543fb4b4402e50964f2d3e4d24c.txt. Require unauthenticated HTTP 200 with exact body loaderio-3be80543fb4b4402e50964f2d3e4d24c before telling the founder to press Memeriksa.
- Loader PR #115 was merged as 45b5dfa95431d95342326565a14cc89b3fe9413e. Actions run 40465969095 failed with no runner steps, and job logs returned BlobNotFound. The inherited workflow targets an older Worker; do not rerun it as proof of mahasiswa deployment.
