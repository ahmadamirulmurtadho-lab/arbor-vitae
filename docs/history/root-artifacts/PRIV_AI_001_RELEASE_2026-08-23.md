# PRIV-AI-001 Release Notes — 2026-08-23

## Purpose
Replace Gemini-specific Companion consent with a bounded provider-neutral external-AI consent contract in preparation for future multi-provider routing, without activating that routing yet.

## Changed runtime files
- `public/assets/companion-chat-consent.js`
- `public/assets/companion-chat-provider-gemini.js`
- `public/assets/companion-chat.js`
- `public/assets/companion-ami-chat.js`
- `public/index.html`
- `worker/index.js`

## User-visible change
Fifi, Fafa, and Dokter Ami now request **Persetujuan AI Eksternal**. The disclosure explicitly lists the provider families covered by this consent version: Google Gemini API, Cloudflare Workers AI, Mistral API, and OpenAI API. It also explains the current routing state, protected secret exclusions, revocation, and Dokter Ami's MedlinePlus boundary.

## Privacy contract
The new consent is intentionally **not migrated** from the previous Gemini-only localStorage record. This causes a one-time re-consent after deployment. Consent is bounded to a fixed provider allow-list; adding another external provider requires a consent version bump.

## What does not change
- Gemini remains the current production provider.
- Workers AI remains shadow-only.
- No Mistral or OpenAI API user traffic is enabled.
- No failover/router is enabled.
- No database/RLS/auth/owner-blind/finance changes.

## Rollback
Restore all six runtime files from the `AI_PROVIDER_RESILIENCE_001B` parent candidate. Client and Worker consent versions must be rolled back together; do not roll back only one side because the server intentionally rejects mismatched consent contracts.

## Deployment
Use the normal Windows PowerShell flow from the extracted candidate root:
`npm.cmd ci` → `npm.cmd run dry-run` → only after PASS, `npm.cmd run deploy`.
Do not deploy if the new consent contract or existing bindings are missing from the dry-run output.
