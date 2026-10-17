# Finance pairing and local no-PIN access, 014

Source baseline: `feat/arbor-ai-connector`, `1d8a0876a779cdb27c12399a908c20e34f0c2cfe`. The baseline HTML and eight relevant production JavaScript/CSS assets matched before this change. Previous production version: `4127d7ab-a04b-4b16-9eb1-6263a8d6c887`.

## Reproduction and causes

The reported `#ai-device` URL opens a modal before native login. Its approval button is disabled until Finance/vault/data are ready, a request has been loaded and SETUJU entered. Clicking Load while signed out reports a prerequisite error. The modal prevents interacting with the underlying login; its reopening button was inside hidden Finance Settings. Read permission was required by the server but absent from the button's enabling condition. Expired pairing still appeared prepared. The legacy adapter also required an unlocked PIN vault even for an account explicitly using server Finance.

## Changes

- A guided action closes the review before native login/vault entry. After login, it calls the existing Finance entry with its activation, vault and data-loading gates. Successful loading resumes review; it never approves automatically.
- A reopening button remains available outside hidden Settings. Loading and account changes invalidate stale review responses. The approval hint states the missing step. Read consent and SETUJU are mandatory, writes remain separately unchecked, expired links cannot enable approval, and a consumed link without its original tab credential asks for a fresh link.
- Server Finance access must belong to the current account and still pass native data readiness. This does not activate server mode or migrate an account.
- Legacy vault users can choose **Finance tanpa PIN di perangkat ini** in Settings after opening the vault once. A specific confirmation explains the persistent local key and shared-device risk. This choice stores only the existing locally wrapped DEK and does not persist the account login. The separate Save login control retains its existing role.
- Trusted-key persistence waits for the IndexedDB transaction commit, reads/decrypts the stored CryptoKey after reopening the database, verifies metadata persistence and rejects a changed vault/account. Aborted storage is a failure, not an enabled device.

## PIN, keys and migration audit

The vault has a random AES-256-GCM DEK. The PIN derives a wrapping key through PBKDF2-SHA-256 (310,000 iterations); a separate random recovery key wraps the same DEK. Per-field ciphertext binds account/table/field with authenticated data. The trusted-device record stores a non-extractable AES-GCM CryptoKey and an encrypted copy of the same DEK, bound to the account. The existing tab session also stores its session DEK; this change does not add key upload or model access.

The local no-PIN option preserves the original PIN wrapper, recovery wrapper, DEK and every encrypted record. It performs no server vault patch, schema change, re-encryption, plaintext migration or deletion. Clearing browser storage loses this device's convenience key, so the original PIN/recovery path remains essential. Non-extractable does not mean hardware backed or inaccessible to same-origin JavaScript; a person able to sign into this browser profile can open Finance without the extra PIN. This risk is explicitly acknowledged in the option's confirmation.

No production account option has been enabled by this work. Permanent removal of the PIN wrapper, loss of a recovery path or migration to server-readable records requires separate specific approval. Existing server-readable Finance and optional persistent/delegated grants predate this fix; their settings and per-operation policies are not changed or activated here. The legacy device bridge retains explicit approval for every operation and separate summary sharing.

## Validation

- Core suite: **61 passed, 0 failed**, including real SQLite/workerd restart/replay, OAuth/CSRF, owner isolation, stale review, uncertain write locks and server-mode readiness.
- Browser suite: **11 passed, 0 failed** using installed Chrome. Existing native login/consent, administrator review, exactly-once device execution, bounded summary sharing and offline/outbox/conflicts passed.
- New desktop and Pixel 7 Android emulation: guided login return, modal release for vault entry, independent read/write choices, SETUJU, keyboard Enter/Escape, reopening, offline denial, expired pairing and account switch during an in-flight load.
- Real Web Crypto/IndexedDB on desktop and Android emulation: opt-in cancellation/acceptance, non-extractable wrapping key, reload restoration, account isolation, original ciphertext unchanged, original PIN still valid, recovery unwrap preserving the same data, transaction abort and metadata-storage failure.
- Light/dark rendering, 44px controls, 200% text and no horizontal overflow. Text contrast pairs: 11.55:1, 7.27:1, 13.82:1, 9.73:1; component border pairs: 5.10:1 and 6.87:1.
- Production-config dry-run passed. Before deployment, public website/config/discovery returned 200; anonymous MCP, device pairing and Finance status returned 401.

The first sandbox run blocked localhost connections and SQLite filesystem access. The same suite passed with permitted local-test access. The older bundled Chromium could not launch; installed Chrome passed. These were environment failures, not successful application checks.

Android physical devices, a signed-in production account, an actual ChatGPT pairing/callback and a production Finance mutation are unverified. No user data was used as a fixture. Khairul's Rp26,000 receivable payment into BNI on 16 October 2026 remains unconfirmed and must not be reported as recorded.

GitHub Actions on PR #99 reported failure before assigning a runner or running any step (connector job `117083982872`, Document Reader job `117083982171`; both have empty step lists and runner ID 0). No job log is available. The specific scheduling/account reason could not be retrieved through the connected API; the private GitHub browser page requires login. GitHub-hosted CI is therefore not claimed to pass, and the PR remains open. Local suite results and deployed production checks above are independently verified.

## Delivery gate

- Hard Gate PASS: existing green/paper/Georgia identity retained; explicit loading/error/expiry states, keyboard operation, theme/width/zoom checks and real behavior verified. No new visual asset, publisher claim or fictional production statistic. New copy is concrete and contains no em dash.
- Purpose Gate PASS: the global reopening control solves hidden Settings; the guided action releases the modal; inline hints explain approval gates. No decorative UI framework, font, gradient, animation or icon was added.
- Liveliness PASS: ENERGY 1 / RHYTHM 2 / MOTION 1 from the existing connector direction. The reviewed request and approval remain the focal task; controls use existing Arbor Vitae colors and serif typography.
- Craftsmanship PASS: read permission, SETUJU, revoke, close/Escape, reload, opt-in accept/cancel, revert no-PIN and original recovery paths were clicked and asserted. No automatic approval, automatic plaintext migration or speculative success claim.

Deployment completed at 23:34 WIB on 16 October 2026: deployment `18e153fb-e4dd-4d44-ae46-1523dfb9009b`, version `222ab59d-4c82-4ae1-b750-e85ae2688379`, 100% traffic on Worker `mahasiswa`. Nine checked public assets matched final source after line-ending normalization. All 30 binding records, both Durable Object namespaces, secret names/types, R2 buckets, migration tag, asset security policy and all three cron schedules were preserved. No resource, schema or secret was created or rotated.

Post-deployment hosted anonymous Chrome test: **1 passed, 0 failed**, covering desktop and Android emulation, actual production modal/login handoff, reopening, Escape, layout, missing-account denial and no pairing/Finance mutation request. Public website/config/discovery remain HTTP 200; protected MCP/device/Finance endpoints remain HTTP 401 without login. These checks do not establish a signed-in production pairing or an actual ChatGPT callback.

Rollback candidate is version `4127d7ab-a04b-4b16-9eb1-6263a8d6c887`, with existing namespaces, secrets and stored data preserved. No rollback was executed. Some unchanged static assets were reuploaded because the Windows checkout has different line endings; normalized runtime content is preserved.
