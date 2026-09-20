# BUG-COMP-004 — Fifi Bare-Entity Follow-up Context Corrective

## Classification
- Source: Founder runtime screenshot, 2026-08-18
- Area: Companion / Fifi / Generic Finance Read Context
- Priority: HIGH
- Status: IMPLEMENTED LOCALLY / DETERMINISTIC QA PASS / RUNTIME RETEST PENDING

## Evidence
The first Fifi turn successfully reached ACMS runtime Treasury data and offered `stockbit` and `SEC DELETE PROBE`. The next bare answer `stockbit` was not consumed as the Treasury choice and instead entered the generic unknown-triage flow.

## Validated cause
`companion-fifi-generic-engine.js` had no pending read-context for finance balance clarification. Existing general conversational follow-up handling was not intended to bind a bare Treasury entity to the preceding finance tool request.

## Change
A narrow session-only `pendingFinanceBalance` state was added to Fifi Generic. It stores only Treasury IDs/names offered by the immediately preceding balance clarification. It is never persisted and never forwarded to Gemini. A matching bare name or numbered choice completes `finance.get_account_balance`; success/failure/cancel/unrelated continuation clears the state.

Balance replies now also carry explicit source attribution: runtime Treasury data currently loaded in ACMS.

## Files
- `public/assets/companion-fifi-generic-engine.js`
- `public/assets/companion-finance-query.js`

## Security/privacy impact
No new secret, storage, network request, database write, permission, RLS rule, or owner-blind change. The pending context contains only already-visible runtime Treasury identifiers/names and remains in page memory for the short clarification lifecycle.

## Regression / rollback
Deterministic harness 7/7 PASS. Full browser runtime confirmation is still required. Rollback is the exact previously deployed M4A deploy-ready parent.
