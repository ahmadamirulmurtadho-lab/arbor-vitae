# PAY-PROOF-001B Release Record

- Date: 2026-08-24
- Change ID: `PAY-PROOF-001B`
- Parent/baseline: `ACCESS-SUB-001A — Registration + Access Gate`
- Baseline SHA-256: `32c11c4b79083cea1663176725e2f44b0abc14078427d915fa1fcbccfc8c1c16`
- Founder decision: ACCESS-SUB-001A accepted; continue to next stage and run QA at the end.
- Goal: replace the 001A payment placeholder with Administrator-configurable payment information, private QR, authenticated proof upload, and Administrator review queue without yet activating subscription access.

## Production files changed
1. `public/index.html`
2. `public/assets/app.js`
3. `public/assets/access-subscription.css`
4. `public/assets/system-maintainer-payment.js` — new
5. `worker/index.js`

## Test/document files
- `tests/PAY_PROOF_001B_harness.mjs` — new
- `docs/PAY_PROOF_001B_QA_2026-08-24.md`
- `docs/PAY_PROOF_001B_RELEASE_2026-08-24.md`
- `docs/PAY_PROOF_001B_PATCH_MANIFEST.json`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`

## Storage impact
New private R2 namespaces:
- `__payment/config/payment-page.json`
- `__payment/config/qr.*`
- `__payment/submission/{user_id}/{submission_id}.json`
- `__payment/proof/{user_id}/{submission_id}.{jpg|png|webp}`
- `__payment/latest/{user_id}.json`
- `__system_maintainer/audit/payment-config/*`

No Neon/Supabase schema or RLS change.

## Security/privacy
- QR is private and fetched with Authorization rather than a public URL.
- Proof is limited to JPG/PNG/WebP, max 3 MB, and validated with MIME + magic bytes.
- User email comes from authenticated account and is read-only in the payment form.
- Proof list/read endpoints require existing server-side Administrator authorization.
- Payment config mutation requires recent step-up authentication and exact Founder ACC phrase.
- 001B never changes access status to ACTIVE; subscription activation remains 001C.

## Rollback
Restore the exact ACCESS-SUB-001A baseline ZIP/SHA above. New R2 payment objects created by a deployed 001B are additive and can remain inert during rollback; deletion/retention governance is implemented later in `PAY-RETENTION-001D`.

## Status
LOCAL STATIC/TARGETED QA PASS. LIVE AUTH/R2/BROWSER QA NOT RUN. NOT DEPLOYED.
