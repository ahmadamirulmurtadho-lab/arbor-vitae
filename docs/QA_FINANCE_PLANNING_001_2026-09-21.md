# QA — FINANCE PLANNING 001

Date: 2026-09-21  
Branch: `feature/finance-planning-001`  
Parent commit: `8c895adf8d590b7ed8875d8fa9e816dbae9e2c9d`

## Local static/regression evidence

- `node --check public/assets/finance-planning.js`: PASS
- `node --check public/assets/privacy-vault.js`: PASS
- `node --check public/assets/demo-mode.js`: PASS
- `FINANCE_PLANNING_001_harness.mjs`: 18/18 PASS
- `ARBOR_VITAE_ACCOUNT_REGISTRATION_010_harness.mjs`: 6/6 PASS
- `ARBOR_VITAE_HIERARCHICAL_BACK_008_harness.mjs`: 8/8 PASS
- `ARBOR_VITAE_LEARNING_EXPERIENCE_011_harness.mjs`: 15/15 PASS
- `FIN_EQ_001_equity_actual_snapshot_harness.mjs`: 6 scenarios PASS
- `TREASURY_SLIDE_HEADER_CLEANUP_001_harness.mjs`: 13/13 PASS
- `TREASURY_SLIDE_HEADING_REMOVE_001_harness.mjs`: 9/9 PASS

## Database migration test

Actual production schema was inspected first on Neon project `small-term-68708547` and matched the required existing ACMS account/period constraints.

Migration was prepared and executed on temporary branch:
- Parent production branch: `br-billowing-mud-azfhzrnz`
- Temporary branch: `br-little-hat-azjy5j8r`
- Migration ID: `a9816474-f604-4be6-8f8c-2c659303191c`

Verified:
- `acms_treasury_plans` exists.
- Composite FKs to account and period are valid.
- Owner-blind mask constraint exists.
- RLS enabled.
- SELECT/INSERT/UPDATE/DELETE policies restricted to authenticated owner.
- `acms_accounts.planning_mode` and `planning_mode_cipher` exist.
- Existing account/period data remains present on the temporary branch.

## Current release gate

PASS for static/source and temporary-database migration testing.

Still required after production migration + code deployment:
1. Login and Privacy Vault unlock.
2. Open existing Budget and Non-Budget Treasury.
3. Save Budget including explicit Rp0.
4. Save Potential Income blank, explicit Rp0, and positive amount.
5. Reload and verify encrypted values restore correctly.
6. Add/edit/delete expense and verify Sisa Budget/Dynamic Budget.
7. Verify Potential Income never changes actual balance or transaction list.
8. Verify mobile 360x640 and 390x844.
9. Verify desktop 1024x768 and 1440x900.
10. Verify print/PDF remains unchanged because planning controls are hidden in print.
