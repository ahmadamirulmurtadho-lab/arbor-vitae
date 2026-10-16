# Production deployment, 16 October 2026

Latest native login return deployment: `9bace5a7-eab0-4fd3-89b1-61607069f869`, version `07576788-411c-4cef-ab97-9ffb5c932526`, 100% traffic, connector enabled. The consent login link now retains only its pending ID in `/#ai-connect=<id>`; a new frontend helper returns directly to a fixed same-origin consent URL after a native account/session event and matching stored session. It excludes demo sessions, preserves native logout and persistence, and never approves automatically. Native app.js and Worker business code are unchanged.

The root cause is now reproduced with the complete native application: Back to the native login history entry invokes performTrueLogout and removes tab storage. The previous advice to use Back after signing in was incorrect. Four browser fixture tests passed, including actual native login, Back/logout reproduction, corrected login return, explicit approval and PKCE exchange. The native access harness passed 17 cases, the login resilience harness passed, and four staging asset tests passed. Production public Chromium verified the deployed helper, correct login link/notice, source identity, anonymous denial and account-required state. It did not sign in a real account or establish a ChatGPT connection. See [LOGIN-RETURN-2026-10-16.json](LOGIN-RETURN-2026-10-16.json).

Rollback candidate for this frontend delta: `e333accf-4eb5-4fb8-9641-5bdee93d2c9f`; this would restore the previous login navigation defect. No rollback was executed. No staging deployment, database/resource creation, key rotation or billing change occurred. Existing namespaces, all original binding records, R2 and cron passed post-deployment checks.

Previous consent recovery deployment: `be47e994-1c5b-427d-8919-72a019a76313`, version `e333accf-4eb5-4fb8-9641-5bdee93d2c9f`, 100% traffic, connector enabled. Three consent assets and consent cache/referrer headers changed. Worker business code, native app JavaScript, namespaces, secrets and original bindings are preserved. See [CONSENT-RECOVERY-2026-10-16.json](CONSENT-RECOVERY-2026-10-16.json) for those targeted checks; the earlier full release validation below remains history.

The founder reported approval remaining on the consent URL. Confirmed UI defects were a waiting cursor on disabled controls, feedback above a long scope list, no request deadline and no session reread after returning from same-tab login. These are fixed, along with structured Auth errors and a registered-client fallback link after a saved decision. The particular account's original failure and successful ChatGPT callback are still unverified.

Rollback candidate for this UI-only delta: preceding version `e178cc22-2675-43df-b6ca-13a201b41491`, preserving current namespaces and data. It restores the prior consent behavior. The disabled connector fallback described below is also available. No rollback was executed.

Earlier 0.3 production deployment: `211bb9e2-01d4-4c44-b8bd-398cf0201347`, version `e178cc22-2675-43df-b6ca-13a201b41491`, traffic 100%, connector enabled. Includes 60 descriptors, Learning curation, device review/summary sharing and native data-readiness protection. Website/config/API/assets, metadata/DCR/anonymous pending-denial/401 challenge and binding/cron preservation passed after that deploy. A verified-TLS hosted browser check passed for login visibility, automatic review, account-required denial, keyboard Escape, six width/theme combinations and source-asset identity. See PRODUCTION-VALIDATION-2026-10-16.json. The earlier activation IDs below remain history and rollback references.

Worker `mahasiswa` is deployed and the connector is enabled. Existing production authentication is used; staging accounts remain separate. No secret was generated or rotated.

- Baseline version: `4ce6becd-bc78-4414-81aa-d467b6ef7ee0`.
- Disabled code deployment: `5cc3a208-23b9-4bf0-9e2d-b00ad08c8cd1`, version `aaa7114c-6076-40fa-aa4a-aa622c7a3bcd`.
- Enabled deployment: `5569c14c-0bfd-42f2-bb36-83007a305424`, version `75f2c28c-1e2f-4187-b3ec-0fe0ef1286c4`, traffic 100%.
- Configuration: `wrangler.mahasiswa.jsonc`, keep_vars enabled, exact production origin, additive `arbor-ai-connector-001` migration.
- All 27 existing binding records match the pre-deployment snapshot, including secret names/types, R2 and namespace `a7f78b0ce37242b4b77cd9c9236873ac` for the historical reminder.
- New connector namespace: `c02f9d7c2fc3489794d340921132885a`.
- Existing three cron expressions retained. Website, API/version, config and critical assets HTTP 200. App JavaScript and connector consent JavaScript match checkout after line-ending normalization.
- OAuth authorization-server and protected-resource discovery HTTP 200 with exact issuer/resource. Dynamic public-client registration HTTP 201; anonymous MCP HTTP 401 with correct resource_metadata challenge. Official MCP SDK also observes HTTP error code 401. The first diagnostic assertion incorrectly expected the SDK message to contain the numeric code; checking its documented code property passed.

These checks do not establish a real account grant, authenticated tool execution, RLS isolation or a ChatGPT connection. No user transaction or administrator mutation was executed.

## Rollback

Preferred first response: set AV_CONNECTOR_ENABLED=false in the production configuration and deploy it, preserving keys, bindings and DO contents. The already deployed disabled connector version `aaa7114c-6076-40fa-aa4a-aa622c7a3bcd` is also a rollback candidate using Wrangler rollback. Verify website/API, reminder namespace and disabled MCP afterward. Do not delete or reverse the additive Durable Object migration, rotate keys or delete DO data. The older pre-migration version is a reference; verify Cloudflare migration compatibility before trying to restore it.

Deployment uses existing authenticated services; no package, billing or payment method was changed.

The production browser smoke ran on `7278f998-2aa2-4ce4-a677-c15502a0af7a`; the final Learning label-contract fix changed Worker code only. Frontend assets are unchanged and were checked byte-for-byte on the final deployment. The native catalog emits label objects; update/cover adapters now preserve their names in the native string-array mutation contract. Five targeted Learning tests passed afterward.

Current release validation: 53 core tests and three fixture browser tests passed against the final source. Current production deployment is `211bb9e2-01d4-4c44-b8bd-398cf0201347` / `e178cc22-2675-43df-b6ca-13a201b41491`. To deploy future reviewed changes explicitly, use `npm run deploy:production`; do not substitute the old default Worker configuration or the Founder's historical local candidate.
