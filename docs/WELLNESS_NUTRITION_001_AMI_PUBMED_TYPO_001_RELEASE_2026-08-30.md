# Release Note — WELLNESS-NUTRITION-001 + AMI-PUBMED-TYPO-001

Date: 2026-08-30  
Status: **FINAL CANDIDATE — NOT DEPLOYED**

## Purpose

Correct two Founder-verified issues without expanding scope:

1. Wellness IMT/macro presentation must use Asia-Pacific adult BMI classification and transparent energy-based macro ranges rather than a single macro gram target.
2. PubMed search should tolerate a minor spelling typo without allowing Dokter Ami to invent a source.

## Files changed

- `public/assets/companion-ami-wellness-engine.js`
- `public/assets/companion-ami-ui.js`
- `public/assets/companion-ami-chat.js`
- `public/assets/companion-admin-chat.js`
- `public/assets/system-maintainer-admin-chat.js`
- `public/index.html`
- `worker/ami-ncbi.js`
- `worker/index.js`
- `tests/AMI_CLINIC_KB_002_STAGE_A_CONTRACT_harness.mjs`
- `tests/AMI_CLINIC_KB_002_STAGE_A_PERSONAL_HEALTH_harness.mjs`
- `tests/WELLNESS_NUTRITION_001_AMI_PUBMED_TYPO_001_harness.mjs`
- release/state/QA documentation.

## Data / database impact

None. No SQL, Neon, Supabase, R2, Auth, RLS, Treasury, referral, reward, payment, or subscription mutation.

## Rollback

Restore exact parent candidate `acms_special_ed_ami_next_001_persistent_clinical_vault_candidate_2026-08-30.zip` SHA-256 `ef0de303ef53f61f9a3ef32748e5efdc3b029ae08ab42a0b44b3c6731c245df5`.
