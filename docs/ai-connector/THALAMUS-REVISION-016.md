# Thalamus connector revision and save receipts

The production catalog contained 117 resources and returned `revision: null` before its first save. The legacy save tool requires a string and compared it strictly with that null value, rejecting the valid initial empty-string revision as `native_revision_changed`. The automatic link tool forwarded null to a native endpoint requiring a string. In addition, native saves return the whole catalog (approximately 139 KB at inspection), exceeding the connector's 32 KB response bound and potentially reporting uncertainty after a successful native write. The former 120-resource cap left only three slots for the reported 17 candidates.

Catalog reads now expose an empty string before the first save, including legacy stored null values. This is read normalization; existing catalog contents are not rewritten on read. The legacy tool accepts that exact initial value, while stale nonempty revisions are still rejected. Automatic link creation forwards a string revision obtained from its current native snapshot.

Thalamus snapshot/save parsing uses the existing catalog-read bound of 4 MiB, without raising bounds for unrelated administrator operations. Successful mutation receipts contain only the persisted `resource` and `catalog_revision`, keeping durable idempotency receipts compact. The native application API still returns the complete catalog. URL/category validation, curator permissions, audit entries and existing verification history remain.

At the Founder's explicit revision, the fixed source-count ceiling is removed entirely. Favorites are no longer truncated to the old resource cap or rejected by a 2,000-item output schema. URL/category validation and bounded network-response parsing remain. Regression exercises the actual MCP and native Worker handlers using the real 117-resource seed catalog: initial save, repeated request ID, stale revision rejection, 17 sequential additions (134 total), readback, edit with the current revision, retained categories and every original resource. It also covers legacy null normalization, durable save/read of 2,305 resources and retaining 2,306 favorite IDs. These numbers are test sizes, not new limits. All fixture additions stay in test storage.

The pasted list is a failure report, not proof that any of its sources was saved or verified. This repair does not claim 17 production additions. Production deployment and read/write verification are recorded after release below.

## Release evidence

- Deployed through PowerShell/Wrangler with `--keep-vars` on 17 October 2026 at 10:48 WIB: version `6eed07b0-e92c-4fb5-8ad0-c09e14bb1a8b`, deployment `4b2a630f-ea3c-4307-98e3-2d99ce174036`, 100% traffic.
- All 30 bindings match the preceding version `27cf6459-4ef9-4e7b-87eb-0343c7da7c91`; all three scheduled triggers remain. No frontend asset changed in this release.
- Core 56/56, Learning 19/19 and browser 6/6 passed. Browser checks use desktop and Android emulation; no physical Android result is claimed.
- Before deployment, a real plugin catalog read confirmed 117 resources, `revision: null` and curator access. After deployment, the connector host required reauthentication before invoking another catalog read. No production save was performed or claimed; production end-to-end plugin write verification remains blocked by that expired connection. Native Worker/MCP integration writes and readback passed in isolated tests.
- Public runtime and OAuth discovery return HTTP 200; anonymous Thalamus catalog and MCP requests return 401.

## Delivery gate

Backend and plugin-contract repair only; no visual redesign, new theme, animation or user navigation. Existing curator permissions, source validation and audit behavior remain. Fixture source counts and deployment evidence are recorded accurately; unavailable production write verification is explicit. Founder direction to remove the resource-count ceiling takes precedence over the previous fixed cap. Existing data and favorites are exercised by regression checks.
