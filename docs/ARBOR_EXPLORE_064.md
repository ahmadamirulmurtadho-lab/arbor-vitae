# Arbor Vitae release 064
Date: 24 October 2026 (Asia/Jakarta)
Status: local and remote preview checks passed; final preview revision is being verified before production deployment.

## Changes
- Companion provider rows use the attachment menu font, matching type size/weight, with local provider icons.
- Fifi, Fafa and Dokter Ami use the same selector. Changed script URLs invalidate old browser versions.
- When the server rejects an AI consent contract, the client opens the appropriate consent card and marks the grant as requiring review. It preserves the prior acceptance record and never grants consent automatically.
- Category management and cover management are grouped under the existing butterfly control, preserving curator authorization.
- Portal navigation now survives an incidental appearance refresh during its entry animation; a genuine new selection or leaving the portal still cancels the older request.
- Login keeps the current background/theme, black sign-in and blue registration controls. The compact footer contains independent Demo and Plugin GPT actions. Mobile characters are hidden visually where they overlap inputs.
- Explore Mode uses the existing app and native Finance store, PDF reader, lessons, notes, provider adapters and consent UI. The legacy registered-user read-only Finance demo remains unchanged.

## Demo isolation
A separate SQLite Durable Object owns each temporary session. No demo query is sent to the customer database. Demo bearer credentials cannot reach ordinary production routes; administrator, payout, payment, global settings and external messaging routes are denied. Native lesson storage is wrapped in a session-only R2 namespace. Customer Auth is unchanged.

The server sets expiry to ready-time plus exactly 300,000 ms. Refresh and new tabs reuse the active cookie/session. The client uses server remaining time with a monotonic performance clock and resynchronizes. Expiry rejects requests before physical cleanup completes. The end screen offers registration only; returning to login permits a fresh demo.

R2 keys are restricted to `__explore/v1/sessions/<session-id>/`. Cleanup uses an alarm and the existing minute cron with an index of expired sessions. Cleanup is repeatable and retries failed deletions. Demo browser storage has a session prefix across local/session storage, IndexedDB and CacheStorage. The expiry page removes only that prefix; login also retires expired partitions.

Defaults: 8 AI requests/session, 20 new sessions/IP/hour, 20 MiB/PDF, 40 MiB reserved PDF uploads/session, 40 MiB lesson request bytes/session, 5 MiB/media request. AI selection follows enabled/configured provider registry entries. Administrators can set AV_EXPLORE_AI_REQUESTS, AV_EXPLORE_SESSIONS_PER_HOUR and AV_EXPLORE_GEMINI_MODEL in Worker configuration. Demo AI has no tools or external side effects. Personal API keys require registration.

Only an original Arbor Vitae sample PDF is seeded. Production private/licensed books are not exposed. Uploads, metadata edits, Finance records, notes, HTML lessons and conversations remain in the demo context.

## Verification completed so far
- 50 runtime/integration cases passed, including existing connector security, delegated roles, BYOK encryption/isolation, source-note consolidation, account switching and demo SQLite/R2 isolation.
- Native UI browser checks passed at login widths 320/360/390/430/768/1024/1440.
- Provider menus checked for Fifi/Fafa/Ami at 390 and 1440, including font parity, icons and server consent rejection handling.
- Gemini/NVIDIA BYOK browser regression passed: select, test/save/delete flow, key clearing and account switch.
- Demo Finance create/update/delete, PDF upload/range reads, temporary notes, native HTML lessons and cross-session denial passed.
- Native NeuroScribe notes survived refresh and the original sample opened in PDF Reader.
- Real 300-second lifecycle passed: expiry occurred after 299,045 ms measured after first page load; the server expiry interval is exactly 300,000 ms. Refresh, multi-tab, device-clock manipulation, registration-only end screen, browser cleanup, customer sentinel preservation, and a fresh repeat session passed.
- Cleanup deletion outage was injected in the local R2 test; session remained expired, a retry alarm was scheduled, and retry completed without touching the customer sentinel.
- Final native-adapter preview passed real Cloudflare Workers AI text generation, isolated Finance reads, explicit end, and subsequent HTTP 410 rejection.
- The scheduled cleanup test also removes an expired orphan prefix when its Durable Object session record is already missing.
- Native portal refresh during entry is covered by the browser test.
- PDF upload also passed through the real native browser form, including multipart bytes, metadata publication and catalog readback.

## Limitations to report
Camera/microphone hardware and live NVIDIA/Grok/private keys have not been exercised in this session. AI adapter tests use bounded mocks until remote smoke tests. Operations with real payments, external notifications, administrator/global privileges, and private API-key setup require a registered account. Browser-local cleanup runs on expiry/navigation or the next visit; server access expires even if the browser is closed.

## Rollback
The prior production Worker version is c7df5840-8e9f-4091-a5f7-d81e927e9f0a. A rollback across a newly introduced Durable Object migration may be rejected by Cloudflare; prepare a forward deployment of the prior application paths that retains the new class export, binding and migration history. Existing customer storage, OAuth, consent versions and provider encryption key are unchanged. Do not rotate ACMS_PROVIDER_VAULT_KEY. Do not remove the new Durable Object migration on an already migrated Worker.

## Assets
Provider marks are integration identifiers, subordinate to Arbor Vitae branding. No generated brand marks are used. Provenance is in public/assets/ai-icons/README.md.
