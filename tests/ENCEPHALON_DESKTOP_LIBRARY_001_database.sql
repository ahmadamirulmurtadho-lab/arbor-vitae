-- Run on a temporary Neon branch after the additive migration. Fixtures roll back.
do $test$
declare
  v_id uuid=gen_random_uuid();
  v_other uuid=gen_random_uuid();
  v_actor uuid=gen_random_uuid();
  v_book jsonb;
  v_label uuid;
  v_timestamp timestamptz;
begin
  if has_function_privilege('authenticated','av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz)','execute')
    or has_function_privilege('anonymous','av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz)','execute')
    or has_table_privilege('authenticated','public.av_library_books','delete') then
    raise exception 'Public mutation privilege widened';
  end if;
  if not has_function_privilege('acms_recovery_bridge_login','av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz)','execute') then
    raise exception 'Worker bridge privilege missing';
  end if;
  begin
    v_book=av_internal.library_mutate_book_v2(v_id,v_actor,'create',jsonb_build_object('title','QA fixture','publisher','QA publisher','subtitle','QA subtitle','publication_year',2026,'labels',jsonb_build_array('QA '||v_id::text,'QA '||v_other::text)),1,null);
    if v_book->>'status'<>'published' or v_book->>'publisher'<>'QA publisher' or v_book ? 'created_by_user_id' then raise exception 'Create contract failed'; end if;
    if (select count(*) from public.av_library_book_labels where book_id=v_id)<>2 then raise exception 'Labels not atomic'; end if;
    select label_id into v_label from public.av_library_book_labels where book_id=v_id order by label_id limit 1;
    v_timestamp=(v_book->>'updated_at')::timestamptz;
    v_book=av_internal.library_mutate_book_v2(v_id,v_actor,'edit',jsonb_build_object('title','QA edited','labels',jsonb_build_array('QA '||v_id::text)),2,v_timestamp);
    if v_book->>'title'<>'QA edited' or (v_book->>'cover_version')::integer<>2 or (select count(*) from public.av_library_book_labels where book_id=v_id)<>1 then raise exception 'Edit contract failed'; end if;
    begin
      perform av_internal.library_mutate_book_v2(v_id,v_actor,'delete','{}',null,v_timestamp);
      raise exception 'Stale mutation accepted';
    exception when serialization_failure then null;
    end;
    v_timestamp=(v_book->>'updated_at')::timestamptz;
    v_book=av_internal.library_mutate_book_v2(v_id,v_actor,'delete','{}',null,v_timestamp);
    if v_book->>'deleted'<>'true' or av_internal.library_book_exists_v2(v_id) or exists(select 1 from public.av_library_book_labels where book_id=v_id) then raise exception 'Canonical delete failed'; end if;
    if not exists(select 1 from public.av_library_labels where id=v_label) then raise exception 'Delete removed reusable label'; end if;
    raise exception 'Rollback QA fixtures' using errcode='ZX001';
  exception when sqlstate 'ZX001' then null;
  end;
end
$test$;
