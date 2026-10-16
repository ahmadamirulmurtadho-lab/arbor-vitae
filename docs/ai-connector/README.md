# Arbor Vitae AI Connector

The hosted MCP endpoint is `https://mahasiswa.arborvitae.workers.dev/mcp` on Worker `mahasiswa`. Source 0.4 adds opt-in persistent grants, server Finance with a retained legacy-vault migration path, delegated native administration, actual PDF page text/embedded images and supported Thalamus source reading. The registry contains 67 typed descriptors. Production version `4127d7ab-a04b-4b16-9eb1-6263a8d6c887` is active with all original bindings preserved. See DEPLOYMENT-0.4-2026-10-16.md for verified health checks and explicit real-account/ChatGPT limitations.

Read [SERVER-DELEGATION.md](SERVER-DELEGATION.md) for activation, storage/privacy changes, capabilities, revocation, migration/recovery and remaining limits. The founder explicitly authorized server-readable Finance without user-PIN encryption on 16 October 2026, and clarified that the intended source module is Thalamus. Other local/vault data remains on its existing path.

OAuth uses Authorization Code + PKCE S256, dynamic public-client registration, exact issuer/resource/redirect checks, opaque access tokens, rotating refresh tokens, account-bound grants and per-call native roles. Persistent grants must be selected explicitly; legacy connections retain their original session/device/confirmation contracts. ChatGPT can impose additional platform approvals.

Descriptors are modular and schema-validated in `worker/connector/registry.js`. Discovery does not authorize arbitrary endpoints or functions. Finance calls use a typed server service after opt-in and verified migration; native app edits and plugin writes share that service. Input identities, role claims, credentials and arbitrary URLs are not accepted as authorization.

Development: `npm ci`, `NODE_USE_ENV_PROXY=1 node scripts/prepare-pdfjs-runtime.mjs`, `npm run test:connector`, and `CHROMIUM_PATH=/usr/bin/chromium npm run test:connector:browser`. Preserve proxy/CA trust. Use `npm run audit:connector` for the source inventory.

Production dry-run/deploy must explicitly use `wrangler.mahasiswa.jsonc --keep-vars`. The default Wrangler file targets a different Worker. Preserve the historical reminder namespace, connector namespace, all existing buckets, cron jobs, variables and secrets. Never recreate an existing encryption key.

Current service operation is separate from public directory publication. See [CHATGPT-CONFIG.md](CHATGPT-CONFIG.md), [RELEASE.md](RELEASE.md), [SECURITY-REVIEW.md](SECURITY-REVIEW.md), and DIRECTORY-SUBMISSION-READINESS-2026-10-16.md. Publisher: Ahmad Amirul Murtadho, individual, Arbor Vitae, support arborvitae.library@gmail.com, initial distribution Indonesia. Public policy pages remain drafts until adopted; no public submission/approval is claimed.

Historical 0.2/0.3 staging, owner-blind device and deployment evidence remains in its dated documents. Those historical limitations do not override the founder's new explicit opt-in server Finance direction.
