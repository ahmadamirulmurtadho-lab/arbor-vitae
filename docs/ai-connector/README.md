# Arbor Vitae AI Connector

Production is active on Worker `mahasiswa` at `https://mahasiswa.arborvitae.workers.dev/mcp`. The 0.3 implementation contains 60 reviewed descriptors, including Learning curation and a Finance device bridge. See PRODUCTION-DEPLOYMENT-2026-10-16.md, DEVICE-BRIDGE.md and MARATHON-STATUS-2026-10-16.md for current evidence and limitations. Historical disabled/staging statements below describe earlier checkpoints. Real-account integration and a ChatGPT connection are not yet verified.

Implementation candidate on `feat/arbor-ai-connector`. The isolated staging Worker is deployed, with the connector disabled pending real-account security checks. The current chat's network is enforced, hosted public pages/configuration and browser rendering have passed, and missing staging source changes have been recovered. This is not a public release or a verified working ChatGPT connection. See [STAGING-DEPLOYMENT-2026-10-16.md](STAGING-DEPLOYMENT-2026-10-16.md) and [HOSTED-VALIDATION-2026-10-16.json](HOSTED-VALIDATION-2026-10-16.json) for the latest evidence and account prerequisites.

The owner-supplied application origin is `https://mahasiswa.arborvitae.workers.dev`; its root and `/api/version` responded with HTTP 200 on 2026-10-16. The target `/mcp` and OAuth metadata paths responded with HTTP 404, so the connector is not available there. Authenticated Cloudflare reads identify the live Worker as `mahasiswa`, in the supplied account with workers.dev subdomain `arborvitae`. The repository's default Worker name differs; do not use the default deployment command for production. The owner subsequently supplied plan evidence and authorized using existing services without treating future usage costs as a blocker; staging resources were provisioned separately. No package or payment method was upgraded.

See [CHATGPT-CONFIG.md](CHATGPT-CONFIG.md) for the connection contract and release prerequisites, and [CLOUDFLARE-VALIDATION-2026-10-16.md](CLOUDFLARE-VALIDATION-2026-10-16.md) for the latest authenticated Cloudflare evidence and repeated local checks. [VALIDATION-2026-10-16.md](VALIDATION-2026-10-16.md) preserves the earlier session's evidence.

## What is implemented

The existing Worker hosts stateless Streamable HTTP MCP at `/mcp`, OAuth Authorization Code + S256 PKCE, dynamic registration for public clients, protected-resource metadata, consent, rotating refresh tokens, revocation, and account connection management at `/ai-connector.html`. Registry modules define validated input and selected output contracts. Native application handlers remain responsible for activation, consent, ownership, RLS and maintenance gates. Tokens do not contain database credentials or administrative roles.

The connector defaults to **disabled** in both Worker configurations. Existing application traffic remains on its original handlers. Do not enable a public environment until the release checks below pass.

## Registered tools

| Scope | Tools |
| --- | --- |
| `arbor:read` | `arbor_get_runtime`, `arbor_get_access`, `arbor_get_feature_policy`, `arbor_get_provider_policy`, `arbor_get_login_appearance`, `arbor_list_shared_music` |
| `learning:read` | `arbor_list_learning`, `arbor_list_library`, `arbor_get_learning_consent`, `arbor_list_thalamus`, `arbor_list_thalamus_favorites` |
| `learning:write` | `arbor_set_thalamus_favorite` |
| `finance:read` | `arbor_get_payment_status`, `arbor_get_referral`, `arbor_get_reward_payout` |
| `system:read` | `arbor_get_maintainer_status`, `arbor_get_provider_observability`, `arbor_get_provider_registry` |
| `admin:read` | `arbor_admin_list_payments`, `arbor_admin_get_account_policy` |
| `system:write` | `arbor_admin_set_account_policy`, `arbor_admin_reset_account_policy`, `arbor_admin_subscription_action`, `arbor_admin_invite_administrator`, `arbor_admin_cancel_invite`, `arbor_admin_resend_invite`, `arbor_admin_revoke_administrator`, `arbor_admin_set_administrator_commission` |

System tools require live administrator permission on every list/call. Provider registry is founder-only. The other two use `system.status` and `provider.observability.read` respectively. An OAuth scope cannot grant those permissions.

`arbor_set_thalamus_favorite` is a reversible, account-owned mutation with a required `request_id`. Retries are deduplicated for 24 hours, and overlapping connector writes to the same user's tool are rejected for retry with the same ID. This does not promise global serialization with writes from other application clients. The existing Thalamus R2 handler uses read-modify-write and does not supply atomic conflict detection across all clients.

The 0.2 candidate adds eight operation-bound administrator change tools and two administrator reads, bringing the total to 28. Every admin change is prepared first, then confirmed by a human in Arbor Vitae with the native System Maintainer unlock. Only a recorded `complete` outcome means success. See ADMIN-CAPABILITIES.md for the exact scope, permissions and confirmation flow. New scopes require renewed consent; old read-only grants do not gain new administrative capabilities.

No bank-transfer, user-data deletion, generic maintenance, maintainer-unlock, session-recovery, provider-secret or legal-consent acceptance tool is exposed. Registry discovery does not bypass native contracts.

## Discovery and extension

`npm run audit:connector` produces `docs/ai-connector/capability-inventory.json`. It discovers literal API routes and all 73 existing Companion browser capability declarations. Parameterized library routes plus recovery, referral and reminder subrouters are separately documented in AUDIT.md. This is source inventory, not a claim that every function is remotely executable.

Add a module descriptor to `worker/connector/registry.js` with native path, scope, permission, input schema, output field selection and risk semantics. `buildRegistry` checks uniqueness, paths, scopes, administrator gates and schemas. Module tools automatically participate in per-user discovery after registration. Add native-handler integration and security cases before activation. Arbitrary internal functions and newly discovered routes never become tools without this review.

## OAuth contract

- Issuer is the configured exact `AV_CONNECTOR_ORIGIN`. Resource/audience is exactly that origin plus `/mcp`, required at authorization and token exchange.
- Redirect URIs are exactly matched against a registered client; no fragments or URL credentials are accepted. Only HTTPS is allowed outside explicit loopback development.
- Pending authorization lasts 10 minutes; code lasts 60 seconds and is single-use. Consent uses an HttpOnly SameSite cookie, an unguessable pending ID, and strict Origin checks.
- User identity comes from Supabase Auth verification of the account's existing session, never model-supplied identity/role fields. The consent page uses the application's existing `acms_supabase_session_v2` storage contract; it does not collect passwords.
- Upstream access tokens are AES-GCM encrypted in a SQLite Durable Object with audience-bound authenticated data. Connector access and refresh tokens are opaque and stored as hashes. Access lasts at most 15 minutes. Grants end at the earlier of upstream access-token expiry or eight hours.
- Refresh rotation cannot extend the underlying Supabase access-token lifetime. This candidate deliberately does not retain a user's Supabase refresh token. Reconnect after the original session expires.
- Replay of a used refresh token revokes its connection. Connector revocation blocks the next authenticated request. Supabase logout semantics still depend on Supabase's access-token validity; do not claim instant global logout invalidation.
- Rate limiting applies to registration, endpoint IPs and authenticated users. This version uses one serialized Durable Object; distributed load testing and sharding remain release work.
- Audit records contain pseudonymous subject hashes, action/tool names and outcome metadata, not prompt bodies or provider secrets. OAuth metadata, pending records, grants, deduplication records and audits have explicit expirations; an hourly alarm removes expired records. Audits retain 30 days; operation results retain 24 hours.

## Verification

Use Node 22 (CI) or Node 24 (onboarding), `npm ci`, then `npm run test:connector`. Browser checks require Chromium, installed through Playwright or provided by `CHROMIUM_PATH`. `npm run test:connector:browser` validates consent, revocation and responsive behavior. No production credentials are used by these fixtures.

`npm run dry-run` validates the main Worker bundle. `npm run dry-run -- --config wrangler.connector.jsonc` validates the separate staging configuration. Neither command deploys. The staging configuration uses separate R2 names and does not point at production storage.

See RELEASE.md for deployment prerequisites, rollback and official submission preparation, and AUDIT.md for unavailable modules and privacy boundaries.
