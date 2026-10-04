# Reader 039 security and compatibility review

Reviewed 2026-10-04. PDF.js remains pinned to 5.6.205. No CSP relaxation, runtime upgrade, auth change, secret change, database migration or RLS change was made.

## Upstream facts and deployed mitigation

[Mozilla GHSA-hq66-cqwq-w95j](https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j), CVE-2026-16633, describes arbitrary JavaScript execution when scripting is enabled and CSP does not disallow the attack. Version 5.6.205 is within the affected version range; patched version is 6.2.108. The advisory documents disabling scripting or applying CSP as workarounds.

The live app HEAD response was HTTP 200 and carried `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, and same-origin worker restrictions. Neither unsafe-eval nor wasm-unsafe-eval is enabled. Repository `public/_headers` matches the restriction. The custom Reader invokes document/page APIs, with no PDFScriptingManager, scripting viewer or pdf.sandbox runtime bundled. The existing strict CSP provides the upstream-documented mitigation; this is not a claim that 5.6.205 is patched. A future controlled upgrade should verify scripting behavior and rerun every Reader gate. [Upstream releases](https://github.com/mozilla/pdf.js/releases) list 6.4.299 as the current release, including major-version compatibility changes since the pin.

The build fetches pinned module/worker files and serves them from the same origin. It currently does not bundle optional CMaps, standard-font data or WASM decoder resources. No resources were enabled on speculation.

`npm audit` found four high-severity entries in the existing development dependency chain (Wrangler/Miniflare through sharp and undici). The dependency lockfile is unchanged. Those findings require a controlled development-toolchain update; they do not constitute runtime evidence of Reader failure or a production browser vulnerability.

## Issue #86 hypothesis ledger

| Hypothesis | Classification | Evidence / boundary |
| --- | --- | --- |
| Cancelled/stale render satisfies first-page opening | CONFIRMED | Deterministic forced-resize fixture reproduced premature success with no painted page; active paint waiter fixes it and repeated browser regressions pass. |
| 30 s hard render policy rejects a valid slow page | CONFIRMED | Original valid 31.5 s fixture fails at 30 s; 039B succeeds with soft/hard limits. This does not explain every historical white book. |
| 25 s stream/document-load policy prematurely cancels a valid load | CONFIRMED | A valid 31.5 s synthetic parse is cancelled twice; an authenticated Ganong experiment changing only the load deadline paints at 48789 ms without fallback. The shared 90 s opening budget then paints Ganong at 60575 ms and Advanced Trauma at 44379 ms without consent/full fetch. Policy expiry is not evidence of corrupted PDF or Cloudflare failure. |
| Structural complexity / scattered, non-linearized PDF data | INCONCLUSIVE | No structural analysis of private PDFs was exported; successful full recovery on Ganong/Advanced Trauma does not establish why initial ranges did not finish. |
| Dorland range fanout | CONTRIBUTING | A test-only fetch/read wrapper measured 2270 Range requests across two timed-out loads and 71053793 unique completed-range bytes. A direct 256 KiB range succeeds in 739 ms. This does not prove structural corruption, Worker pressure or OOM. |
| PDF.js decoder/WASM/CMaps/standard fonts/JPX | INCONCLUSIVE | First pages of controls, Ganong and Advanced Trauma paint with the pinned resources. No failing render-stage decoder trace establishes a missing resource. Whole-book compatibility is not verified. |
| Source corruption | NOT_CAUSAL for successfully rendered Ganong/Advanced Trauma first pages; otherwise INCONCLUSIVE | Both complete first-page parse/render after explicit full recovery. This does not validate every page or Dorland's source. |
| Cloudflare runtime pressure | INCONCLUSIVE | No Worker memory/CPU exception or causal HTTP failure was obtained. Browser abort telemetry occurs on successful controls too. |
| Browser memory pressure / OOM | INCONCLUSIVE | Windows device has 8 GiB installed RAM; available memory fluctuated, but no browser OOM/device pressure trace causally explains a tested opening failure. Oversized fallback stays prohibited. |
| Current PDF.js security concern | CONFIRMED affected version; mitigated configuration | Upstream advisory and restrictive live CSP verified. No inference that the advisory caused a white-book failure. |

## Privacy and database boundary

Diagnostics now use explicit code/name allowlists; unknown error strings become UNCLASSIFIED_ERROR / ERROR. Tests inject token/locator-like error metadata and verify it cannot escape through the public diagnostic. The failure matrix includes only timing, sizes, fixed outcomes and safe codes. No credentials, source locators, identity or PDF contents are saved in evidence.

No production SQL was changed. Existing ownership/source-pointer SQL regression runs against isolated synthetic PGlite fixtures and passes 30/30 assertions, including cleanup and rollback refusal when active immutable pointers exist. Auth/RLS behavior is preserved; no service-role key was introduced into frontend code.
