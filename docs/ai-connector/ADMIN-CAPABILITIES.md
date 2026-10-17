# Administrator capabilities, candidate 0.2.0

Current mode: explicit persistent administrator delegation executes covered native operations without repeated UI unlock/confirmation. Existing roles, founder authority, schemas and revisions remain mandatory. For payment approval, a visible amount on the submission's proof image may be used when the administrator explicitly requests approval; the audit records `VISUAL_PROOF`, not a bank check. Connections without delegation retain the historical preparation/review flow below. See SERVER-DELEGATION.md for the current decision; DEPLOYMENT-0.4-2026-10-16.md records the earlier policy.

0.3 adds seven role-checked Learning tools: source availability read, Drive-book creation, ready multipart-upload publication, metadata/source update, cover removal, single-book deletion, and one-resource Thalamus curation. They require `learning:admin` and current `learning.manage`; changes reuse the native unlock/review/one-time confirmation engine. Old `system:write` grants do not gain these tools. Native revision and upload ownership/PDF validations still apply. Binary upload, custom cover selection and unsupported visibility/ownership operations remain native UI tasks. The 0.2 inventory below is historical.

Added at the project owner's request. This extends the local candidate; it does not establish a production deployment or a public ChatGPT release.

## Tools added

| Tool | Permission | Behavior |
| --- | --- | --- |
| `arbor_admin_list_payments` | `payment.review`, OAuth `admin:read` | Review the native payment-submission page, including its truncation indicator |
| `arbor_admin_get_account_policy` | `account.manage`, OAuth `admin:read` | Read one account's feature override and the global ceiling |
| `arbor_admin_set_account_policy` | `account.manage`, OAuth `system:write` | Set the complete feature policy for a target account |
| `arbor_admin_reset_account_policy` | `account.manage`, OAuth `system:write` | Restore an account to global defaults |
| `arbor_admin_subscription_action` | `payment.action`, OAuth `system:write` | APPROVE, HOLD, REJECT, SUSPEND or REWARD using the native subscription rules |
| `arbor_admin_invite_administrator` | Founder only, OAuth `system:write` | Create an invitation with a chosen referral commission; the invited person must accept in Arbor Vitae |
| `arbor_admin_cancel_invite` | Founder only, OAuth `system:write` | Cancel a specific invitation |
| `arbor_admin_resend_invite` | Founder only, OAuth `system:write` | Resend the existing in-app notification; no email delivery is promised |
| `arbor_admin_revoke_administrator` | Founder only, OAuth `system:write` | Revoke delegated rights without deleting the account |
| `arbor_admin_set_administrator_commission` | Founder only, OAuth `system:write` | Change the delegated administrator's referral commission |

The registry now contains 28 tools: 18 original adapters and these 10 additions. New scopes require explicit OAuth consent/reconnection. An existing `system:read` grant is not expanded to account/payment review or administrative writes. Scope consent cannot elevate a user's current role.

## Human confirmation

1. The AI prepares a schema-validated request with a unique request ID. No business mutation happens yet.
2. The tool returns `awaiting_confirmation` and an origin-bound URL ending in `/#ai-admin=<operation-id>`.
3. Open that URL, sign in, and use the existing Settings / System Maintainer password step-up on the same tab. Passwords and unlock tokens never pass through the MCP tool or its arguments.
4. Use **Tinjau tindakan AI**, then **Muat rincian**. The server displays the authenticated administrator, exact target/input and current relevant state. All values render as text.
5. Verify the intended action and, for payment approval, the actual bank/payment evidence in the native application. Type **SETUJU** and click **Konfirmasi tindakan**, or reject the request.
6. The backend rechecks role, account ownership, OAuth connection, scope, native unlock, one-time nonce, browser session and the reviewed-state digest. Changed data or a changed session requires a new preview. The nonce expires in two minutes; an unconfirmed request expires in ten minutes or at grant expiry, whichever is earlier.
7. Native handlers execute the fixed operation, preserving existing ownership, founder-only, global feature ceiling and subscription-transition checks. Connector audit records are mandatory; existing native audits are preserved.
8. The AI can repeat the identical tool arguments/request ID to retrieve the recorded outcome. Only `complete` means the native action returned a validated successful result. `uncertain` must be reconciled in the application, not retried under a new ID.

The app UI uses the existing in-memory unlock bridge. It does not add an unlock/password tool, persist an unlock credential, or use model-supplied roles. Closing the dialog does not approve or reject a request; the review launcher remains by the System Maintainer panel. Loading details after a lost response retrieves the recorded status before attempting another preview.

## Storage and concurrency

Payloads and results are encrypted in the existing SQLite Durable Object with the connector session key. Receipts/indexes expire after 24 hours. Audit metadata includes operation ID, actor hash and payload/review digests without password, unlock token or prompt body. Exactly one confirmation can transition a pending request to executing. An operation uses a target/group lock across OAuth connections; an uncertain result retains the lock for reconciliation.

The connector does not supply a database transaction across native R2 handlers and all other browser writers. It detects state changes between preview and confirmation, but concurrent changes after that check remain subject to the native application's contracts. A crash during execution or audit/storage failure must not trigger blind replay.

## Scope and cost limits

This does not expose arbitrary maintenance routes, provider credentials, user-data deletion, bank transfers, backup restoration, local IndexedDB records, or every administrative module. Payment approval verifies a recorded subscription submission and requires an explicitly supplied actual amount; the connector cannot verify bank settlement itself. Native payment review currently examines at most its existing 100-record page, and missing targets are rejected rather than guessed.

No dependency, service, billing plan or paid AI API was added. The implementation reuses the existing Worker, Durable Object and R2 infrastructure. Local tests do not call paid providers. Hosted usage would still consume the account's existing request/storage quotas; free-tier eligibility and billing settings must be verified before any deployment. No production administrative action was executed in this task.

The branch update uses a CI skip marker to avoid triggering hosted jobs before their free quota/budget has been verified. Local checks were executed; hosted checks are not reported as passed. Remove the marker from a future release/merge commit and run the configured CI after verifying the free-only budget, before any deployment.

## Validation

The admin security tests cover ordinary/delegated/founder roles, separate consent scopes, missing unlock, cross-account access, CSRF/origin rejection, payload tampering, stale preview, nonce/session binding, expiration, revocation, duplicate/parallel approval, encryption and uncertain-outcome locks. Native-handler integration exercises all eight mutation adapters, payment amount persistence, global hard-pause preservation and the invited user's separate acceptance. Chromium covers unlock handoff, review, explicit typing, rejection, keyboard, both color schemes and narrow layouts. The real workerd test checks persisted admin receipts and one-time concurrent confirmation.
