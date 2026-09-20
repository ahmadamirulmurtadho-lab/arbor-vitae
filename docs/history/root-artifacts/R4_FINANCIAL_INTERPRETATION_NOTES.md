# ACMS Companion R4 — Financial Interpretation Layer
Date: 2026-08-18
Status: DEPLOY READY / RUNTIME NOT YET VERIFIED

Founder runtime finding: Gemini-first Companion could answer transaction-table questions but treated valid zero/absent states (example: no debt) as inability to read data.

Changes:
- `finance_query` now accepts the user's natural-language question and plans it through ACMS local Finance Query Intelligence.
- Zero debt/receivable are explicit valid states, not NOT_FOUND.
- Unknown finance phrasing falls back to a compact full runtime finance context instead of failing.
- `finance_general` is routed to `finance_query`.
- Gemini system contract explicitly distinguishes zero/empty state from runtime-unavailable errors.
- Cache-bust updated finance interpreter assets.

Unchanged: database, Neon, Supabase, RLS, R2, Recovery/Auth, secrets, canonical write confirmation gates.
Rollback: prior R3 Gemini-First deployment package.
