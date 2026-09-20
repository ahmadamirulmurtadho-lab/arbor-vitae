# AI_PROVIDER_RESILIENCE_001A — Candidate Release Note

**Date:** 2026-08-23  
**Target:** HCMS / ACMS v1.6.0-alpha5 corrective line  
**Parent:** official `AMI_MEDLINEPLUS_001B` baseline, SHA-256 `2d31ff9f1d504e2ea9be625d5dd3251e14ec70e640e399e97ecf7dac65b2fb68`

## Purpose

Introduce a canonical provider-neutral request/result contract and capability registry so HCMS can later add Cloudflare Workers AI, Mistral, and deterministic fallback without letting any provider own HCMS persona, evidence, tools, security rules, or mutation authorization.

## What 001A does

- Defines the canonical provider request/result schema.
- Registers Gemini, Cloudflare Workers AI, Mistral, and local deterministic engine.
- Records current vs planned/unverified capabilities.
- Defines Fifi/Fafa/Ami minimum provider requirements.
- Defines availability-only failover eligibility.
- Explicitly forbids failover as a way to bypass safety, consent, authentication, entitlement, validation, step-up, strong confirmation, or mutation gates.
- Adds a read-only administrator registry endpoint for live inspection.

## What 001A deliberately does NOT do

- No provider router.
- No automatic fallback.
- No Workers AI adapter.
- No Mistral adapter.
- No Workers AI binding.
- No Mistral secret.
- No provider controls in System Maintainer UI.
- No per-user provider entitlement.
- No change to Gemini-specific user consent yet.
- No change to the existing direct Gemini request path.

## Privacy blocker before non-Gemini execution

Current product consent still names Gemini. A provider-neutral disclosure/consent corrective (`PRIV-AI-001`) must be approved before any non-Gemini provider is actually allowed to receive user content.

## Scope Preservation

No database/schema, Neon, Supabase Auth, RLS, Owner-Blind, Finance/Equity, Treasury, transaction logic, MedlinePlus evidence behavior, Fifi/Fafa tool execution, or Dokter Ami citation behavior is changed.

## QA

New contract harness: **57/57 PASS**.  
Critical MedlinePlus/source/finance regressions: **PASS**.  
JavaScript syntax: **90/90 PASS**.  
Cloudflare dry-run: **NOT RUN in artifact environment** because `npm ci` timed out.  
Deployment: **NOT PERFORMED**.

## Recommended next sequence after live verification

1. `PRIV-AI-001` — provider-neutral external AI disclosure/consent contract.
2. `AI_PROVIDER_RESILIENCE_001B` — Cloudflare Workers AI adapter, initially non-routable/shadow-tested.
3. `AI_PROVIDER_RESILIENCE_001C` — Mistral adapter, initially non-routable/shadow-tested.
4. `AI_PROVIDER_RESILIENCE_001D+` — controlled router/fallback and provider-normalized history after parity testing.
5. System Maintainer provider controls after routing behavior is proven.

## Rollback

Restore `worker/index.js` from the exact parent baseline and remove `worker/ai/provider-contract.js`. No database rollback is required.
