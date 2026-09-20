# AI Maintainer AM1 QA

## Status
**STATIC PASS / RUNTIME PENDING**

## Verified
- JS syntax: worker/index.js PASS
- JS syntax: public/assets/app.js PASS
- JS syntax: public/assets/ai-maintainer-companion-map.js PASS
- Registry integrity assumption: 69 records, 62 active
- Browser provider aliases: 62
- Worker Gemini tools: 62
- Browser ↔ Worker contract drift: none
- Fifi local fallback routing detected
- Fafa provider-dependent routing detected
- Maintainer endpoint has no Companion tool list / mutation executor
- Founder gate requires ACMS_FOUNDER_USER_ID
- Existing BUG_COMP_004 follow-up harness PASS

## Runtime pending
- Wrangler dry-run was not completed in this workspace because npm dependency installation did not finish before the tool timeout. Do not treat AM1 as deployed/runtime-PASS yet.
- Before deployment: set ACMS_FOUNDER_USER_ID and run scripts/03_WRANGLER_DRY_RUN.ps1, then deploy preview and execute Founder audit from Settings.

## Release rule
R12 remains the known deployed parent. AM1 is a candidate layered on top of R12 until preview runtime QA passes.
