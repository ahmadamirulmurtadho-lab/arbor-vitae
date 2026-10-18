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

`scripts/Deploy-ArborFinal.ps1` now defaults to the verified production version and source commit above. These are explicit pins, not values automatically accepted from the current production state. Both ordinary deployment and `-VerifyOnly` require the expected version at 100% traffic and its matching source-message metadata. Another version, mismatched metadata, split traffic, wrong Cloudflare account or configured cron drift stops the script.

Deployment additionally requires the named feature branch, a clean committed worktree, the expected production source commit as an ancestor and an exact remote branch head. Both source suites run before the dry-run. The script rechecks deployment identity, complete settings/binding snapshots and cron immediately before Wrangler.

After Wrangler returns, it requires a different deployment and version at 100% traffic with source metadata matching the release commit. All settings/binding/secret-name records and cron must match the pre-deployment snapshot. Public smoke requests reject redirects, and downloaded reader, catalog, highlights and PDF.js assets must match local SHA-256 hashes. A final deployment read detects production changes during asset checks. Temporary asset files are created in the session temp directory and removed afterward. Original session temp/cache/proxy-mode variables are restored.

The final output explicitly limits success to deployment and assets. Provider authorization, PDF byte validation and authenticated browser rendering are separate acceptance evidence and cannot be inferred from an asset hash or upload.

## Validation of this change

- `pwsh -NoProfile -File tests/DEPLOY_ARBOR_FINAL_047.ps1`: 20 controlled cases, including read-only success, expected release success, version/source/traffic mismatch, cron drift, dirty/failed worktree inspection, wrong branch, missing ancestry, test failure, concurrent production/settings changes, unchanged active deployment, post-deploy source/binding/cron mismatch, stale assets and a deployment change during asset verification. Cloudflare, Git and Wrangler are mocked; the harness performs no real deployment.
- The existing 15 source/shared-cloud fixture tests pass in the cloud checkout.
- Production-config Wrangler dry-run passes in the cloud checkout.
- Windows execution of the updated script remains pending. No deployment of this checkpoint has been attempted.

Anti-slop delivery gate for this change:

- Scope PASS: only the deployment script, its controlled test harness and this evidence document change; application UI/runtime, Finance, authentication, annotations, storage configuration and workflows are untouched.
- R-35 PASS for executable script verification: the 20 deployment cases, 15 source cases and production dry-run pass. Browser/theme/keyboard checks are not applicable to these changes and were not rerun.
- R-36/R-38 PASS: supplied production evidence, controlled fixtures, build results and unverified provider/browser behavior are explicitly distinguished.
- R-31 PASS: version/source pins protect the reconciled production baseline; repeated API reads detect concurrent changes; content hashes verify assets independently of upload completion. No decorative comments, UI assets or navigation were introduced.

## Provider work still required

Inspect existing app registrations before creating credentials or changing tenant permissions. Provider tokens must be separate from Arbor and Cloudflare credentials, use delegated authorization bound to the Arbor account, remain encrypted server-side and support refresh and revocation. Private catalog entries and PDF reads must be account/connection-aware, including permission checks before cached metadata or bytes are returned.

Microsoft's current [shared-item API](https://learn.microsoft.com/en-us/graph/api/shares-get?view=graph-rest-1.0) documents delegated `Files.ReadWrite` as its least-privileged permission and describes permission-changing redemption headers. Therefore a scanner must not silently request write scopes or redeem shares to make enumeration work. The [drive-item children API](https://learn.microsoft.com/en-us/graph/api/driveitem-list-children?view=graph-rest-1.0) supports delegated read permissions with a known drive/item locator. Confirm the actual source shape, tenant consent policy and appropriate read-only resolver before selecting the provider contract. [Selected permissions](https://learn.microsoft.com/en-us/graph/permissions-selected-overview) also require explicit resource grants; those grants must not be invented or widened automatically.

No OAuth callback is implemented by this checkpoint, so no redirect URI or new secret should be configured from this document alone. Keep `AV_SHARED_CLOUD_ENABLED` absent/off until the outstanding provider, private-access, scanner, UI and actual-reader acceptance requirements are complete. The authorized SharePoint PDF must render in the existing reader with the correct account before claiming completion.
