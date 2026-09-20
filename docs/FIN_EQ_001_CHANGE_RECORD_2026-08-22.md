# FIN-EQ-001 Change Record

**Change ID:** FIN-EQ-001  
**Date:** 2026-08-22  
**Type:** Scoped financial corrective  
**Status:** Candidate; not deployed; runtime browser QA not run

## Problem
Equity used theoretical ledger balances even when the accepted Treasury stock position had dated actual balances. This caused the reproduced Rp18.000 Equity versus Rp24.000 current Treasury position divergence.

## Root Cause
`dashboard-equity-hotfix7i.js` explicitly treated actual reconciliation snapshots only as checks and prevented them from altering the Equity curve. That assumption is incorrect for ACMS's accepted current stock-position semantics: actual balance observations may change the asset position while remaining outside Cash Flow.

## Implementation
- Apply each valid dated actual Treasury snapshot on its observation date after same-day ledger events.
- Continue later ledger events from that observed position.
- Preserve `Equity = Assets + Receivable - Debt`.
- Preserve internal-transfer neutrality.
- Preserve Cash Flow independence.
- Add cache-bust query token only; no script load-order change.

## Runtime Files Changed
- `public/assets/dashboard-equity-hotfix7i.js`
- `public/index.html` — query token only

## Explicitly Preserved
- `public/assets/app.js`
- `public/assets/dashboard-r7-hotfix4.js`
- `public/assets/dashboard-hotfix7h.js`
- `public/assets/dashboard-equity-hotfix7i.css`
- Privacy Vault
- SQL/Neon/Supabase/Auth/RLS
- Companion/Fifi
- Print/PDF

## Test
See `FIN_EQ_001_QA_2026-08-22.md` and `tests/FIN_EQ_001_equity_actual_snapshot_harness.mjs`.

## Risk
Primary risk is applying an actual snapshot at an incorrect date. Guardrail: snapshot is applied only when it contains a finite numeric actual balance, a valid YYYY-MM-DD date, and the account already exists in the Equity balance map.

## Rollback
Redeploy exact parent package. No database rollback is required because no database change exists.
