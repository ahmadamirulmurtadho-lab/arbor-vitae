# Arbor Vitae connector 0.4 delivery report

## A. Production deployment

| Item | Verified result |
| --- | --- |
| Worker | `mahasiswa` |
| Application | https://mahasiswa.arborvitae.workers.dev |
| MCP | https://mahasiswa.arborvitae.workers.dev/mcp |
| Active deployment | `3e7a1423-2519-4a82-b164-024e46ee25c3` |
| Active version, 100% | `4127d7ab-a04b-4b16-9eb1-6263a8d6c887` |
| Connector flag | `AV_CONNECTOR_ENABLED=true` |
| Source checkpoint | `fae3d80`, branch `feat/arbor-ai-connector` |
| Original bindings | All 30 compared and preserved |
| Reminder namespace | `a7f78b0ce37242b4b77cd9c9236873ac` |
| Connector namespace | `c02f9d7c2fc3489794d340921132885a` |
| R2 | Existing three production buckets preserved |
| Cron | `* * * * *`, `23 * * * *`, `17 2 * * *` preserved |

Main site, `/api/version`, configuration, connector pages and checked static assets: HTTP 200. OAuth authorization-server and protected-resource metadata: HTTP 200. `/mcp` without a token: HTTP 401, expected. Anonymous dynamic registration: HTTP 201; authorization denial preserves issuer/state and issues no user grant. Finance status, grant activity, protected PDF text and Thalamus source endpoints without login: HTTP 401.

Initial Wrangler asset upload succeeded, but version upload received HTTP 401 with the environment integration message `authentication failed for integration codex-secret-api.cloudflare.com`. Token verification/read API calls succeeded. A normal buffered multipart request through the **same proxy and verified HTTPS** using the official Cloudflare asset/version/deployment REST endpoints succeeded. No proxy bypass, TLS bypass, extracted proxy credential or alternative account was used. Before activation, the candidate's binding names/types/namespaces/buckets were compared to production. Non-versioned configuration was not changed.

First 0.4 deployment was `c645784f-77cc-4425-81d9-8b94537e2a03`, version `901998a9-d41d-4724-8c7e-6e23f9fe74e4`. The final asset correction preserves vault protection for non-Finance private tables. A check immediately after the first deployment observed an old asset at one edge; subsequent direct byte comparison matched source, and hosted browser verification passed after propagation. The final deployment also passed the production checker and hosted browser test.

No production user was migrated or granted a connection as a test. No real Finance transaction/payment approval was created. No staging schema installer, destructive migration, package upgrade or payment-method change was performed. Production uses the existing namespace; no additional cloud namespace/database/bucket was provisioned.

## B. Implemented capabilities

The registry has **67 typed descriptors**, with native roles/scopes enforced per call. Detailed behavior and activation are in [SERVER-DELEGATION.md](SERVER-DELEGATION.md).

| Module | Implemented and fixture-tested | Deployed | Hosted user operation |
| --- | --- | --- | --- |
| Encephalon user | Metadata/search; actual bounded PDF page text, TOC/page labels, source-version/account cache; embedded raster image delivery; uncertain vision OCR adapter | Yes | Authentication gates verified; real-user reading/OCR accuracy not tested. Full-page/vector rasterization remains unavailable |
| Encephalon admin | Native metadata/source/cover removal/deletion and ready-upload publication, revision/ownership checks; optional delegated execution | Yes | Native fixture handlers tested; real-account curation not tested. Binary/multipart upload remains the native uploader |
| Thalamus | Actual catalog/favorites/curation; public supported HTML/plain-text source reading/topic lookup with source references | Yes | Public endpoint gates verified; real-account source flow not tested. Private collections/member sources/unsupported formats/unavailable transcripts return explicit errors |
| Finance read | Account-isolated SQLite, dates/timezone/defaults, paginated records/settings/adjustments, cashflow/Treasury/Budget/Potential Income summaries | Yes, explicit account opt-in | Closed-app behavior proven in workerd fixtures, not a real hosted account |
| Finance write | Transaction/linked-fee/classification CRUD, Treasury/category/recurring configuration, balances, planning/adjustments/valuation; native period adapters; idempotency and revisions | Yes, after validated account migration | No production financial fixture was written. Recurring configuration is not an automatic posting/bank-transfer scheduler |
| System Maintainer | Explicit persistent administrator delegation runs native handlers without repeated UI unlock; live role/founder checks and encrypted receipts retained | Yes | Fixture native execution/role downgrade passed; no production admin mutation was used as a test |

The founder clarified “thalamus maksudnya”; no separate Telencephalon module was invented. The public app is not claimed to integrate every possible browser function. Legacy device-only tools and native confirmations remain compatible for connections without new explicit delegation.

## C. Security

- OAuth PKCE, exact issuer/resource/redirect/client checks, opaque tokens, rotating refresh/replay revocation, same-origin CSRF and selected scopes remain. Persistent normal-user Auth credentials are encrypted and never returned to the model.
- Supabase account status and native administrator roles are checked live. Native data requests use the normal user's JWT, not service-role database access. Existing Neon RLS was not altered. Finance owner IDs come only from verified sessions; its per-account object/cache cannot be selected by tool input.
- The founder explicitly approved **server-readable Finance without PIN vault encryption**. This mode is opt-in; it must not be described as owner-blind. Other private tables, including Focus Notes, still unlock/encrypt with the original vault when accessed. The source vault and encrypted migration backup remain available.
- Explicit persistent/admin grants replace the application's repeated UI confirmation for covered operations. ChatGPT/platform consent remains outside Arbor Vitae control. Payment uploads/claims are insufficient for delegated approval; missing independently confirmed stored amounts fail closed.
- Offline writes remain pending. SQLite commits/receipts are atomic; revision conflicts preserve local/server versions. Retrying the same request ID/payload returns the same receipt. Reconciliation never silently overwrites an existing migration conflict.
- PDF sources are fetched by authorized book ID with a bounded range budget, cache-version checks, scripting/eval/Wasm disabled. Thalamus resolves a native source ID and known provider host, restricts redirects and rejects credentials/private-network URLs. Content is explicitly untrusted.
- OCR input is a bounded extracted image. Provider failure is explicit; a transcription is always labelled unverified/possibly incomplete. Direct Workers AI REST fixture verification received HTTP 401 using the environment credential; this does not establish whether the separately authorized Worker binding can invoke that model.

## D. QA evidence

| Check | Result |
| --- | --- |
| `npm run test:connector` | **60 PASS, 0 FAIL** |
| Full connector Chromium suite | **6 PASS, 0 FAIL** |
| Hosted Chromium with real proxy CA/TLS verification | **1 PASS, 0 FAIL** |
| Native offline-book harness | 6 checks PASS |
| Native cover harness | 21/21 PASS |
| Immutable source/cover harness | 8/8 PASS |
| Official MCP SDK discovery including Finance schemas | PASS, local HTTP fixture |
| Fifteen-table migration fixture | 16 related records; repeated commit/idempotency, conflict preservation PASS |
| Closed-app Finance/restart/concurrent retry | Real workerd SQLite fixture PASS |
| Browser offline/outbox/lost acknowledgement/conflict/account switch | PASS |
| Native private non-Finance vault boundary | PASS |
| Patched backend dependency audit | 0 reported production dependency vulnerabilities |
| Wrangler production dry-run | PASS, approximately 5.25 MiB uncompressed / 1.05 MiB gzip; 6027 directory entries scanned |
| Actual production metadata/DCR/denial/assets/bindings checker | PASS |
| Anti-slop delivery gate | PASS; [DELIVERY-GATE-0.4.md](DELIVERY-GATE-0.4.md) |

No real account OAuth/migration, hosted multi-account Finance/admin operation, actual ChatGPT tool call, physical-device/offline cold-start guarantee or hosted OCR accuracy is claimed. Hosted CI remains unverified because the earlier GitHub billing/quota failure was before job execution. Deployment used the official Cloudflare API directly.

During validation, a legacy encryption test matched the raw digit substring `25000` anywhere in a database snapshot. Its assertion was made specific to an actual plaintext amount field and now additionally decrypts the AES-GCM payload with the correct audience and rejects the wrong audience. The final 60-test run passed. Tests were not disabled or replaced with trivial checks.

## E. Release, activation and recovery

Source commits: `bdec428` (grant/Finance/content implementation), `8f77a3b` (cache-version refresh), `fae3d80` (non-Finance vault boundary). Later documentation/test-only commits do not require redeployment. Major files: `worker/connector/{delegation,finance*,content,pdf-reader}.js`, native connector/OAuth/store/admin/registry modules, `worker/index.js`, `public/assets/{finance-sync,finance-server-domain,ai-connector,app,privacy-vault,finance-planning}.js`, the corresponding HTML/copy, package lock and delta tests.

Changelog: explicit persistent grants/reduction/revocation/activity; independent normal-user session lifecycle; opt-in server Finance and durable offline replica; 15-table retained-source migration/recovery exports; typed server Finance tools and native period rules; delegated native administration; actual source text/images and uncertain OCR; provider/source access controls; patched backend PDF.js 6.4.299. Native existing PDF viewer keeps its version with no-eval/no-scripting safeguards and existing CSP; this is not a claim that every vendored library was upgraded.

Activation: sign in, open Finance, choose **Finance server**, migrate the old vault once or verify an empty account; then choose defaults at https://mahasiswa.arborvitae.workers.dev/ai-connector . Reconnect the MCP client, select persistent access and server Finance, and select administrator delegation only for the desired actual admin account/scopes. New flags are not silently added to old grants. No repeated pairing/PIN/native confirmation is needed for valid covered server operations.

Revoke at **Akses Plugin AI → Cabut koneksi**, or reduce checked scopes. Finance data/recovery copies are retained. The Finance server panel exports the original encrypted recovery snapshot and an explicitly non-PIN-encrypted consistent server recovery file. Protect the latter. There is no automatic replacement of server data by an old vault; reconcile/export both if server writes already exist.

Immediate **server-aware** code rollback candidate: `901998a9-d41d-4724-8c7e-6e23f9fe74e4`. Prefer a forward fix for the non-Finance vault boundary. The pre-0.4 version `07576788-411c-4cef-ab97-9ffb5c932526` is only safe before any account migration; never silently resume stale legacy data after cutover. Emergency `AV_FINANCE_SERVER_READ_ONLY=true` preserves server reads while refusing new writes/migrations. Do not delete namespace data, reverse migrations, regenerate secrets or restore revoked OAuth grants as part of rollback.

Private ChatGPT connection: not created/verified in this task. Public submission: not submitted; no submission ID/approval/publication exists. Owner-supplied publisher/support/distribution facts are recorded; identity verification, adopted legal policies, reviewer accounts and an authenticated official platform session remain necessary. No legacy plugin manifest was fabricated.

The setup skill saved reusable install/start instructions as an environment **draft**, preserving network and secret bindings. Current runtime is verified/enforced; draft persistence does not publish a new environment snapshot. Review/save and publish it in environment settings for future tasks.
