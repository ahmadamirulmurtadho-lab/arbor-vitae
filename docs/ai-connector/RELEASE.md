# Deployment and public release runbook

Status: local implementation candidate. No staging deployment, production deployment, ChatGPT registration, review submission or public publication has completed.

## Required external access

1. Authorized Cloudflare account access to create staging R2 buckets, deploy this Worker and its Durable Object migration, and set Worker secrets. Wrangler `whoami` in this task reports unauthenticated. Use the existing deployment identity or securely configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; do not put values in source or chat.
2. GitHub Actions/API reachability and permissions if using the existing release workflow. Git read through the platform proxy succeeds; both the user API and repository workflow API return `Forbidden`. Follow-up checks establish proxy `CONNECT 403` for both api.github.com and api.cloudflare.com, so API credential validity is not yet established. An existing `GH_TOKEN` name is present; reuse and retest it after network changes before requesting any replacement.
3. Two real reviewer accounts with distinct owned data, plus administrator and revoked-administrator cases, in an isolated staging Auth/Neon/R2 environment. Local tests use labelled fixtures, not real account integration.
4. A verified publisher identity, support contact, approved public privacy/terms URLs and nondelegable platform/legal attestations. The repository does not establish these facts for a new connector listing.
5. A supported official ChatGPT Apps submission session/capability. No Plugin Creator or publication/submission tool is callable in this task. Do not create a legacy `ai-plugin.json` and claim that an Apps directory review occurred.

The environment draft records custom domain additions api.github.com, api.cloudflare.com, developers.openai.com and modelcontextprotocol.io, the CLOUDFLARE_API_TOKEN proxy-secret requirement, and CLOUDFLARE_ACCOUNT_ID variable requirement. Saving the draft does not apply those settings or establish usable credentials. Review/save the settings and retry connectivity through the supported proxy. The raw Worker encryption key is a separate secret stored in Cloudflare, not a proxy-injected HTTP credential.

## Stage and verify

Use `wrangler.connector.jsonc` only with staging resources. Create the three declared staging R2 buckets through the authorized Cloudflare identity. Bind staging Supabase Auth and Neon via `ACMS_SUPABASE_URL`, `ACMS_SUPABASE_PUBLISHABLE_KEY`, `ACMS_NEON_DATA_API_URL`, and a real staging founder account ID where required. Never copy production data into staging for reviewer convenience.

The staging configuration serves `/config.js` from these same explicit client-safe bindings (`AV_CONNECTOR_SERVE_CONFIG=true`), so its browser login and backend cannot silently point at different Auth projects. Missing staging configuration fails closed with 503 instead of falling back to the repository's production public config. Only publishable/anon keys are emitted; secret/service-role keys are rejected. The main production configuration preserves its existing static config behavior.

Generate a fresh 32-byte cryptographic key through a secure process and install its 64-character hex representation as the raw Cloudflare Worker secret `AV_CONNECTOR_SESSION_KEY` with `wrangler secret put --config wrangler.connector.jsonc`. This key is for local cryptographic operations: an HTTP-proxy placeholder cannot substitute for it. Never print it or use the committed test fixture keys.

Configure the exact deployed origin as `AV_CONNECTOR_ORIGIN`, initially keep `AV_CONNECTOR_ENABLED=false`, and deploy the staging configuration. Then enable only after bindings and key availability have been checked. `AV_CONNECTOR_DEV=true` is exclusively for loopback tests and must never be set on hosted environments.

Run the connector suite, main CI gates, dry-runs, then a real multi-account staging OAuth flow. Verify the actual HTTPS metadata URLs, redirect handling, grant scopes, access-token expiry, refresh replay, disconnect, revoked admin, ownership and error paths. Use the official SDK and ChatGPT developer-mode connection. Measure real load and DO capacity. A local SDK fixture does not prove ChatGPT accepts the hosted implementation.

Endpoint format after verified deployment: the exact verified origin plus `/mcp`. Do not copy a guessed workers.dev address into the submission kit. Record the actual Worker version ID, configuration, successful checks, and previous production version before rollout.

## Production and rollback

The main `wrangler.jsonc` adds a SQLite Durable Object migration and defaults the connector to disabled. Preserve existing Worker bindings and production secrets. Install an independent production key and exact production origin before enabling. Run the same checks against the actual candidate configuration and preserve the existing application's release gates.

If native application health or connector security checks fail after rollout, disable the connector immediately and roll the application code back to the recorded version with authorized Wrangler deployment controls. Do not delete R2 data or reverse a Durable Object schema migration as a code rollback. Re-run `/api/version` and the existing application smoke tests. Retain the last deploy metadata; an unverified rollback is not a successful rollback.

Never restore OAuth storage and simply resume service. A historical backup can contain grants that were subsequently revoked. Disable issuance/access, restore through supported Cloudflare SQLite recovery controls, rotate `AV_CONNECTOR_SESSION_KEY`, and require all users to reconnect before re-enabling. Local workerd tests verify that the old encrypted upstream sessions fail closed after key rotation. These tests do not establish that production backup automation or restoration has been configured.

Pending writes after a process failure require reconciliation with the native application before clearing deduplication/serialization records. Do not automatically retry an uncertain write with a new request ID. Connector locking does not coordinate other browser clients' direct writes.

## Official ChatGPT Apps submission

Use the official Apps SDK documentation: https://developers.openai.com/apps-sdk . The official examples at https://github.com/openai/openai-apps-sdk-examples document developer-mode MCP connection. The current submission documentation URL requested during this task returned HTTP 403; no current portal action or review API was verified.

Prepare the listing using `listing-draft.json`, the generated tool inventory and SECURITY-REVIEW.md. Replace missing fields only with owner-supplied or verified publisher facts. Publish reviewed legal documents to real HTTPS URLs, configure the real OAuth registration credentials/redirect URIs supported by the platform, and provide isolated reviewer accounts securely through the official review mechanism. Never include real tokens, test passwords or confidential data in a public release archive.

Submit through the authenticated official Apps submission flow when available, record the actual submission ID/status, and monitor through that flow. Publication requires actual platform approval. This task has no submission ID or approval evidence.

Privacy-policy and terms files here are drafts for publisher/legal review, not attestations or adopted public policies. An icon may reuse the existing authorized Arbor Vitae asset after verifying publisher usage rights; no new identity or logo was fabricated.
