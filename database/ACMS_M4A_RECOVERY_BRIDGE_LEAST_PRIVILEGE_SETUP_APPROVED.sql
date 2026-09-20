-- ACMS M4A — Integrated Recovery/Auth Bridge
-- STATUS: FOUNDER APPROVED A07-DB / READY FOR MANUAL APPLY / NOT YET APPLIED
-- TARGET: existing Integrated Neon project `allahummabarik` / project small-term-68708547 / database neondb.
-- PURPOSE: create one dedicated least-privilege login role and expose ONLY the encrypted
--          Recovery-Key proof fields required by the Cloudflare Worker.
-- SECURITY: no password is stored in this file. Set the role password separately and securely.
--           Do not use neondb_owner as the Worker runtime credential.
--           Do not weaken RLS and do not grant direct table access to the bridge role.

begin;

-- Create the dedicated role if absent. The role is intentionally created without a password.
-- Set the password separately through a secure interactive/admin channel after this SQL succeeds.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'acms_recovery_bridge_login') then
    execute 'create role acms_recovery_bridge_login login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  else
    execute 'alter role acms_recovery_bridge_login with login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  end if;
end
$$;

-- Remove accidental role memberships if they exist.
do $$
begin
  if exists (
    select 1
    from pg_auth_members m
    join pg_roles member_role on member_role.oid = m.member
    join pg_roles parent_role on parent_role.oid = m.roleid
    where member_role.rolname = 'acms_recovery_bridge_login'
      and parent_role.rolname = 'authenticated'
  ) then
    execute 'revoke authenticated from acms_recovery_bridge_login';
  end if;

  if exists (
    select 1
    from pg_auth_members m
    join pg_roles member_role on member_role.oid = m.member
    join pg_roles parent_role on parent_role.oid = m.roleid
    where member_role.rolname = 'acms_recovery_bridge_login'
      and parent_role.rolname = 'anonymous'
  ) then
    execute 'revoke anonymous from acms_recovery_bridge_login';
  end if;
end
$$;

-- Strip direct data privileges. `public` schema currently grants PUBLIC only USAGE, not CREATE;
-- this explicit revoke keeps the role unable to create objects in the schema.
revoke all privileges on all tables in schema public from acms_recovery_bridge_login;
revoke all privileges on all sequences in schema public from acms_recovery_bridge_login;
revoke create on schema public from acms_recovery_bridge_login;
grant usage on schema public to acms_recovery_bridge_login;

-- Narrow SECURITY DEFINER bridge. The caller can retrieve only five encrypted recovery-proof
-- fields for one exact user_id. No finance rows, plaintext, PIN material, or KDF material are returned.
create or replace function public.acms_recovery_get_vault_record(p_user_id uuid)
returns table (
  user_id uuid,
  recovery_wrap_iv text,
  wrapped_dek_recovery text,
  verification_iv text,
  verification_ciphertext text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    v.user_id,
    v.recovery_wrap_iv,
    v.wrapped_dek_recovery,
    v.verification_iv,
    v.verification_ciphertext
  from public.acms_privacy_vaults as v
  where v.user_id = p_user_id
  limit 1
$$;

revoke all on function public.acms_recovery_get_vault_record(uuid) from public;
revoke all on function public.acms_recovery_get_vault_record(uuid) from anonymous;
revoke all on function public.acms_recovery_get_vault_record(uuid) from authenticated;
grant execute on function public.acms_recovery_get_vault_record(uuid) to acms_recovery_bridge_login;

comment on function public.acms_recovery_get_vault_record(uuid)
  is 'ACMS M4A narrow Recovery Key proof bridge. Returns encrypted proof fields only.';

commit;

-- IMPORTANT NEXT STEP (not encoded here):
-- Set a strong password for acms_recovery_bridge_login through a secure interactive/admin channel,
-- then store its connection URL only as Cloudflare Worker secret ACMS_NEON_RECOVERY_DATABASE_URL.
