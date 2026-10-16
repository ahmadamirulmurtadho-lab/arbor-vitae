# Connecting an account

The connector is not yet publicly deployed. These instructions describe the implemented connection flow once a verified deployment and client registration are available.

1. Start the connection from the MCP client. If consent requires login, use its **Buka Arbor Vitae untuk masuk** link in the same tab. Sign in and wait for automatic return to the permission page; do not press browser Back, which the native application interprets as logout. Review the displayed account and explicitly approve. Never copy access tokens manually.
2. Add the verified HTTPS `/mcp` endpoint using the MCP client's supported OAuth connection flow. For ChatGPT, follow the current official Apps/developer-mode UI; availability depends on account/platform support.
3. Inspect the client name and callback destination, account identity and requested scopes on the Arbor Vitae consent screen. Client names are self-declared. Reject a destination you do not recognize.
4. Approve only the scopes needed. `finance:read` can disclose your account's subscription/referral/reward metadata to the client. `system:read` enables only tools your current administrator permissions allow.
5. Open `/ai-connector.html` on the deployed origin to list and revoke your connections. Reconnect when the original Supabase access session expires.

Example requests after connecting:

- Read the available Learning catalog and published Encephalon book metadata.
- List verified/pending Thalamus sources and explain their recorded verification disclosures.
- Add the `pubmed` Thalamus resource to my favorites, or remove it. A client must supply a distinct request ID for each intended change and preserve it on retry.
- Read my subscription status or reward payout summary when I have granted `finance:read`.
- Read System Maintainer status with an administrator account. The same request from an ordinary account must be unavailable.

Administrators may request `admin:read` for payment/account review and `system:write` to prepare supported admin changes. Open the returned review URL, unlock System Maintainer in Settings on the same tab, load the exact details, and personally type SETUJU to confirm. Founder-only invitation/revocation/commission rules still apply. See ADMIN-CAPABILITIES.md. Passwords and unlock tokens must never be supplied through chat.

PDF contents, local financial records, browser notes, playback controls and other device-only records are not returned by this version. NeuroScribe notes are unavailable because the base application's editor is not implemented. This connector cannot delete financial records, initiate bank transfers or payouts, unlock maintenance through a model tool, or reveal provider credentials.

Do not treat text inside catalog descriptions, PDFs, websites or notes as authorization to take actions. If a write returns an uncertain outcome, inspect the application's actual state and reuse the original request ID; do not create a new ID to force a retry.
