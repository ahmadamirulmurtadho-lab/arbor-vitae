# MEDIA-GALLERY-013A — Focused QA

**Date:** 2026-09-09  
**Scope:** Stage 013A only  
**Deployment:** NOT DEPLOYED

## Acceptance contract

1. `Unggah Foto / Scan` must not immediately force a single camera-only input.
2. User receives explicit Camera and Gallery choices.
3. Camera retains `capture="environment"`.
4. Gallery input has no `capture` attribute.
5. Both routes use the same existing `vision` processing pipeline.
6. Ami, Fifi, and Fafa share the behavior.
7. JPG/PNG/WebP and 50 MB contracts remain unchanged.
8. Voice/document controls remain intact.
9. No Auth/Referral/Payment change.
10. No deployment at this stage.

## Automated evidence

See `tests/MEDIA_GALLERY_013A_harness.mjs` plus protected regression results recorded in the stage report.

## Runtime limitation

A real Android/iOS browser picker is required for final UX verification. Static/deterministic QA can prove the DOM/input contract, but cannot dictate how every OS labels its native picker.

## Result

- New focused 013A harness: **12/12 PASS**
- Corrective 006 media regression: **12/12 PASS**
- PERF-LAUNCH-012: **14/14 PASS**
- Registration Handoff: **11/11 PASS**
- Login Resilience: **PASS**
- Referral Paywall 009: **31/31 PASS**
- Payment Retention: **47/47 + 10/10 PASS**
- Production JS/MJS syntax: **130 files PASS**
- Critical Auth/Referral/Payment/Perf 012 files: **byte-identical to baseline**

Historical Media 004/005 harness failures were reproduced on the exact 012 baseline and are therefore **PRE-EXISTING / NO DELTA**; stale historical assertions were not edited to force green status.

**Stage decision:** `013A FOCUSED QA PASS — NOT DEPLOYED`.
