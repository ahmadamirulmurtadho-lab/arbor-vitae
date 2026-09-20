# CHANGE RECORD — ARBOR-VITAE-AUTH-LAUNCHER-004

Date: 2026-09-17  
Candidate: `ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917`  
Parent: `Arbor_Vitae_Beta_1_Brand_Learning_Token_CANDIDATE_2026-09-17(1).zip`  
Status: Implemented locally; not deployed.

## Problem / evidence

Founder runtime screenshots showed the login still branded `ACMS Personalized Treasury`, while the authenticated launcher used a large dark panel that visually cut across the Senja background. Founder directed Arbor Vitae to become the global auth identity, requested a simpler two-logo launcher on the existing Senja/Anime background, and clarified that exiting ACMS or Learning must return to the authenticated launcher rather than sign the account out.

## Change

- Global auth copy/logo moved to Arbor Vitae.
- Existing default Senja / Anime Masculina behavior retained; launcher and Learning entry surfaces now inherit the same appearance state.
- Launcher redesigned as a full-background service selector with Arbor Vitae Learning and ACMS logo entries.
- Learning entry is always clickable; a fresh entitlement check routes locked users to token activation and entitled users to Learning.
- ACMS `Keluar` controls now perform service exit to the launcher; true account logout remains at launcher level.
- Companion `Keluar dari ACMS` copy follows the same service-exit semantics.
- Launcher Anime character uses the current built-in Anime asset and supports drag interaction.
- Added optimized 640px WebP derivative of the approved Arbor Vitae logo to reduce auth/launcher transfer cost.

## Intentionally unchanged

Database/schema/RLS, Supabase/Auth configuration, owner-blind, Privacy Vault, service-role/secrets, payment rules, referral prefix, Learning token backend, System Maintainer permissions, Worker routing, Student Tools implementation, deployment infrastructure.

## Risks

- Existing modules historically assumed the ACMS logout button meant account logout; this change was audited for direct listeners and the known personalization listener was adjusted.
- Browser visual parity across desktop/mobile still requires runtime verification.
- Legacy login personal-logo cache remains packaged but no longer owns the global auth brand surface; ACMS personalization remains available inside ACMS.

## Test / rollback

Run syntax checks, updated Arbor Vitae harnesses, inherited Learning-token harness, 014B media harness, launch/auth regression harnesses, DOM-ID/local-asset checks, `npm ci`, and Wrangler dry-run. Roll back by restoring the exact parent ZIP/hash listed in `BETA_RELEASE.md`.
