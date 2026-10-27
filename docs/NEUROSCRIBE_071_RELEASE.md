# NeuroScribe multiple question/answer pairs 071

Extends release ac4b7787dfd15727852c15ae5438ded67fbcd411 and PR #116. Student Tools favorites, archives/order, API configuration, added services, persistent audio, visible butterflies, mobile note gestures and the merged Loader.io file all remain included.

## Question/answer behavior

Recall and concept links now contain a repeatable list. Each pair opens/closes with its own native details toggle; users can add a new pair or remove an individual pair. Editing one pair leaves the others intact. Textareas are created only when their pair opens to limit mobile DOM cost.

Each pair has a stable ID and an independent review schedule. Practice selects due questions across all pairs rather than only the first question on each note. Grading changes only the selected pair. Blank questions do not enter practice. Existing single-question notes migrate to a stable first card with their original answer and schedule retained. The legacy first-question fields remain compatible.

The additive recallCards field survives local persistence, backup/restore and owner-bound encrypted sync. Concurrent same-source notes preserve additional cards and conflicting answers. All pairs participate in search, concept links, Companion context, Markdown, print and PDF output. Existing storage and sync size limits still apply; array validation accepts up to 10000 pairs and rejects malformed/duplicate IDs instead of silently truncating cards.

## Verification

- Thirteen notes runtime cases passed, including six new cases: legacy migration, 250-pair backup/encryption, per-pair edit/delete, legacy first-card edits, concurrent source additions/conflicts, malformed-card rejection.
- Expanded browser regression passed: add three pairs, remove a fourth, toggle, reload/readback, independently practice the second and third questions, print all pairs, include them in Markdown/backup and read them through Companion context.
- Mobile touch/fullscreen and earlier notes regressions passed in the same browser suite. The tested behaviors include tap/type, pinch smaller/larger without page zoom, a reduced keyboard viewport, Reader-close continuity and native-dialog editing.
- Prior release checks remain recorded in STUDENT_TOOLS_069_RELEASE.md and NEUROSCRIBE_LOADER_070_RELEASE.md. No skipped Student Tools implementation is implied by this follow-up.

The scoped design keeps the established Arbor paper/green palette and typography (ENERGY 1 / RHYTHM 1 / MOTION 1). Native details provide keyboard/touch toggles, 44px summaries, clear labels and existing focus styles. Pair actions have empty/error/normal states. No new dependency, decorative icon or visual asset was added.

## Deployment history

070 preview deployed successfully as aff221c7-3e59-4a8c-9ca8-be0ed9e9bebe. All 22 checked public assets matched exact source bytes; public Loader.io token returned 200 text/plain with exact 41-byte body. Live preview demo favorites worked, admin controls were absent, and the real A Soft Murmur audio kept playing in the same iframe after returning to Arbor. The demo was ended and the browser closed after the check.

The first production 070 attempt uploaded all 22 assets but Wrangler exited 1 with fetch failed before reporting an uploaded/deployed Worker. Direct production Loader.io verification still returned 404, so production success was not claimed. The final release includes this 071 addition and will be published via the same authorized explicit preview/production configurations with existing variables and bindings preserved. Completion evidence follows after direct verification.
