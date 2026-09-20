# CLINIC-EDU-212 + CLINIC-RESEARCH-213 + CLINIC-CITE-214 + SYSTEM MAINTAINER P1

Date: 2026-08-22
Status: CANDIDATE — Founder-approved implementation, runtime/deployment verification still required
Parent: CORR-AMI-CLINIC-KB-001-R1 Natural Source Lead
Parent candidate SHA-256: b900417f54ee4258943eabc0d12976d8dc84356fc6046d351e79737cf19ad8e9

## Founder decisions implemented

1. Dokter Ami Klinik is not limited to wellness suggestions. It is also a medical-learning companion for medical students, including physiology, pathophysiology, disease mechanisms, educational differential reasoning, and clinical concept explanation.
2. Local Ami references remain first-priority grounding, but they are not the only allowed knowledge source. Gemini may elaborate and may use Google Search when needed.
3. Provenance must be truthful. The product must never claim that a local Ami reference or external search was used unless the corresponding evidence/actual search trace exists for that turn.
4. Public citation style must remain reversible and configurable later from System Maintainer. Current modes: generic, transparent, hybrid, off. Internal provenance is retained independently of presentation mode.
5. System Maintainer per-account feature control is mandatory in this work package. Non-core controls are Fifi, Fafa, Dokter Ami, Klinik, and Musik. Core Treasury/finance functions are intentionally not switchable in this phase.
6. Social/Community remains DEFERRED BY FOUNDER and is not implemented here.

## Safety boundary

Educational depth is allowed. The boundary remains against presenting chat output as a definitive diagnosis for a real patient or as an individualized prescription/dose without appropriate clinical evaluation. Personal red-flag wording retains an urgent-care override. Pure educational questions are not forced into repetitive safety disclaimers.

## System Maintainer mutation contract

Account-policy mutation uses:

- administrator authorization gate;
- preview before mutation;
- recent step-up authentication;
- exact Founder phrase `ACC ACCOUNT POLICY`;
- server-side re-verification;
- account-scoped R2 policy write;
- append-only-style audit object write for the change.

Feature states: `active`, `paused`, `maintenance`, `restricted`.

Citation modes: `generic`, `transparent`, `hybrid`, `off`.

The server reads feature policy in strict mode for Companion requests. If policy storage is uncertain, cloud Companion execution is held with HTTP 503 rather than silently bypassing an existing account restriction. A missing policy object means default-active; a storage/read failure is treated differently.

## Citation behavior

- Local reference only + Generic: `Berdasarkan bahan rujukan Ami, ...`
- Local reference + actual Google Search + Generic: `Berdasarkan bahan rujukan Ami dan penelusuran tambahan, ...`
- Actual Google Search only + Generic: `Berdasarkan penelusuran tambahan, ...`
- No local evidence and no actual search: no source claim.
- Transparent: real source labels may be shown when provenance exists. Lecture identity mapping is server-side, not placed in the public Clinic KB JSON.
- Hybrid: lecture material remains generic while explicit books/regulations may be shown.
- Off: detailed citation display is hidden; actual external search use is still disclosed to avoid false provenance.

The model is instructed not to write attribution lines itself. Runtime removes model-produced citation/source lines and deterministically decorates the final answer from evidence and actual `google_search_call` traces.

## Database / RLS / deployment

- PostgreSQL/Neon/Supabase schema: no change.
- RLS: no change.
- Invitation implementation: no change; frozen invite-password.js hash preserved.
- Cloudflare deployment: NOT performed by this package creation.
- Wrangler dry-run: NOT VERIFIED in the build sandbox because dependency installation previously timed out.

## Rollback

Restore the exact parent candidate `CORR-AMI-CLINIC-KB-001-R1` or replace only the files listed in the patch manifest with their parent versions. No database rollback is required because no database schema/data migration is included.
