# QA — REFERRAL PAYWALL BYPASS 009

**Date:** 2026-08-31  
**Candidate build:** `ACMS-LAUNCH-FINALIZATION-009-REFERRAL-PAYWALL-20260831`

## New focused harness

`tests/REFERRAL_PAYWALL_BYPASS_009_harness.mjs`  
Result: **31/31 PASS**

Covered:
- valid referral capture remains valid;
- +7 signup bonus is eligible but not granted before payment;
- pending event is `PENDING_PAYMENT`;
- referral capture creates no active entitlement;
- paid access receives exactly +7 days;
- paid source/activation method remains subscription-owned;
- retry is idempotent;
- delayed referral capture after payment still grants exactly one bonus;
- legacy referral-only active access is demoted to `PAYMENT_REQUIRED`;
- legacy event is requeued;
- Worker access resolver and subscription activation are wired to the new helpers;
- Administrator copy reflects post-payment timing.

## Protected regression

- Stage-2 Registration Handoff: **11/11 PASS**
- `AUTH_OPT_003`: **PASS**
- `REFERRAL_001B`: **41 assertions PASS**
- `REFERRAL_001C_REWARD_PAYOUT_001A_static_integrity`: **58 assertions PASS**
- `REWARD_PAYOUT_001B_R2_CONDITIONAL`: **5 assertions PASS**
- `PAY_RETENTION_001D`: **47/47 PASS**
- `PAY_RETENTION_001D_logic`: **10/10 PASS**
- `MEDIA_ADMIN_MUSIC_CORRECTIVE_003`: **14/14 PASS**
- `CORRECTIVE_006_STAGE2`: **12/12 PASS**

## Superseded historical contracts

`REFERRAL_001C_REWARD_PAYOUT_001A_harness.mjs` fails at the historical requirement:

> signup bonus is applied immediately after registration capture

That behavior is now the confirmed production bug and is superseded by the Founder-approved 009 rule. The old harness was deliberately not edited to fake a PASS.

Stage-6A exact build-ID assertions are likewise superseded by the new 009 build identity.

## Static integrity

- Production JS/MJS syntax: **128/128 PASS**
- Relative production imports: **47/47 resolved**
- DOM IDs: **898 / 0 duplicate**

## Not tested

- production registration/payment mutation;
- real referral + payment + +7-day activation;
- deployment;
- npm clean install;
- Wrangler dry-run.
