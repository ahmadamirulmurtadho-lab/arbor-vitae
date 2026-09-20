# SUBSCRIPTION-001C Release Record

- Date: 2026-08-24
- Change ID: `SUBSCRIPTION-001C`
- Parent/baseline: `PAY-PROOF-001B — Administrator Payment Config + Private Proof Upload + Review Queue`
- Baseline SHA-256: `86264a8afdabc203ce5bcf49633b80ea1adeea00c65b93ed78c359052710c9b3`
- Founder decision: PAY-PROOF-001B accepted; continue to next stage.
- Goal: add Administrator-controlled subscription policy, proof review decisions, 10-minute auto-activation semantics, default one-month/custom/Lifetime access, and entitlement lifecycle without changing finance database/RLS.

## Production files changed
1. `public/index.html`
2. `public/assets/app.js`
3. `public/assets/access-subscription.css`
4. `public/assets/system-maintainer-payment.js`
5. `worker/index.js`

## Test/document files
- `tests/SUBSCRIPTION_001C_harness.mjs` — new
- `docs/SUBSCRIPTION_001C_QA_2026-08-24.md`
- `docs/SUBSCRIPTION_001C_RELEASE_2026-08-24.md`
- `docs/SUBSCRIPTION_001C_PATCH_MANIFEST.json`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`

## Storage impact
New/extended private R2 control-plane state:
- `__access/config/subscription-policy.json`
- `__access/subscription/{user_id}.json` — existing entitlement record extended through lifecycle status/date fields
- `__payment/submission/{user_id}/{submission_id}.json` — submission v2 adds policy snapshot, deadline, decision, activation window
- `__system_maintainer/audit/subscription-policy/*`
- `__system_maintainer/audit/subscription-action/*`

No Neon/Supabase schema or RLS change.

## Default policy
- Auto activation: ON
- Auto activation delay: 10 minutes
- Default access mode: monthly
- Default duration: 1 month
- Administrator may change global default to Lifetime or another month count.
- Per submission, Administrator can approve using Default / Custom dates / Lifetime.

## Access states used
- `PAYMENT_REQUIRED`
- `PENDING_REVIEW`
- `ON_HOLD`
- `SCHEDULED`
- `ACTIVE`
- `AUTO_ACTIVE_UNVERIFIED`
- `LIFETIME`
- `SUSPENDED`
- `EXPIRED`

`AUTO_ACTIVE_UNVERIFIED` is an access-policy result, not evidence that payment was verified.

## Administrator actions
- `APPROVE` — activates with default/custom/Lifetime policy.
- `HOLD` — stops auto activation and blocks access.
- `REJECT` — returns account to payment-required state.
- `SUSPEND` — suspends current access.

Policy mutations require step-up + `ACC SUBSCRIPTION POLICY`.
Per-user decisions require step-up + `ACC SUBSCRIPTION ACTION`.
Both create private audit records.

## Auto-activation implementation
The server does not run a permanent polling job. Each submission stores `auto_activate_at`.
- Open payment page: one-shot browser refresh at deadline.
- Closed page: reconciliation on the next authenticated `/api/access/status` request.
This keeps the 10-minute access threshold without adding a recurring scheduler.

## Rollback
Restore exact PAY-PROOF-001B baseline ZIP/SHA above. New 001C R2 control-plane objects are additive. If 001C has been used live, rollback does not automatically delete policy/action/entitlement records; review those records before a production rollback if semantic compatibility matters.

## Deferred
`PAY-RETENTION-001D`: 30-day payment-proof/submission evidence cleanup plus manual Administrator cleanup while preserving entitlement and minimal audit data.

## Status
LOCAL STATIC/TARGETED QA PASS. LIVE AUTH/R2/BROWSER/TIME-BASED QA NOT RUN. NOT DEPLOYED.
