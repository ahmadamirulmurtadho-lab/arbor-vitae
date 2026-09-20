# QA — Chat Channel Isolation + Reward Conversion 001B

Date: 2026-08-30  
Parent: `acms_special_ed.zip`  
Parent SHA-256: `2a165dd94750d2eda32fee40b85c67020823e2af79bd7e33401aec1ab165593a`  
Deployment: **NOT DEPLOYED**

## Scope

This corrective is limited to separating Clinic Ami (`AMI`) from ACMS Reward (`ACMS_REWARD`) and making the existing reward-to-active-period operation directly usable. Referral earning, confirmed-payment reward, payout accounting, Auth/RLS, database schema, and unrelated modules were not changed.

## Root cause and correction

The Clinic Ami client used `/api/admin-chat?limit=200`. The user endpoint treated a missing channel as `ALL`, so a canonical `ACMS_REWARD` Administrator reply could be returned to the Clinic Ami renderer. The client now sends `channel=AMI`, and the server independently defaults missing user-channel reads to `AMI`.

The conversion engine and ledger were functional, but the Maintainer conversion queue remained empty until a separate manual load action and the user button gave no reason when ineligible. Opening the relevant Maintainer card now loads the queue automatically. The user surface reports eligible maximum, zero available reward, or Administrator/Lifetime inapplicability.

## Results

- `node tests/ADMIN_CHAT_003_reward_runtime_harness.mjs`: **12/12 PASS**.
- `node tests/REWARD_ACCESS_CONVERSION_001A_runtime_harness.mjs`: **18/18 PASS**.
- `node tests/SYSTEM_MAINTAINER_REWARD_CHAT_001A_static_integrity_harness.mjs`: **39/39 PASS**.
- `node --check` for `worker/index.js`, `public/assets/companion-admin-chat.js`, `public/assets/hcms-reward.js`, and `public/assets/reward-payout-maintainer.js`: **4/4 PASS**.
- Total focused assertions: **69/69 PASS**.

The channel harness writes both an Ami message and an ACMS Reward exchange including an Administrator reply, then proves the bare user GET returns only `AMI`. The conversion harness proves the available-balance ceiling, request hold, one-password Administrator approval, Administrator-selected days, entitlement extension, retry idempotency, and automatic Maintainer queue-load/UI reason contract.

## Limitations

Wrangler dry-run is **NOT TESTED**: the restricted workspace denied Wrangler log and parent-path access before compilation. This is an environment-permission limitation, not a compile result. Authenticated production browser QA and deployment were not performed. An Administrator/Lifetime account intentionally cannot convert reward into a finite active period because its access is already unbounded.
