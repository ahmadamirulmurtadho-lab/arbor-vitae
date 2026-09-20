# ADMIN-CHAT-001 — Release Record

**Date:** 2026-08-26  
**Status:** CANDIDATE / NOT DEPLOYED  
**Founder decision:** ACC lanjut ADMIN-CHAT-001  
**Parent:** `HCMS_AUTH_PREF_001_ACCESS_AUTO_001_MASCULINA_ACCOUNT_SYNC_AUTO_ACTIVE_ACCESS_CANDIDATE_2026-08-26.zip`  
**Parent SHA-256:** `d5c1135f9d81bbca40578966dd771e266f307b17f6e69f8bb30fc81a94b2a092`

## Purpose

Add a small, distinct direct-support channel named **Chat Ami** inside Klinik dr. Ami, separate from **Chat Dokter Ami**, and let the Administrator read/reply through System Maintainer.

## Expected behavior

1. Klinik dr. Ami continues to expose **Chat Dokter Ami** unchanged.
2. A separate **Chat Ami** button opens a direct user ↔ Administrator chat shell.
3. Messages persist server-side so the conversation can continue across devices after login.
4. System Maintainer exposes a dedicated **Chat Ami** inbox card with thread list, conversation view, refresh, and reply.
5. Chat Ami never invokes an AI provider and never automatically attaches Treasury, transaction, or Health Profile data.
6. User messages are readable only by the authenticated account itself and the configured Administrator through the dedicated endpoints.
7. Administrator replies are allowed only after the user has created the thread.

## Production files changed

- `public/index.html` — add Chat Ami user shell/button, System Maintainer Chat Ami card/navigation, scripts, cache revisions, build marker `A10C1`.
- `public/assets/app.js` — add authenticated `requestAdminChat()` bridge wrapper.
- `public/assets/companion-ami-ui.js` — wire Chat Ami button and mutually exclusive Ami surfaces.
- `public/assets/companion-ami-chat.js` — ensure Dokter Ami open path hides Chat Ami shell.
- `public/assets/companion-ami.css` — scoped Chat Ami user-surface styling.
- `public/assets/styles.css` — scoped System Maintainer Chat Ami inbox styling.
- `worker/index.js` — authenticated user/Admin endpoints and private R2 persistence contract.
- `public/assets/companion-admin-chat.js` — new user Chat Ami controller.
- `public/assets/system-maintainer-admin-chat.js` — new Administrator inbox/reply controller.

## Tests added

- `tests/ADMIN_CHAT_001_harness.mjs`
- `tests/ADMIN_CHAT_001_runtime_logic_harness.mjs`

## Storage / database impact

**PostgreSQL / Supabase schema:** none.  
**RLS:** none.  
**Supabase Auth:** existing bearer verification reused; no auth-policy weakening.  
**R2:** new private namespaces:

- `__admin_chat/messages/<user_id>/<timestamp>-<uuid>.json`
- `__admin_chat/thread-index/<user_id>.json`

Message content must be Administrator-readable to satisfy the feature purpose, so Chat Ami content is explicitly outside the owner-blind ciphertext contract. No unrelated private state is joined automatically.

## Security / privacy

- User endpoint is account-self only through authenticated Supabase identity.
- User POST requires same-origin.
- Maintainer endpoint uses the existing strict Founder/Administrator authorization owner.
- Message body maximum: 2,000 characters.
- Rendering uses `textContent`, not `innerHTML`.
- Administrator cannot create a new unsolicited thread for an arbitrary account UUID.
- No service-role key, secret, password, PIN, Personal Key, raw token, transaction data, or Health Profile is stored as automatic chat context.
- Chat Ami does not invoke AI/provider code.

## V1 deliberate limitations

- Text only.
- Manual refresh; no realtime/WebSocket/polling.
- No read receipts or typing indicators.
- No attachments.
- No message edit/delete UI.
- No Administrator-initiated conversation before the user starts a thread.

## Rollback

Restore parent package SHA-256 `d5c1135f9d81bbca40578966dd771e266f307b17f6e69f8bb30fc81a94b2a092`.

No DB/RLS rollback is required. R2 `__admin_chat/` objects may remain inert after rollback; destructive cleanup is unnecessary and should not be performed merely for rollback.
