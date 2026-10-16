# Production deployment, 16 October 2026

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
