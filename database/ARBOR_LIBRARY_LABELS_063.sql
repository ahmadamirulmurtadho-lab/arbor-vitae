begin;
create or replace function av_internal.library_manage_label_v1(p_actor uuid,p_action text,p_id uuid default null,p_changes jsonb default '{}'::jsonb,p_expected timestamptz default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare v_label public.av_library_labels%rowtype; v_name text; v_time timestamptz;
begin
  if p_actor is null or p_action not in ('list','create','update','delete') then raise exception 'LABEL_ARGUMENT_INVALID' using errcode='22023'; end if;
  if p_action='list' then
    return jsonb_build_object('labels',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select l.id,l.name,l.description,l.active,l.updated_at,(select count(*) from public.av_library_book_labels b where b.label_id=l.id) as book_count from public.av_library_labels l order by lower(l.name),l.id limit 1000) q));
  end if;
  if p_id is null or p_changes is null or jsonb_typeof(p_changes)<>'object' or exists(select 1 from jsonb_object_keys(p_changes) k where k not in ('name','description','active')) then raise exception 'LABEL_ARGUMENT_INVALID' using errcode='22023'; end if;
  if p_changes?'name' and (jsonb_typeof(p_changes->'name')<>'string' or char_length(trim(p_changes->>'name')) not between 1 and 80) then raise exception 'LABEL_NAME_INVALID' using errcode='22023'; end if;
  if p_changes?'description' and (jsonb_typeof(p_changes->'description')<>'string' or char_length(p_changes->>'description')>500) then raise exception 'LABEL_DESCRIPTION_INVALID' using errcode='22023'; end if;
  if p_changes?'active' and jsonb_typeof(p_changes->'active')<>'boolean' then raise exception 'LABEL_ARGUMENT_INVALID' using errcode='22023'; end if;
  v_time=clock_timestamp();
  if p_action='create' then
    if not p_changes?'name' then raise exception 'LABEL_NAME_INVALID' using errcode='22023'; end if;
    insert into public.av_library_labels(id,name,description,created_by_user_id,updated_by_user_id,updated_at) values(p_id,trim(p_changes->>'name'),coalesce(p_changes->>'description',''),p_actor,p_actor,v_time) returning * into v_label;
  else
    select * into v_label from public.av_library_labels where id=p_id for update;
    if not found then raise exception 'LABEL_NOT_FOUND' using errcode='P0002'; end if;
    if p_expected is null or v_label.updated_at<>p_expected then raise exception 'LABEL_CONFLICT' using errcode='40001'; end if;
    update public.av_library_labels set name=coalesce(trim(p_changes->>'name'),name),description=coalesce(p_changes->>'description',description),active=case when p_action='delete' then false else coalesce((p_changes->>'active')::boolean,active) end,updated_by_user_id=p_actor,updated_at=v_time where id=p_id returning * into v_label;
    update public.av_library_books set updated_at=v_time,updated_by_user_id=p_actor where id in(select book_id from public.av_library_book_labels where label_id=p_id);
  end if;
  return jsonb_build_object('label',to_jsonb(v_label)-'created_by_user_id'-'updated_by_user_id');
end $$;
revoke all on function av_internal.library_manage_label_v1(uuid,text,uuid,jsonb,timestamptz) from public;
grant execute on function av_internal.library_manage_label_v1(uuid,text,uuid,jsonb,timestamptz) to acms_recovery_bridge_login;
commit;
