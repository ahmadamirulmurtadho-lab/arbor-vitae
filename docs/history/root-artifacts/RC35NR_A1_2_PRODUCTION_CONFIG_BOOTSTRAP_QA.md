# ACMS RC35NR-A1.2 — Production Config + Bootstrap Runtime Corrective QA

Date: 2026-08-15
Decision: Founder ACC received for `RC35NR-A1.2 PRODUCTION CONFIG + BOOTSTRAP CORRECTIVE`.
Deployment status: NOT DEPLOYED by this artifact build.

## Findings
- **BUG-010 — CRITICAL — RESOLVED IN CANDIDATE:** production `config.js` contained Supabase/Neon placeholders. Replaced only with verified client-safe production configuration.
- **BUG-011 — CRITICAL — RESOLVED IN CANDIDATE:** `app.js` attempted to write `supabasePublishableKey` into frozen `window.ACMS_CONFIG` under strict mode. Runtime config is now a local copy.
- **BUG-012 — CRITICAL — RESOLVED IN CANDIDATE:** CSP `connect-src` did not allow the Neon Data API origin even though the frontend calls it directly. Added the exact production Neon Data API origin, not a wildcard.
- **BUG-013 — HIGH — RESOLVED IN CANDIDATE:** `/assets/*` is immutable for one year and the HTML still referenced the same `app.js` query version. The changed bootstrap assets now use a new RC35NR-A1.2 query version to prevent stale A1.1 bootstrap code.

## Security boundary
`public/config.js` contains only a Supabase project URL, a Supabase **publishable** key, and a Neon Data API HTTPS endpoint. It contains no Cloudflare token, service-role key, database password, connection string credential, Gemini key, private key, or user token. CSP is widened only to the exact Neon Data API hostname required by the approved architecture.

## Local QA performed
- Config placeholder scan: PASS.
- Frozen-global/local-copy runtime micro-test: PASS.
- JS syntax (`node --check`) across deployable JS: PASS.
- `wrangler.jsonc` JSON parse: PASS.
- R2 production binding preserved: PASS.
- CSP exact Neon origin present: PASS.
- App/config cache-bust revision present: PASS.
- Canonical Memory raw corpus absent from deploy package: PASS.
- Obvious private-secret pattern scan: PASS.
- ZIP integrity/checksum: generated after final packaging.

## Not claimed
This local QA is not browser-production proof. It does not claim login, JWT → Neon CRUD, RLS isolation, R2 object authorization, Gemini E2E, or full regression PASS. Founder must dry-run and deploy separately, then provide runtime evidence.
