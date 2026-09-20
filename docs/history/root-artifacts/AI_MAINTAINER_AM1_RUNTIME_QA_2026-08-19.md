# AI Maintainer AM1 — Runtime QA

Date: 2026-08-19
Candidate: `ACMS_R12_AM1_AI_MAINTAINER_COMPANION_MAPPER_CANDIDATE_2026-08-19.zip`

## Verdict

**RUNTIME HARNESS PASS — 12/12**

Cloudflare Wrangler `dev` / `deploy --dry-run` remains **NOT RUN in this QA sandbox** because dependency installation timed out. This limitation does not convert the executable harness into a Cloudflare-edge PASS.

## Runtime harness evidence

The QA harness executed the actual browser capability registry, actual AM1 mapper, and actual Worker default `fetch()` export. Only external Supabase Auth and Gemini network responses were mocked.

1. Static asset route boots through Worker export — PASS
2. `/api/maintainer-status` rejects POST — PASS
3. Missing `ACMS_FOUNDER_USER_ID` fails closed — PASS
4. Cross-origin request denied before auth — PASS
5. Missing Bearer token denied — PASS
6. Authenticated non-Founder denied — PASS
7. Founder status authorized; reports `read_only_companion_mapper` — PASS
8. Invalid audit snapshot rejected — PASS
9. Valid snapshot produces aligned Worker/browser contract — PASS
10. Gemini Maintainer payload contains no `tools` field — PASS
11. Evidence policy keeps source declaration separate from runtime proof — PASS
12. Fifi/Fafa availability paths remain differentiated — PASS

## Capability map evidence

- Registry records: 69
- Active capabilities: 62
- Browser provider aliases: 62
- Worker tool contracts: 62
- Browser ↔ Worker drift: 0 / 0
- Contract aligned: PASS
- Fifi local fallback: YES
- Fafa local fallback: NO
- Fafa provider-dependent: YES

## Security/read-only evidence

AM1 Founder access is fail-closed. A missing Founder ID returns server configuration failure; missing token is denied; a valid non-Founder user is denied; foreign Origin is denied. The successful Maintainer Gemini request contains no Companion tool list. Therefore AM1 has no model tool-execution path in this implementation.

## Regression

- `tests/ai_maintainer_am1_static_harness.mjs`: PASS
- `tests/BUG_COMP_004_followup_harness.mjs`: **7/7 PASS**

## Release interpretation

AM1 can be promoted from `STATIC PASS / RUNTIME PENDING` to:

**EXECUTABLE RUNTIME HARNESS PASS / CLOUDFLARE EDGE RUNTIME PENDING**

Do not label it full production runtime PASS until the same candidate is tested with Wrangler/Cloudflare using the real configured bindings and Founder account.
