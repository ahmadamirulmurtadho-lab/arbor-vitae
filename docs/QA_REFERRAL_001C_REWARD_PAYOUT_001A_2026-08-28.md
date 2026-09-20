# QA — REFERRAL-001C + REWARD-PAYOUT-001A

Date: 2026-08-28  
Status: **CANDIDATE — NOT DEPLOYED**

## Baseline chain

- Exact Founder-approved root: `HCMS_REFERRAL_001A_R1_001B_ACMS_REWARD_CONFIRMED_PAYMENT_CANDIDATE_2026-08-27.zip`.
- Root SHA-256: `2e0aef5328aefa7d6ef7f39be271b24b6a849d41e0bff65120ae704ee6da0ede`.
- Direct parent: `HCMS_ACMS_MEDICAL_PROVENANCE_SOURCE_CORRECTIVE_UI_STAR_FIX_CANDIDATE_2026-08-28.zip`.
- Direct-parent SHA-256: `6a58cf2f241fd274880493e29354d265b8020d2cc08324b58dae162fcbf66bc0`.
- Direct parent was freshly extracted for the no-delta comparison; its working folder was not used as the implementation folder.

## Root cause / gaps corrected

1. Administrator approval had a server requirement for actual confirmed payment only when a referral reward was due. Non-referral approval could proceed without an actual amount, and the UI could auto-fill the configured price, which is not proof of the amount received.
2. Referral capture had no separate, Founder-configurable, one-time benefit for the newly registered user.
3. ACMS Reward exposed earned totals but no payout lifecycle, destination, balance reservation, Administrator processing, payout proof, or retention control.
4. The reward heading used repeated visual star treatment across the main card/subsection.

## Architecture decision

- Existing referral-earned events remain the sole owner of monetary reward.
- Signup bonus is a separate per-user R2 event with a registration-time policy snapshot and exact target dates. `PENDING_APPLY → APPLIED` retry semantics prevent double extension.
- Default package activation extends from a future signup-bonus expiry rather than resetting from approval time.
- Payout state is a per-user R2 account object. Available balance is `earned − active holds − paid`.
- Mutations use conditional R2 writes (`If-Match` for an existing account and `If-None-Match: *` for creation), with bounded retry. A concurrent loser recalculates balance instead of overspending.
- User-facing payout records mask account destination; Administrator records retain exact destination under the existing authorization/step-up boundary.
- No database, RLS, Auth, Treasury, payment-verification, or provider architecture change.

## Functional checks

### Referral signup benefit

- Founder-configurable enabled state and `1–365` days: **PASS**.
- Default disabled/zero (no invented default benefit): **PASS**.
- Capture only after successful registration: **PASS**.
- One event per newly registered referred user: **PASS**.
- Retry cannot grant twice: **PASS**.
- Later policy change cannot change captured 7-day snapshot: **PASS**.
- Existing default 5% referrer reward unchanged: **PASS**.

### Actual confirmed payment

- Server requires positive actual amount for every `APPROVE`: **PASS**.
- Configured price is reference-only and is not auto-filled into actual amount: **PASS**.
- Confirmed amount is stored in the payment submission/audit view: **PASS**.
- Existing referral reward continues to use the confirmed amount and immutable 5% rate snapshot: **PASS**.

### Payout

- Default minimum Rp0/no minimum: **PASS**.
- System Maintainer can set an integer minimum: **PASS**.
- Bank and E-wallet accepted; unsupported methods rejected: **PASS**.
- Partial payout and balance hold: **PASS**.
- Same request ID idempotent: **PASS**.
- Concurrent over-reservation prevented by conditional write: **PASS**.
- Manual Administrator `APPROVE → PAID`: **PASS**.
- No admin fee; actual paid amount must equal requested amount: **PASS**.
- User pending cancellation and Administrator active cancellation: **PASS**.
- Private payout proof, type/size/magic validation, `no-store`, `nosniff`: **PASS**.
- Proof retention 30 days; automatic due cleanup and earlier Founder deletion contract: **PASS**.
- History/audit remains after proof deletion: **PASS**.

## Test counts

- `REFERRAL_001C_REWARD_PAYOUT_001A_harness.mjs`: **48/48 PASS**.
- `REWARD_PAYOUT_001A_runtime_harness.mjs`: **14/14 PASS**.
- `REFERRAL_001C_REWARD_PAYOUT_001A_static_integrity_harness.mjs`: **40/40 PASS**.
- New corrective total: **102/102 assertions PASS across 3/3 harnesses**.
- Referral regression: **30/30 PASS** and **40/40 PASS**.
- Subscription runtime: **15/15 PASS**.
- Payment retention: **47/47 PASS** and **10/10 PASS**.
- Medical provenance: **59/59 PASS**.
- NCBI: **22/22 PASS**; OpenMedCalc: **26/26 PASS**; RxNorm: **25/25 PASS**; openFDA: **29/29 PASS**; SATUSEHAT disabled: **12/12 PASS**.
- Provider router: **82/82 PASS**; provider observability: **76/76 PASS**; privacy: **72/72 PASS**.
- JavaScript syntax: **114/114 files PASS**.
- Static integrity: duplicate IDs **0**, missing HTML/static references **0**, missing relative Worker imports **0**, `innerHTML` in new Administrator payout renderer **0**.

## Whole-suite parent comparison

- Direct parent: **102 harness files — 42 PASS / 60 FAIL**.
- Candidate after three new passing harnesses: **105 harness files — 45 PASS / 60 FAIL**.
- Delta: **+3 passing files, +0 failing files**.

The following 60 failures reproduce on the freshly extracted direct parent and candidate and are therefore **PRE-EXISTING / NO DELTA**:

- `ACCESS_SUB_001A_harness.mjs`
- `ADMIN_CHAT_001_harness.mjs`
- `ADMIN_CHAT_001_runtime_logic_harness.mjs`
- `ADMIN_CHAT_002_harness.mjs`
- `ADMIN_CHAT_002_runtime_logic_harness.mjs`
- `ai_maintainer_am1_static_harness.mjs`
- `AI_PROVIDER_RESILIENCE_001A_harness.mjs`
- `AI_PROVIDER_RESILIENCE_001A_R1_harness.mjs`
- `AI_PROVIDER_RESILIENCE_001B_harness.mjs`
- `AI_PROVIDER_RESILIENCE_001C_harness.mjs`
- `AM2_C1_reload_identity_language_harness.mjs`
- `AM2_C2_fast_execution_harness.mjs`
- `AMI_CHAT_002_R2_harness.mjs`
- `AMI_CLINIC_KB_001_harness.mjs`
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION_harness.mjs`
- `AMI_CLINIC_KB_002_STAGE_A_CONTRACT_harness.mjs`
- `AMI_CMD_001_harness.mjs`
- `AMI_LOCAL_001_R1_harness.mjs`
- `AMI_OWNER_LIBRARY_RUNTIME_001A_harness.mjs`
- `AMI_OWNER_LIBRARY_RUNTIME_001A_R1_CITATION_RELEVANCE_harness.mjs`
- `AMI_OWNER_LIBRARY_RUNTIME_001A_R2_CITATION_INTENT_CLEAN_UX_harness.mjs`
- `AMI_SOURCE_CONTEXT_001_harness.mjs`
- `ARCH_CLEANUP_001_harness.mjs`
- `ARCH_INVENTORY_001_UX_COMP_001_harness.mjs`
- `AUTH_CORR_01_session_provisioning_harness.mjs`
- `AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs`
- `BG_ALARM_PUSH_001_harness.mjs`
- `CAL_001_harness.mjs`
- `CAL_ALARM_001_R1_harness.mjs`
- `CLINIC_EDU_MAINTAINER_P1_harness.mjs`
- `COMP_MUSIC_001_harness.mjs`
- `COMP_UX_004_harness.mjs`
- `COMP_UX_004_runtime_harness.mjs`
- `COMP_UX_006_AUTH_CLEANUP_002_harness.mjs`
- `COMP_UX_006A_harness.mjs`
- `COMP_UX_006B_SYS_MAINT_003_harness.mjs`
- `COMP_UX_007_PAY_UX_002_harness.mjs`
- `COMP_UX_008_PAY_UX_003_harness.mjs`
- `CORR_AMI_CLINIC_KB_001_R1_harness.mjs`
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`
- `DASHBOARD_SLIDE_ORDER_001_harness.mjs`
- `INLINE_PERSONALIZATION_EDIT_001_harness.mjs`
- `LANG_CAPITALIZATION_001_harness.mjs`
- `MEM_CANON_IMPORT_003_R1_harness.mjs`
- `MEM_FIFI_001_longitudinal_recall_harness.mjs`
- `PAY_PROOF_001B_harness.mjs`
- `REMOVE_RADIO_001_harness.mjs`
- `STORAGE_003A_harness.mjs`
- `STORAGE_003A_runtime_logic_harness.mjs`
- `SUBSCRIPTION_001C_harness.mjs`
- `system_maintainer_am2_static_harness.mjs`
- `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`
- `TREASURY_CARD_EDIT_001_harness.mjs`
- `UX_CLASSIC_PERSONA_001_harness.mjs`
- `UX_COMP_002_harness.mjs`
- `UX_COMP_003_harness.mjs`
- `UX_COMP_FULLSCREEN_001_harness.mjs`
- `UX_MAINT_001_harness.mjs`
- `UX_MAINT_002_harness.mjs`

No expected assertion was changed merely to create a pass. The only existing runtime-harness adjustment supplies the now-required actual confirmed payment input; its assertions remain unchanged and pass 15/15.

## Live network tests

All probes used synthetic/general data only.

- NCBI: **LIVE PASS** — exact PMID `35147913` returned `Maribavir: First Approval.` and the same PMID.
- OpenMedCalc: **LIVE PASS** — first probe timed out and failed closed; one bounded retry returned finite canonical MELD result `15` with the official docs reference.
- RxNorm: **LIVE PASS** — `metformin` normalized to canonical name `metformin`, RxCUI `6809`.
- openFDA: **LIVE PASS** — bounded metformin drug-label query returned identifier `8c26dc1a-fba3-4266-bfaf-624b0941ef8b`.
- SATUSEHAT: **NOT TESTED** — remains disabled and no token/resource request was sent.

## Build / deployment

- Wrangler dry-run: **NOT TESTED**. The sandbox blocked Wrangler's parent-directory resolver before bundling; the retry remained environment-blocked. This does not replace the independent syntax/import/static-reference results.
- Deployment: **NOT DEPLOYED**.

## Rollback

Restore `HCMS_ACMS_MEDICAL_PROVENANCE_SOURCE_CORRECTIVE_UI_STAR_FIX_CANDIDATE_2026-08-28.zip` with SHA-256 `6a58cf2f241fd274880493e29354d265b8020d2cc08324b58dae162fcbf66bc0`. No migration or RLS rollback is required.

## Limitations

- R2 conditional concurrency is verified with a deterministic ETag-compatible harness; production distributed contention is not load-tested.
- Payout remains intentionally manual; no bank/e-wallet transfer API is integrated.
- Proof deletion removes the image while retaining payout history/audit; no independent legal-retention policy beyond the Founder decision was introduced.
- Browser visual interaction was not deployed or exercised against production.
