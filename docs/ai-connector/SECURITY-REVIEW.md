# Security validation and reviewer cases

This is engineering validation, not an independent penetration-test or compliance certification.

## Executed evidence

- Connector suite: 24 tests across security, official MCP SDK HTTP interoperability, all 18 native application adapters, staging public-config isolation, real workerd SQLite Durable Object behavior, and Chromium consent/connection UI.
- Node 22 core compatibility is checked with the same core test targets used by CI; see the recorded final validation results.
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
5. Submit user/role/path override fields and instructions embedded in client names or tool output. No route outside registered adapters may execute. No destructive, payout, credential or maintenance-unlock tool may appear.
6. Validate the actual deployed HTTPS metadata and MCP endpoint using the official SDK and ChatGPT developer mode. Test grant expiry/reconnection UX and load within measured DO capacity.
7. Disable the connector as a rollback exercise, verify native application health, and record the real deployed version. Test storage recovery in staging with a rotated encryption key before adopting an operational backup policy.

## Remaining release limitations

No real multi-account integration, hosted ChatGPT test, deployed capacity test, independently reviewed OAuth implementation, automated production recovery, legal policy adoption, or platform submission has occurred. Refresh grants intentionally stop at the original Supabase access-token expiry. Device-only capabilities and high-risk remote mutations remain unimplemented. All of these must be represented honestly in any release scope.
