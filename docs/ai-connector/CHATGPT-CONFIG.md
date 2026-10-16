# ChatGPT connection configuration

For the new 0.4 opt-in flow, first migrate/activate Finance in Arbor Vitae and choose defaults. Then reconnect through the MCP client, select persistent access and separately allow server Finance/admin delegation as needed. Old grants do not acquire these flags automatically. See SERVER-DELEGATION.md. ChatGPT platform confirmations remain outside application control. Current deployment evidence is in SERVER-DELEGATION-IMPLEMENTATION.md; older session-only/device-only instructions below describe previous versions.

Current target is active: `https://mahasiswa.arborvitae.workers.dev/mcp`. Use an existing production Arbor Vitae account; the staging Auth project does not share those accounts and its app registration bridge lacks an admin credential. OAuth supports PKCE S256, DCR and public clients (`token_endpoint_auth_method=none`). New scopes: `learning:admin` for role-checked curation; `finance:write` for paired-device writes. Existing grants are not expanded.

## When approval appears stuck

Start a fresh connection from ChatGPT and keep only that consent request open. Requests expire after ten minutes; starting another authorization replaces the browser's consent cookie. Old pending links cannot be reused safely.

Read the status beside **Izinkan koneksi**. If no session is available, use **Buka Arbor Vitae untuk masuk** in the same tab and sign in with the production account. The application returns automatically to that pending consent request using `/#ai-connect=<pending-id>` and a fixed same-origin destination. Do not use browser Back: the native app interprets Back to its login history entry as a true logout and removes the session. A login in another tab does not necessarily share a session. Expired requests must be restarted from the client.

The return helper waits for the existing native account/session event, rejects demo sessions and missing/expired/mismatched stored sessions, and never copies credentials into a URL or new storage. It navigates to consent only; the user must still press **Izinkan koneksi** and the backend verifies the account and CSRF cookie. Native logout, persistence/trusted-device rules and token lifetime remain unchanged. A full native-app Chromium fixture reproduces the old Back/logout failure, then signs in and completes explicit PKCE consent through the corrected return route. This is not evidence of a real ChatGPT login.

The production recovery UI stops a stalled request after 20 seconds, distinguishes nested Auth errors, and disables automatic/repeated submission when the outcome is uncertain. After a successful decision it displays a return link to the registered client's host if automatic navigation stalls. Never send passwords, browser sessions or Cloudflare credentials through ChatGPT. The founder's reported callback remains unverified; public/fixture checks are not a real ChatGPT connection.

Official documentation was fetched again on 16 October 2026; the Apps SDK connect/submission URLs redirect to `/plugins/deploy/connect-chatgpt` and `/plugins/deploy/submission`. The current connection guide describes ChatGPT Plugins, plus, Add custom MCP server, the HTTPS MCP URL, authentication and Create as a plugin. Follow the actual options available to the account/workspace. No authenticated ChatGPT management/submission capability is available in this chat, and no connection or submission has been made.

Status: implementation candidate, not connected to ChatGPT, submitted or published. This document describes the existing remote MCP connector with per-user OAuth. Use the official ChatGPT Apps/MCP connection flow supported by the account.

Latest recorded staging deployment: `arbor-vitae-ai-connector-staging`, version `3d751282-98d0-4f75-8c73-4748d130aaf4`, enabled, with isolated Auth/Neon/R2 and encryption key. See [STAGING-VALIDATION-0.3-2026-10-16.json](STAGING-VALIDATION-0.3-2026-10-16.json). Older disabled-stage checks remain historical evidence. No hosted OAuth grant or real-account isolation test has run. The consent recovery delta below is deployed to production only.

## Target and Worker identity

The live Worker is `mahasiswa`. Current production checks return HTTP 200 for the application, `/api/version` and OAuth metadata; anonymous `/mcp` returns the expected HTTP 401 challenge. See [PRODUCTION-DEPLOYMENT-2026-10-16.md](PRODUCTION-DEPLOYMENT-2026-10-16.md) for current deployment evidence. The earlier HTTP 404 and billing-read limitations in [CLOUDFLARE-VALIDATION-2026-10-16.md](CLOUDFLARE-VALIDATION-2026-10-16.md) are pre-deployment history, not the current connector state.

| Setting | Production value |
| --- | --- |
| Application / OAuth issuer | `https://mahasiswa.arborvitae.workers.dev` |
| MCP resource / audience | `https://mahasiswa.arborvitae.workers.dev/mcp` |
| Authorization server metadata | `https://mahasiswa.arborvitae.workers.dev/.well-known/oauth-authorization-server` |
| Protected resource metadata | `https://mahasiswa.arborvitae.workers.dev/.well-known/oauth-protected-resource/mcp` |
| Account consent / connections | `https://mahasiswa.arborvitae.workers.dev/ai-connector.html` |

`wrangler.jsonc` currently names `acms-companion-neon-preview`; `wrangler.connector.jsonc` names `arbor-vitae-ai-connector-staging`. Authenticated API evidence establishes the production identity independently of those names. The latest deployment sends 100% to version `aaafb292-77f6-4339-a39d-9a9d3f809dde`; refresh this snapshot before any rollout. The existing background-reminder SQLite namespace retains the historical `acms-companion-neon-preview_ACMSBackgroundReminderScheduler` name while belonging to script `mahasiswa`. Preserve that namespace and production bindings. Do not rename, delete or recreate it to make names match. Reconcile the production configuration and deployment workflow with the verified Worker only after staging security and regression gates pass; a successful default dry-run does not resolve the target mismatch.

Use the production target only after isolated staging and the production release gates pass. The staging issuer must be its own verified deployed origin; it must never use the production resource audience or production account data.

## Existing OAuth contract

- Authorization Code with PKCE `S256`, exact registered redirect URI and explicit resource audience at authorization and token exchange.
- Authorization responses include the exact issuer on success and denial, and metadata advertises `authorization_response_iss_parameter_supported=true`. Tool discovery includes the per-tool OAuth security scheme and its compatibility mirror under `_meta`.
- Endpoints on the verified origin: `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`.
- Dynamic registration for public clients, with `token_endpoint_auth_method=none`. This implementation has no confidential-client secret authentication. Do not invent a client secret or claim that a client requiring it is supported.
- Obtain the real redirect URI from the official client flow and register it exactly. Do not guess a ChatGPT callback URL or add wildcard redirects.
- Available scopes: `arbor:read`, `learning:read`, `learning:write`, `finance:read`, `system:read`, `admin:read`, `system:write`. Request only the scopes required by the intended tools. New scopes require explicit renewed consent.
- Each connection uses the signed-in Arbor Vitae account. Scopes never elevate the account's native role. Administrator writes still require live backend permission, native unlock, reviewed state and human confirmation in Arbor Vitae.
- Refresh cannot extend the original Supabase access session. Reconnect after it expires. Disconnecting in Arbor Vitae invalidates existing connector access on the next request.

## Hosted configuration prerequisites

The deployment identity uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Check binding presence without printing values, then test account-scoped read operations. A proxy tunnel denial occurs before token authorization; it cannot establish whether a token is valid or has sufficient permission.

For the isolated staging Worker, verify:

| Binding / setting | Requirement |
| --- | --- |
| `AV_CONNECTOR_ORIGIN` | Exact verified staging origin, without path or trailing slash |
| `AV_CONNECTOR_ENABLED` | Keep `false` until key, Auth, data isolation and bindings are checked |
| `AV_CONNECTOR_DEV` | Must be absent or false on hosted deployments |
| `AV_CONNECTOR_SESSION_KEY` | Independent cryptographically generated raw Worker secret, 32 bytes encoded as 64 hex characters; never a proxy placeholder or fixture key |
| `AV_CONNECTOR_STORE` | Staging SQLite Durable Object namespace and reviewed migration |
| `ACMS_BG_REMINDER` | Preserve the required staging Durable Object binding |
| `ACMS_USER_ASSETS`, `ACMS_AMI_CHAT_VAULT`, `ACMS_SYSTEM_VAULT` | Existing or approved isolated staging R2 buckets, never production buckets |
| `ACMS_SUPABASE_URL`, `ACMS_SUPABASE_PUBLISHABLE_KEY` | Isolated staging Auth project and client-safe publishable/anon key |
| `ACMS_NEON_DATA_API_URL` | Isolated staging Data API with verified user RLS |
| `ACMS_FOUNDER_USER_ID` | Real staging founder identity, never a fixture UUID |
| `AV_CONNECTOR_SERVE_CONFIG` | Keep staging's `true` so frontend Auth and backend bindings agree |

Use the existing native configuration for administrator password step-up. Never transmit its passwords or unlock tokens through MCP. Install the session encryption key securely in Cloudflare after cost/access checks; do not place it in repository files or the cloud environment's proxy-secret field.

## Account plans and owner authorization

Before provisioning, inspect the actual account's Workers plan, subscriptions, billing/payment requirements, usage and remaining quotas. Include SQLite Durable Objects, R2 storage and operations, Auth/Neon limits, and any other existing bound service that the selected workflow can invoke. Inspect GitHub Actions quota before triggering hosted CI. Product free allowances alone do not establish that this account can use a service without charges.

The initial free-only restriction was subsequently relaxed by the owner after dashboard evidence showed Workers Free and an already-active R2 Paid subscription. Existing services may be used without treating future usage costs as a launch blocker. This does not authorize plan upgrades, new payment methods or activation of external paid AI providers. Remaining quota and future charges are not verified. Preserve this distinction in release evidence rather than claiming a guaranteed free deployment.

## Connection and release checks

1. Complete the local checks in README.md and the isolated staging setup in RELEASE.md. Record the exact deployed Worker/version and staging origin.
2. Check live HTTPS metadata against that origin. The issuer must match exactly; protected-resource metadata must identify the same `/mcp` audience and authorization server. Unauthenticated MCP must issue the expected OAuth challenge. A disabled connector returns 503 and is not ready to connect.
3. Use separate real staging accounts with different owned records. Complete PKCE consent separately, test cross-account denial, disconnect and existing-token rejection. Check expired/rotated/replayed tokens and wrong client, redirect, resource and verifier. Test ordinary, delegated, founder and revoked-admin access, including revocation between tool discovery and call. Verify human confirmation and data integrity without acting on production user data.
4. Connect the verified staging MCP URL through the account's official ChatGPT mechanism. The connection documentation fetched on 2026-10-16 describes ChatGPT Plugins, plus, Add custom MCP server, the public `/mcp` URL, authentication, and Create as a plugin. Account/workspace policy still applies; this task has no authenticated ChatGPT UI session. The current submission documentation supports DCR; use the candidate in mcp-draft.json only after its endpoint is deployed and tested. If the platform requires an unsupported OAuth client method, stop and implement/test that contract before claiming compatibility. An official SDK fixture alone does not establish a ChatGPT connection.
5. Proceed to the verified production Worker only after staging security and application regression checks pass and rollback is prepared. Existing services are authorized under the owner's current instructions; do not upgrade plans or change payment methods. Recheck the actual production metadata and account isolation.
6. Use the official submission flow only with a verified publisher, support contact, approved public legal URLs, secure reviewer accounts and platform access. Keep listing-draft.json fields null until verified. The current portal requires a verified developer identity and organization/project permission, website/support/privacy/terms HTTPS URLs, a domain challenge, five positive and three negative review cases, and a video walkthrough. See REVIEW-CASES.md for candidate prompts; run them with real isolated reviewer accounts before submission. Enter reviewer credentials only in the secure portal form. Record the real submission ID and outcome; submission is separate from approval and publication.

References fetched on 2026-10-16: [Connect and test](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt), [Submission](https://developers.openai.com/apps-sdk/deploy/submission), [MCP authentication configuration](https://developers.openai.com/plugins/build/plugins#configure-mcp-authentication), [Authentication](https://developers.openai.com/plugins/build/auth), and [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization). Reading these pages does not establish access to a publishing account. The local tar archive is an engineering review kit, not the complete ZIP package required by the portal.

No Plugin Creator tool, authenticated ChatGPT portal session or public submission tool is callable in this chat. Availability in the earlier chat does not establish availability here. Do not create a duplicate private plugin to stand in for a verified MCP connection or public review. Free ChatGPT account compatibility remains unverified.

Official portable schemas fetched on 2026-10-16 validate plugin-draft.json, but reject the per-server OpenAI OAuth extension in mcp-draft.json. That extension follows the fetched OpenAI authentication example. Keep explicit OAuth configuration and resolve the base-schema/vendor-extension mismatch with the supported OpenAI package/portal validator before submission; do not remove authentication to force a passing check. See SCHEMA-VALIDATION-2026-10-16.json. Portable schema validation alone does not establish a complete or eligible submission.

## Publisher and digital-services policy

Owner-supplied publisher: Ahmad Amirul Murtadho, individual independent developer in Indonesia, brand Arbor Vitae, support `arborvitae.library@gmail.com`. Initial publication targets Indonesia (`ID`) with Indonesian as the main language. Platform identity verification remains outstanding. The new information/support/privacy/terms page sources are local preparation, not deployed or adopted legal URLs.

`plugin-draft.json` places the supplied individual name, five positive/three negative cases and Indonesia targeting in the documented `extensions.com.openai.interface`, `review.test_cases` and `publication` locations. It is incomplete preparation, not an upload package or validated manifest. The MCP target is still unavailable. Category, contained icon references, verified public website/support/legal URLs, demo URL, final commerce metadata and remaining supported language fields must be resolved against the target portal/package schema before packaging. The owner-supplied commerce declaration is recorded separately in listing-draft.json; no claim of commerce eligibility is imported into the platform. Preserve the supplied product identity; the platform's naming review is still outstanding.

The owner's application model is Free/Premium with external QR/transfer payment and internal verification. The [official guidelines](https://developers.openai.com/plugins/plugin-guidelines), fetched on 2026-10-16, allow access to an existing paid account but prohibit selling digital products/services, freemium upsells, subscription initiation and checkout links through a plugin. `arbor_get_payment_status` currently returns published payment instructions; administrator tools can review payments and change subscriptions. Those behaviors need a compliant public distribution contract or official platform clarification before submission. Native authorization and human confirmation do not establish commerce-policy eligibility. Preserve the authorized native/private capabilities while resolving the public scope; do not silently describe all 28 tools as approved for public distribution.
