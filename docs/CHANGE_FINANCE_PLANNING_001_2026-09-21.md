# FINANCE-PLANNING-001 — Code-First Candidate

Date: 2026-09-21  
Branch: `feature/finance-planning-001`  
Parent: `8c895adf8d590b7ed8875d8fa9e816dbae9e2c9d`

## Founder direction

Implement first, evaluate immediately after. This candidate is intentionally incremental and reversible. It does not deploy or apply SQL automatically.

## Implemented vertical slice

- Adds orthogonal Treasury planning mode: `budget` / `non_budget`; existing `kind = cash|investment` is preserved.
- Adds per-Treasury/per-period planning records.
- Budget and Potential Income are owner-blind encrypted values.
- Blank Potential Income and explicit Rp0 remain distinct through an encrypted presence flag.
- Dynamic Budget is derived in the browser and is not persisted.
- FIN-PLAN-001 initially counts only `expense` transactions from the Treasury as Budget consumption.
- Potential Income is stored/displayed but deliberately does not affect actual balance, transactions, Sisa Budget, Dynamic Budget, or deficit/reconciliation calculations yet.
- Adds settings and dashboard presentation without creating a nested "Kantong" entity.
- Demo mode receives representative planning data but remains read-only.

## Explicit non-decisions for evaluation

1. Potential Income -> deficit/reconciliation formula is not implemented.
2. Budget carry-forward is not implemented.
3. Potential Income carry-forward is not implemented.
4. Companion read/write support is not expanded.
5. SQL migration is not applied automatically.
6. Cloudflare deployment is not performed.

## Rollback

Before database migration is applied, rollback is branch deletion/revert only.  
After a future approved database apply, use a reviewed migration rollback; do not drop user planning data automatically.
