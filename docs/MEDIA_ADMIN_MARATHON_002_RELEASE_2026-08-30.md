# ACMS — MEDIA-ADMIN-MARATHON-002 Release / Packaging Record

Date: 2026-08-30  
Lifecycle: **PACKAGING CANDIDATE — TARGETED QA PASS — FULL FINAL QA PENDING — NOT DEPLOYED**

## Technical parent

- File: `acms_media_multimodal_provider_router_ephemeral_001_candidate_2026-08-30.zip`
- SHA-256: `461a4f31ab98702aece8886e5e26baa4a3b8809aaa956f53c05612bedbcb40b2`
- Founder decision: parent accepted as technical baseline for this corrective marathon.

## Implemented work packages

- `UX-MEDIA-002` — plus-menu composer; typing area remains dominant/full-width.
- `BUG-MEDIA-VOICE-001` — microphone permission/recovery UX.
- `BUG-MEDIA-CONSENT-002` — consent re-entry with temporary media continuity.
- `COMP-MEDIA-002` — document/photo/voice capability shared across Ami/Fifi/Fafa.
- `PRIV-TEMP-MEDIA-002` — temporary Cloudflare R2 media with fixed five-minute hard access TTL.
- `MEDIA-PURGE-001` — manual deletion + scheduled expired-object purge.
- `AUTHZ-ADMIN-001` / `ADMIN-PERM-001` — Founder vs Delegated Administrator authorization.
- `ADMIN-INVITE-001` — Founder-only invite by exact email.
- `ADMIN-REVOKE-001` — Founder-only delegated-admin revoke.
- `REFERRAL-ADMIN-001` — per-Administrator personal referral commission snapshot.
- `ADMIN-AUDIT-001` — actor + before/after audit records.

## Founder authorization contract

Delegated Administrators are trusted operational administrators. They may perform operational approvals made available to their role, including approvals involving referrals that can generate commission for themselves. No conflict-of-interest blocking was added. Founder sovereignty remains non-delegable: Delegated Administrators cannot invite/revoke Administrators, alter the hierarchy, or change their own/personal Administrator commission authority.

## Temporary media contract

- Hard access lifetime: exactly 300 seconds from original upload.
- Read-again uses the same opaque `media_id` during that window.
- Expired media is denied and opportunistically deleted on access.
- A one-minute scheduled sweep removes expired physical objects; physical deletion therefore may trail hard expiry until the next sweep.
- Manual user deletion can remove the object earlier.
- Media remains temporary processing state, not permanent conversation-vault content.

## Targeted QA completed at packaging checkpoint

- `tests/MEDIA_ADMIN_MARATHON_002_harness.mjs`: **23/23 PASS**.
- Changed JS/MJS syntax checks: **PASS**.

## Deferred final gates

Per Founder instruction, full regression/browser QA/npm install/Wrangler dry-run/deployment are deferred to the final marathon gate. This package must therefore not be described as production-ready or deployed yet.

## Rollback

Restore the exact technical parent SHA-256 `461a4f31ab98702aece8886e5e26baa4a3b8809aaa956f53c05612bedbcb40b2`.
