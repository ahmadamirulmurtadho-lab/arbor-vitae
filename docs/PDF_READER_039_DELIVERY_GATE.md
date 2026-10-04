# Reader 039 scoped anti-slop delivery gate

Scope is the existing Reader, its bounded loading state, diagnostics and recovery consent. Existing layout, brand, features and hosting are preserved. No redesign or invented progress percentage is introduced.

Browser evidence in `PDF_FULL_BUFFER_CONSENT_055_EVIDENCE.json` verifies 360, 390 and 1440 px layouts, minimum 44 px actions, text contrast at least 9.67:1 and visible boundary contrast at least 4.75:1, keyboard Enter/Escape, a visible focus outline and reachable actions with 200% text. The enlarged consent panel scrolls within the viewport. The fixture contains only synthetic content.

Recovery copy explains that the whole PDF enters device RAM and RAM use can exceed file size. Unknown-size copy does not falsely say oversized. No source locator is exposed. Consent does not override the existing 100 MiB ceiling. Normal streaming performs no full-buffer fetch; explicit click, retry, back and physical cancellation have browser/runtime assertions.

Code is an incremental change to vanilla JavaScript and PDF.js 5.6.205. Deterministic pre-fix fixtures establish both premature cancelled-render success and valid document-load timeout. Required CI assertions are retained. Final release remains conditional on exact-head QA, benchmark, deployment and authenticated production smoke; local checks alone are not a release PASS.
