# PAY-RETENTION-001D Release Record — 2026-08-25

## Change ID
`PAY-RETENTION-001D — Ephemeral Payment Evidence + Administrator Cleanup`

## Parent Baseline
`HCMS_UX_MAINT_002_ON_DEMAND_CARDS_GLOBAL_DEFAULT_INHERITANCE_CANDIDATE_2026-08-25.zip`

Baseline SHA-256:
`69f5cd954d4a4ddde445d40dc53945c91c3b54ebb457eae5597e0fd651064627`

## Founder Decision
UX-MAINT-002 accepted as baseline. Founder explicitly ACC'd PAY-RETENTION-001D after deciding that payment proof/payment submission data should not remain in R2 indefinitely and should also be manually deletable by Administrator.

## Problem / Evidence
PAY-PROOF-001B and SUBSCRIPTION-001C deliberately retained proof screenshots and submission JSON. These objects are useful during review but are not needed permanently after the payment activation decision is resolved. Permanent retention would create unnecessary storage growth and privacy exposure.

## Implementation
### Retention contract
- Fixed retention: **30 days after resolution**.
- Resolved states: `APPROVED`, `REJECTED`, `AUTO_ACTIVE_UNVERIFIED`.
- `PENDING_REVIEW` and `ON_HOLD` do not receive an automatic deletion deadline.
- Eligible proof/submission data is deleted on the next daily scheduled sweep.

### Automatic cleanup
- Added Cloudflare scheduled trigger: `17 2 * * *` UTC, once daily.
- Worker cleanup scans only `__payment/submission/` records, evaluates retention eligibility, and deletes only corresponding proof/submission/latest-pointer objects.
- It does not enumerate or delete `__access/subscription/` entitlement state.
- Sweep is bounded per execution to avoid an unbounded maintenance job; remaining objects can be processed by later daily runs.

### Manual Administrator cleanup
System Maintainer → Aktivasi & Pembayaran now includes:
- `Cek retensi`;
- `Bersihkan yang >30 hari`;
- per resolved submission: `Hapus data bukti`.

Manual deletion is destructive and requires:
- authenticated Administrator;
- recent step-up password auth;
- exact Founder phrase `ACC PAYMENT CLEANUP`.

A pending/held submission cannot be manually deleted; Administrator must resolve it first.

### Persistent data after cleanup
Cleanup intentionally preserves:
- subscription entitlement and valid-from/valid-until/lifetime state;
- payment configuration/subscription policy;
- a minimal cleanup audit tombstone.

Minimal audit fields include technical user/submission IDs, prior status, submitted/resolved timestamps, cleanup method/time, and deletion flags. It does not preserve name, email, phone, note, QR, or proof bytes.

## Production Files Modified
- `worker/index.js`
- `wrangler.jsonc`
- `public/index.html`
- `public/assets/system-maintainer-payment.js`
- `public/assets/access-subscription.css`

## Database / RLS Impact
None. No Neon/Supabase schema/RLS migration.

## Security / Privacy Impact
Positive privacy/storage reduction. Destructive manual actions remain Administrator-only and step-up/ACC protected. Scheduled cleanup is namespace-scoped and never performs a broad R2 bucket delete.

## QA
- PAY-RETENTION-001D static contract: **47/47 PASS**
- PAY-RETENTION-001D logic harness: **10/10 PASS**
- UX-MAINT-002: **93/93 PASS**
- Provider Control: **38/38 PASS**
- Provider Observability: **76/76 PASS**
- Provider Router: **82/82 PASS**
- PRIV-AI: **72/72 PASS**
- UX-COMP-003: **17/17 PASS**
- Ami Source Context: **26/26 PASS**
- Ami MedlinePlus: **27/27 PASS**
- Ami Owner Library Citation UX: **22/22 PASS**
- JS/MJS syntax: **169/169 PASS**
- Duplicate DOM ID: **0 / 765**
- Missing local HTML assets: **0 / 137 unique refs**

Historical stage tests:
- SUBSCRIPTION-001C: 47/48 because the prior stage explicitly asserted that PAY-RETENTION-001D was still deferred.
- PAY-PROOF-001B: 26/28 because subsequent accepted subscription/retention UI intentionally supersedes its stage boundary.
These are classified as stale historical expectations, not new runtime regressions.

## Not Tested / Not Claimed
- Real Cloudflare cron execution.
- Real R2 deletion behavior.
- Browser visual/runtime QA.
- Wrangler dry-run; local `npm ci` timed out.
- Deployment.

## Rollback
Restore exact UX-MAINT-002 baseline package/hash above. Rollback restores code/config but **cannot recover proof screenshots or submission records already intentionally deleted by 001D**. Therefore first live destructive test must use synthetic/test payment evidence.

## Status
**LOCAL STATIC/TARGETED QA PASS / NOT DEPLOYED / LIVE WORKER-R2-SCHEDULED QA REQUIRED**
