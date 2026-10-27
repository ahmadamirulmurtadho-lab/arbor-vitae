# PDF fullscreen auto-scroll and NeuroScribe gestures 073

## Behavior

Fullscreen PDF reading has an opt-in Auto-scroll button and a Kecepatan details panel. Speed ranges from 10 to 120 CSS pixels per second, initially 30. Changing speed while scrolling does not pause playback. The setting lasts only in the current app runtime; running state is never persisted or resumed automatically.

A fractional position accumulator avoids losing low-speed movement to rounded scrollTop values. The animation delta is capped at 100 ms to avoid jumping after a delayed frame. Continuous PDF scrolling uses the existing viewport renderer and page cache rather than forcing page navigation or reloading the document.

Auto-scroll pauses on manual pointer/wheel/navigation input, focus in a note/text field, opening the reader Companion, document visibility loss, exit from native fullscreen, document reset/book change, close, and the end of the PDF. It remains off on re-entry. Controls live inside the reader dialog and are visible only in native fullscreen. They are disabled without a ready vertical PDF. A bottom reading inset leaves room to reach the final PDF content above the controls.

NeuroScribe keeps two-finger pinch resize, header dragging, edge resizing, and its keyboard fallback. Native panning stays enabled in editable fields while browser pinch zoom is excluded over the note window so the window gesture can handle resizing. A new Ctrl/Meta wheel handler supports desktop trackpad pinch, prevents page zoom only for that gesture, and retains normal wheel scrolling. Starting a two-finger pinch cancels pending drag geometry. Existing size icons remain absent.

## Validation

- 19 runtime cases pass: notes 001/068/071/072 plus the sequential Encephalon reader-opening harness.
- Expanded NeuroScribe browser suite passes, including simultaneous and sequential two-finger shrink/expand, actual modifier-wheel input, no visualViewport page zoom, editing after resize, keyboard viewport, fullscreen/modal hosting, separate book sessions, Q&A and owner isolation.
- PDF_AUTOSCROLL_073_browser.cjs passes at 320, 390, 768 and 1440 pixels using a real four-page generated PDF and the pinned real PDF.js runtime, not a fake PDF.js renderer. It verifies native fullscreen, speed changes while active, crossing page boundaries, pause/manual input, note focus, end/exit/re-entry, new-book and close cleanup, no page errors, and 200% text containment. A visibility-change notification is simulated to test that cleanup branch.
- Explicit mahasiswa production dry-run passed.
- An exploratory run of the historical ENCEPHALON_READER_contract.mjs fails pre-existing source snapshots: it expects Reader 033 and old cache labels, while the previous deployed source declared 062-r1; it also expects a superseded pre-render loop. No production code was changed to satisfy that stale snapshot, and temporary edits to that test were reverted. Behavioral reader-opening tests were run sequentially because its deliberately compressed 3/5-ms metadata fixture can race under parallel browser load.
- New controls/screenshots were inspected at mobile and desktop widths. Touch tests use Chromium device emulation; physical iOS/Android and Safari trackpad testing is not claimed.

## Scoped design delivery gate

Design read: existing Arbor PDF reading surface for student readers, paper/forest controls, ENERGY 1 / RHYTHM 1 / MOTION 1. Auto-scroll is explicitly requested functional motion, off by default, not decoration.

Hard Gate PASS: scoped controls have working actions, labels, disabled state, keyboard range/details/Escape, visible focus, 44px targets, safe-area positioning, 200% text reflow and no new decorative assets or dependency. Evidence: four-profile PDF browser suite and existing notes browser suite. No fabricated claims or content are introduced.

Purpose-Gate PASS: bottom-left controls avoid existing top-right fullscreen/Companion actions; a details panel keeps speed configuration out of the reading area until requested; bounded scrolling and bottom padding retain access to the final page. Paper/green colors and inherited typography continue the existing reading identity.

Liveliness PASS: the PDF remains the focal point, whitespace separates the two controls, and the forest fill marks the actual running state. Existing Arbor identity is preserved without a dashboard/landing-page redesign.

Craftsmanship PASS: all new controls were clicked in a real rendered PDF; stop, active, empty/loading-disabled and reset states were exercised. Contrast computed with WCAG relative luminance: ink/paper 12.66:1, active text/forest 9.50:1, component boundary/paper 4.39:1, focus/paper 5.25:1. No low-contrast new text or removed focus outline.

## Publication completed

Source commit: `5049809e60e0dc0b52ef0049c2d6984c2405b854`. PR #117 stacks on the previously deployed 072 release and preserves its source/session/Q&A/Student Tools and Loader.io changes.

- Preview: https://mahasiswa-explore-preview.arborvitae.workers.dev — Worker `e9394347-0188-4c89-82a9-d001bc54b9c2`.
- Production: https://mahasiswa.arborvitae.workers.dev — Worker `f61218bf-f438-4434-af01-f66a2f9896a1`.
- Both explicit Wrangler deploy commands exited 0 with `--keep-vars --minify --no-upload-source-maps`. Existing production vault/R2 bindings, all three Durable Objects, runtime settings and schedules `* * * * *`, `23 * * * *`, `17 2 * * *` were retained. No migration, secret rotation or load test.

At `2026-10-27T12:12:43.943Z`, all 26 production release assets returned HTTP 200 and matched local Git blob hashes. The same assets passed preview verification. The canonical production root also returned HTTP 200 and matched the release index bytes. Public browser smoke checks on both origins loaded `arbor-document-reader-073`, initialized the gesture module, kept auto-scroll controls hidden outside fullscreen and reported no page errors. These smoke checks do not claim an authenticated physical-device test.

Anonymous Student Tools catalog/favorites endpoints still return HTTP 401. The exact Loader.io verification URL still returns HTTP 200, text/plain, its original 41-byte token, and no redirect or login. An initial preview asset-check fetch encountered a transient network failure; a complete subsequent verification passed before production deploy.

The old Reader stylesheet had LF endings in the Git source while the Windows workspace had CRLF. Its prefix was compared after newline normalization and is unchanged; the stylesheet diff's line-ending noise is not a redesign.

The source is durable in the GitHub branch `feat/pdf-autoscroll-073`. Documentation-only completion commits do not require a new Worker deployment.
