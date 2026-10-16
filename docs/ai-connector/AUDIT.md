# Repository audit

0.3 continuation: production is deployed. The registry now has 60 descriptors: 28 original, nine additional Learning adapters and 23 device/pairing tools. The device bridge design below is superseded by DEVICE-BRIDGE.md. Not all native/browser capabilities are adapted; the regenerated capability-inventory.json records each disposition. A source/document/route search found no implemented Telencephalon module: `MODULE_NOT_FOUND / NEEDS_FOUNDER_CLARIFICATION`. Dictionary/anatomical text is not evidence of a product module. Thalamus remains separate.

Inspected base commit: `be8e34d59547b81c3e8413394d58239a650e7df6`.

## Architecture and modules

| Component | Implemented source and boundary | Connector disposition |
| --- | --- | --- |
| Cloudflare Workers | `worker/index.js`, `wrangler.jsonc`; existing GitHub Actions QA and Wrangler deployment | Additive gated MCP/OAuth routes; separate staging config; no deploy credentials available |
| Supabase Auth | `verifySupabaseUser`, server Auth `/auth/v1/user`, frontend custom session store | Reuse actual account sessions; no custom user/password database |
| Neon PostgreSQL | PostgREST-compatible Data API with user's bearer token; migrations in `database/` | Native Encephalon catalog adapter preserves bearer/RLS. No direct SQL tool or administrative DB access |
| R2 | User assets, catalog/role metadata, encrypted chat vault, provider vault | Native handlers preserve ownership. No generic bucket reader/writer |
| Finance/Treasury | `companion-capability-registry.js`, `companion-core-financial-write.js`, app canonical bridge | 73 browser capability declarations inventoried; financial records are local/encrypted, not readable through a new server query |
| Learning | Authenticated catalog, activation gates, general Learning consent | Catalog and consent-status tools; consent acceptance remains personal |
| Encephalon | Library catalog, document readers, book ownership, sources, R2 multipart uploads, offline storage | Published metadata tool only. Large binary streaming, uploads, source URLs and delete/update contracts require individual adapters and confirmation handling |
| Thalamus | Verified/pending source registry, favorites, founder/admin curation | Catalog and own favorites read/write. Native Learning access/consent retained. Administrative catalog writes need reviewed payload/optimistic-concurrency adapter |
| Ruang Sinaps | Existing exclusive activation token/access flow; tutoring/progress panels still placeholders | No fabricated tutoring/progress tools. Activation-token administration remains behind existing maintenance unlock |
| NeuroScribe | `public/index.html` explicitly says editor cannot yet write/save notes | Not implemented in this checkout; no fictional notes service |
| Arbor Auditori | Shared music backend and browser music controls | Shared music metadata tool; playback remains on device. Branding is not assumed from a nonexistent module service |
| Dopamin / MedSpine | No implemented module/service identified by these names in current HTML/JS route audit | No tools invented. Existing wellness, focus and Companion medical functions remain separately identified by their actual source names |
| Companion | Browser capability registry and canonical runtime; external-provider consent and encrypted chat storage | Do not proxy `/api/companion-chat` to bypass its separate provider/privacy consent; do not expose private conversations through a generic tool |
| System Maintainer | `administrator.js`, R2 delegated-role state, founder checks, session/tab unlock, step-up and one-time Risk-D permits | Original three reads plus two new admin reads and eight confirmed change adapters. Existing unlock remains in the native browser app; no key/unlock tool is exposed |
| Backup/recovery | Browser privacy-vault key handling, trusted-device IndexedDB and existing recovery handlers | No key extraction or background plaintext sync. OAuth backup/restore runbook requires key rotation |

## Exhaustiveness and dispositions

The machine-readable inventory enumerates 86 literal routes from `worker/index.js`, 28 registered adapters, and 73 Companion capability declarations. It is not a full semantic or penetration audit of every frontend function. ADMIN-CAPABILITIES.md describes the added operation-confirmation routes under `/oauth/admin/`.

Additional route families inspected:

- `/api/learning/library/books/:id` and cover/content/warm/cover-job routes: book ownership, user JWT, binary streaming and resource budgets; metadata list is adapted, mutations and content need explicit reviewed contracts.
- `/api/referral/validate` and `/api/referral/me`: validation is part of signup; own referral summary is adapted.
- `/api/background-reminder/*`: push subscriptions include device endpoint material and per-device consent. No remote subscription or disable adapter is enabled.
- Recovery, credential-change and self-registration subrouters: account/security flows remain browser-only; exposing them as model tools would create a new authentication boundary.
- `/api/assets/*`: user-owned binary upload/delete paths. No arbitrary asset path or network proxy tool is exposed.
- Payment/reward write routes: subscription APPROVE/HOLD/REJECT/SUSPEND/REWARD now use the operation-bound confirmation adapter. Payout/bank-transfer and other reward write paths remain outside its scope.
- Maintainer routes: existing unlock, recent step-up, founder-specific controls, account administration, moderation and provider credentials cannot be replaced by OAuth consent. They require purpose-specific adapters, not a catch-all request tool.

## Device bridge design, not an enabled transfer

A future bridge must pair a specific signed-in device and connection, show exact capability/data scopes, keep encryption keys non-extractable, enforce the existing canonical command and Risk-D gates on-device, bind confirmations to operation digests, and provide replay protection, idempotent acknowledgments and an undo/backup journal. The browser must show that the bridge is active and allow revocation. Offline writes must not be dropped, duplicated or silently uploaded.

This change does not implement or enable that bridge. Local IndexedDB data remains unavailable to MCP, and no owner-blind privacy protection is weakened. The missing bridge is substantive remaining implementation work, not a deployment configuration issue.

## Known existing regressions

`AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs` reports 18/22 passing (four failures). The same four assertions fail against the unmodified base sources: old appearance selectors, build/cache markers and a frontend source-string expectation. The 0.2 change adds only the scoped admin-review CSS/script references to index HTML; existing appearance and authentication logic is preserved.

`PRIV_AI_001_harness.mjs` reports 66/72 passing (six failures). It expects older provider-consent versions/text. The same six failures were reproduced against the unmodified base Worker and Wrangler sources. The connector does not weaken existing consent to make historical assertions pass.
