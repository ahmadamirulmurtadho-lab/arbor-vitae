# SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A — Release Notes

Date: 2026-08-23
Parent: `AI_PROVIDER_RESILIENCE_001C`
Purpose: establish the server-authoritative System Maintainer control plane for AI provider defaults, ordered fallback policy, and per-account provider entitlement.

## What changes

System Maintainer gains a **Kontrol Provider AI** section for Fifi, Fafa, and Dokter Ami. For each app, the Administrator can prepare:

- a default provider;
- ordered fallback #1–#5;
- providers allowed/revoked for that account.

Policy changes are previewed before apply and require Administrator password re-verification plus exact Founder ACC `ACC PROVIDER POLICY`.

## Important runtime boundary

This package makes provider policy persistent and server-authoritative, but it intentionally **does not switch user traffic yet**.

- Effective user provider remains Gemini.
- Workers AI remains shadow-only.
- Mistral remains shadow-only.
- Automatic fallback remains OFF.
- The next execution package is `AI_PROVIDER_ROUTER_001D`.

This separation prevents the UI from silently creating an unsafe cross-provider route before routing, consent, capability, and mutation gates are wired together.

## Default policy

Fifi / Fafa:

`Gemini → Mistral → Cloudflare Workers AI → Local deterministic`

Dokter Ami:

`Gemini → Mistral → Cloudflare Workers AI`

Dokter Ami deliberately excludes local deterministic as full-chat fallback because its local/canonical layer is not currently sufficient for full medical chat.

## Provider eligibility

A provider may be placed in default/fallback execution policy only when its runtime configuration and adapter are available. Reserved OpenAI Premium and Gemini Premium slots remain visible in the registry but cannot become active routes until configured and implemented.

## Security / privacy

- No provider secret is exposed in the UI.
- No secret is persisted in account provider policy.
- Per-account provider policy lives in private R2 System Maintainer namespace.
- Every applied change writes an audit record.
- Cross-provider fallback may not bypass consent/auth/entitlement/safety/step-up/confirmation gates.

## Database impact

None. No PostgreSQL/Supabase schema migration.

## Rollback

Rollback code by restoring the exact parent `AI_PROVIDER_RESILIENCE_001C` package. Provider policy objects written in R2 are inert while the parent router does not read them; they can be retained safely for later re-application or removed through a separately approved maintenance action if ever required.

## Deployment guide

Use a short Windows folder path where practical.

```powershell
npm.cmd ci
npm.cmd run dry-run
```

Review dry-run bindings before any deployment. Do not use ad-hoc `npx wrangler deploy`.

## Status

Candidate only. No deployment or baseline promotion is claimed by this document.
