# Plugin lifetime and mobile authorization recovery

Founder direction: connected plugins remain authorized until removed/revoked, without a session-lifetime deadline or repeated application approval.

## Findings

Previously, clients registered for 90 days and nonpersistent connections expired with the source login session or after eight hours. Persistent approval eagerly provisioned a second Supabase session through three upstream calls. Approval deleted its pending record and cleared the cookie, so a response lost after the save could not be recovered. Authorization codes lasted only one minute. Reusing a refresh token, including legitimate concurrent requests or a lost response, immediately revoked the whole connection. A source session removed by logout was not renewed until its JWT timestamp expired.

Production Auth logs in the inspected window included `session_not_found` and `refresh_token_not_found`, supporting the need to recover invalidated sessions; they do not establish the exact event sequence on the user's physical phone. No private log payload, account identifier or credential is recorded here.

## Changes

- Registration, connection and refresh authorization have no wall-clock lifetime. The UI states that the connection lasts until revoked/removed and no longer offers an expiring-session mode. Short-lived access tokens still renew transparently. Pending consent and single-use PKCE codes remain temporary; codes allow five minutes for the mobile callback.
- Available legacy connection records are upgraded without widening scopes, granting administrator delegation or reviving revoked records. Alarm cleanup retains active grants and only the current refresh token plus its immediate predecessor. Already deleted records or a connection the host has marked as requiring reauthentication cannot be reconstructed from missing credentials.
- Approval stores the authenticated source session immediately. Renewable provider credentials are provisioned when actually needed, reducing work during approval. The same decision may be recovered for the same authenticated owner, cookie and exact permissions. Changed decisions and other owners are rejected. The code remains single-use and client/audience/redirect/PKCE bound.
- Refresh rotates tokens. Retrying the immediate predecessor returns the same current successor; if its access token expired, a fresh access token is issued. Older ancestors are rejected without cancelling the valid connection. Recovery responses are encrypted at rest.
- If a source session disappears before its JWT expiry, MCP renews that session once against the current, validated account and retries authentication. Deleted/banned accounts, native access gates, scopes, role checks and explicit revocation remain enforced.
- The permission page renews an expired browser session using its existing refresh credential. Lost approval responses retry the same decision; retries create one grant, rather than repeating login. Storage persistence preferences and identity checks remain.
- Uninstallation revokes server access when the client calls the advertised OAuth revocation endpoint. The application also offers Cabut koneksi. There is no generic server signal for a client that removes a plugin without notifying its authorization server.

## Verification

- Core 58/58, browser 7/7 and Learning 19/19 pass.
- New desktop and Pixel 7 emulation tests start with an expired browser login and deliberately lose the first successfully saved approval response. Both complete the callback and code exchange with one browser refresh and one durable grant.
- Store/MCP integration advances time by 100 years, refreshes after cleanup, repairs source logout, handles four simultaneous refresh requests, rejects obsolete refresh credentials and confirms revocation stops access. Approval replay is owner/cookie/decision bound; a callback delayed two minutes succeeds. Existing workerd restart/revocation and PKCE tests remain.
- Physical Android and the user's exact client callback were not available for direct inspection. Fixture test sizes and clock advances are verification scenarios, not production measurements.

Reference checked: [Supabase session and refresh-recovery behavior](https://supabase.com/docs/guides/auth/sessions), [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization). The Supabase changelog was checked for relevant changes; no project Auth configuration or database schema was changed.

## Delivery gate

The existing permission-page layout, typography, colors, keyboard focus and responsive behavior remain. The expiring-session checkbox becomes a factual lifetime statement; Finance/admin scope choices remain functional. Browser tests cover keyboard, both themes, narrow widths, text zoom and explicit error states. Founder authorization supersedes the previous opt-in lifetime policy. No secret is exposed to the browser or repository; recoverable consent state remains bound to the authenticated owner and cookie. Deployment and live-verification evidence follow below.

## Production release

- Direct PowerShell/Wrangler deployment at 11:35 WIB on 17 October 2026: version `11948124-9039-4c7d-a2cd-66dea2d3c690`, deployment `3aa4c66c-ad62-432a-98d8-7fe12efe8d59`, 100% traffic.
- All 30 bindings match the previous version `6eed07b0-e92c-4fb5-8ad0-c09e14bb1a8b`; all three scheduled triggers remain. The two changed public permission-page assets match tested local sources.
- Public runtime and OAuth discovery return 200. Anonymous MCP and connection-management requests return 401.
- The existing connected account successfully read the real Thalamus catalog after deployment (117 resources, valid initial revision `""`). Before this release, the same connection's last invocation required reauthentication. No catalog source or business transaction was written during this verification. This demonstrates a successful current plugin call; it is not a physical-phone callback measurement.
