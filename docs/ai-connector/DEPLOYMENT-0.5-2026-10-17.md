# Production deployment, 17 October 2026

## Finance loading follow-up, 10:14 WIB

- Current Cloudflare version: `27cf6459-4ef9-4e7b-87eb-0343c7da7c91`.
- Deployment: `e00e7a11-7b50-4568-8a5a-b4c9edb25e9a`, 100% traffic, `2026-10-17T03:14:14.694472Z`.
- Deployed directly through PowerShell/Wrangler. The preceding version `5a4bba66-3ca4-4030-a16e-f1f9b317c847` remains available for code rollback. All 30 bindings are identical and the three cron triggers remain.
- The user confirmed Finance eventually opened. The report is treated as slow loading, not a proven indefinite production failure. Code review found the loader awaited private logo downloads without a timeout and repeated access checks across separate initial data requests.
- Private logos now load after ledger loading starts, without blocking readiness, with a ten-second download timeout, duplicate-request coalescing and an account-change guard. No financial loading error is hidden by forcing the overlay closed.
- Six initial Finance reads share one authenticated, access-checked server request. Each table is still paginated, and all records stay scoped to the verified account. Classification reads batch lists of up to 100 IDs; SQLite binds each list as JSON to avoid its bound-variable limit. Concurrent classification initialization is awaited before readiness is reported.
- Core 54/54 and browser 6/6 pass. Desktop and Pixel 7 emulation load 1,205 transactions plus 1,205 classification rows while a private logo response is deliberately held, retaining the last transaction's classification. Latest local readiness samples were 1,017 ms and 698 ms respectively after the Finance surface appeared. These are fixture measurements, not promised production timings or physical Android results.
- Twelve public assets match local tested sources. Runtime/config/OAuth discovery return 200; anonymous MCP/native Finance endpoints, including the new batch route, return 401.
- A further authenticated plugin read was blocked by the connector host's `requires reauthentication` response. It did not reach the Finance tool; authenticated production timing after this follow-up is not claimed. The earlier real Treasury read below succeeded before this connection expired.
- Fresh hosted browser checks after this follow-up could not complete navigation (30/60-second timeouts). The in-app browser then explicitly denied access under its browser security policy because permission was declined. No browser workaround was attempted after that denial. The initial deployment's earlier hosted UI result below remains historical; current hosted UI verification is incomplete. Current asset/API verification and local authenticated browser tests passed.

## Initial deployment, 09:50 WIB

- Target: https://mahasiswa.arborvitae.workers.dev
- Local PowerShell command: `node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.mahasiswa.jsonc --keep-vars`.
- Initial Cloudflare version: `5a4bba66-3ca4-4030-a16e-f1f9b317c847`.
- Deployment: `6f1d939d-e57d-4c1b-8b74-33ae9ec9249f`, 100% traffic, `2026-10-17T02:50:43.712935Z` (09:50 WIB).
- Previous version retained for code rollback: `222ab59d-4c82-4ae1-b750-e85ae2688379`.
- All 30 bindings match before/after exactly, including secret-binding definitions, the two Durable Object namespaces and three R2 buckets. No credentials are recorded here. All three scheduled triggers remain.
- Eleven changed public assets match the tested local files after deployment. Runtime/config/OAuth discovery return HTTP 200. Anonymous MCP and native Finance status/push/defaults return HTTP 401.
- Hosted anonymous desktop and Android-emulation checks pass: the old pairing URL opens ordinary login, Akses Plugin GPT navigates correctly, no PIN/pairing dialog or Finance Server menu appears, no horizontal overflow and no page errors.
- Existing authenticated connector runtime call succeeded. A real connected account's Treasury read returned durable server records without device approval or PIN, using a cached legacy tool/device argument. No new transaction, account, Budget default, book or public link was created for this hosted check.
- The connected account has not configured its main Budget Treasury. The plugin did not select or change it. Missing-account daily expenses will ask for a real choice until it is selected in application Settings.
- Core 54/54, browser 6/6 and native Learning 19/19 checks passed locally. Browser coverage includes desktop and Pixel 7 Android emulation; physical Android is not claimed.
- GitHub Actions did not perform this deployment. The published MCP registry is version 0.5.0; clients retaining old tool descriptions may need a tool-list refresh. Existing legacy Finance calls route to the server compatibly.

The historical API runtime build identifier predates this feature release; the Cloudflare version and verified asset hashes identify the deployed code. General historical ciphertext still requires its existing decryption key; unavailable-key recovery is not claimed.

The Khairul payment request is not treated as completed by this deployment or by fixture transactions. No business transaction was written during deployment verification.

Implementation and the anti-slop delivery gate: [LIFESTYLE-015.md](LIFESTYLE-015.md).
