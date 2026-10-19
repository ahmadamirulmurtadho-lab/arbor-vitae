# Shared Cloud 047: Windows production preflight

This checkpoint strengthens deployment verification. It does not complete or activate Shared Cloud Library, implement provider OAuth, or verify a SharePoint PDF in the reader. Continue from `SHARED_CLOUD_047_CHECKPOINT.md` for the remaining library requirements.

## Evidence supplied from Windows

On 2026-10-18, the founder ran PowerShell 7 from `D:\Programs\PowerShell\7\pwsh.exe` against `D:\arbor-vitae`. The supplied terminal output records:

- A clean fast-forward from `6e37cb656f90296f2686d144530cb18bbd430231` to `ee0ff3f0af36a1d9235b603da14d14f1044afdd9` on `feat/arbor-final-implementation`.
- Node 24.19.0, Wrangler 4.151.0 and the declared top-level dependency versions. No dependency reinstall was needed.
- All 15 tests in `SHARED_CLOUD_047.mjs` and `ARBOR_FINAL_046_sources.mjs` passing, followed by a successful production-config Wrangler dry-run. These are controlled fixtures/build evidence, not live Microsoft or Google tests.
- Read-only Cloudflare API results captured at `2026-10-18T11:41:29.9258744+07:00`: Worker `mahasiswa`, deployment `19d4c061-a1d5-496a-8d01-be0e73c6acc2`, version `1d9ef91b-ffec-4412-81b5-47da038fbc43` receiving 100% traffic. The version metadata reports source `wrangler`, created at `2026-10-18T03:51:58.70451Z`, and message `Arbor final implementation 6e37cb656f90296f2686d144530cb18bbd430231`.
- Thirty binding names/types, cron expressions `* * * * *`, `17 2 * * *`, `23 * * * *`, and no `AV_SHARED_CLOUD_ENABLED` binding. This output does not expose secret values or establish namespace/bucket/value equality by itself.

The production metadata associates the active revision with the known 046 source commit. It is not a byte comparison of the deployed Worker bundle. These are founder-supplied Windows results, not Cloudflare reads made by the cloud executor. They supersede the older deployment uncertainty in the 046 implementation document for that observation time; every future release must check production again.

The founder has an authorized SharePoint folder/PDF requiring an account or organization login. Entra/Google app registration status remains unknown. No dedicated provider OAuth binding was identified in the supplied list; this does not establish that no registration exists in another system.

## Deployment script changes

`scripts/Deploy-ArborFinal.ps1` initially pinned the production version and source commit above. The 047 Windows deployment moved the pin to the b562/f21 pair recorded below. Following the subsequent verified 049 release, the defaults now pin version `93dfbd41-25a3-4a39-8928-a453e3957052` and source commit `69ffe2c4c6afaa0e95d64deb038ca1bf926a7375`; see `AI_CONNECTOR_RELIABILITY_COVERS_049_CHECKPOINT.md` for deployment evidence and remaining acceptance work. These are explicit pins, not values automatically accepted from the current production state. Ordinary deployment, `-VerifyOnly` and `-VerifyAssets` require the expected version at 100% traffic and its matching source-message metadata. Another version, mismatched metadata, split traffic, wrong Cloudflare account or configured cron drift stops the script.

Deployment additionally requires the named feature branch, a clean committed worktree, the expected production source commit as an ancestor and an exact remote branch head. Both source suites run before the dry-run. The script rechecks deployment identity, complete settings/binding snapshots and cron immediately before Wrangler.

After Wrangler returns, it requires a different deployment and version at 100% traffic with source metadata matching the release commit. All settings/binding/secret-name records and cron must match the pre-deployment snapshot. Public smoke requests reject redirects except the observed single HTTP 307 from `/copyright-report.html` to `/copyright-report` on the exact production origin, without userinfo, query or fragment. The destination must return HTTP 200 and HTML. All other public routes require HTTP 200 and their expected content types, and downloaded reader, catalog, highlights and PDF.js assets must match local SHA-256 hashes. A final deployment read detects production changes during asset checks. Temporary asset files are created in the session temp directory and removed afterward. Original session temp/cache/proxy-mode variables are restored.

`-VerifyAssets` implies read-only verification. It checks the pinned production metadata, bindings/variables/cron, public routes and reader/catalog asset hashes, then rechecks deployment identity. Release 049 adds the catalog CSS to the four original assets. It does not run source tests, invoke Wrangler, upload assets or change production. The success output names the deployed source metadata independently of the local tooling commit.

The final output explicitly limits success to deployment and assets. Provider authorization, PDF byte validation and authenticated browser rendering are separate acceptance evidence and cannot be inferred from an asset hash or upload.

## Validation of this change

- `pwsh -NoProfile -File tests/DEPLOY_ARBOR_FINAL_047.ps1`: 34 controlled cases, including read-only success, expected release success, version/source/traffic mismatch, cron drift, dirty/failed worktree inspection, wrong branch, missing ancestry, test failure, concurrent production/settings changes, unchanged active deployment, post-deploy source/binding/cron mismatch, stale assets and a deployment change during asset verification. Additional cases cover the observed canonical redirect, rejected external/HTTP/other-path/query/fragment/userinfo redirects, redirect loops, incorrect public content types, HTTP errors, and read-only asset success/failure/concurrent-deployment handling. Cloudflare, Git and Wrangler are mocked; the harness performs no real deployment.
- The existing 15 source/shared-cloud fixture tests pass in the cloud checkout.
- Production-config Wrangler dry-run passes in the cloud checkout.
- Windows execution of the redirect correction at `aaf0ab78c211d0d4e1cc3dbf366c25c7eebb48a4` and `-VerifyAssets` passed, as recorded below. The deployed source remains `f21da87`; verification did not trigger another deployment.

Anti-slop delivery gate for this change:

- Scope PASS: only the deployment script, its controlled test harness and this evidence document change; application UI/runtime, Finance, authentication, annotations, storage configuration and workflows are untouched.
- R-35 PASS for executable script verification: the 34 deployment cases pass. The 15 source cases and production dry-run passed before the tooling-only redirect correction; unchanged runtime tests were not rerun. Browser/theme/keyboard checks are not applicable to these changes and were not rerun.
- R-36/R-38 PASS: supplied production evidence, controlled fixtures, build results and unverified provider/browser behavior are explicitly distinguished.
- R-31 PASS: version/source pins protect the reconciled production baseline; repeated API reads detect concurrent changes; content hashes verify assets independently of upload completion. No decorative comments, UI assets or navigation were introduced.

## Windows deployment and completed public asset verification

The founder subsequently ran the actual deployment script through portable PowerShell and Wrangler, at commit `f21da8748c78eba03c21317d5d29894045529c91`. Supplied output records successful Worker upload and trigger deployment, unchanged cron expressions and version `b56280aa-d019-46ca-a1fe-41c46197340a`. Wrangler reported that no static assets needed uploading. This does not establish asset verification.

The script's post-deploy HTTP check then failed on a 307 response. The stricter smoke check introduced in `f21da87` rejected a legitimate extensionless canonical URL, so it stopped before the asset-hash phase. A subsequent Windows read-only check explicitly pinned the new version and `f21da87` source, and verified deployment `adbe32db-229d-4a15-a4c4-66e353aa5485`, production metadata, bindings, variables and cron without another deployment.

Independent requests from that Windows terminal returned:

| Requested route | HTTP | Location/type |
| --- | --- | --- |
| `/` | 200 | `text/html` |
| `/copyright-report.html` | 307 | `https://mahasiswa.arborvitae.workers.dev/copyright-report` |
| `/assets/arbor-pdf-highlights.js` | 200 | `text/javascript` |
| `/.well-known/oauth-protected-resource` | 200 | `application/json` |

The founder then fast-forwarded the clean Windows checkout to `aaf0ab78c211d0d4e1cc3dbf366c25c7eebb48a4` and ran `scripts/Deploy-ArborFinal.ps1 -VerifyAssets`. Supplied output confirms:

- All four public smoke routes reached HTTP 200 with their expected content types, including the canonical `/copyright-report` destination.
- SHA-256 equality with the Windows checkout for `arbor-pdf-highlights.js`, `arbor-library-catalog.js`, `arbor-document-reader.js` and `vendor/pdfjs/pdf.min.mjs`. The output reports equality, not the raw digest values; no unreported hash values are inferred.
- Version `b56280aa-d019-46ca-a1fe-41c46197340a` and deployment `adbe32db-229d-4a15-a4c4-66e353aa5485` remained active through the final deployment check. Source-message metadata matches `f21da8748c78eba03c21317d5d29894045529c91`.
- Existing Worker bindings, variables and cron passed verification. The preceding deployment had also passed the full before/after binding/variable/secret-name and cron snapshot comparisons before its original smoke-check failure. Secret values are not exposed or compared directly.
- No upload or additional deployment occurred during this verification. Windows tooling commit `aaf0ab7` is distinct from the deployed source metadata `f21da87`.

Deployment and public-asset verification are complete for this observed version. This is founder-supplied Windows terminal evidence, not a direct cloud-executor verification or authenticated-user regression. Public requests from the cloud executor encountered Cloudflare 1010/HTTP 403 and do not replace Windows verification. The deployment defaults remain explicit pins to this verified version/source and must be reconciled again if production changes.

The founder explicitly chose deployment first and deferred live provider/SharePoint testing. Shared Cloud remains disabled; OAuth, account-scoped private-source access, full scanner/reader integration and real SharePoint rendering remain incomplete. No provider success or completed Shared Cloud release is claimed.

## Provider work still required

Inspect existing app registrations before creating credentials or changing tenant permissions. Provider tokens must be separate from Arbor and Cloudflare credentials, use delegated authorization bound to the Arbor account, remain encrypted server-side and support refresh and revocation. Private catalog entries and PDF reads must be account/connection-aware, including permission checks before cached metadata or bytes are returned.

Microsoft's current [shared-item API](https://learn.microsoft.com/en-us/graph/api/shares-get?view=graph-rest-1.0) documents delegated `Files.ReadWrite` as its least-privileged permission and describes permission-changing redemption headers. Therefore a scanner must not silently request write scopes or redeem shares to make enumeration work. The [drive-item children API](https://learn.microsoft.com/en-us/graph/api/driveitem-list-children?view=graph-rest-1.0) supports delegated read permissions with a known drive/item locator. Confirm the actual source shape, tenant consent policy and appropriate read-only resolver before selecting the provider contract. [Selected permissions](https://learn.microsoft.com/en-us/graph/permissions-selected-overview) also require explicit resource grants; those grants must not be invented or widened automatically.

No OAuth callback is implemented by this checkpoint, so no redirect URI or new secret should be configured from this document alone. Keep `AV_SHARED_CLOUD_ENABLED` absent/off until the outstanding provider, private-access, scanner, UI and actual-reader acceptance requirements are complete. The authorized SharePoint PDF must render in the existing reader with the correct account before claiming completion.
