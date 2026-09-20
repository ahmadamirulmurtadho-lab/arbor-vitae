# R10 — Sidebar Theme Cleanup + Silent Companion Arrival

Date: 2026-08-18
Parent: R9 UI Polish Corrective

## Founder runtime evidence
1. Sidebar `Kontrol Aplikasi` still showed a legacy Neon/navy surface while Feminina/other theme was active.
2. Spoken arrival greeting `ACMS. Your personal companion.` should be removed when Companion opens.

## Corrective
- Added late-loading theme-aware override for `.sidebar-app-control` using current theme variables instead of hard-coded navy/blue values.
- Removed the summon-time arrival voice priming/playback and startup preload.
- Preserved Companion boot chime and button click audio.
- Updated Companion sound-setting copy so it no longer advertises an arrival voice.

## Boundaries
No Gemini, memory/persona, financial action, transaction, Neon, Supabase, RLS, Recovery/Auth, R2, secret, or Worker routing change.

## Runtime verification
Founder runtime QA required after deploy.
