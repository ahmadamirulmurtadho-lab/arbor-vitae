# START HERE — BUG-COMP-004 FIFI FOLLOW-UP FIX

This package is a narrow corrective on top of the exact M4A deploy-ready parent already deployed by the Founder.

Runtime acceptance target:
1. Ask Fifi: `Berapa saldo saya saat ini? Sebutkan sumber informasinya dari ACMS.`
2. If Fifi lists multiple Treasury choices, reply only `stockbit`.
3. Fifi must return the stockbit balance and explicitly state that the source is ACMS runtime Treasury data.
4. Fifi must not fall into `Fifi belum nangkep...` triage for that bare entity reply.

Only two public runtime files changed. No Worker/Neon/Supabase/Gemini/Fafa/Recovery/R2/Wrangler configuration changed.

Recommended Founder workstation sequence from the extracted package directory:
- `npm install`
- `npx.cmd wrangler deploy --dry-run`
- review output
- `npx.cmd wrangler deploy`

If applying the small PATCH ZIP instead of the full package, extract it over the existing M4A deploy folder and allow overwrite of the two files, then run the dry-run/deploy commands from that existing folder. Existing `node_modules` can remain.

Rollback: redeploy the exact parent package SHA-256 `2d787320c6899b893fbda30e0d67f33d3bb8332a542922513ac3d499a5e2a2e5`.
