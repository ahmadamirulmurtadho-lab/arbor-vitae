# Stabilization 060 checkpoint

Date: 2026-10-21. Candidate build: `ARBOR-STABILIZATION-060-RC1`. Implementation: `c6a1a8836ed7dc7b85909297ba9f5986716d8c47`, following Notes/session commits `c3d3f9f`, `d104777`, and `0251cc7`. Baseline: `6e96fa36e0ab4723223ab308660f642b48500851`, branch `feat/arbor-final-implementation`.

**Implemented and tested locally; production deployment remains pending Founder PowerShell/Wrangler execution.** A fresh public read still reports `ARBOR-MARATHON-059-RC1`. The cloud management read returned HTTP 401 / Cloudflare code 10000. No production Version ID or deployment receipt for 060 exists yet. Public URL: https://mahasiswa.arborvitae.workers.dev.

This is stabilization of the two approved audits. Broad refactoring remains deferred until the Founder requests it.

## Proven causes and changes

1. **New Finance Notes depended on a historical client key that many accounts/devices did not have.** Unlock could report success without a usable key. The Founder explicitly chose “Login akun + enkripsi server; tanpa PIN”. New Notes now use the existing `acms_focus_notes` table and an authenticated `/api/focus-notes` adapter, without PIN provisioning. Historical unlock reports its real result; locked historical rows do not prevent creating new Notes.
2. **An old refresh could overwrite a later account/session.** Refresh, restore, authentication and auth retry now retain their original owner and session generation. A late A response cannot save A after logout/login B. Same-account refresh still shares its in-flight request.
3. **Companion previews and queued work were insufficiently bound to identity.** Drafts, pending confirmations, plan state and undo receipts now have owner/generation checks before dispatch and after awaits. Native queued mutations check again when their task actually begins. Changed payloads cannot reuse the same mutation receipt silently.
4. **Three advertised native Finance writers were absent.** `finalizePeriodCanonical`, `reopenPeriodCanonical` and `createInvestmentValuationCanonical` now route through the existing native Finance client, RPCs and ledger. Finalization previews show period, revision and balances; execution rechecks that payload and the server revision. The server rejects stale writes atomically, after checking idempotent replay. Valuation has deterministic identity/readback. No second ledger or new administrator permission was introduced.
5. **Large offline PDFs did excessive work before and after first paint.** The 112,534,567-byte, 576-page authorized scan reproduced slow decoding and substantial background file reads. The existing reader disabled WASM, the matching WASM decoder was absent, local range loading permitted auto-fetch, and eager sidebar/prefetch work competed with the active page. The reader now uses matching PDF.js 5.6.205 OpenJPEG WASM with its pinned JavaScript fallback, demand-based local ranges, bounded neighbor rendering and lazy outline/thumbnail work. Old outline results cannot update a different document.
6. **Login eagerly loaded hidden service images.** The approved butterfly icon and portal images now load when Learning/portal becomes visible. Original image bytes, characters, drag, music and layout are retained.
7. **Release evidence and test fixtures had drifted.** The official Connector suite, supplemental Finance/Companion harnesses, runtime pins and release metadata were reconciled. HTML metadata, reader, Service Worker and `/api/version` now identify 060 consistently. Capability inventory distinguishes server Finance from reviewed device productivity operations.

## Notes encryption and recovery policy

- New title/body values use AES-256-GCM `sv2` ciphertext in the existing encrypted columns. Plain columns retain their required masks. Authenticated owner, note ID and field are bound into AAD.
- A random per-owner DEK is sealed under the **existing** `AV_CONNECTOR_SESSION_KEY`, with a separate owner-specific purpose, and stored using conditional creation in the **existing** `ACMS_USER_ASSETS` bucket. No new bucket, schema, subscription, billing change or secret was created.
- The Data API receives the owner's authenticated JWT and an enforced owner filter, not a service-role token. Admin UI/API identity does not grant access to another owner's Notes. Source host/table/filter/size are bounded. Read-only Finance mode also blocks Notes mutations.
- Missing/corrupt key material fails closed. Existing `sv2` rows prevent silent replacement of a missing owner key. Two concurrent first writes converge on one owner key; real workerd/R2 tests cover this and Worker restart.
- Historical `v1` ciphertext and its Vault remain intact. The native browser can recover it with the original key. An explicit edit/migration first retains an immutable copy of the original ciphertext and then performs a revision-conditional update. A missing original key cannot be recreated from the new account recovery verifier.
- Account Recovery Key issuance for legacy accounts and regeneration require native password reauthentication. The previous account recovery proof is invalidated; server Note DEKs remain unchanged. Historical data-decryption keys retain their separate compatibility purpose. Keys are never sent to the AI, logged or stored as account recovery plaintext.
- AI Notes access retains the existing productivity pairing, native review and separately approved bounded result-sharing policy. This change does not add unattended Notes access or broader OAuth scopes.
- Key operations must retain `AV_CONNECTOR_SESSION_KEY`. Rotating this infrastructure secret without first rewrapping owner-key envelopes would make them unreadable. Account Recovery Key rotation is a different operation.
- Native Notes list reads paginate through bounded server pages instead of dropping entries after the first 500. Connection, Notes verification and Finance snapshot freshness have separate status fields. Safe diagnostics include only known cause codes, operation and status.

## PDF runtime and offline safety

PDF.js remains **5.6.205**, runtime `library-007`. The canonical `prepare-pdfjs-runtime.mjs` now fetches all four pinned runtime assets, including `wasm/openjpeg.wasm`, plus the existing license notices. Vendor artifacts remain generated/ignored according to the existing repository workflow. Missing WASM triggers preparation before deployment; all four hashes must then verify. The WASM file is 250,009 bytes with SHA-256 base64 `Z7jisWLaRy6Yy0jT0y4+OP/0gbmzL/SBjni7JIr4irI=`. Its npm package integrity was independently checked against the 5.6.205 tarball.

Only the exact PDF worker asset route receives `script-src 'self' 'wasm-unsafe-eval'`. The main application CSP retains `script-src 'self'`; there is no global `unsafe-eval`, new third-party renderer or arbitrary decoder origin. Production/staging asset-routing configuration includes the worker route. Deployment verifies worker CSP and decoder MIME/hash.

Cache `arbor-pdf-runtime-5.6.205-060` selectively migrates verified runtime entries from 054/056 and normalizes worker CSP on cached responses. It preserves unrelated Cache Storage, OPFS documents, highlights, IndexedDB and login state. Entry HTML/Service Worker remain revalidated; unhashed assets are not marked immutable. Bounded automatic repair and legacy message compatibility remain in place.

## Recorded validation

Counts overlap between suites and must not be summed as unique tests.

| Gate | Result |
|---|---|
| `npm run test:connector` | 60 passed, 0 failed, 0 skipped |
| `npm run test:stabilization` | 36 passed, 0 failed, 0 skipped |
| Encephalon/cover/Shared Cloud/Lessons/consent module regression | 77 passed, 0 failed, 0 skipped |
| `test:stabilization:browser` with authorized large PDF path | 14 passed, 0 failed, 1 optional original-Logika case skipped |
| Existing registration/portal/059 native browser regression | 10 passed, 0 failed |
| Deployment PowerShell fixtures | 66 passed; no real deployment |
| Additional Ami document / actual-balance harnesses | 38 source-contract checks and actual-balance harness passed |
| Compound planner / clinical numeric / longitudinal memory | 53 / 15 / 26 checks passed, included in relevant harness gates |
| Syntax, four PDF runtime pins, PowerShell parser, Git whitespace | Passed |
| Production Wrangler dry-run | Passed; no upload/deploy |
| `npm audit --omit=dev` | 0 production dependency advisories at this check |

There is no separate lint or TypeScript typecheck command in this JavaScript repository. These were not claimed as passes. Tests use fixture identities/providers and real local workerd/R2 where stated. They do not prove production registration/payment, OAuth, music-provider availability, live account RLS configuration or authenticated production acceptance.

The original Logika PDF was not available in this task, so that optional original-file case remains explicitly skipped. Normal/persistent profiles with old/poisoned caches, fresh profiles, failed worker assets, invalid bytes/authentication, actual offline text highlights, navigation and zoom were tested using controlled PDFs. A synthetic JPX scan proves nonblank pixels, matching WASM use and pinned JS fallback under a WASM outage. No physical Android/iOS test is claimed.

### Large PDF measurement

Isolated Chromium 154 on Linux, network disabled after OPFS/runtime preparation. First-page and page-2 completed-render measurements, five samples each:

| Profile | First page median / max | Next page median / max |
|---|---:|---:|
| Fresh browser context/worker | 743 / 781 ms | 638 / 656 ms |
| Repeated open in one context | 661 / 897 ms | 612 / 642 ms |

The five repeated opens read 7,910,620 bytes in 55 local file slices, not the full 112.5 MB book per open. The authorized PDF and its private URL are excluded from Git. These are laboratory measurements, not a latency guarantee for the Founder's phone or every PDF.

### Login measurement

Same local gzip/resource-timing fixture, six seconds after DOMContentLoaded, fresh contexts:

| Viewport | Baseline resource count / encoded body | Candidate |
|---|---:|---:|
| 390 × 844 | 208 / 4,284,295 bytes | 201 / 1,543,093 bytes |
| 1366 × 844 | 208 / 4,333,135 bytes | 201 / 1,592,155 bytes |

No horizontal overflow or page error occurred in these profiles. The butterfly request was absent at login and its original image loaded after Learning activation. These local comparisons are separate from the earlier production audit measurements.

## Test-contract reconciliation

The original official audit had 14 failures; the final official suite has none. Opaque fake OAuth upstream tokens in workerd fixtures were replaced by bounded fixture JWTs, without removing auth checks. Learning tests now exercise the approved scoped direct-curation contract and still assert stale-source rejection, live role revocation and metadata preservation. The obsolete remote Finance pairing tests now cover the active productivity pairing/review/encrypted-sharing protocol; independent server Finance tests still cover owner isolation, duplicate/stale writes, restart and period operations. Its default Treasury fixture is explicitly Budget and checks that setting the default succeeded.

Readiness stubs implement the actual DOM/events; transport tests distinguish server Notes from legacy adapters. Memory tests use their own fixed date instead of depending on wall-clock time. Ami instrumentation follows the current Worker export, and historical reader/cache/version assertions were updated without dropping sandbox, source validation, lazy import or private-cache exclusions. Planning tests retain historical schema checks while asserting the current server-domain contract. No failing official case was silently removed or skipped.

## Deployment handoff

Use **Windows PowerShell 7 and Wrangler on `D:\arbor-vitae`**, not GitHub Actions. All task commits use `[skip ci]`. Keep npm/TEMP/TMP/Playwright/node-gyp/XDG/Wrangler logs on D. Dependencies did not change; use `npm.cmd ci` only if the installed locked dependencies are not suitable.

1. Fetch/fast-forward the exact reviewed candidate, after confirming branch, origin and a clean worktree.
2. Run `scripts/Read-ArborProduction.ps1`. It is read-only, takes an existing environment token or `Read-Host -AsSecureString`, and outputs version/deployment/source/build, binding names and schedules without token values. The last 059 management Version ID/source still need reconciliation from the Founder's terminal.
3. After reviewing that receipt, pass its exact version/source explicitly to `Deploy-ArborFinal.ps1 -VerifyOnly`, then to deployment. The stale 058 default guard was removed. Empty guards, missing Notes wrapping secret, partial Shared Cloud, traffic/settings/source races, stale/mistyped assets and mismatched CSP are rejected.
4. Deployment uses `--keep-vars`, preserves existing bindings/secrets and all three crons, prepares/verifies the pinned runtime, runs source/security/Notes/Finance gates, performs a dry-run, deploys, then checks active version/source/traffic and all listed public assets.
5. Record the new Version ID and deployment receipt. Accept production with test accounts: save/read/relogin/device-two Notes, old locked-row coexistence, Recovery Key rotation, stale confirmation, ordinary-Chrome large/offline PDF with highlights, login/portal/Learning/Finance themes. Asset hashes alone are not functional acceptance.

## Compatible rollback

Do **not** blindly roll the entire Worker back to 059 after `sv2` Notes have been written. That code cannot serve the new encrypted Note format.

For a WASM compatibility regression, use the reviewable one-line [JS fallback patch](patches/PDF_WASM_FALLBACK_060.patch). It disables WASM in the existing renderer while keeping the canonical JS decoder, 060 cache/recovery protocol, offline documents and all Notes APIs/keys. The fallback was applied in an isolated worktree and passed two selected real browser tests (nonblank JPX decode and actual offline highlights), plus 14 Notes/session/security/workerd/browser tests. No fallback was deployed.

Operational sequence when this fallback is actually needed: read the current production receipt; ensure clean expected branch; `git apply --check` then `git apply` the patch; run relevant tests, commit and push with `[skip ci]`; deploy through the same guarded PowerShell workflow using that receipt; verify the new source/Cloudflare Version ID and assets. The source commit and Cloudflare Version ID distinguish the fallback deployment within the compatible 060 build family. It trades decoding speed for compatibility. Never rotate keys or reset user storage as a rollback step. Other critical regressions require a compatible forward fix retaining `sv2` support.

## Scoped delivery gate

- **Hard Gate PASS:** no new product imagery, navigation, visual theme or fabricated claims; existing chosen assets retained. Browser checks cover login overflow, Notes save/edit/read, locked-row behavior and offline highlights.
- **Purpose Gate PASS:** changes address reproduced key/session/work/IO failures. No decorative effect or UI redesign was added.
- **Liveliness PASS:** approved identity retained; ENERGY/RHYTHM/MOTION 1/1/1. Existing motion/reduced-motion behavior was not redesigned.
- **Craftsmanship PASS:** native owners/writers and permission checks retained; error/empty/loading states and keyboard controls remain; runtime build/hash/source/deploy guards and the compatible fallback were exercised. Physical-device and authenticated production acceptance remain explicit pending checks.

Detailed sanitized results are in [STABILIZATION_060_EVIDENCE.json](STABILIZATION_060_EVIDENCE.json). Raw local logs remain outside Git under `/workspace/.cache/stabilization060`; no production key, token, plaintext Note, private book or private Drive URL is included in this checkpoint.
