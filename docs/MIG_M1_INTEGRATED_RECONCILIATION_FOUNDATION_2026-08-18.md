# MIG-M1-001 — Integrated Reconciliation Foundation

**Date:** 2026-08-18  
**Mode:** IMPLEMENTATION — DOCUMENTATION/STATE ONLY  
**Founder approval:** `ACC A01 — M1 Integrated Reconciliation Foundation`  
**Deployment:** NOT PERFORMED  
**Runtime behavior change:** NONE

## Source anchors

### Locked migration source / behavior truth
- Build: ACMS v1.6.0-alpha5 R7 FIX9 RC35L-R3M4B
- ZIP: `ACMS_RC35L_R3M4B_MIGRATION_BASELINE_LOCKED_2026-08-18.zip`
- SHA-256: `a2e252773b62ee2137b1f8fb91ed04d0fd98eded103a8d140822cf91f2f517b5`
- Founder runtime status: SUCCESS / LOCKED FOR MIGRATION

### Integrated migration target / technical parent
- Build: RC35NR-A1.8 — Private Asset Cache Isolation Corrective
- ZIP: `UPLOAD_INI_VIA_WRANGLER_ACMS_v1.6.0-alpha5_R7_FIX9_RC35NR_A1_8_PRIVATE_ASSET_CACHE_ISOLATION_CORRECTIVE_NOT_DEPLOYED (1).zip`
- SHA-256: `23e29b9b2cc3ad45d625cc56a3e7ffbebb7d2e577f17a95fb457ea690952ab09`
- Package status: NOT DEPLOYED / LOCAL CORRECTIVE QA ONLY

## M1 purpose
Create a clean migration working tree and canonical current state before code merge begins. M1 does not alter runtime behavior.

## Founder directives reconciled
- Fifi uses ACMS Generic intelligence as the capability foundation; Gemini remains a provider/reasoning layer rather than a reason to remove Generic capability.
- Fafa remains separate and must not use Fifi canonical memory.
- Fafa canonical training is deferred until final migration evaluation.
- Integrated invitation bug must not be preserved; adopt the working Generic invitation behavior in the properly scoped implementation stage.
- Reuse the existing Supabase, Neon and Wrangler/Cloudflare resources already provisioned.
- Migration approvals are issued directly in chat, one gate at a time.

## Changes in M1
1. Added canonical `docs/ACMS_STATE.md`.
2. Added this reconciliation/provenance record.
3. No runtime/public/worker/database/package/config file modified.
4. Original A1.8 release identity and deploy manifest intentionally remain historical evidence for the target artifact; M1 is not a deploy candidate.

## Validation contract
- Exact input ZIP hashes must match the locked records.
- Every file that existed in exact RC35NR-A1.8 must remain byte-identical in the M1 working tree.
- Only the two M1 documentation files may be new.
- No secret/private key/service-role credential may be introduced.
- M1 status must remain NOT DEPLOYABLE.

## Next gate
A02 / M2 — Core Runtime/API Bridge Parity.
No M2 work begins without explicit Founder ACC.
