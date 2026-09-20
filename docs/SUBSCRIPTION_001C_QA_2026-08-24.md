# SUBSCRIPTION-001C QA — 2026-08-24

## Scope
Baseline: `HCMS_PAY_PROOF_001B_ADMIN_CONFIG_PRIVATE_PROOF_REVIEW_CANDIDATE_2026-08-24.zip`
Baseline SHA-256: `86264a8afdabc203ce5bcf49633b80ea1adeea00c65b93ed78c359052710c9b3`

Work package: `SUBSCRIPTION-001C — Activation Policy, Review Decisions & Access Lifecycle`

## Implemented contract
- Administrator can configure auto-activation on/off, auto-activation minutes, default monthly duration, or default Lifetime.
- Default policy is auto-activation ON after 10 minutes and default access duration 1 month.
- New proof submissions snapshot the activation policy and receive a fixed `auto_activate_at` deadline.
- If a submission remains `PENDING_REVIEW` at/after its deadline and the current global auto-activation switch is still enabled, access reconciliation promotes it to `AUTO_ACTIVE_UNVERIFIED`.
- `AUTO_ACTIVE_UNVERIFIED` explicitly does not mean payment verification.
- Administrator can `APPROVE`, `HOLD`, `REJECT`, or `SUSPEND` through System Maintainer.
- `HOLD` prevents auto-activation; `REJECT` returns the account to `PAYMENT_REQUIRED`; `SUSPEND` blocks access.
- Uploading a fresh proof from an expired/payment-required account moves entitlement to `PENDING_REVIEW`, avoiding stale `EXPIRED` UI while the new submission is awaiting review.
- Approval can use the configured default duration, custom start/end dates, or Lifetime.
- Future custom start dates use `SCHEDULED` and reconcile to `ACTIVE` when the start time is reached.
- Finite access reconciles to `EXPIRED` after `valid_until`.
- Subscription policy changes and subscription decisions require recent Administrator step-up authentication plus exact Founder ACC phrases.
- Subscription action audit stores minimal decision metadata and does not duplicate payment note/phone content.
- Retention/manual deletion of payment evidence remains intentionally deferred to `PAY-RETENTION-001D`.

## Auto-activation runtime model
No repeating cron/polling worker was added.
- While the payment page remains open, the browser schedules one one-shot status refresh for the `auto_activate_at` deadline.
- If the page is closed, the server reconciles the deadline on the next authenticated access-status check.
- Therefore the entitlement decision honors the 10-minute threshold without a continuously running scheduler; the persistent write may occur on the first request after the threshold.

## QA results
- `SUBSCRIPTION_001C_harness.mjs`: **48/48 PASS**.
- Production JavaScript syntax: **96/96 PASS**.
- All JS/MJS syntax scan including tests: **162/162 PASS** at the pre-documentation scan.
- Duplicate DOM IDs: **0** across 737 IDs.
- Missing local HTML asset references: **0** across 160 local references.
- `UX_COMP_003_harness.mjs`: **17/17 PASS**.
- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**.
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**.
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**.
- `AMI_OWNER_LIBRARY_RUNTIME_001A_R2_CITATION_INTENT_CLEAN_UX_harness.mjs`: **22/22 PASS**.

## Historical/stale test notes
- `PAY_PROOF_001B_harness.mjs`: **26/28** because two assertions intentionally describe the previous stage: old cache marker `pay-proof-001b`, and the requirement that subscription activation controls must not exist. Both are obsolete by the approved 001C scope.
- `ACCESS_SUB_001A_harness.mjs` is no longer structurally compatible with the expanded Worker section extraction and fails when its historical regex sees the new Administrator subscription action payload. This does not indicate a user-controlled `user_id` in the self-registration endpoint; the new `body.user_id` belongs to an Administrator-only, step-up-gated subscription action endpoint.

## Security/privacy review in scope
- No service-role/admin secret added to the new subscription frontend module.
- Policy/action mutation is Administrator-authorized server-side.
- Exact ACC phrases: `ACC SUBSCRIPTION POLICY` and `ACC SUBSCRIPTION ACTION`.
- No Neon/Supabase schema or RLS change.
- Payment-gated users still do not load Treasury/Privacy Vault data before entitlement is allowed.
- Auto activation is labeled `AUTO_ACTIVE_UNVERIFIED`, never `APPROVED`.
- Payment proof file bytes remain private R2 objects.

## Not run / not claimed
- Real Cloudflare R2 policy/action writes: **NOT RUN**.
- Real Supabase authenticated end-to-end access lifecycle: **NOT RUN**.
- Real 10-minute wall-clock live activation: **NOT RUN**.
- Browser visual/runtime QA: **NOT RUN**.
- Wrangler dry-run: **NOT RUN in this stage** (local environment previously did not complete dependency installation in time).
- Deployment: **NOT RUN**.

No production/runtime PASS is claimed for the items above.
