# CORR-AMI-QUOTA-LOCAL-FALLBACK-R1 — Implementation Notes

**Finding ID:** BUG-AMI-215  
**Area:** Dokter Ami Klinik / availability / local KB fallback  
**Priority:** HIGH  
**Founder evidence:** deployed runtime screenshot, 2026-08-22  
**Parent:** `CLINIC_EDU_SYSTEM_MAINTAINER_P1`

## Problem
The Klinik chat became unusable whenever Gemini returned a quota/rate-limit response, even for questions whose evidence was already present in the bundled Ami knowledge base. This contradicted the source-first architecture and made Ami less resilient than intended.

## Change
The chat now treats Gemini rate-limit/temporary provider failure as an availability event, not as automatic loss of all Ami capability. It uses the already-retrieved local evidence for an educational answer, or a deterministic local greeting for casual hello messages. It does **not** invent an answer when the KB has no evidence.

## Why
- Preserves working local knowledge when Gemini quota is exhausted.
- Does not bypass or conceal quota limits.
- Maintains truthful source attribution.
- Does not add another provider or weaken account policy controls.

## Runtime verification requested
1. Ask: `mi jelasin troponin sebagai biomarker jantung` while Gemini is still rate-limited.
2. Expected: Ami answers using local cardiac-marker/troponin evidence; no generic “tidak tersedia” bubble.
3. Ask: `halo dokter ami`.
4. Expected: natural local greeting even during Gemini limit.
5. Ask a topic not present in local KB while Gemini remains unavailable.
6. Expected: Ami does not fabricate an educational answer.
7. Re-check Fafa paused account remains blocked and Fifi remains unaffected.

## Rollback
Revert `companion-ami-chat.js` and the `index.html` cache-bust to the parent candidate.
