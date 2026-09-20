# AMI_OWNER_LIBRARY_RUNTIME_001B — QA Report

Date: 2026-08-25

## Deterministic Integration QA
- New runtime harness: **51/51 PASS**.
- Worker locator/citation harness: **8/8 PASS**.
- Canonical new-source text parity: **237/237 sources PASS**.
- Canonical new units text parity: **43,224/43,224 PASS**.
- Canonical new text characters: **81,037,680 exact PASS**.
- Existing JSON_001–007 shards: **1,526/1,526 byte-identical PASS**.
- Term buckets integrity: **64/64 PASS**.
- Runtime manifest SHA-256 integrity: **PASS**.
- Production JS/MJS syntax: **99/99 PASS**.

## New Source Retrieval / Citation Checks
PASS cases include:
- Robbins: verified printed page + PDF trace.
- Speroff: explicit PDF locator and explicit statement that printed pagination is not verified.
- Ward/Milledge/West: verified printed page + PDF trace.
- Kaplan & Sadock: mapped printed page + PDF trace.
- ADAM1 PowerPoint source: slide locator.
- ADAM2 teaching PowerPoint source: slide locator.
- `/CnD` expanded retrieval uses newly integrated Owner Library sources.

## Related Regression
- AMI-CMD-001 behavior: **47/48**, with the only failure being its historical cache-version assertion; functional command/router assertions PASS.
- Owner Library R2 citation-intent historical harness: **19/22**, remaining 3 failures are historical version/cache assertions; citation grouping behavior PASS.
- AMI_SOURCE_CONTEXT_001: **24/26**, only historical cache marker assertions FAIL.
- AMI_MEDLINEPLUS_001B: **25/27**, failures are historical wiring/cache string expectations already superseded before this library update.
- PRIV-AI-001: **71/72**, only historical Ami-chat cache regex FAIL.
- AI_PROVIDER_ROUTER_001D: **82/82 PASS**.
- COMP-UX-004: **32/32 PASS**.
- PAY-RETENTION-001D: **47/47 PASS**.
- UX-MAINT-002: **93/93 PASS**.

## Not Run / Not Claimed PASS
- Live browser retrieval against deployed assets.
- Real Cloudflare Worker static asset serving.
- Wrangler dry-run / deployment.
- Provider response quality using the expanded corpus in production.

## Result
**LOCAL STATIC / TARGETED OWNER-LIBRARY QA PASS.** Live Worker/browser/provider QA remains required before production PASS.
