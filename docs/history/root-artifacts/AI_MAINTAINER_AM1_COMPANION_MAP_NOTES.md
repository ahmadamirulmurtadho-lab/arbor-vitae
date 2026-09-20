# ACMS AI Maintainer AM1 — Companion Capability Mapper

## Scope
AI Maintainer AM1 adalah auditor **read-only** untuk memetakan kemampuan Fifi dan Fafa. Ia tidak diberi tool mutation, service-role key, akses database langsung, atau kemampuan deployment.

## Evidence model
1. Browser `companion-capability-registry.js` = declared capability contract.
2. Worker `TOOLS` = Gemini server tool contract.
3. AM1 membandingkan alias browser vs tool server untuk mendeteksi contract drift.
4. Jalur persona memisahkan Fifi (Gemini-first + ACMS Generic local fallback) dari Fafa (Gemini-dependent, no local fallback pada R12).
5. Declared/contract-aligned **bukan** runtime-verified. Runtime verification dibuat sebagai backlog terpisah.

## Security
- Endpoint `/api/maintainer-status` dan `/api/maintainer-audit` membutuhkan sesi Supabase valid.
- Keduanya fail-closed jika `ACMS_FOUNDER_USER_ID` belum dikonfigurasi.
- User ID harus sama persis dengan secret deployment `ACMS_FOUNDER_USER_ID`.
- Gemini menerima hanya capability snapshot yang disanitasi; tidak menerima token login atau secrets.
- `store:false`.

## Setup sebelum deploy
```powershell
npx wrangler secret put ACMS_FOUNDER_USER_ID
```
Masukkan UUID user Supabase Auth milik Founder. Jangan masukkan password.

## UX
Pengaturan > **AI Maintainer — Companion Map**:
- Audit Fifi & Fafa
- deterministic summary
- AI audit
- ekspor capability map JSON

## Known R12 finding encoded in AM1
- Shared registry: 69 capability records pada source R12 (jumlah runtime dihitung kembali oleh browser saat audit).
- Fifi memiliki local fallback ACMS Generic.
- Fafa tidak memiliki local fallback pada routing R12 dan error Gemini tidak dialihkan ke engine lokal.
