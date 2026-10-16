# Marathon checkpoint, 16 October 2026

Production was deployed from the preserved `feat/arbor-ai-connector` checkout, resuming baseline `54b8f60`. Founder checkpoints were used; dependencies were not reinstalled, branches were not reset and production keys were not generated or rotated. Production configuration and the first activation were committed as `3c0471f`. Current IDs and evidence are in PRODUCTION-DEPLOYMENT-2026-10-16.md and PRODUCTION-VALIDATION-2026-10-16.json.

## Capability status

| Module | Implemented / locally tested | Deployed / hosted evidence | Remaining |
| --- | --- | --- | --- |
| Encephalon user | Existing native catalog plus search and book details, labels and native permission metadata | Production source deployed; anonymous endpoint health checked | Real-user visible/owned-book checks; reading/binary and offline state remain native |
| Encephalon admin | Role-checked source availability; confirmed Drive-book creation, ready-upload publication, metadata/source update, cover removal and single-book deletion | Typed adapters deployed; confirmation/revision/role cases passed fixtures | Real curator execution; actual multipart bytes/custom cover picker remain native UI; no invented visibility/ownership endpoint |
| Telencephalon | MODULE_NOT_FOUND / NEEDS_FOUNDER_CLARIFICATION after product source/docs/route search | No module or tools invented | Founder identification of the intended module |
| Thalamus | Catalog/favorites plus confirmed one-resource curation preserving unrelated catalog and verification history | Adapters deployed; revision/native dispatch contract tested locally | Real-user curator/consent checks; other catalog operations remain native |
| Finance read | Explicit device pairing, canonical current-period query/lists/planning; optional separate bounded query-summary share | Bridge/UI deployed; fixture browser and native query/readiness tests passed | Real account pairing and actual ledger/RLS test; full datasets/charts/exports are not all remotely adapted |
| Finance write | 14 typed canonical write descriptors and review/nonce/lease/idempotency/revocation; reconciliation is a native handoff | Code deployed; fixture state/handler tests and SQLite restart/concurrency passed | Hosted writes with legitimate test data; external native writers retain existing concurrency limits |
| System Maintainer | Existing account/payment reads and eight confirmed actions preserved; new Learning scope does not expand old grants | Existing regressions passed | Real account unlock/action and revoked-role hosted cases |

There are 60 reviewed descriptors (28 original + 9 Learning + 23 device/pairing). A descriptor being deployed does not prove an authenticated native operation works. Individual schema/permission/risk/confirmation/handler/status metadata are attached to discovery; inventory does not automatically enable arbitrary routes or new functions.

## QA and boundaries

- Before expansion the verified baseline was 37 core tests. The final core suite executed 53 tests, all passed; three fixture browser tests passed on the final source.
- Subsequent targeted checks: four staging-asset tests including isolated CSP passed; ten device/readiness/browser tests passed after adding failed/incomplete data-loading and account-switch protection (these overlap earlier device tests). Test commands now also include the new readiness case.
- Production build passed. Production HTTPS metadata/issuer/resource, anonymous challenge, DCR, pending/denial state/issuer binding, assets and binding preservation are checked by scripts/check-ai-connector-production.py.
- Hosted browser uses the official environment CA and inherited proxy in a disposable local container; no TLS or proxy bypass. Its production test covers anonymous login/review UI and does not log in as the owner.
- Diagnostics found and fixed the initially hidden device launcher. Two later harness failures were distinguished from product failures: static HTML canonical redirect handling and an ambiguous selector among seven native dialogs; a Playwright API request that ignored the session proxy was replaced by normal browser fetch.
- Staging's inherited production CSP had the wrong Neon destination. The dedicated staging asset adapter now permits its own Neon host and removes the production destination, preserving all other CSP directives. Native signup still requires a staging Auth admin binding absent from that Worker; accounts are not copied from production. Use the production app for an existing production account.
- No full schema installer, SQL/RLS change, production user-data test, paid-plan change or payment-method update was executed.

## External steps

Real hosted OAuth approval, multi-account data isolation, device writes and administrator execution need legitimate account sessions/test data. No passwords, unlock tokens or reviewer credentials should be supplied in chat. An authenticated ChatGPT management/connection/submission tool is unavailable here. The current official connection guide was fetched; use the production HTTPS MCP URL with OAuth through the account's actual Plugins/custom MCP UI.

Publisher/support/Indonesia/external mixed access metadata remains owner-supplied. Platform identity verification, adopted legal policies, secure reviewer accounts, portal packaging/schema validation and payment-policy eligibility are outstanding. The documented OpenAI MCP extension is still rejected by the generic portable MCP schema; no portal validation is claimed. The 60-tool private engineering deployment is not an approved public listing. No submission ID, approval or publication exists.
