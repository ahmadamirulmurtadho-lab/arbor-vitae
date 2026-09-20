# BUG-COMP-004 — Fifi Bare-Entity Follow-up Context Corrective QA

Date: 2026-08-18
Candidate: M4A-FIFI-FOLLOWUP-R1
Parent deploy package SHA-256: `2d787320c6899b893fbda30e0d67f33d3bb8332a542922513ac3d499a5e2a2e5`
Parent deployed Worker version observed from Founder terminal: `94315335-f609-4ce9-a27a-118e36b48387`
Status: LOCAL CORRECTIVE QA PASS / NOT DEPLOYED / REAL BROWSER RETEST NOT YET RUN / NOT BASELINE

## Founder runtime evidence
Fifi correctly recognized a balance request and listed runtime Treasury choices (`stockbit`, `SEC DELETE PROBE`). When the Founder replied only `stockbit`, Fifi lost the finance clarification context and fell into unknown triage.

## Root cause
The Generic Fifi integration had no dedicated session-only state for a pending balance-account clarification. A bare entity name did not carry enough language markers to be inherited as `finance_balance`, so it was reclassified as a new general turn.

## Corrective scope
Modified only:
- `public/assets/companion-fifi-generic-engine.js`
- `public/assets/companion-finance-query.js`

Behavior added:
- pending Treasury clarification for balance reads is session-only;
- exact unique Treasury name, unique partial Treasury name, or numbered choice can resolve the pending request;
- success/failure/cancel/unrelated continuation clears the pending state;
- no persistence, no Gemini transfer, no database mutation;
- balance answers explicitly identify their source as the ACMS runtime Treasury data currently loaded.

Preserved:
- Fafa path and Fafa/Gemini separation;
- Gemini provider/consent behavior;
- Fifi memory/persona/vault;
- transaction mutation/risk gates;
- Recovery/Auth Worker and Neon setup;
- R2/private asset behavior;
- Supabase/Neon/Cloudflare identities.

## Deterministic QA
`tests/BUG_COMP_004_followup_harness.mjs`

Result: **7/7 PASS**
1. Generic balance question requests Treasury choice.
2. Bare entity `stockbit` resumes the pending balance request.
3. Pending state is one-shot after success.
4. Numbered choice resolves correctly.
5. Cancel clears pending state.
6. Invalid short choice fails safely and clears pending state.
7. Direct explicit balance request still works and includes runtime source attribution.

## Static QA
- All package JavaScript parsed successfully with `node --check`: **71/71 PASS**.
- Public runtime file delta versus parent: **2 modified files only**.
- No public file added/deleted for this corrective.
- No database, Worker, Wrangler, secret, R2, Supabase, Neon, or Fafa source changed.

## Tooling limitation
Container-side `npm install` timed out, therefore a new Wrangler dry-run was **NOT RUN** in this execution environment. The Founder had already completed Wrangler dry-run and production deploy successfully on the exact parent package. Because this corrective only changes two existing browser JS assets and does not change Worker/dependencies/config, browser runtime retest after deployment remains the required evidence gate.

## Required runtime retest
After deploy:
1. Ask Fifi: `Berapa saldo saya saat ini? Sebutkan sumber informasinya dari ACMS.`
2. Fifi should list Treasury choices if more than one exists.
3. Reply only: `stockbit`.
4. Expected: Fifi immediately returns the stockbit balance and states the source is ACMS runtime data; it must not enter unknown triage.

Rollback: redeploy the exact parent deploy package SHA-256 above.
