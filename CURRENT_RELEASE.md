# CURRENT DEVELOPMENT CANDIDATE — FINANCE PLANNING 002

- Date: 2026-09-21
- Build: ARBOR-VITAE-FINANCE-PLANNING-002-20260921
- Production parent commit: `08cdc6d10d1baadd462003e0e1c69b728304edbe`
- Branch: `feature/finance-planning-002-reconciliation-carry-companion`
- Status: CODED / QA PENDING ON PR.
- Database prerequisite: Finance Planning 001 schema is already applied in production. Finance Planning 002 requires no new database migration.

## Scope

- Potential Income participates in **Defisit Pendanaan**, without changing actual balance, transactions, Sisa Budget, or Dynamic Budget.
- Budget and Potential Income carry forward from the nearest prior plan when the active period has no explicit plan. Carry-forward remains virtual until the user saves it.
- Companion Finance can read and write Budget/Potential Income through the existing governed capability/tool path.
- Komposisi Dana gains a theme-aware financial evaluation ticker and an explicit **Bahas dengan Fifi** action.
- Treasury cards can open the canonical Treasury Settings, Finance Planning, balance editor, archive, and delete flows.

## Planning formula

For a Budget Treasury in the active period:

```
Sisa Budget = Budget - expense actual
Expected Coverage = displayed Treasury balance + Potential Income (only when explicitly set)
Defisit Pendanaan = max(0, Sisa Budget - Expected Coverage)
Funding Buffer = max(0, Expected Coverage - Sisa Budget)
```

Potential Income remains planning data. Blank Potential Income contributes nothing and stays semantically different from explicit Rp0.

Saldo reconciliation remains a separate fact:

```
Selisih Rekonsiliasi = saldo aktual - saldo teoritis
```

The UI must not collapse **Defisit Pendanaan** and **Selisih Rekonsiliasi** into one number.

## Carry-forward

If no `acms_treasury_plans` row exists for an account in the active period, the nearest prior plan is exposed as a virtual inherited plan. No database row is created automatically. Saving converts the inherited values into an explicit plan for the active period.

## Database / privacy

No schema change. Existing owner-blind encrypted Planning 001 columns and RLS remain unchanged.

## Required QA

- JS syntax for all changed Finance/Companion files.
- Finance Planning 001 regression.
- Finance Planning 002 contract.
- Existing auth/navigation/Learning/Finance regressions.
- Wrangler dry-run.
- After merge: automatic Cloudflare deploy + smoke test.
- Browser confirmation remains required for real visual/interaction fidelity.

## Rollback

Revert the Finance Planning 002 merge commit. No database rollback is required because this release adds no schema.
