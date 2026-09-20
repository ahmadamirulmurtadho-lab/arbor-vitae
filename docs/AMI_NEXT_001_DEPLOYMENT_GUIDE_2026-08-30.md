# AMI-NEXT-001 Deployment Guide — NOT YET DEPLOYED

## 1. Founder-machine precheck

```powershell
npm.cmd ci
npm.cmd run dry-run
```

Stop if either command fails.

## 2. Dedicated R2 clinical vault
Create once:

```powershell
npx.cmd wrangler r2 bucket create acms-ami-conversation-vault
```

The candidate already declares binding `ACMS_AMI_CHAT_VAULT` in `wrangler.jsonc`.

## 3. Encryption secret
Generate a high-entropy value locally. Do not paste it into source or chat. Store it only as Worker secret:

```powershell
npx.cmd wrangler secret put ACMS_AMI_CHAT_VAULT_KEY
```

Use at least 32 characters; a long random secret is recommended. Losing or rotating this secret without a migration makes existing encrypted chat unreadable. Treat rotation as a separate migration task.

## 4. Neon metadata index
Clinical content does not require Neon. To enable the accepted metadata index:

1. Review and apply `database/ACMS_AMI_CHAT_INDEX_001.sql` to the intended Neon database.
2. Create/use a dedicated least-privilege server role that can access only `acms_internal.ami_chat_index`.
3. Store that role's connection string as:

```powershell
npx.cmd wrangler secret put ACMS_AMI_CHAT_DATABASE_URL
```

Do not expose this URL in frontend files.

## 5. Deploy only after Founder GO

```powershell
npm.cmd run deploy
```

## 6. Required smoke tests after deploy
- User sends message, refreshes/reopens Clinic, and history restores.
- Logout/login same account: history restores.
- Different account cannot see another user's history.
- User `Bersihkan Riwayat Klinik`: history becomes empty.
- Administrator can inspect only message count/last timestamp and clear a selected user's history; no chat body is returned.
- Verify an R2 object contains ciphertext and not plaintext message content.
- Verify no history is deleted before the first 30-day cycle.
- Test retention logic in a non-production fixture before relying on scheduled deletion.
- Verify expired finite subscription remains during H+7 grace and is purged after H+7; renewal before H+7 preserves history.

## Rollback
Restore parent package SHA `f0b1a947f13240781707025808374e875657a259aae4c50a2670b07318f1ac35`. Do not destroy the R2 vault during application rollback unless Founder explicitly orders data deletion.
