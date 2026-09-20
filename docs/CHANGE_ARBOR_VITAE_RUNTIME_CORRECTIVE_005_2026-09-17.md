# CHANGE — ARBOR VITAE RUNTIME CORRECTIVE 005

Date: 17 September 2026  
Parent: `ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917`  
Change ID: `BUG-AV-005/006/007 + BRAND-AV-005`

## Runtime evidence

Founder browser screenshots showed: small auth logo; tinted launcher background; Feminina launcher after Masculina login; Learning activation panel remaining below launcher after Back; Learning activation/entry not yet successful; and remaining ACMS identity in install/trusted-device surfaces.

## Changes

- Enlarged Arbor Vitae auth mark only on global auth surfaces.
- Removed launcher/Learning overlay tint and retained the built-in background image itself.
- Captured login-visible Anime package and pinned it through launcher/Learning service navigation.
- Hardened launcher/Learning view switching to hide all sibling service views before showing the target view and reset scroll position.
- Successful activation enters Learning immediately.
- Preserved Learning entitlement in Administrator access responses.
- Preserved `LEGACY_ACTIVE` ACMS entitlement when Learning token creates the first stored entitlement for a legacy account.
- Rebranded PWA install identity and trusted-device startup identity to Arbor Vitae.
- Generated 192/512 PWA icons from the approved Arbor Vitae source asset; no new design introduced.

## No intended change

No schema/RLS/Auth provider/key change, no service-role addition, no Treasury data migration, no owner-blind/privacy weakening, no media pipeline change, no Companion provider change, no deployment.

## Rollback

Restore direct parent ZIP `Arbor_Vitae_Beta_1_1_AUTH_LAUNCHER_004_CANDIDATE_2026-09-17.zip`.
