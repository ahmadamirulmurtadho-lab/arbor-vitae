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

## Publication

Pending final preview/production asset and Worker checks. Use explicit wrangler.explore-preview.jsonc and wrangler.mahasiswa.jsonc with --keep-vars --minify --no-upload-source-maps. Preserve all existing secrets, R2/DO bindings and cron schedules. Keep the verified Loader.io token file unchanged. No data migration or load test is part of this release.
