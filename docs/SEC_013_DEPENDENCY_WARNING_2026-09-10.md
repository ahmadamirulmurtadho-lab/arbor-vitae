# SEC-013-DEP-001 — Known Upstream Development-Tool Dependency Warning

**Date:** 2026-09-10  
**Product:** ACMS v1.6.0-alpha5  
**Work package:** MEDIA-VOICE-IMPORT-CORRECTIVE-013  
**Status:** DOCUMENTED / NO FORCED OVERRIDE / FOUNDER-ACCEPTED FOR RC CONTINUATION  
**Production exposure:** NOT CONFIRMED  

## Evidence

Founder-machine `npm ci` for Stage 013D completed successfully but reported:

`3 high severity vulnerabilities`

The locked development-tool chain is:

`wrangler 4.126.0 → miniflare 5.20260825.0-alpha → sharp 0.35.2`

Prior dependency triage established a current High advisory affecting the transitive `sharp` version used by the official Wrangler/Miniflare chain. The package is not directly declared as an ACMS application runtime dependency.

## Founder decision

On 2026-09-10 the Founder instructed:

> Catat warning-nya, jangan override dependency Cloudflare secara paksa, lalu lanjutkan finalisasi Marathon 013.

Therefore:
- do not add npm `overrides` merely to force a green audit;
- do not mutate the Cloudflare-supported dependency graph without a separate future decision;
- preserve the warning as release provenance;
- continue Final 013 RC preparation;
- do not mislabel this warning as a confirmed deployed ACMS exploit.

## Integrity proof

Stage 013D and Final 013 RC use the same dependency files:

- `package.json` SHA-256: `a7281cdbcbee912c5244b761333b47f4fd041953b0db4487e65013f14f39e2f8`
- `package-lock.json` SHA-256: `6648333e3b4cbb00d88d4b817e9159f92e893c399f0bcfe79e1a09f7ac6a727d`

No dependency override was introduced.

## Risk classification

- **Confirmed:** an upstream development-tool warning exists in the locked dependency graph.
- **Not confirmed:** exploitability in the deployed ACMS Cloudflare Worker runtime.
- **Operational response:** monitor upstream Wrangler/Miniflare updates and revisit when Cloudflare moves to a patched graph or if evidence shows production exposure.

## Rollback

No dependency rollback is required because no dependency mutation was made.
