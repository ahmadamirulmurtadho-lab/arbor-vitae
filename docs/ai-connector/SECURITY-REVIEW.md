# Security validation and reviewer cases

Current owner-approved 0.4 architecture is documented in SERVER-DELEGATION.md. Server Finance is explicitly no longer owner-blind; it is opt-in, isolated by verified account, with OCC/idempotency and retained legacy backups. Persistent grants and encrypted independent normal-user sessions replace source-session expiry only after consent. Native roles and scope checks still apply; explicit admin delegation replaces UI unlock/review for covered actions. Original legacy/device flows remain available. Current tests and deployment evidence are in SERVER-DELEGATION-IMPLEMENTATION.md; the older review below is historical.

0.3 delta: Learning curation and Finance device pairing/leases are implemented. New scopes require renewed consent. The final 53 core tests and three fixture browser tests passed; the subsequent staging CSP-only delta passed four staging tests (three overlap the baseline). SQLite device execution leases survive restart, cannot be redeemed twice, and are blocked by OAuth revocation. Financial records/keys stay in the native runtime; a separately approved query summary of at most 2000 characters can be shared for two minutes, encrypted at rest. The Worker and AI can read that deliberately shared summary; it is not end-to-end encrypted from the Worker. This does not change vault encryption or upload entire financial records. Hosted authenticated OAuth, RLS, Finance and admin execution remain untested with real accounts. See DEVICE-BRIDGE.md and MARATHON-STATUS-2026-10-16.md.

This is engineering validation, not an independent penetration-test or compliance certification.

Current continuation: 37 core and two fixture browser tests passed again after recovering the missing cross-chat source changes; 51 Worker modules match the deployed source map. The scope fix remains on disabled staging version `f57badcb-4c9f-4d6c-aae7-89b6f705b495`. Read-only hosted checks verified resource-binding separation, frontend/backend Auth configuration, disabled routes and anonymous Data API denial. A verified-TLS hosted browser test passed for 24 public document views, keyboard navigation and both themes. These are not hosted account/OAuth or RLS isolation tests. Real staging accounts and Auth Admin access remain unavailable. See STAGING-DEPLOYMENT-2026-10-16.md and HOSTED-VALIDATION-2026-10-16.json.

The earlier session verified RLS/SELECT-only grants on three new catalog tables through database metadata. That SQL inspection was not repeated here, and the rejected full schema installer remains unexecuted. No production user-data test or schema mutation occurred.

## Executed evidence

Earlier continuation: 33 core tests and two browser tests passed, including issuer-response metadata and denial/success issuer binding. Per-tool OAuth schemes appear at the standard and compatibility locations. Both Wrangler dry-runs passed. Authenticated Cloudflare reads identified the live Worker, bindings and rollback candidate; staging had not yet been created at that point. See [CLOUDFLARE-VALIDATION-2026-10-16.md](CLOUDFLARE-VALIDATION-2026-10-16.md) and [VALIDATION-2026-10-16.md](VALIDATION-2026-10-16.md) for historical evidence. The counts below record the earlier candidate run.

- Connector suite: 34 tests across security, official MCP SDK HTTP interoperability, the 18 original native adapters, 10 added admin adapters, staging public-config isolation, real workerd SQLite Durable Object behavior, and Chromium consent/admin-confirmation UI.
- Node 24 core: 32 tests passed; Chromium: two tests passed. Node 22 admin/native/workerd subset: 10 tests passed. Hosted CI is not claimed as executed for this update.
- Existing Learning/Thalamus native runtime suites: 27 tests passed.
- Existing System Maintainer runtime harness: 7 checks passed, including Risk-D and replay protection.
- Existing worker hard-refresh runtime harness: 3 checks passed.
- Governance: 9/9 checks passed. Existing library-catalog and CI guard harnesses passed.
- Two historical harnesses have 10 reproduced baseline failures, detailed in AUDIT.md. They were not edited or disabled.
- Main Worker and staging Worker configurations build in Wrangler dry-run. No actual deployment follows from this result.
- Production dependency audit: zero reported vulnerabilities at execution time (`npm audit --omit=dev`); this is not proof of application security.

## Covered threat cases

PKCE code binding, exact redirect and client binding, code replay, resource audience, token expiry, grant revocation, rotating-refresh replay, consent CSRF, origin/host validation, rate limits, user isolation, administrator hiding and revocation, founder-only policy, schema validation, forbidden identity/path fields, untrusted content marking, idempotent retries, concurrent writes, bounded messages, selected response fields and safe error reporting.

The browser suite exercises real consent and connection endpoints using labelled account fixtures: approval with keyboard Enter, denial, malicious client-name text rendered without HTML execution, revocation accept/cancel, expired pending requests, login destination, light/dark schemes and widths 320/600/900/1440. It is not a test with real ChatGPT accounts or physical mobile keyboards.

The workerd suite uses the actual Cloudflare runtime and persistent SQLite-backed Durable Objects. It verifies exactly one successful redemption under concurrent exchanges, reconnection after process restart, persisted revocation and fail-closed behavior after backup restoration with key rotation. It does not establish that production backups or rollback automation are installed.

A result labelled `untrusted_content` and an initialization instruction reduce accidental tool-result instruction following; they cannot prove an AI model is immune to prompt injection. The enforceable controls are bounded schemas, no identity override, no generic URL/path dispatcher, scope checks, live role checks and the absence of unconfirmed high-risk adapters.

## Reviewer cases to run on isolated staging

1. Connect users A and B separately; inspect each consent account and exact scope list. Verify that A's favorites and rewards are never returned with B's token.
2. Call every listed tool with ordinary, delegated-admin and founder accounts. Remove the delegated role between discovery and call. The next System Maintainer call must fail.
3. Change OAuth redirect/client/resource/verifier, replay a code, rotate/replay a refresh token, expire an upstream session, disconnect a connection and retry existing tokens.
4. Add a Thalamus favorite twice with the same request ID, then change the payload under the same ID. Confirm one mutation and a conflict for the changed payload. Exercise two connections for the same user. Test separately against direct browser edits to document native R2 conflict behavior.
5. Submit actor/role/path override fields and instructions embedded in client names or tool output. No route outside registered adapters may execute. Admin changes must require the separate scope, live permission, native unlock, reviewed-state digest and explicit browser confirmation. No generic destructive, bank-transfer, credential or maintenance-unlock tool may appear.
6. Validate the actual deployed HTTPS metadata and MCP endpoint using the official SDK and ChatGPT developer mode. Test grant expiry/reconnection UX and load within measured DO capacity.
7. Disable the connector as a rollback exercise, verify native application health, and record the real deployed version. Test storage recovery in staging with a rotated encryption key before adopting an operational backup policy.

## Remaining release limitations

No real multi-account integration, hosted ChatGPT test, deployed capacity test, independently reviewed OAuth implementation, automated production recovery, legal policy adoption, or platform submission has occurred. Refresh grants intentionally stop at the original Supabase access-token expiry. Device-only capabilities and administrative operations outside the documented eight changes remain unimplemented. The confirmed adapter does not provide a transaction across native R2 changes from other clients; uncertain outcomes require reconciliation. All of these must be represented honestly in any release scope.
