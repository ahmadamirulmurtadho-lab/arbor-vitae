# ADMIN-CHAT-002 — Release Record

**Date:** 2026-08-26  
**Status:** CANDIDATE / NOT DEPLOYED BY AI  
**Founder decision:** ACC A  
**Technical parent:** `HCMS_ADMIN_CHAT_001_DIRECT_ADMINISTRATOR_SUPPORT_CANDIDATE_2026-08-26.zip`  
**Parent SHA-256:** `7855bf90433c8e0d8baaade39a0616bce34c432895ff4d744a76554044cf9cfe`  
**Build marker:** `A10C2`

## Runtime evidence before change

Founder supplied a screenshot from the Cloudflare preview showing Chat Ami with a user message and Administrator reply. This confirms the support-channel concept is present in a deployed preview. Exact deployment hash/Worker Version ID is not visible and remains UNVERIFIED; the screenshot is not used to promote a baseline automatically.

## Problem / Founder intent

1. The brown informational block under the Chat Ami title is visually heavy and should be removed entirely.
2. User should optionally be able to attach Wellness data automatically, but only after explicit consent.
3. Administrator should be able to clear Chat Ami storage manually so support data does not accumulate indefinitely.

## Implementation

### User Chat Ami

- Removed the complete `ami-admin-chat-privacy` element, not merely its text.
- Added session-only `Sertakan Data Wellness` control, default OFF.
- First enable opens a consent overlay containing a live preview of the local Wellness snapshot.
- Approval enables auto-attachment for newly sent user messages until session/account state changes.
- Cancel/disable returns sharing to OFF immediately.
- Snapshot is freshly rebuilt from `ACMSCompanionAmiProfile.load()` + `ACMSCompanionAmiWellnessEngine.calculate()` before each attached send.
- If the local profile cannot be read, auto-share fails closed and is disabled; the user must resend without Wellness or re-enable it after fixing the profile.
- Sent Wellness snapshot is shown back to the user in the message thread.

### Server

- Work package becomes `ADMIN-CHAT-002`; message schema becomes `hcms.admin-chat.message.v2` while old text-only message objects remain readable.
- Adds strict `hcms.admin-chat.wellness.v1` sanitizer with allowlisted fields and numeric ranges.
- User endpoint accepts Wellness only when `wellness_consent === true` and the sanitized snapshot is valid.
- Server stamps `wellness_shared_at` from server message time.
- GET privacy metadata explicitly distinguishes default no-auto-health behavior from explicit Wellness consent.

### Administrator

- User-shared Wellness snapshot is rendered below the corresponding user message.
- Adds `Bersihkan chat`, disabled until a thread is selected.
- Cleanup requires typed phrase `HAPUS CHAT AMI`.
- `CLEAR_THREAD` removes only selected user's `__admin_chat/messages/<user_id>/...` objects and `__admin_chat/thread-index/<user_id>.json`.

## Files changed — production

1. `public/index.html`
2. `public/assets/companion-admin-chat.js`
3. `public/assets/companion-ami.css`
4. `public/assets/system-maintainer-admin-chat.js`
5. `public/assets/styles.css`
6. `worker/index.js`

## Test maintenance / new evidence

- Added `tests/ADMIN_CHAT_002_harness.mjs`.
- Added `tests/ADMIN_CHAT_002_runtime_logic_harness.mjs`.
- Converted ADMIN-CHAT-001 exact-release assertions into successor preservation contracts so the original support-channel behavior remains regression-testable under ADMIN-CHAT-002.
- Updated only the AUTH-PREF successor build-marker assertion from the old exact marker to current `A10C2`; feature assertions are unchanged.

## Forbidden / unchanged areas

- No database SQL migration.
- No RLS change.
- No Supabase URL/key/Auth change.
- No service-role key.
- No Treasury/transaction schema or owner-blind change.
- No Privacy Vault/PIN/Personal Key change.
- No provider routing change.
- No Dokter Ami/Fifi/Fafa memory path change.
- No deployment.

## Risk

**Primary risk:** Health Profile was designed local-only; sharing intentionally creates a server-side support copy of the user-selected snapshot. Mitigation: OFF by default, explicit preview/consent, session-only consent state, strict server sanitizer, account-self endpoint, Administrator-only read, and manual deletion.

**Cleanup risk:** irreversible deletion of support history for selected thread. Mitigation: Administrator-only endpoint + selected-thread scope + exact typed destructive confirmation.

## Rollback

Restore exact parent SHA `7855bf90433c8e0d8baaade39a0616bce34c432895ff4d744a76554044cf9cfe`. No DB/RLS rollback is needed. R2 Wellness message fields are additive and do not require destructive cleanup for source rollback.
