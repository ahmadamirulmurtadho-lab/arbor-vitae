# AMI_MEDLINEPLUS_001B — Candidate Release Note

**Date:** 2026-08-23  
**Target:** HCMS / ACMS v1.6.0-alpha5 corrective line  
**Parent:** `AMI_MEDLINEPLUS_001A_R1` candidate, SHA-256 `bf428389a003e14dfaf0446faac73663498ec3e13f5b9455c4466366794726e2`

## Purpose

Connect the verified MedlinePlus adapter to Klinik Dokter Ami as a **privacy-sanitized external evidence enrichment layer** while preserving local PPT/book evidence, current-turn source isolation, and the Founder-defined citation modes.

## Behavior

- Stable mapped health topics can receive MedlinePlus enrichment.
- The Worker sends only the extracted medical concept, never the raw chat turn.
- Local evidence remains first and is not replaced by MedlinePlus.
- Transparent mode shows MedlinePlus when actually used.
- Hybrid remains book-only.
- Generic hides identities.
- Off hides all public source attribution.
- Source follow-up reuses the exact prior merged evidence, including MedlinePlus, without a fresh external lookup.
- Current/freshness-sensitive treatment or guideline questions do not use MedlinePlus as the freshness authority; they stay on the existing search router.

## Scope preservation

No changes to database schema, Neon, Supabase Auth, RLS, Owner-Blind, Finance/Equity, transaction logic, Fifi, Fafa, Cloudflare Workers AI, Mistral, or subscription/billing.

## QA status

Static/deterministic regression: **PASS**.  
Cloudflare dry-run: **NOT RUN in artifact environment** (`npm ci` timed out).  
Deployment: **NOT PERFORMED**.  
Live Klinik Dokter Ami chat QA: **PENDING**.

## Rollback

Restore the five runtime files listed in `AMI_MEDLINEPLUS_001B_QA_2026-08-23.md` from the exact 001A-R1 parent ZIP. No database rollback is necessary.
