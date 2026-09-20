# QA — ACMS SPECIAL ED / Reward Access Conversion

Date: 2026-08-29  
Status: **CANDIDATE — NOT DEPLOYED**

## Baseline verified

- Direct approved parent: `HCMS_SYSTEM_MAINTAINER_UNLOCK_REWARD_PAYOUT_001B_ADMIN_CHAT_003_CANDIDATE_2026-08-28.zip`.
- Verified byte-identical archive alias used for fresh extraction: `ACMS_BLUE_CHIP.zip`.
- Direct-parent SHA-256: `04a5e9c1efe4c96aa61110e164cb2839b4cdc14cbf3e632ee0060910c4a577a4`.
- Exact Founder-approved root: `HCMS_REFERRAL_001A_R1_001B_ACMS_REWARD_CONFIRMED_PAYMENT_CANDIDATE_2026-08-27.zip`.
- Root SHA-256: `2e0aef5328aefa7d6ef7f39be271b24b6a849d41e0bff65120ae704ee6da0ede`.
- The direct parent was extracted fresh. The stale incomplete work folder was not used or packaged.

## Approved scope implemented

1. One visible Administrator-password input at System Maintainer entry; the current unlock is reused across protected actions in that page/tab instance.
2. No extra typed Founder ACC/confirmation phrase for reward payout, reward conversion, or Administrator-chat cleanup.
3. Native R2 conditional writes replace the malformed HTTP If-Match object that caused `Invalid ETag in if-match header`.
4. Bank/e-wallet provider name remains manual and canonical in payout request and Administrator queue.
5. ACMS Reward Administrator chat is a collapsible card; message history and replies remain inside it above the composer.
6. Subscription detail is limited to package active period, remaining active period, active-period bonus, and reward-to-active-period conversion.
7. User supplies a reward nominal; Administrator supplies the approved day count and may approve, reject, or cancel.
8. Payout and conversion share one committed-balance calculation. The server rejects every amount above available reward regardless of client checks.

## Architecture decision

- Monetary source ownership remains with existing referral earned events.
- The existing private per-user payout account is incrementally extended with conversion records; there is no second spendable balance.
- `available_idr = earned − payout held − paid − conversion held − converted`.
- Both per-user reward-account and access-entitlement mutations use native conditional R2 writes with bounded conflict retry.
- An exact conversion request UUID is stored in `reward_conversion_applied_ids`; re-approval cannot extend the entitlement twice.
- Conversion extends from `max(now, valid_until)`. Lifetime fails closed; Suspended remains Suspended.
- No database migration, Auth/RLS change, broad architecture rewrite, or deployment.

## Focused test results

| Harness | Result |
|---|---:|
| `REWARD_ACCESS_CONVERSION_001A_runtime_harness.mjs` | 16/16 PASS |
| `REWARD_PAYOUT_001A_runtime_harness.mjs` | 14/14 PASS |
| `REWARD_PAYOUT_001B_R2_CONDITIONAL_harness.mjs` | 5/5 PASS |
| `SYSTEM_MAINTAINER_UNLOCK_001A_runtime_harness.mjs` | 11/11 PASS |
| `ADMIN_CHAT_003_reward_runtime_harness.mjs` | 11/11 PASS |
| `SYSTEM_MAINTAINER_REWARD_CHAT_001A_static_integrity_harness.mjs` | 39/39 PASS |
| `REFERRAL_001A_harness.mjs` | 30/30 PASS |
| `REFERRAL_001B_harness.mjs` | 41/41 PASS |
| `REFERRAL_001C_REWARD_PAYOUT_001A_harness.mjs` | 48/48 PASS |
| `REFERRAL_001C_REWARD_PAYOUT_001A_static_integrity_harness.mjs` | 41/41 PASS |
| `SUBSCRIPTION_001C_runtime_harness.mjs` | 16/16 PASS |
| `PAY_RETENTION_001D_harness.mjs` | 47/47 PASS |
| `PAY_RETENTION_001D_logic_harness.mjs` | 10/10 PASS |

**Focused total: 13/13 harnesses, 329/329 assertions PASS.**

Additional targeted gates:

- Changed JavaScript syntax: **9/9 PASS**.
- Duplicate DOM IDs: **0 of 854**.
- Missing local HTML/static references: **0 of 152**.
- Missing relative Worker imports: **0 of 16**.
- Exactly one `systemMaintainerUnlockPassword`: **PASS**.
- Wrangler compile/deploy dry-run: **PASS**; 5,942 static asset files read and no deployment performed.
- Local browser structural check: required Reward/Subscription/Maintainer nodes and chat message-before-composer order **PASS**.
- Local browser console errors: **0**.

## Security / privacy

- Raw Administrator password and unlock token are not stored in localStorage/sessionStorage.
- Server unlock records contain only the token hash and remain bound to Administrator identity plus exact Supabase `session_id`.
- Conversion endpoints require authenticated same-origin requests; Administrator decisions additionally require the current Maintainer unlock.
- No Treasury, transaction, payment proof, Health Profile, PIN, Personal Key, unrelated account identity, or general-observability query body is transmitted by the user-facing conversion form.
- No database, RLS, Supabase Auth, medical API, provider-router, or SATUSEHAT behavior changed.

## Pre-existing / no delta

The direct parent QA records **60 unrelated failing harness files** as `PRE-EXISTING / NO DELTA`. They include stale path assumptions and historical assertions that explicitly require typed ACC fields, which contradict the now-approved single-password contract. Per Founder instruction to keep this execution limited, the broad full suite was not rerun and those expectations were not edited merely to create PASS.

## Local / live status

- Local Worker startup: **PASS**.
- Local browser unauthenticated structure and console check: **PASS**.
- Authenticated end-to-end browser interaction: **NOT TESTED**; no test Administrator credential was used.
- Production concurrency/load test: **NOT TESTED**.
- Deployment: **NOT DEPLOYED**.

## Limitations

- Administrator-approved conversion duration has a technical safety range of 1–36,500 days.
- Conversion remains manual; there is no automatic exchange-rate table from rupiah to days.
- An Approved conversion cannot be cancelled/rejected after entitlement application may have started; the safe recovery is an idempotent approval retry.
- Local deterministic ETag conflict tests do not replace production distributed load testing.

## Rollback

Restore direct parent SHA-256 `04a5e9c1efe4c96aa61110e164cb2839b4cdc14cbf3e632ee0060910c4a577a4`. No database or RLS rollback is required.

## Deployment

**NOT DEPLOYED**
