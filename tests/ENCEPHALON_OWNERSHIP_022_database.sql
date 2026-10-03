-- Run ONLY against isolated QA database after candidate migration.
-- Synthetic fixtures rollback; no customer data is returned.
begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); admin_actor uuid:=gen_random_uuid();
  book_a uuid:=gen_random_uuid(); book_b uuid:=gen_random_uuid(); fixture_label_id uuid:=gen_random_uuid();
  label_name text:='qa-label-'||gen_random_uuid()::text;
  inactive_name text:='qa-inactive-'||gen_random_uuid()::text;
  r jsonb; t timestamptz; old_t timestamptz; count_pass integer:=0; shared_count integer; flags record;
begin
  insert into public.av_library_labels(id,name,created_by_user_id,updated_by_user_id)
    values(fixture_label_id,label_name,admin_actor,admin_actor);
  insert into public.av_library_labels(name,active,created_by_user_id,updated_by_user_id)
    values(inactive_name,false,admin_actor,admin_actor);
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'create',jsonb_build_object('title','A','labels',jsonb_build_array(label_name)));
  if r->>'status'<>'published' or r ? 'created_by_user_id' or r ? 'updated_by_user_id' then raise exception 'create privacy/status failed'; end if;
  if not exists(select 1 from public.av_library_books where id=book_a and created_by_user_id=a) then raise exception 'actor binding failed'; end if;
  count_pass:=count_pass+2;
  r:=av_internal.library_mutate_book_v3(book_b,b,false,'create','{"title":"B"}');
  if r->>'status'<>'published' then raise exception 'B create failed'; end if; count_pass:=count_pass+1;
  execute 'set local role authenticated';
  execute format('select count(*) from public.av_library_catalog_v1 where id in (%L::uuid,%L::uuid)',book_a,book_b) into shared_count;
  execute 'reset role';
  if shared_count<>2 then raise exception 'published shared catalog read failed'; end if;
  count_pass:=count_pass+1;
  select * into flags from av_internal.library_book_permissions_v3(array[book_a],b,false);
  if flags.can_edit or flags.can_delete or flags.can_change_source then raise exception 'nonowner flags failed'; end if; count_pass:=count_pass+1;
  select * into flags from av_internal.library_book_permissions_v3(array[book_a],a,false);
  if not(flags.can_edit and flags.can_delete and flags.can_change_source) then raise exception 'owner flags failed'; end if; count_pass:=count_pass+1;
  select * into flags from av_internal.library_book_permissions_v3(array[book_a],admin_actor,true);
  if not flags.can_edit then raise exception 'admin flags failed'; end if; count_pass:=count_pass+1;
  select updated_at into t from public.av_library_books where id=book_a; old_t:=t;
  begin
    perform av_internal.library_mutate_book_v3(book_a,b,false,'edit','{"title":"hijack"}',null,null);
    raise exception 'nonowner edit allowed';
  exception when insufficient_privilege then count_pass:=count_pass+1; end;
  begin
    perform av_internal.library_mutate_book_v3(book_a,b,false,'delete',null,null,t);
    raise exception 'nonowner delete allowed';
  exception when insufficient_privilege then count_pass:=count_pass+1; end;
  begin
    perform av_internal.library_mutate_book_v3(book_a,b,false,'cover',null,1,t,0);
    raise exception 'nonowner cover allowed';
  exception when insufficient_privilege then count_pass:=count_pass+1; end;
  begin
    perform av_internal.library_mutate_book_v3(book_a,a,false,'edit',jsonb_build_object('title','unknown','labels',jsonb_build_array('qa-unknown-'||gen_random_uuid()::text)),null,t);
    raise exception 'unknown label allowed';
  exception when insufficient_privilege then count_pass:=count_pass+1; end;
  begin
    perform av_internal.library_mutate_book_v3(book_a,a,false,'edit',jsonb_build_object('labels',jsonb_build_array(inactive_name)),null,t);
    raise exception 'inactive label allowed';
  exception when insufficient_privilege then count_pass:=count_pass+1; end;
  if not exists(select 1 from public.av_library_books where id=book_a and title='A' and updated_at=t) then raise exception 'failed label mutation not atomic'; end if; count_pass:=count_pass+1;
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'edit',jsonb_build_object('title','A edited','labels',jsonb_build_array(label_name)),null,t);
  t:=(r->>'updated_at')::timestamptz; count_pass:=count_pass+1;
  begin
    perform av_internal.library_mutate_book_v3(book_a,a,false,'edit','{}',null,old_t);
    raise exception 'stale edit allowed';
  exception when serialization_failure then count_pass:=count_pass+1; end;
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'cover',null,1,t,0);
  t:=(r->>'updated_at')::timestamptz;
  if r->>'title'<>'A edited' or (r->>'cover_version')::integer<>1 or not exists(select 1 from public.av_library_book_labels where book_id=book_a and label_id=fixture_label_id) then raise exception 'cover isolation failed'; end if;
  count_pass:=count_pass+1;
  begin
    perform av_internal.library_mutate_book_v3(book_a,a,false,'cover',null,2,t,0);
    raise exception 'stale cover allowed';
  exception when serialization_failure then count_pass:=count_pass+1; end;
  -- Private immutable source pointer moves atomically with the edit CAS.
  if av_internal.library_source_revision_v3(book_a) is not null then raise exception 'legacy NULL source fallback failed'; end if;
  count_pass:=count_pass+1;
  old_t:=t;
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'edit',jsonb_build_object('title','A edited','labels',jsonb_build_array(label_name)),null,t,null,fixture_label_id,true);
  t:=(r->>'updated_at')::timestamptz;
  if av_internal.library_source_revision_v3(book_a)<>fixture_label_id or r ? 'source_revision' or (r->>'cover_version')::integer<>1 or not (r->>'cover_needs_generation')::boolean then raise exception 'source pointer commit/privacy failed'; end if;
  count_pass:=count_pass+1;
  begin
    perform av_internal.library_mutate_book_v3(book_a,a,false,'cover',null,2,old_t,1);
    raise exception 'old-source cover committed';
  exception when serialization_failure then count_pass:=count_pass+1; end;
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'cover',null,2,t,1);
  t:=(r->>'updated_at')::timestamptz;
  if (r->>'cover_needs_generation')::boolean or (r->>'cover_version')::integer<>2 then raise exception 'cover commit did not clear regeneration'; end if;
  count_pass:=count_pass+1;
  r:=av_internal.library_mutate_book_v3(book_a,a,false,'edit',jsonb_build_object('title','A edited','labels',jsonb_build_array(label_name)),0,t);
  t:=(r->>'updated_at')::timestamptz;
  if (r->>'cover_version')::integer<>0 then raise exception 'explicit cover removal failed'; end if;
  count_pass:=count_pass+1;
  r:=av_internal.library_mutate_book_v3(book_a,admin_actor,true,'edit',jsonb_build_object('title','admin','labels',jsonb_build_array('qa-admin-'||gen_random_uuid()::text)),null,t);
  t:=(r->>'updated_at')::timestamptz;
  if not exists(select 1 from public.av_library_books where id=book_a and created_by_user_id=a) then raise exception 'edit changed owner'; end if; count_pass:=count_pass+1;
  perform av_internal.library_mutate_book_v3(book_a,a,false,'delete',null,null,t); count_pass:=count_pass+1;
  select updated_at into t from public.av_library_books where id=book_b;
  perform av_internal.library_mutate_book_v3(book_b,admin_actor,true,'delete',null,null,t); count_pass:=count_pass+1;
  if has_function_privilege('authenticated','av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean)','EXECUTE') or
     has_function_privilege('anonymous','av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean)','EXECUTE') then raise exception 'browser execute allowed'; end if; count_pass:=count_pass+1;
  if not has_function_privilege('acms_recovery_bridge_login','av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean)','EXECUTE') then raise exception 'bridge execute denied'; end if; count_pass:=count_pass+1;
  if has_column_privilege('authenticated','public.av_library_books','created_by_user_id','SELECT') or
     has_column_privilege('authenticated','public.av_library_labels','created_by_user_id','SELECT') or
     has_column_privilege('authenticated','public.av_library_book_labels','assigned_by_user_id','SELECT') then raise exception 'actor select leaked'; end if; count_pass:=count_pass+1;
  if has_column_privilege('authenticated','public.av_library_books','source_revision','SELECT') or
     has_function_privilege('authenticated','av_internal.library_source_revision_v3(uuid)','EXECUTE') or
     has_function_privilege('anonymous','av_internal.library_source_revision_v3(uuid)','EXECUTE') then raise exception 'private source pointer access leaked'; end if;
  count_pass:=count_pass+1;
  if not has_column_privilege('authenticated','public.av_library_books','title','SELECT') or
     not has_table_privilege('authenticated','public.av_library_catalog_v1','SELECT') then raise exception 'safe catalog grants removed'; end if; count_pass:=count_pass+1;
  if count_pass<>30 then raise exception 'Assertion count mismatch: %',count_pass; end if;
  raise notice 'Ownership database synthetic assertions PASS: %',count_pass;
end
$test$;
-- Real permission/planning check of the security-invoker view, returning no rows.
set local role authenticated;
select id,title,labels from public.av_library_catalog_v1 where false;
reset role;
rollback;
