# CORR-AMI-QUOTA-LOCAL-FALLBACK-R1 — QA — 2026-08-22

## Status
STATIC / TARGETED QA PASS. Founder runtime verification still required after local dry-run + deploy.

## Verified runtime bug evidence
Founder screenshot on 2026-08-22 shows Dokter Ami returning **“Dokter Ami sedang tidak tersedia. Perhitungan wellness lokal tetap dapat digunakan.”** while status reports **“Kuota Gemini sedang membatasi permintaan.”** for both a troponin education question and a casual greeting. Founder also reports Fifi remains usable and System Maintainer successfully disabled Fafa on another account.

## Root cause validated against code
`public/assets/companion-ami-chat.js` always called Gemini after local knowledge retrieval. If the provider returned `PROVIDER_RATE_LIMIT` / 429, the catch path discarded the already-retrieved local evidence and replaced the answer with a generic unavailable message. Therefore local KB availability did not protect Klinik chat from Gemini quota exhaustion.

## Corrective scope
- Add local evidence fallback only for Gemini/provider availability failures.
- Preserve local evidence retrieval as source of truth for fallback.
- Keep source claim truthful: local citation lead appears only when local evidence exists.
- Keep casual greeting usable without Gemini.
- Preserve System Maintainer feature gates, session epoch isolation, finance isolation, consent gate, database/RLS, invitation flow, Worker/provider behavior, and all existing Gemini-first behavior when provider is available.
- No attempt to bypass Gemini quota and no second external AI provider added.

## Expected behavior
1. Gemini available -> existing source-first + Gemini elaboration/search path unchanged.
2. Gemini 429/temporary provider outage + local KB evidence found -> Ami answers from local evidence and status transparently notes local mode.
3. Gemini 429/temporary provider outage + simple greeting -> deterministic local greeting.
4. Gemini unavailable + no local evidence -> existing unavailability path remains; Ami must not fabricate knowledge.

## Tests executed
- `node --check public/assets/companion-ami-chat.js` — PASS.
- `node tests/CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs` — **16/16 PASS**.
- `node tests/CLINIC_EDU_MAINTAINER_P1_harness.mjs` — **30/30 PASS**.
- `node tests/UX_CLASSIC_PERSONA_001_harness.mjs` — **18/18 PASS**.
- `node tests/REMOVE_RADIO_001_harness.mjs` — **17/17 PASS**.
- `node tests/CAPABILITY_UNBLOCK_001_harness.mjs` — PASS.
- `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` — PASS.
- `node tests/INLINE_PERSONALIZATION_EDIT_001_harness.mjs` — **21/21 PASS**.

## Files changed
- `public/assets/companion-ami-chat.js`
- `public/index.html` (cache-bust only)
- added targeted QA harness / documentation.

## Database / RLS impact
None.

## Security impact
No new credential, provider, database permission, RLS relaxation, or server mutation path. Account feature policy gates remain before chat execution. Local fallback uses only already-public sanitized KB evidence bundled in the client.

## Rollback
Restore the two runtime files above from parent candidate `CLINIC_EDU_SYSTEM_MAINTAINER_P1` SHA-256 `96fd430b19f04feacfdde27dca856b3e89f8ccc5d38cdbae9410bc1d12d5976a` and redeploy.
