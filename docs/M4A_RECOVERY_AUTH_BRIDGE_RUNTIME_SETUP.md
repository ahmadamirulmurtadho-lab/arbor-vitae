# M4A — Integrated Recovery/Auth Bridge Runtime Setup

**Status:** PREPARED / NOT APPLIED / NOT DEPLOYED  
**Founder gate:** A07 approved source implementation. Founder **A07-DB is APPROVED**. Production privilege setup is still NOT APPLIED and must be executed manually before Worker recovery runtime is usable.

## Runtime architecture

`Forgot Password form → same-origin HTTPS POST → Cloudflare Worker → Supabase Auth admin lookup → least-privilege Neon recovery function → Recovery Key cryptographic proof in Worker memory → Supabase Auth password update → best-effort global session revocation`

The existing Integrated architecture is preserved: Supabase remains Auth, Neon remains application data/Privacy Vault, Cloudflare/Wrangler remains the server runtime. No replacement project or account is introduced.

## Required Cloudflare server-only secrets

These values must be entered with Wrangler secret management and must never be committed to source or placed in `public/config.js`:

- `ACMS_SUPABASE_SECRET_KEY` — server-only Supabase `sb_secret_*` key. Prefer a dedicated/revocable secret key created for the recovery bridge on the existing Supabase project. Legacy service-role is supported temporarily by code but is not preferred.
- `ACMS_NEON_RECOVERY_DATABASE_URL` — connection string for **only** `acms_recovery_bridge_login`.

Existing non-secret server/client values remain as before:

- `ACMS_SUPABASE_URL`
- `ACMS_SUPABASE_PUBLISHABLE_KEY`

Install the pinned official Neon Worker driver before Wrangler validation/deployment:

```text
npm install
```

Then configure the two server-only secrets (do not paste secret values into chat/logs):

```text
npx wrangler secret put ACMS_SUPABASE_SECRET_KEY
npx wrangler secret put ACMS_NEON_RECOVERY_DATABASE_URL
```

## Neon least-privilege prerequisite

Production currently has no dedicated recovery bridge role. Do **not** use `neondb_owner`; production audit confirmed that owner role has `BYPASSRLS`.

The approved design requires a dedicated role named exactly:

`acms_recovery_bridge_login`

Required properties:

- LOGIN
- NOINHERIT
- NOSUPERUSER
- NOCREATEDB
- NOCREATEROLE
- NOREPLICATION
- NOBYPASSRLS
- no membership in `authenticated`, owner, or admin roles
- no direct SELECT/INSERT/UPDATE/DELETE on ACMS tables
- only schema USAGE + EXECUTE on `public.acms_recovery_get_vault_record(uuid)`

The proposed SQL is:

`database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql`

It is intentionally **NOT APPLIED** in A07 source work. Founder approval A07-DB has been granted; the production role/function are still NOT APPLIED until manual execution.

## Credential handling contract

- Recovery Key and new password are POST body fields over same-origin HTTPS only.
- They are never placed in URLs/query strings.
- They are never written to localStorage, sessionStorage, IndexedDB, database columns, analytics, or Worker logs.
- The Worker keeps them only for the request lifetime; temporary byte buffers used for Recovery Key/DEK proof are overwritten where practical.
- Cloudflare/Supabase/Neon secrets stay server-only.
- Browser source contains no privileged secret.

## Recovery proof

The Worker uses the exact Privacy Vault cryptographic contract already used by ACMS:

1. Decode the 256-bit Recovery Key.
2. Decrypt `wrapped_dek_recovery` with AES-GCM and AAD `ACMS|WRAP-RECOVERY|v1|<userId>`.
3. Import the recovered DEK in memory.
4. Decrypt the vault verification ciphertext with AAD `ACMS|VAULT-VERIFY|v1|<userId>`.
5. Require exact marker `ACMS-VAULT-OK:<userId>`.
6. Only after that proof succeeds may the Worker call Supabase Auth admin password update.

## Runtime QA after A07-DB + secrets

Use a disposable/test account first:

1. Confirm ordinary login works before recovery.
2. Open Lupa Sandi while logged out.
3. Wrong email + valid-format key → generic failure; no account-enumeration detail.
4. Correct email + wrong key → same generic failure.
5. Correct email + correct key + mismatched passwords → local rejection.
6. Correct email + correct key + valid 8+ character password → success.
7. Old password must stop working; new password must work.
8. Confirm Privacy Vault still unlocks with its existing PIN/Recovery Key semantics.
9. Confirm no Recovery Key/password appears in browser storage, request URL, Worker logs, or source.
10. Confirm ordinary Neon/R2/Gemini/Fifi/Fafa flows are unaffected.

Real recovery runtime remains **NOT TESTED** until these steps are actually run.
