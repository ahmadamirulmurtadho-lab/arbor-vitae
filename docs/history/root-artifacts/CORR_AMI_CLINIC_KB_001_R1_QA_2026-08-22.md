# CORR-AMI-CLINIC-KB-001-R1 QA — 2026-08-22

## Founder runtime evidence
Screenshot after AMI-CLINIC-KB-001 deployment showed two UX defects:
1. `Berdasarkan bahan rujukan Ami.` appeared repeatedly as standalone lines.
2. Source-bound answers felt more rigid than Dokter Ami's prior natural conversational style.

## Corrective scope
- `worker/index.js` for runtime answer decoration/prompt behavior.
- `public/assets/companion-ami-chat.js` for conservative referential follow-up retrieval (e.g. “dia/itu/tadi”) using the immediately prior user turn only.
- `public/index.html` cache-bust only.
- Added one corrective harness.
- No database/RLS/schema/auth/invitation/frontend layout changes.

## Correct behavior
- Generic lecture attribution appears at most once and only when `generic_ami_reference` evidence exists.
- It appears at the beginning of the response: `Berdasarkan bahan rujukan Ami, ...`
- The model itself is instructed not to emit the phrase or source lines.
- Any accidental model-emitted generic attribution is stripped before deterministic decoration.
- Natural, warm, conversational Dokter Ami style is explicitly preserved.
- Explicit non-lecture sources remain deterministic source lines when applicable.
- No-source/source-bound safety gates remain unchanged.

## Rollback
Restore the previous `worker/index.js` from AMI-CLINIC-KB-001 candidate.
