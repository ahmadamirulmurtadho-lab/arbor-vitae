# CHANGE — FINANCE PLANNING 002

Date: 2026-09-21  
Area: Finance / Dashboard / Treasury / Companion  
Priority: High  
Database migration: None

## Founder scope

1. Potential Income must participate in financial deficit/reconciliation evaluation.
2. Budget/Potential Income must carry forward across periods.
3. Companion Finance must read/write Budget/Potential Income.
4. The spare lower area of Komposisi Dana must show a running financial evaluation with reconciliation advice and offer an explicit JavaScript handoff to Fifi.
5. Treasury cards must reach all canonical Treasury management functions, including Finance Planning.

## Implementation decisions

### FIN-PLAN-002-A — Defisit Pendanaan

Potential Income is not converted into an actual transaction or balance. It is used only in the planning coverage calculation:

`Expected Coverage = displayed balance + explicit Potential Income`

`Defisit Pendanaan = max(0, Sisa Budget - Expected Coverage)`

This keeps the existing actual-vs-theoretical balance reconciliation intact and avoids mixing a forecast with actual money.

### FIN-PLAN-002-B — Carry-forward

The active period reads the nearest previous plan only when it has no explicit plan. The inherited plan is virtual/read-only until Save is pressed. This avoids hidden writes and preserves blank vs explicit-zero semantics.

### FIN-PLAN-002-C — Companion

Finance Query receives Planning 002 data for Budget, Potential Income, Dynamic Budget, Defisit Pendanaan, carry-forward, and saldo reconciliation. The existing governed Companion writer receives a new `finance.planning.set` tool with the same confirmation pattern as other Finance writes.

### FIN-PLAN-002-D — Komposisi Dana

A deterministic JavaScript ticker summarizes active-period Finance Planning and reconciliation facts. Its **Bahas dengan Fifi** button opens Companion and sends a focused analysis prompt. Reduced-motion users receive a non-moving version.

### FIN-PLAN-002-E — Treasury management

The Treasury quick-action modal now routes to:
- full canonical Treasury Settings;
- Budget & Potential Income panel;
- balance editor;
- archive;
- permanent delete where existing safeguards allow it.

Existing Settings handlers are reused instead of duplicating upload/logo/delete logic inside Dashboard.

## Files changed

- `public/assets/finance-planning.js`
- `public/assets/finance-planning.css`
- `public/assets/app.js`
- `public/index.html`
- `public/assets/companion-finance-query.js`
- `public/assets/companion-core-financial-write.js`
- `public/assets/companion-chat-actions.js`
- `public/assets/companion-capability-registry.js`
- `public/assets/companion-fifi-generic-engine.js`
- `tests/FINANCE_PLANNING_001_harness.mjs`
- `tests/FINANCE_PLANNING_002_harness.mjs`
- `.github/workflows/arbor-vitae-ci-cd.yml`

## Risk / rollback

Main risk is frontend integration: stale caches, Companion routing, or Dashboard DOM timing. Cache keys are advanced and CI syntax checks cover all changed JS modules. Rollback is a code revert only; no database migration is involved.
