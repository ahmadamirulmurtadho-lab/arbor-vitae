# MIG-M2-001 — Core Runtime/API Bridge Parity

**Date:** 2026-08-18  
**Founder gate:** A02 — APPROVED  
**Parent working state:** M1 Integrated Reconciliation Foundation  
**Technical parent:** RC35NR-A1.8  
**Migration source behavior:** Founder-locked RC35L-R3M4B  
**Deployment:** NOT PERFORMED

## Scope
Port the ACMS Generic canonical runtime read/write bridge contract into the Integrated runtime without replacing Integrated infrastructure.

## Runtime file modified
- `public/assets/app.js`

## Explicitly preserved
- `AcmsHybridDataClient` and Neon Data API path.
- Supabase Auth/session owner.
- Cloudflare Worker / Wrangler configuration.
- R2 private asset owner and A1.8 no-store isolation.
- Gemini provider/consent and `requestCompanionChat`.
- Separate Fafa persona/surface.
- Privacy Vault owner-blind transform.
- Invitation code: intentionally untouched in M2 despite the Founder directive to adopt Generic invitation behavior later in the correct scoped owner/gate.

## Implementation
- Added ephemeral `companionMutationReceipts` map; it is RAM-only and cleared with logout/trusted runtime exit.
- Added Generic canonical functions for transaction, Treasury, category, recurring transfer, balances, period snapshots/finalization draft and spreadsheet export contract.
- Expanded `window.ACMS_APP_BRIDGE` from 17 to 41 keys.
- All 39 Generic bridge keys are present.
- Integrated-only `requestCompanionChat` and `removeAssets` remain present.
- `getSnapshot()` now also exposes the already-loaded recurring-transfer runtime state.
- Canonical persistence calls existing `state.api` only; it does not directly call Neon or Supabase persistence endpoints.

## Neon / Privacy compatibility evidence
The initial installer contains historical plain-value transaction constraints, but its owner-blind section supersedes those. A read-only query against the existing Neon production branch verified the active transaction constraints use owner-blind masked values (`transaction_type = encrypted`, `amount = 0`, references NULL, compliance encrypted). `privacy-vault.js` remains responsible for encrypting logical fields before writes and decrypting them after reads.

No database change was made.

## Tests
- Pre-characterization: Integrated bridge = 17 keys; canonical write functions absent.
- Post-characterization: bridge = 41 keys; all Generic keys present; Integrated-only Gemini/R2 keys retained.
- Static scoped contract: 20/20 PASS.
- Deterministic canonical mutation mock harness: 18 checks PASS.
- JavaScript syntax: 56/56 PASS.
- Duplicate DOM IDs: 0.
- Missing local index assets: 0.
- Protected infrastructure/config/provider files: byte-identical to M1.

## Not tested
- Deployed browser runtime.
- Real authenticated canonical writes through Privacy Vault → Neon.
- M3 Companion capability modules (not yet ported).
- Invitation corrective adoption.

## Rollback
Revert `public/assets/app.js` to the exact M1 version and remove the M2 state/change record. No database rollback is required because M2 made no database mutation.
