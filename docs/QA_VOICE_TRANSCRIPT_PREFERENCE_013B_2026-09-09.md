# VOICE-TRANSCRIPT-PREFERENCE-013B — Focused QA

**Date:** 2026-09-09  
**Scope:** Stage 013B only  
**Deployment:** NOT DEPLOYED

## Acceptance contract

1. Default remains transcript preview/edit before send.
2. Preview exposes an explicit `Jangan tampilkan lagi sebelum dikirim` option.
3. Preference persists locally and can be reversed from the `+` media menu.
4. Review OFF skips preview only after a successful non-empty transcription.
5. Auto-send uses the same existing Ami/Fifi/Fafa `sendMessage` functions as typed messages.
6. Automatic send failure restores preview instead of losing transcript text.
7. Empty transcript never auto-sends.
8. Consent-retry transcription respects the same preference.
9. Camera/Gallery 013A remains intact.
10. Microphone capture, 50 MB limit, provider routing and 30-minute hard expiry remain intact.
11. Auth/Registration/Referral/Payment logic remains unchanged.
12. No deployment occurs at this stage.

## Automated evidence

- New Stage B harness: **16/16 PASS**.
- Corrective 006 media regression: **12/12 PASS**.
- PERF-LAUNCH-012: **14/14 PASS**.
- Registration Handoff: **11/11 PASS**.
- Login Resilience: **PASS**.
- Referral Paywall 009: **31/31 PASS**.
- Payment Retention: **47/47 + 10/10 PASS**.
- Production JS/MJS syntax: **128/128 PASS**.
- Relative ESM imports: **48/48 resolved**.
- Static HTML IDs: **898 / 0 duplicate**.
- High-confidence secret scan on changed functional/test files: **0 hits**.

## Historical harness classification

- `MEDIA_GALLERY_013A_harness.mjs`: 11 functional assertions PASS; its single exact version-token assertion expects `companion-temp-media-013a` and is intentionally superseded by 013B.
- MEDIA 004 and MEDIA 005 stale cache/copy assertions fail identically on the exact Stage A parent and Candidate 013B; **PRE-EXISTING / NO DELTA**.

## Runtime limitation

No final live browser/microphone claim is made before the marathon single deployment. Final post-deploy QA must verify on real mobile/desktop:
- preview ON path;
- checking `Jangan tampilkan lagi`;
- next recording auto-send;
- re-enable preview from `+` menu;
- auto-send failure fallback if reproducible;
- Ami, Fifi, and Fafa.

**Stage decision:** `013B FOCUSED QA PASS — NOT DEPLOYED`.
