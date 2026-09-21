# CURRENT DEVELOPMENT CANDIDATE — FINANCE PLANNING 001

- Date: 2026-09-21
- Build: ARBOR-VITAE-FINANCE-PLANNING-001-20260921
- Parent commit: `8c895adf8d590b7ed8875d8fa9e816dbae9e2c9d`
- Parent product candidate: ARBOR-VITAE-BETA-LEARNING-EXPERIENCE-011-20260917
- Branch: `feature/finance-planning-001`
- Status: CODED / STATIC REGRESSION PASS / NEON TEMP-MIGRATION PASS / PRODUCTION MIGRATION PENDING / NOT YET DEPLOYED.

## Scope

Incremental Arbor Vitae Finance planning layer:
- Treasury keeps existing asset `kind = cash|investment`.
- Adds orthogonal planning mode `budget|non_budget`.
- Adds per-Treasury/per-period Budget and Potential Income records.
- Budget and Potential Income remain owner-blind encrypted.
- Blank Potential Income and explicit Rp0 remain distinct.
- Dynamic Budget is derived and is not persisted.
- FIN-PLAN-001 counts `expense` transactions only as Budget consumption.
- Potential Income does not modify actual balance, transactions, Sisa Budget, Dynamic Budget, or deficit/reconciliation in this version.

## Files

Runtime:
- `public/index.html`
- `public/assets/privacy-vault.js`
- `public/assets/demo-mode.js`
- `public/assets/finance-planning.js` (new)
- `public/assets/finance-planning.css` (new)

Database:
- `database/ACMS_FINANCE_PLANNING_001.sql` (new; not yet applied to production)

QA / docs:
- `tests/FINANCE_PLANNING_001_harness.mjs`
- `docs/CHANGE_FINANCE_PLANNING_001_2026-09-21.md`
- `docs/QA_FINANCE_PLANNING_001_2026-09-21.md`

## QA evidence

Local exact-source reconstruction:
- JavaScript syntax: finance-planning.js PASS
- privacy-vault.js PASS
- demo-mode.js PASS
- FINANCE_PLANNING_001 harness: 18/18 PASS
- Account Registration 010: 6/6 PASS
- Hierarchical Back 008: 8/8 PASS
- Learning Experience 011: 15/15 PASS
- FIN_EQ_001: 6 scenarios PASS
- Treasury Slide Header Cleanup: 13/13 PASS
- Treasury Slide Heading Remove: 9/9 PASS

Neon temporary migration branch:
- Project: `small-term-68708547`
- Production parent branch: `br-billowing-mud-azfhzrnz`
- Temporary test branch: `br-little-hat-azjy5j8r`
- Table `acms_treasury_plans`: created successfully
- `planning_mode` + `planning_mode_cipher`: created successfully
- RLS: enabled
- Own-user SELECT/INSERT/UPDATE/DELETE policies: verified
- Existing data counts remained available; no production migration has been applied yet.

## Limitations

- Browser/live Finance Planning QA is still pending.
- Potential Income deficit/reconciliation formula intentionally not implemented.
- Budget/Potential Income carry-forward intentionally not implemented.
- Companion Finance read/write is unchanged.

## Rollback

Code: revert this work package to parent commit `8c895adf8d590b7ed8875d8fa9e816dbae9e2c9d`.
Database after production migration: rollback must be separately reviewed; do not automatically drop user planning data.
