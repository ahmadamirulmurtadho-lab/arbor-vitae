# COMP-GUARD-001 — Fifi/Fafa Protected Boundary + Canonical Islamic Context 12

Date: 2026-08-25  
Product: HCMS / ACMS v1.6.0-alpha5 family  
Lifecycle: CANDIDATE — local static/targeted QA PASS; browser/live provider verification required.

## Parent
Parent: `AMI-LIB-RUNTIME-001C — Scoped Source Context & Payload Budget Corrective`  
Parent ZIP SHA-256: `08652fe2ea0f52907a78a4f43244faa70782cbd1fff1726b87fae8ae5426df66`

## Goal
1. Add a 12-card verified Islamic canonical context layer for Fifi/Fafa while preserving their existing fun/persona style.
2. Hard-block user-directed sensual/sexualized chat in Fifi/Fafa before persistence/provider use.
3. Keep normal crush, love, heartbreak, marriage, relationship-boundary and self-control support available.
4. Redirect clearly clinical sexual-health questions from Fifi/Fafa to Dokter Ami instead of treating them as sexualized chat.
5. Keep Dokter Ami outside this custom guard.
6. Prevent sexualized content from being committed by Fifi User-Taught Memory.

## Production files changed
- `public/index.html`
- `public/assets/companion-chat.js`
- `public/assets/companion-fifi-generic-engine.js`
- `public/assets/companion-islamic-canonical-layer.js` (new)
- `public/assets/companion-islamic-canonical-layer.json` (new)

## Behavior
### Fifi/Fafa
Blocked before raw user message persistence/provider call:
- sexting;
- erotic/sensual roleplay;
- arousal-oriented requests;
- requests that make Fifi/Fafa sexually seductive;
- explicit sexual fantasy for stimulation.

Allowed:
- crush/love/bucin;
- heartbreak/rejection;
- jealousy and communication;
- marriage discussion;
- healthy boundaries;
- self-control/recovery requests such as wanting to stop a sexual habit.

Clinical/educational sexual-health query:
- redirect to Dokter Ami;
- not counted as a sexualized violation.

### Ajari Fifi
- A second guard exists at teaching commit.
- Rejected content receives `teach-rejected-protected-boundary`.
- No `ACMS_FIFI_USER_TAUGHT_V1` payload is created for rejected sexualized teaching.
- Pending protected teaching flow is cleared after pre-persistence blocking so a later normal message is not accidentally learned as the old reply.

### Fafa teaching
Fafa has no equivalent persistent User-Taught Memory in this parent baseline. The common input guard already protects Fafa, and the canonical contract explicitly forbids future sexualized teaching behavior.

## Canonical Islamic layer
Exactly 12 cards:
- relationship/boundary: 4;
- motivation/life direction: 4;
- verified Prophetic character: 2;
- verified wife-of-Prophet event/learning signals: Khadijah 1, Aishah 1.

The layer provides at most two matched cards per turn and does not send all 12 every time.

## Preservation
- Owner Library JSON_001–010 runtime: 5,313 / 5,313 files byte-identical to parent.
- `companion-ami-chat.js`: byte-identical.
- `companion-ami-knowledge.js`: byte-identical.
- `worker/index.js`, provider router and provider observability: byte-identical.
- No database/RLS/Auth/Treasury/payment/subscription/owner-blind changes.

## Rollback
Restore the exact parent 001C ZIP SHA above. No database migration rollback is required.

## Deployment
NOT RUN. Founder controls deployment.
