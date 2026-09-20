# ACMS R11 Minimum Safety QA — 2026-08-18

Candidate: **M4A Companion R11 — Generic Dashboard Parity + Persistent Alerts + UI Defaults**
Parent: **R10 Sidebar Theme Cleanup + Silent Companion Arrival**
Parent ZIP SHA-256: `607c49b4be2ca30fe4268f4c4d892bb6ddb5b0dd261ab5ce0f566ad3c6dcb685`

## Scope implemented
- Restore Generic chart parity for Cash Flow and Equity: sticky/fixed Y-axis, Skala Asli/Skala Fokus, adaptive width, exact-value tooltip, zero-line/readability.
- Restore Companion dashboard/chart context exports.
- Calendar alarm/reminder and Pomodoro completion repeat until real pointer/touch acknowledgement on the running ACMS screen.
- Mode Demo badge shortened to `Aktif` / `Nonaktif`; active uses existing green good-status styling.
- Header 2 defaults OFF only when no saved preference exists; saved `visible`/`hidden` preference remains authoritative.

## Minimum static safety result
- JavaScript syntax: **73/73 PASS**.
- Restored Generic dashboard owner files byte-identical with locked Generic baseline: **5/5 PASS**.
- Duplicate DOM IDs: **0**.
- Missing local assets referenced from index: **0**.
- Dashboard scale controls present for Cash Flow and Equity: **PASS**.
- Companion Dashboard/Cash Flow/Equity view + analysis exports present: **PASS**.
- Mode Demo short badge contract: **PASS**.
- Header 2 default-off + saved-preference preservation contract: **PASS**.
- Persistent alert start/acknowledgement contract present: **PASS**.
- Diff against R10: **11 changed existing files + 2 new R11 docs/manifests; 0 deleted files**.

## Not claimed
- Browser/runtime chart behavior: **NOT TESTED**.
- Alarm audio repetition under real browser/OS throttling: **NOT TESTED**.
- Founder runtime QA: **NOT RUN**.
- Baseline promotion: **NO**.

## Browser limitation
Web audio can be throttled while the browser/OS suspends a background tab. R11 retains active alert state and retries audio on visibility/focus until user acknowledgement.

## Rollback
Redeploy the exact R10 package above.
