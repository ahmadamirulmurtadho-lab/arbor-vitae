# Finance device bridge, 0.3

This bridge uses the existing signed-in Finance runtime. It does not query financial records from the Worker, extract vault keys or create a second ledger. Native canonical functions, user session, activation, RLS and vault handling remain responsible for data access and persistence.

## User flow

1. Connect production OAuth with `finance:read`; include `finance:write` only for intended writes. The original Supabase session expiry still bounds the connection.
2. Call `arbor_pair_finance_device` with a unique request ID and an explicit write choice. Open its returned production URL in the Finance tab to be paired. The review panel opens; close it to sign in and open Finance/Privacy Vault, then reopen it through Settings.
3. Inspect the account/connection, separately select read and optional write permission, type SETUJU and approve. The device credential is stored in sessionStorage for this tab/account; its server record contains only a hash. Device ID is returned for later calls. A pairing link expires in ten minutes; active pairing expires with its OAuth connection.
4. Request one typed Finance operation using that device ID and a stable unique request ID. Open its handoff URL in the same paired tab. The tab must be online, signed in as the same user, have its vault open and have successfully loaded Finance data for the current account/period. Failed loading must never be treated as an empty ledger.
5. Inspect the exact proposed input, period and relevant current native records. Type SETUJU and approve this operation. A digest binds the review to the loaded snapshot; changed data or token requires renewed review. No operation executes from the model request alone.
6. Native handlers execute on-device. Only a successful native return produces `complete`; opening Budget reconciliation produces `handoff`, not a completed reconciliation. Query/read results initially stay on the device. The AI receives status and a handoff URL, not financial records.
7. For `arbor_finance_query` only, the native formatter can prepare a summary of at most 2000 characters with the actual loaded period. A separate user click and confirmation shares exactly that displayed summary with the same OAuth connection for two minutes. Repeating the same tool arguments/request ID retrieves it. Sharing is optional and never uploads the full result, ledger, keys or account password.
8. Use Cabut pairing on the review panel to revoke this device, or revoke the entire connection at `/ai-connector.html`. Every subsequent server operation checks connection, owner and pairing again.

The pairing/operation link is a review locator, not an execution credential. It cannot grant access to another account. If a newly opened tab does not have the pairing credential, pair that tab explicitly instead of transferring vault material.

## Implemented descriptors

There are 22 Finance capability descriptors plus pairing:

- Reads: the native query engine, Treasury rows, loaded transactions, categories, recurring transfers, periods and planning. Lists are capped at 200 rows on the device and label truncation. Queries are for the current loaded period; select/load another period in Finance before asking for it. Unsupported queries fail instead of inventing results.
- Writes: create/edit/delete one transaction; create/edit/archive a Treasury; create/edit a category; create/edit/delete a recurring internal transfer; set opening/actual balances; save Budget/Potential Income planning.
- Budget reconciliation opens the existing native review/save flow. It does not silently reconcile or claim completion.

The shared descriptor file is `public/assets/ai-connector-finance-contract.js`. The Worker builds schema-validated MCP tools from it; the browser uses its reviewed canonical-handler names. There is no model-selected function, URL, SQL, actor, password, role or unlock dispatcher. Write inputs cannot override user identity. Internal Treasury transfers are ledger records, not bank transfers.

## State and security

Pairing and job state live in the existing SQLite Durable Object; no new namespace or database schema is required. Requests are bounded and encrypted at rest using the existing connector session key. Device secrets and one-time execution receipts are hashed. Audits contain action/operation metadata, not financial output, passwords or vault keys.

Read and write permission are separate. Jobs bind user, device, OAuth connection, capability, input digest and request ID. A request ID reused with different input/device/connection is rejected. A device browser session, one-time nonce and a two-minute review bind begin-execution. Web Locks serialize execution on the browser origin; the Durable Object serializes redemption and holds a per-account write lock across connections. Replayed/parallel begin requests cannot execute twice. Native mutation IDs are stable for each job.

Prepared jobs expire after ten minutes. Operational receipts/deduplication last 24 hours. If execution starts but cannot be acknowledged, it becomes `uncertain` after two minutes and is never automatically rerun. An uncertain write retains its account lock until expiry/reconciliation; do not bypass it with a new request ID. Offline requests remain pending and cannot claim success. Closing the dialog does not approve or revoke a request.

An explicitly shared summary is encrypted at rest and expires after two minutes; expired content is not returned and the regular alarm removes expired storage records. The Worker must read that user-approved summary to return it to the AI. It is not end-to-end encrypted from the Worker. The underlying vault, encryption keys and full financial dataset remain owner-blind and are not synchronized.

## Limits and evidence

This is a partial Finance integration, not every browser capability. Native charts, all report/export options, personalization, unsupported category/logo operations, investment-specific owners and other unadapted features remain in the application. The inventory records each capability separately. Normal-user OAuth scope never grants administrator access.

The bridge detects changes in its own loaded snapshot. Existing native persistence can still have concurrent writers outside the connector and lacks a universal atomic revision contract; no global transaction or cross-client conflict guarantee is claimed. Partial native writes, process failure and lost acknowledgments require reconciliation. No production customer transactions were used as fixtures.

Fixture tests cover scopes, CSRF, account/device isolation, native access denial, replay, duplicate requests, uncertain locks, revocation, bounded summary sharing and encryption. SQLite/workerd tests cover concurrent redemption and restart. Chromium covers pairing, keyboard confirmation, themes/widths, canonical execution, receipt-only network traffic and separate summary sharing. The actual native query engine and native readiness code are exercised with labelled fixture data. Real hosted account pairing, write/RLS isolation and ChatGPT integration still require account sessions unavailable to this chat.
