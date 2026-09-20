# CHANGE — ARBOR VITAE ACCOUNT REGISTRATION 010

Date: 2026-09-17  
Change ID: `AUTH-AV-013`  
Candidate: `ARBOR-VITAE-BETA-ACCOUNT-REGISTRATION-010-20260917`

## Problem

Registration was still partially modeled as an ACMS-specific account/access entry. Founder decided the account is the global Arbor Vitae identity and that registration must finish before the user can reach the normal login/launcher flow.

## Change

- Rebranded registration actions and referral help as Arbor Vitae account registration.
- Preserved existing self-registration/auth endpoint and recovery safeguards.
- Added explicit registration completion handler that clears the provisional session and returns to Arbor Vitae Login.
- Prevented generic Arbor Vitae registration from registering ACMS service intent; that intent is now performed only on ACMS entry.
- Preserved public Learning and exclusive Ruang Sinaps contracts.

## Files

Runtime: `public/index.html`, `public/assets/app.js`.  
Backend/database/RLS: no change.

## Risk

Main risk is registration/session lifecycle regression or accidental ACMS entitlement behavior change. Mitigation: deterministic auth, launcher, Learning, Media Picker, and performance regression contracts plus Founder runtime test.

## Rollback

Restore Learning Scaffold 009 exact parent artifact.
