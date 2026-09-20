# System Maintainer AM2 — QA

## Verdict
**STATIC PASS + WORKER GATE HARNESS PASS / FULL BROWSER RUNTIME PENDING**

## Static evidence
- registry records: 69
- active capabilities: 62
- active probe implementation present
- step-up bridge present
- one-time R2 permit implementation present
- Risk-D blocked from Controlled Maintenance allowlist
- System Maintainer visible UI retains `ONLY FOR ADMINISTRATOR.` gate
- no visible `AI Maintainer` label in System Maintainer panel

## Worker gate executable harness
6/6 PASS:
1. recent step-up accepted on status
2. stale step-up rejected
3. Risk-D/destructive tool rejected
4. wrong Administrator ACC rejected
5. valid Risk-C action receives and consumes one-time permit
6. replay of consumed permit rejected

The harness executed the actual Worker module. A QA-only local stub was used solely to satisfy the import of `@neondatabase/serverless`; recovery/Neon paths were not exercised by this Maintainer harness. The stub is **not packaged** in the candidate.

## Existing regression
`BUG_COMP_004_followup_harness.mjs`: 7/7 PASS.

## Pending before production PASS
- `npm install` in the actual deployment folder
- `npx.cmd wrangler deploy --dry-run`
- browser runtime check of `Periksa Fungsi Aktif`
- live step-up test with the Administrator Supabase account
- one reversible canary action chosen by Founder, followed by verification/cleanup as appropriate
