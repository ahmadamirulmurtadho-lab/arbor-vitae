# CANDIDATE RELEASE 1.6.2: ENCEPHALON READER 032/033

Date: 2026-10-03. Main baseline: 204fd6bd31686e10a915783a4c4f8adc5b349d7f.
Branch: feature/pdf-first-render-performance-032. PR #78. Founder authorizes release after QA. Production status awaits verified deployment. See docs/ENCEPHALON_READER_032_033_RELEASE.md. Previous UI-021/ownership-022/auto-cover-023 is deployed at the baseline; older entries below are historical.

---

# CANDIDATE RELEASE 1.6.1: LEARNING UI-021 / OWNERSHIP-022 / AUTO-COVER-023

Date: 2026-10-03. **NOT DEPLOYED**. Baseline main:
`d8d6c3b319a63dc4366b145046dee2d855d6feaf`.
Branch: `feature/scenic-encephalon-ownership-autocover-021-023`.
See [candidate audit, validation and rollback](docs/ENCEPHALON_021_022_023_RELEASE.md).
Production migration, merge and deployment require separate Founder authorization.

---

# HISTORICAL PRODUCTION RELEASE: FINANCE STYLE 021

- Version: `1.6.0-alpha.6.21`, dated 2026-09-25.
- Build: `ARBOR-VITAE-FINANCE-STYLE-021-20260925`.
- Production merge: `28390fd9d3a33fd20aa08cbead0c21e48443e0cd`.
- PR: #20 (`feature/finance-style-learning-021`).
- Status: **MERGED AND PRODUCTION DEPLOYED; automated QA and production smoke PASS.**
- Main CI/CD: run #71, ID `36096804088`, PASS.
- Cloudflare Version ID: `68d62e86-c596-4b4b-b8f5-8ec3b20d9cca`.
- Adds independent Finance Style selection: Classic ACMS or Arbor Learning.
- Existing Neon / Senja / Feminina Theme choices remain available and are not overwritten by the Style selection.
- Arbor Learning Style provides mobile bottom navigation and desktop left rail; Companion occupies the Learning-equivalent prominent position and opens Companion Home.
- Anime remains available as character rendering while Arbor Learning Style owns Finance colors/background/layout.
- No database migration, auth/RLS/payment/hosting change, or new runtime dependency.
- Verification boundary: CI browser tests use fixtures; no manual authenticated production transaction write was performed for 021.
- Release record: [Finance Style 021](docs/FINANCE_STYLE_021_RELEASE.md).

---

# HISTORICAL RELEASE: COMPANION HOME / ADMIN FEES 019

- Version: `1.6.0-alpha.6.19`, dated 2026-09-25.
- Base: `c2f566b5db3c9c3f0dbc01c22f29b4f2e87b96fe`.
- Branch: `feature/companion-home-admin-fees-019`.
- Founder approved only Companion Home entry and transaction admin fees. Inventory is deferred.
- Status: **MERGED AND PRODUCTION DEPLOYED** before 021; final 019 production evidence is retained in PR #17 and the 021 baseline includes it.
- Details, validation limits and rollback: [019 release record](docs/COMPANION_HOME_ADMIN_FEES_019_RELEASE.md).
- No database migration, auth/RLS change, new dependency, or hosting change.

# HISTORICAL PRODUCTION RELEASE: COMPANION / AMI / DOCUMENT 018

- Date: 2026-09-23
- Build: ARBOR-VITAE-COMPANION-AMI-DOCUMENT-018
- Production parent: `2eeff6188ffec2a073221bfb6e33df8371113168` (HOTFIX LEARNING-017A).
- Branch: `feature/companion-ami-document-018`.
- Status: **MERGED AND PRODUCTION DEPLOYED; production smoke PASS.** Synthetic PDF/native-text/OCR benchmark PASS. Representative medical-book OCR and real Google Drive content validation remain follow-up quality checks.
- Final code QA head before docs-only update: `68f2d5da423614eb7b60e4dbb9f9f4e44515c15b`.
- Feature-branch evidence: Arbor Vitae CI/CD run `35850219270` PASS; Document Reader 018 Benchmark run `35850219283` PASS.
- Production evidence: PR #13 merge `67ad807cefaf8b0dc730fa0fb8465b2cf584fd2c`; smoke-workflow hotfix PR #14 merge `54f3a178fcaf77f8f6fec2a7b2cdc1d975844f8b`; final CI/CD run `35855046963` PASS; Cloudflare Version ID `84a0c9b0-6098-4dfb-af4e-d4de7b21ea13`.
- Release record: [Companion / Ami / Document 018](docs/COMPANION_AMI_DOCUMENT_018_RELEASE.md).
- Dependency decision: [018 Dependency Decision](docs/COMPANION_AMI_DOCUMENT_018_DEPENDENCY_DECISION.md).
- No database migration, RLS/auth/payment change, Docling, Qwen3-Embedding, pgvector, or WebLLM.

---

# CURRENT DEVELOPMENT CANDIDATE: LEARNING DASHBOARD 016

- Date: 2026-09-21
- Build: ARBOR-VITAE-LEARNING-DASHBOARD-016-20260921
- Production parent: `44430e6cf1cbc10bb98a026d846033daa818afc5` (AUTH-POSTLOGIN-015).
- Branch: `feature/learning-dashboard-016`.
- Status at authoring: local core regression, browser regression and Wrangler dry-run PASS; GitHub CI, merge and production validation pending.
- Release evidence and rollback: [Learning Dashboard 016](docs/LEARNING_DASHBOARD_016_RELEASE.md).
- No database migration, auth provider, RLS, payment or deployment target change.
- Learning requires an authenticated account with active Arbor Vitae access. Ruang Sinaps, Area Bimbel and NeuroMetric retain the separate Sinaps entitlement.

The entries below are historical snapshots, not current release gates or deployment evidence.

---

# HISTORICAL DEVELOPMENT CANDIDATE: FINANCE PLANNING 003

- Date: 2026-09-21
- Build: ARBOR-VITAE-FINANCE-PLANNING-003-20260921
- Production parent commit: `8cef852fb34e851ace8a7e6508cafa8f9a227cd8`
- Branch: `feature/finance-planning-003-budget-reconciliation`
- Status: CODED, QA AND DATABASE MIGRATION VALIDATION PENDING.
- Database: requires additive `acms_treasury_budget_adjustments` migration before merge/deploy.

## Founder scope

Finance Planning 003 closes the gap between Original Budget and reconciliation.

- Treasury Budget action opens a dedicated Finance Planning editor directly.
- Original Budget stays intact when the user reconciles a deficit.
- Budget Adjustment is stored separately by target period.
- Effective Budget equals Original Budget plus target-period adjustments.
- Rekonsiliasi Budget can target the active period or the next period.
- A detected Defisit Pendanaan creates an in-app notification. Clicking it opens the relevant Treasury's Rekonsiliasi Budget.
- Deficit detection refreshes with normal application render events instead of a polling timer.
- Potential Income remains planning data and does not create transactions or alter actual balances.
- Saldo reconciliation remains separate from Budget reconciliation.

## Budget model

```
Original Budget = planned Budget saved for the Treasury
Adjustment = sum of Budget adjustments for the target period
Effective Budget = max(0, Original Budget + Adjustment)
Sisa Budget = Effective Budget - expense actual
Dynamic Budget = Sisa Budget / remaining inclusive days
Expected Coverage = displayed balance + explicit Potential Income
Defisit Pendanaan = max(0, Sisa Budget - Expected Coverage)
```

## Database / privacy

New table: `public.acms_treasury_budget_adjustments`.

Real adjustment amount and reason are encrypted through Privacy Vault. Plaintext database fields stay at owner-blind masks.

No transaction, balance, Treasury plan, or account row is rewritten by the migration.

## Required release gate

- Neon temporary-branch migration test.
- RLS and owner-blind constraint verification.
- JavaScript syntax.
- Finance Planning 001, 002, and 003 regression contracts.
- Existing auth, navigation, Learning, Treasury, and equity regressions.
- Wrangler dry-run.
- Founder approval to apply the prepared production migration.
- Merge to main.
- Automatic Cloudflare deploy and smoke test.
- Browser validation for direct editor, notification click, current-period reconciliation, and next-period adjustment.

## Rollback

Revert the Finance Planning 003 code merge. Drop the additive adjustment table only if the code rollback is permanent and after preserving any adjustment history required by the Founder. Existing Finance Planning 001/002 data remains intact.
