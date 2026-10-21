# Search focus and fullscreen stabilization 060 RC3

## Scope and evidence

This release includes the fullscreen anchor fix from `956663de42399addb6f5ee38a5546f42f3e4f93a` and the Founder's additional request to remove the extra frames when clicking search fields. No broad refactor is included.

The last supplied production receipt was 060 RC1: version `9223e27f-21a5-41ff-8bc1-4177aa635028`, source `cb3aefc191a92e80934f2b0f9911433170348b1c`. No RC2 deployment receipt was supplied. Deployment must therefore read the current production receipt and accept only a reviewed RC1/RC2 source/build pair before using its exact version/source as the native deployment guards.

The old full-style fixture reproduced two simultaneous search outlines: a global 3px input outline and a 3px Home search-wrapper outline. Encephalon likewise combined its wrapper `:focus-within` rule with the input rule. The intentional failing baseline is recorded in `rc3-search-baseline.log` under `/workspace/.cache/stabilization060/`.

## Changes

- Pointer clicks and native touch retain the existing search border and caret without adding an outline/glow. Search input focus transitions are disabled.
- Tab navigation keeps exactly one 2px focus ring. Wrapped searches put it around the complete control; standalone searches put it on the input. Browsers without `:has()` keep the standalone keyboard ring.
- The existing surface controller tracks pointer versus Tab input with two delegated listeners and writes the root attribute only when the mode changes. Typing does not toggle modes. There are no search-event observers, polling timers, additional fetches or new dependencies.
- Remove the two competing wrapper focus rules at their sources. Exclude search inputs from the PDF reader's generic input focus rule so the shared search policy can apply there too.
- Cover all six native search fields: Home lessons, Encephalon, Thalamus, lesson materials, PDF document text, and Finance transactions. Dynamically created library/lesson cover searches use the same policy.
- Preserve search handlers, filtering, data, permissions, ordinary form focus rules, and non-search keyboard controls. This is not evidence that outlines caused query latency, and no query-speed improvement is claimed.

The repeated fullscreen regression also exposed a restoration race: native scroll tracking could run before the saved page was restored. RC3 pauses viewport/background work during restoration, restores the explicit saved page, fences late work by document/token, ignores obsolete fullscreen-entry timers, and cancels restoration when the reader closes. `getState().fullscreenRestoring` exposes only the phase boolean for diagnostics and browser assertions. The browser test checks the phase during a queued scroll event and rapid enter/exit, without weakening the page-position assertion.

All build markers identify `ARBOR-STABILIZATION-060-RC3`. Changed CSS/controller URLs have new cache tokens; PDF.js remains 5.6.205, library-007, with unchanged pinned engine/decoder bytes and runtime cache 060. The deployment manifest now verifies reader CSS as well as the existing changed assets. No offline documents, highlights, Notes, credentials, storage keys, subscriptions or catalog records are removed or migrated.

## Validation

| Gate | Result |
| --- | --- |
| Search browser case | Passed on widths 390/1366, native touch, pointer/Tab switching, two Finance themes and dynamic dialogs |
| `npm run test:marathon:058:browser` | 16 passed, zero failed |
| `npm run test:stabilization` | 36 passed, zero failed |
| `npm run test:stabilization:browser` with authorized Kapita PDF | 15 passed, zero failed, one optional original-file skip |
| Deployment fixtures | 66 passed; no actual deployment |
| Companion document harness | 38 checks passed |
| Syntax, whitespace and production-config dry run | Passed; no upload |

The broader lesson browser run exposed an outdated fixture that served WASM as octet-stream and expected the three-file cache 056. Its server now serves the actual worker CSP and WASM MIME; the test verifies every cached 060 runtime file against its canonical pinned SHA256 before checking offline highlights and cross-account/class isolation. The previously failing case passed individually and all 16 UI/lesson/portal cases passed on the final run. No production reader/security policy was relaxed for that fixture.

The authorized 112,534,567-byte, 576-page Kapita Selekta PDF stays outside Git. Fullscreen tests use online desktop/tablet profiles and an offline phone-sized profile. These are Chromium emulations, not physical Android/iOS acceptance. The optional original Logika PDF remains unavailable.

## Scoped delivery review

- Hard gate PASS: no new product copy, controls, art or navigation. Pointer/touch frames are absent; native typing and keyboard focus are exercised.
- Purpose gate PASS: one focus indicator identifies the active search during keyboard navigation, without changing control dimensions. Existing identity, spacing, colors and motion outside search focus are retained.
- Human/mobile PASS: the test verifies one keyboard ring with at least 3:1 non-text contrast, unchanged focused-control dimensions, and both narrow/wide layouts. Non-search Filter keyboard focus remains visible.
- Craftsmanship PASS for the completed gates above; deployment and authenticated production acceptance remain pending until the Founder supplies real results.

## Deployment and recovery

Use the canonical PowerShell 7 workflow from `D:\arbor-vitae`, with temporary/cache files on D. Reuse the existing environment token or enter it securely through the native read-only receipt script. Do not place credentials in chat, Git, or command arguments.

After deployment, confirm RC3 and its new Cloudflare IDs, then test the normal browser: click/type in Encephalon search, Tab to it, and open/scroll/exit fullscreen for the saved Kapita PDF. Do not clear site data. A reviewed forward revert can retain the 060 Notes API/encryption; do not roll back to 059 or rotate encryption infrastructure keys to address this UI change.

Evidence logs: `rc3-search.log`, `rc3-search-baseline.log`, `rc3-ui-browser-final.log`, `rc3-lesson-offline.log`, `rc3-stabilization.log`, `rc3-browser-final.log`, `rc3-deployment-fixtures.log` and `rc3-build-final.log` under `/workspace/.cache/stabilization060/`.
