-- ACMS M4A — OPTIONAL DATABASE ROLLBACK.
-- DO NOT RUN during normal deployment.
-- Use only if Founder explicitly chooses to remove the M4A DB bridge after Worker rollback.

begin;
revoke execute on function public.acms_recovery_get_vault_record(uuid) from acms_recovery_bridge_login;
drop function if exists public.acms_recovery_get_vault_record(uuid);
drop role if exists acms_recovery_bridge_login;
commit;
