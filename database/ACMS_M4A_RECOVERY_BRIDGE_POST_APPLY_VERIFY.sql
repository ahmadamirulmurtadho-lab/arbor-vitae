-- ACMS M4A — READ-ONLY post-apply verification.
-- Expected: one non-elevated login role, no direct ACMS table privileges, one EXECUTE grant.

select rolname, rolcanlogin, rolinherit, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
from pg_roles
where rolname = 'acms_recovery_bridge_login';

select parent_role.rolname as inherited_role
from pg_auth_members m
join pg_roles member_role on member_role.oid = m.member
join pg_roles parent_role on parent_role.oid = m.roleid
where member_role.rolname = 'acms_recovery_bridge_login'
order by parent_role.rolname;

select table_schema, table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'acms_recovery_bridge_login'
order by table_schema, table_name, privilege_type;

select routine_schema, routine_name, privilege_type
from information_schema.role_routine_grants
where grantee = 'acms_recovery_bridge_login'
order by routine_schema, routine_name, privilege_type;

select
  has_schema_privilege('acms_recovery_bridge_login', 'public', 'USAGE') as can_use_public,
  has_schema_privilege('acms_recovery_bridge_login', 'public', 'CREATE') as can_create_public,
  has_table_privilege('acms_recovery_bridge_login', 'public.acms_privacy_vaults', 'SELECT') as direct_vault_select,
  has_function_privilege('acms_recovery_bridge_login', 'public.acms_recovery_get_vault_record(uuid)', 'EXECUTE') as can_execute_recovery_function;
