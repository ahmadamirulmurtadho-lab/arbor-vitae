# CHANGE — PERF-LAUNCH-012

**Date:** 2026-09-02  
**Build:** `ACMS-LAUNCH-FINALIZATION-012-PERF-AUTH-FIRST-20260902`  
**Parent:** `ACMS_LAUNCH_FINALIZATION_011_AMI_EVIDENCE_ORCHESTRATION_CANDIDATE_2026-08-31.zip`  
**Parent SHA-256:** `0353e443c3ec11085f8a21f9ebd525e8d08706b2f37546bd947fd9edb40049ab`  
**Deployment:** NOT DEPLOYED

## Problem

PageSpeed evidence for build 011 showed Performance 62 mobile / 76 desktop while Accessibility, Best Practices, and SEO were 100. Initial load carried heavyweight Anime imagery, four rotation frames, hidden app character resources, and 50 stylesheets in the page head. The Founder additionally required that performance work must never weaken Login or account creation.

## Changes

1. Added `public/assets/auth-resource-staging.js`.
2. Converted 25 app-only stylesheet links from immediate `href` loading to staged `data-href` activation.
3. Preserved all Login/Registration/Payment/Recovery critical styles as immediate stylesheets.
4. Added responsive WebP derivatives for Founder Anime backgrounds.
5. Added 640px WebP derivatives for Feminina/Masculina canonical rotation frames.
6. Switched Login LCP character to optimized WebP and `fetchpriority=high`.
7. Replaced high-priority `acms-background.jpg` preload with the actual Login LCP character preload.
8. Removed full four-frame preload from `prepareCharacter()` anonymous startup; interaction-triggered preload remains.
9. Marked hidden authenticated Companion character images native-lazy/low-priority.
10. Synchronized build/work-package metadata.

## Functional boundaries preserved

No changes to Login/Registration business logic, password rules, Supabase Auth flow, retry/backoff logic, Referral 009, Payment entitlement, database/RLS, owner-blind privacy, Ami evidence orchestration, or deployment infrastructure.

## Rollback

Replace Candidate 012 with exact Candidate 011 parent. Original image assets were retained, so no external asset recovery is needed.
