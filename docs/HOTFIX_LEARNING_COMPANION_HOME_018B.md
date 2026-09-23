# HOTFIX LEARNING-COMPANION-HOME-018B

Date: 2026-09-23  
Parent: `c2f566b5db3c9c3f0dbc01c22f29b4f2e87b96fe`  
Branch: `hotfix/learning-companion-home-018b`  
Status: **IMPLEMENTED ON FEATURE BRANCH — QA / MERGE / DEPLOY PENDING.**

## Founder request

When Companion is opened from Arbor Vitae Learning, show the existing **Focus First / Pilih aplikasi** home screen first. Do not jump directly into Fifi.

## Change

- `public/assets/app.js`: Learning Companion now calls `summonDirect("home")` instead of `summonDirect("fifi")`.
- No redesign and no changes to the Companion apps themselves.
- Fifi, Fafa, Pomodoro, Kalender, Klinik dr. Ami, and Pengaturan remain selectable from the existing Focus First screen.
- Direct Learning portal behavior remains unchanged: no Finance workspace hop, no Privacy Vault unlock, and no Finance data hydration.
- Existing browser regression and the 018 deterministic contract are updated to require `currentView === "home"`.

## Database / security impact

None. No DB migration, RLS, auth, payment/referral, storage, provider, service-role, or user-data changes.

## Test

Run existing CI, 018 contract, and Learning browser regression. In a logged-in Learning session, tap Companion and verify the first Companion screen is **Focus First — Pilih aplikasi**, matching the existing Companion Home shown by the Founder.

## Rollback

Revert this hotfix or change the Learning entry call back from `summonDirect("home")` to `summonDirect("fifi")`.
