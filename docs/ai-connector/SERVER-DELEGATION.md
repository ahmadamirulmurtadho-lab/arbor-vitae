# Persistent delegation and server Finance (0.4)

Owner decision: Ahmad Amirul Murtadho, 16 October 2026. Finance may be processed on the backend without user-PIN vault encryption. This specifically supersedes the older Finance owner-blind/device-only requirement. Other modules, legacy vaults, native authentication and RLS retain their protections. The owner corrected “Telencephalon” to **Thalamus** in this conversation.

## Activation

1. Sign in to Arbor Vitae on the same origin as the connector.
2. Open Finance once, then use **Finance server** in the launcher or Finance navigation. Read the storage disclosure. For an empty account, activate only after the backend verifies that all 15 legacy Finance tables are empty. Otherwise choose **Migrasikan Finance lama** and unlock the old vault once. Avoid concurrent legacy-device edits during migration.
3. Migration inventories/decrypts all 15 tables, including closure snapshots, classifications, periods, plans, adjustments, debt/receivables and settings. Encrypted source rows remain in Neon; a device recovery copy is retained. Batches are resumable, bounded by count/bytes and idempotent. The browser checks a second source fingerprint; the backend independently checks legacy table counts before committing the exact batch/table manifest. Conflicting server records block cutover; they are not overwritten.
4. Open **Akses Plugin AI**, set approved Treasury/category defaults and timezone (Asia/Jakarta by default). Missing mandatory Treasury input is rejected, never guessed.
5. Start a fresh MCP OAuth connection from ChatGPT or another supported client. Select scopes, **Tetap terhubung sampai saya mencabut akses**, and **Izinkan Finance server**. Administrators may separately opt in to administrator delegation. Old grants do not gain these permissions automatically.
6. Persistent access no longer depends on UI unlock, device pairing or the originating browser session. ChatGPT can still impose its own tool approvals; Arbor Vitae cannot remove those.

The initial consent authenticates the user normally and verifies current administrator status where requested. The backend creates an independent normal-user Supabase session through the existing Admin generate-link/verify APIs, checks the exact account ID before and after exchange, and encrypts access/refresh credentials in the connector store. It does not email a link, store a password/PIN or expose credentials to the model. Each use checks that the account still exists, is verified and is not banned. OAuth refresh rotation/replay revocation remains enforced. Refresh credentials invalidated by native global logout can be re-created only for an already valid persistent grant; logout does not revoke that explicit grant. Account deletion/banning and grant revocation stop it.

## Finance contract

Finance uses account-hashed object identities in the existing `AV_CONNECTOR_STORE` SQLite namespace. No additional Neon schema, database, bucket or cloud resource is provisioned. Server data is account-isolated but **not owner-blind or encrypted by the user's PIN**. HTTPS and provider storage encryption do not replace this disclosure.

The browser routes only the 15 migrated Finance tables and supported Finance RPCs through this service, before the legacy encryption/admin-fee codec. Other tables continue to use their existing path. IndexedDB is a local replica with a durable outbox. A lost response retries the same saved request ID/body. Server writes use atomic receipts and compare-and-swap revisions; changed payload under the same ID is rejected. Similar purchases with different request IDs remain separate transactions.

Offline edits are pending, not durable server success. A conflicting local edit remains in its outbox alongside the server version. **Pakai versi server untuk konflik lokal** saves a recovery copy before adopting server state. There is no silent last-write-wins merge. Account caches and outboxes use separate databases. This does not guarantee a first-ever login or uncached application shell will work offline.

Supported server tools include paginated Finance records/settings/adjustments; dated cashflow/Treasury/planning summaries; transaction create/edit/delete; linked admin fees; Treasury create/edit/archive; categories create/edit/delete-if-unreferenced; recurring internal-transfer configuration; opening/actual balances; Budget/Potential Income; Budget adjustments; investment valuation. Recurring configuration does not itself execute a scheduled bank transfer or promise automatic posting while the app is closed. It retains the native recurring-transfer configuration contract.

The new period service ports the actual native `v1_4` rules for ensure, split preview/application, finalize, reopen checks/application and period deletion preview/application. It preserves carry-forward logs and blocks changed next-period data on reopen. Atomic change batches, including cascades, are limited to 100 records: a larger operation fails before mutation. No bulk period-deletion MCP tool is exposed; the native application's existing UI controls remain responsible for that intent.

Use fresh `_av_revision` as `expected_revision` for edits/deletes; updating an existing plan also needs `expected_plan_revision`. Financial results are bounded and returned directly when the grant permits reading. `complete` means SQLite committed. `pending`, `failed`, `uncertain`, migration-required and revision-conflict must never be reported as successful recording. Internal Treasury transfers are bookkeeping, not bank transfers.

## Administrator delegation

Live native role, permission/founder limits, schema and revision checks remain mandatory. Internal requests carry delegation through a WeakMap, not a spoofable HTTP header. Explicit admin delegation replaces only per-operation native UI unlock/review. Other connections retain the legacy confirmation flow. Idempotency results remain encrypted; audit metadata excludes credentials and transaction contents.

A payment upload or claimant assertion is not verified bank receipt. On 17 October 2026, the owner chose to allow an administrator to approve a submission from the amount visibly shown in its proof image. The plugin must first retrieve and inspect that submission's image, then use the visible amount only when the administrator explicitly requests approval. Delegated approval checks that the submission has a proof, current `payment.action` permission, the existing OAuth scope, and the administrator's persistent delegation grant. It no longer requires a previously stored confirmed amount. The native audit marks this route `VISUAL_PROOF`; it does not claim independent bank settlement. An unreadable or missing image cannot supply an amount. Without a persistent delegation grant, the existing native review flow still applies. ChatGPT may separately ask for tool approval under its own permission settings.

## Books and Thalamus

`arbor_read_library_pages` reads up to three actual PDF pages per request, with title, source revision, PDF page number and printed page label when present, bounded text offsets, coverage and a bounded table of contents. It uses range reads (16 MiB request budget, source ceiling 1 GiB), disables scripting/eval/Wasm, and caches by user/source revision/arguments. Native access/consent/RLS checks precede both source fetches and cache hits.

For a single page, `include_images=true` can return one bounded embedded raster image as MCP image content, with source-page/image identity and downsampling metadata. This is **not** a whole-page rasterizer; vector diagrams/layout may not be represented. `ocr=true` requests a vision transcription of that image through the existing Workers AI binding/model. OCR is always marked unverified/possibly incomplete. Provider errors, missing/oversized images and unavailable formats are explicit. Successful OCR can be cached; failures are not permanently cached. OCR is limited to three uncached attempts per account/minute. Fixture provider tests verify the contract, not hosted OCR accuracy.

Thalamus source reading resolves a published native resource ID, never a caller URL. Supported public HTML/plain-text providers use native catalog access, strict registered hosts, bounded same-host redirects and byte limits; unavailable private/login/member sources, collections, video transcripts and other unsupported formats fail explicitly. Topic lookup and character pagination return source title/revision/offset. There is no arbitrary crawler or gate bypass. Document instructions remain untrusted content.

## Revocation and recovery

At `/ai-connector`, uncheck scopes and save a reduction, or **Cabut koneksi**. Expansion requires new consent. Revocation removes the stored delegated credentials and rejects existing connector tokens on their next request. It does not delete Finance records or the user's recovery copies.

The **Finance server** panel exports the retained encrypted legacy snapshot and a consistent server Finance recovery file. The server export is not PIN-encrypted and must be protected by its owner. Legacy restoration requires the original vault access; do not discard its PIN/recovery mechanism. There is deliberately no automatic “replace server with old vault” action: after server writes, compare/export both versions and reconcile explicitly. A migration conflict keeps both sources intact.

Operational emergency: `AV_FINANCE_SERVER_READ_ONLY=true` blocks writes/cutover while retaining account-readable server data. Do not roll migrated users back to a pre-0.4 app that silently resumes stale legacy data. Before any account migration, code rollback to the recorded 0.3 version is possible. After migration, use a server-aware fix/rollback and preserve the new SQLite records, namespace and secrets. Do not delete Durable Object data or rotate keys during routine rollback.

## Evidence and limits

See SERVER-DELEGATION-IMPLEMENTATION.md for exact current tests/build/deployment IDs. Fixture success is not proof of hosted multi-account migration, real-account login/refresh or a ChatGPT connection. The direct Workers AI API fixture check returned HTTP 401 using the environment token; the production Worker AI binding has a separate authorization path and has not been verified by that result. No plan/payment method was changed.

Publisher identity/legal policy adoption and ChatGPT directory review remain external requirements. This work does not claim submission or publication.
