# Thalamus source titles 045

Founder asks for separate Linktree and Google Drive resources with their platform names visible in the titles, and collection names matching their contents.

Baseline/rollback: main `a31a77a661d55c4afd461491f74def652cc36925`, Cloudflare `86b35124-0278-4fa3-9631-362f5089d37a`. Branch `fix/thalamus-source-titles-045`.

Prepared: rename the existing stable `bantu-maba` seed to `Linktree - Bantu Maba`. Existing stored catalogs receive the same correction only for the exact legacy ID, URL and original name; different curator titles, publication state and favorites are preserved. No duplicate Linktree entry and no catalog version bump or unrelated migration.

Validation: focused Thalamus/catalog/consent server tests 24/24 PASS, including new seed and legacy title correction, unchanged publication state, idempotence, preserved custom curator titles and stable favorite ID. Worker syntax and diff whitespace checks PASS. No browser deployment test is claimed for this candidate.

Required input: the Google Drive collection URL has not been provided in the available catalog/original package. Founder was asked for the exact link. Do not invent a Drive destination, reuse the Linktree URL under a Drive label or import unknown third-party files. The unrelated audio/browser kit is outside this request.

Runtime status: candidate only; neither this rename nor a Drive addition has been deployed. Drive is not added. No production data was changed. Next: obtain the Drive link and an accurate collection title; validate safely without logging private locators or reading private PDF contents, add a separate stable resource, run focused catalog/permission/favorite checks, then complete the authorized release via PowerShell. C: remains full; the working copy is in the permitted D: folder.

## Founder supplied complete inventory

The later Founder message provides 25 Linktree and two Google Drive public catalog destinations. It supersedes the missing-input checkpoint above. All 27 are now included, with 26 new stable IDs; Adam Alauddin reuses `bantu-maba` and its favorites. Titles start with `Linktree -` or `Google Drive -`, with the user-supplied collection name. Total default catalog: 117 resources, 112 published. None of the previous 91 IDs/URLs are removed; unrelated curator titles and unpublication remain intact. First 12 priority Linktree sources are marked featured when newly seeded; existing Bantu Maba curation is preserved.

The new inventory is in `worker/thalamus-sources-045.json`. User-supplied shared-folder URLs are intentionally configured public catalog destinations, not private Reader document locators. Evidence includes safe names/hosts/status only; no folder identifiers, source documents, PDF text or screenshots. Mxgic Malfoy records the Founder-supplied UNEJ-account limitation. Other new entries use unverified access labels. New listing approval is narrowly limited to exact inventory ID + URL; it does not assert content/affiliation/licensing verification or permit arbitrary pending entries to publish. No remote content is mirrored or downloaded automatically, no iframe allowlist or CSP is relaxed.

Focused tests: 27/27 server tests PASS, including complete 25+2 coverage, exact titles/URLs, original-resource preservation, idempotence, custom curator titles, unpublish persistence, favorites/account isolation and rejection of ID/URL substitutions. Count assertions were updated from 91/86 to 117/112 because of the 26 approved additions, without dropping security assertions. Browser coverage now checks 25 Linktree and two Drive search results and honest unverified detail labels. HEAD-only link checks, browser/configuration/build checks and deployment are the next milestone; no successful destination content/device/production test is claimed yet.

## Validated combined candidate

- HEAD-only destination evidence: [THALAMUS_SOURCES_045_headers.json](evidence/THALAMUS_SOURCES_045_headers.json), 26 HTTP-reachable / one INCONCLUSIVE (Database IKP 1 timed out). These checks establish response status only, not the availability or rights of linked materials. All 27 Founder-requested listings are retained.
- Thalamus browser PASS: all 25 Linktree and two Google Drive results, honest detail disclosure, favorites, search/filters, admin, offline cache, 320/360/390/768/1280 widths, 200% text and existing internal/external browsing behavior. A stale admin-option count was corrected from 92 to 118 (117 entries plus its existing empty option); assertion retained.
- Consent readability regression PASS: 18 theme/mode/width combinations, minimum text/action contrast 6.36:1 and 200% text reflow. No consent styling/terms or acceptance behavior is changed in 045.
- Workflow configuration harness 17/17 PASS; Worker production build and Wrangler dry-run PASS (1400.01 KiB, gzip 283.35 KiB). PDF.js stays pinned to 5.6.205 and its decoder checksum is unchanged. No optional full-regression campaign or physical APK/source-content verification is claimed.
- Security/data boundary: exact ID+URL publication approval only; unrelated pending records still cannot publish. Existing `learning.manage`, account favorites, entitlement/consent, root CSP, embedding allowlist, DB/RLS/Auth and Cloudflare secrets/configuration remain unchanged. No server customer data was mutated during tests.
- Delivery gate for this metadata-only scope: Hard Gate PASS (existing responsive browser, real supplied names, explicit access uncertainty, actual link checks); Purpose Gate PASS (platform words distinguish the requested source types); Liveliness PASS (existing identity and layout retained; ENERGY 1 / RHYTHM 1 / MOTION 1 unchanged); Craftsmanship PASS (idempotence, curator/favorite preservation, precise evidence and limits).

Next exact action: commit/push the combined candidate to PR #98, mark ready, merge expected head after baseline check, verify exact main tree, repeat release dry-run and deploy through PowerShell; record active Worker/deployment IDs, binding equality and sanitized public verification in the PR. Founder performs final use/access QA; never claim that all third-party documents are readable merely because the links are listed.
