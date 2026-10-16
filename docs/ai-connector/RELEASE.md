# Deployment and public release runbook

Current 0.4 candidate: see SERVER-DELEGATION.md and SERVER-DELEGATION-IMPLEMENTATION.md. Persistent opt-in grants, server Finance migration and delegated administration supersede the older mandatory device/unlock statements below. Preserve legacy data and both DO namespaces. After any account migrates, do not roll back to code that resumes stale vault data; use a server-aware fix or `AV_FINANCE_SERVER_READ_ONLY=true`. The dated checkpoints below remain historical, including earlier HTTP 404 and absent-binding observations.

Current checkpoint: production MCP/OAuth is deployed and enabled on `mahasiswa`. New Learning curation requires renewed `learning:admin` consent plus live native permission; Finance writing requires `finance:write`, explicit device pairing and human review. This is an engineering deployment, not a verified ChatGPT connection or public publication. See PRODUCTION-DEPLOYMENT-2026-10-16.md and MARATHON-STATUS-2026-10-16.md. Earlier release gates and results below remain historical; the Founder authorized this production rollout and will perform account tests.

Status: implementation candidate with an isolated staging deployment, connector disabled pending real-account OAuth checks. Public HTTPS/configuration, resource-binding separation and hosted public-page browser checks passed in this chat. Production deployment, ChatGPT registration, review submission and public publication remain incomplete. Latest evidence: [STAGING-DEPLOYMENT-2026-10-16.md](STAGING-DEPLOYMENT-2026-10-16.md) and [HOSTED-VALIDATION-2026-10-16.json](HOSTED-VALIDATION-2026-10-16.json). Existing services are authorized; no plan or payment-method change is authorized.

Historical evidence is in [CLOUDFLARE-VALIDATION-2026-10-16.md](CLOUDFLARE-VALIDATION-2026-10-16.md) and [VALIDATION-2026-10-16.md](VALIDATION-2026-10-16.md). The application is reachable, but `https://mahasiswa.arborvitae.workers.dev/mcp` remains HTTP 404. Authenticated account inspection identifies the production Worker as `mahasiswa`, independently of the Wrangler defaults. Follow [CHATGPT-CONFIG.md](CHATGPT-CONFIG.md) for OAuth settings, the target mismatch and the owner's current service authorization.

## Required external access

1. HTTPS access to the three staging hosts is now verified in this chat; network enforcement and both Cloudflare bindings are ready. Preserve the existing credentials and network permissions. Existing services are authorized without treating future usage as a blocker; no plan or payment-method change is authorized.
2. Verified GitHub Actions billing/quota eligibility before hosted CI. Git read and Actions API read now succeed using existing authentication. The one observed branch run, 38815225963 on commit `57b24c7`, failed before starting its job because GitHub reported failed account payments or a spending-limit issue. No hosted test result is established for `e9a5577` or the local continuation. Do not raise the spending limit or add a payment method to unblock this task.
3. Two real reviewer accounts with distinct owned data, plus administrator and revoked-administrator cases, in an isolated staging Auth/Neon/R2 environment. Local tests use labelled fixtures, not real account integration.
4. Platform verification of the owner-supplied individual publisher Ahmad Amirul Murtadho, approved public privacy/terms URLs and nondelegable platform/legal attestations. Support is arborvitae.library@gmail.com; initial distribution is Indonesia. Supplied metadata does not establish platform identity verification or legal adoption.
5. A supported official ChatGPT connection/submission session. No Plugin Creator, public submission tool or authenticated ChatGPT portal session is callable in this chat. The earlier chat's tool availability does not transfer here. A private plugin is not evidence of public review. Do not create a legacy `ai-plugin.json` and claim directory publication.

The current environment reports both bindings ready and unrestricted network access enforced. Normal proxy HTTPS reaches all three staging hosts. The raw Worker encryption key remains stored separately in Cloudflare; preserve it. No new cloud resource, billing change, SQL execution or deployment was performed during source recovery and the latest read-only checks.

## Stage and verify

Use the existing staging services under the owner's subsequent cost authorization, documented in STAGING-DEPLOYMENT-2026-10-16.md. Record usage evidence when available. Do not upgrade plans or change payment methods. The GitHub Actions account restriction remains separate; use local checks until hosted CI is available.

The deployed staging configuration is `wrangler.connector.bundle.jsonc`. It uses three isolated R2 buckets and new Supabase/Neon projects; binding identities are recorded in STAGING-DEPLOYMENT-2026-10-16.md. The original `wrangler.connector.jsonc` asset-upload path was blocked by credential integration. Real test accounts and a staging founder identity remain unavailable. Only the limited read-only catalog schema is installed. Never copy production data into staging for reviewer convenience.

The staging configuration serves `/config.js` from these same explicit client-safe bindings (`AV_CONNECTOR_SERVE_CONFIG=true`), so its browser login and backend cannot silently point at different Auth projects. Missing staging configuration fails closed with 503 instead of falling back to the repository's production public config. Only publishable/anon keys are emitted; secret/service-role keys are rejected. The main production configuration preserves its existing static config behavior.

Staging already has an independent cryptographically generated `AV_CONNECTOR_SESSION_KEY`. Preserve it on routine redeployment; do not regenerate it or copy fixture keys. Any future environment requires its own 32-byte key, installed securely as a raw Worker secret. Never print it. An HTTP-proxy placeholder cannot substitute for it.

Configure the exact deployed origin as `AV_CONNECTOR_ORIGIN`, initially keep `AV_CONNECTOR_ENABLED=false`, and deploy the staging configuration. Then enable only after bindings and key availability have been checked. `AV_CONNECTOR_DEV=true` is exclusively for loopback tests and must never be set on hosted environments.

Run the connector suite, main CI gates, dry-runs, then a real multi-account staging OAuth flow. Verify the actual HTTPS metadata URLs, redirect handling, grant scopes, access-token expiry, refresh replay, disconnect, revoked admin, ownership and error paths. Use the official SDK and ChatGPT developer-mode connection. Measure real load and DO capacity. A local SDK fixture does not prove ChatGPT accepts the hosted implementation.

Endpoint format after verified deployment: the exact verified origin plus `/mcp`. Do not copy a guessed workers.dev address into the submission kit. Record the actual Worker version ID, configuration, successful checks, and previous production version before rollout.

## Production and rollback

The main `wrangler.jsonc` adds a SQLite Durable Object migration and defaults the connector to disabled. Preserve existing Worker bindings and production secrets. Install an independent production key and exact production origin before enabling. Run the same checks against the actual candidate configuration and preserve the existing application's release gates.

The verified production Worker is `mahasiswa`; the main configuration and default deployment workflow still target `acms-companion-neon-preview`. Resolve this mismatch deliberately against a fresh deployment/settings snapshot before rollout. The observed rollback version is `aaafb292-77f6-4339-a39d-9a9d3f809dde`, deployment `9e643111-7825-4068-9e14-4828569976c8` at 100%, created 2026-10-11T11:36:00.348663Z. This is a read-only snapshot, not a verified rollback exercise. Preserve the existing migration tag `bg-alarm-push-001-v1` and its background-reminder namespace. The deployed Worker currently has neither `AV_CONNECTOR_STORE` nor `AV_CONNECTOR_SESSION_KEY`.

If native application health or connector security checks fail after rollout, disable the connector immediately and roll the application code back to the recorded version with authorized Wrangler deployment controls. Do not delete R2 data or reverse a Durable Object schema migration as a code rollback. Re-run `/api/version` and the existing application smoke tests. Retain the last deploy metadata; an unverified rollback is not a successful rollback.

Never restore OAuth storage and simply resume service. A historical backup can contain grants that were subsequently revoked. Disable issuance/access, restore through supported Cloudflare SQLite recovery controls, rotate `AV_CONNECTOR_SESSION_KEY`, and require all users to reconnect before re-enabling. Local workerd tests verify that the old encrypted upstream sessions fail closed after key rotation. These tests do not establish that production backup automation or restoration has been configured.

Pending writes after a process failure require reconciliation with the native application before clearing deduplication/serialization records. Do not automatically retry an uncertain write with a new request ID. Connector locking does not coordinate other browser clients' direct writes.

## Official ChatGPT Apps submission

Use the official documentation: https://developers.openai.com/apps-sdk . The connection and submission pages were successfully fetched during the 2026-10-16 continuation. They now describe the ChatGPT Plugins connection and submission flow, including DCR and a portal domain challenge. See CHATGPT-CONFIG.md for the checked references and required review materials. No authenticated portal session or submission API is available in this task.

Prepare the listing using `listing-draft.json`, the generated tool inventory and SECURITY-REVIEW.md. Replace missing fields only with owner-supplied or verified publisher facts. Publish reviewed legal documents to real HTTPS URLs, configure the real OAuth registration credentials/redirect URIs supported by the platform, and provide isolated reviewer accounts securely through the official review mechanism. Never include real tokens, test passwords or confidential data in a public release archive.

Submit through the authenticated official Apps submission flow when available, record the actual submission ID/status, and monitor through that flow. Publication requires actual platform approval. This task has no submission ID or approval evidence.

Privacy-policy and terms files here are drafts for publisher/legal review, not attestations or adopted public policies. An icon may reuse the existing authorized Arbor Vitae asset after verifying publisher usage rights; no new identity or logo was fabricated.
