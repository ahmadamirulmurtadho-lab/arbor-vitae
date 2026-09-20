# START HERE — R3 GEMINI-FIRST

1. Extract ZIP.
2. Open PowerShell in extracted folder.
3. Run:

```powershell
npm.cmd install
npx.cmd wrangler deploy
```

No database migration or new secret is required for this R3 Companion build.

After deploy, runtime-check directly in ACMS:
- Fifi: `berapa saldo stockbit?`
- Fifi: `catat pengeluaran 50000 dari stockbit untuk makan` then confirm.
- Fafa: same transaction write test.
- Fifi/Fafa: `buka tab transaksi` / `buka dashboard`.
- After several turns: `kita bahas apa tadi?`

Do not report PASS until Founder confirms behavior in deployed runtime.
