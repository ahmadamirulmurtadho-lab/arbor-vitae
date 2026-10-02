begin;

alter table public.av_library_books
  add column if not exists subtitle text not null default '' check (char_length(subtitle)<=300),
  add column if not exists publisher text not null default '' check (char_length(publisher)<=240),
  add column if not exists publication_year integer check (publication_year between 1000 and 9999);

-- Only the existing Worker bridge role may execute canonical catalog mutations.
create or replace function av_internal.library_mutate_book_v2(
  p_book_id uuid, p_actor_user_id uuid, p_action text, p_metadata jsonb,
  p_cover_version integer default null, p_expected_updated_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $function$
declare
  v_book public.av_library_books%rowtype;
  v_label text;
  v_label_id uuid;
  v_labels jsonb;
begin
  if p_book_id is null or p_actor_user_id is null or p_action is null or p_action not in ('create','edit','delete') then
    raise exception 'LIBRARY_BOOK_ARGUMENT_INVALID' using errcode='22023';
  end if;
  if p_action='create' then
    insert into public.av_library_books(id,created_by_user_id,updated_by_user_id)
    values(p_book_id,p_actor_user_id,p_actor_user_id);
  end if;
  select * into v_book from public.av_library_books where id=p_book_id for update;
  if not found then raise exception 'LIBRARY_BOOK_NOT_FOUND' using errcode='P0002'; end if;
  if p_action<>'create' and (p_expected_updated_at is null or v_book.updated_at<>p_expected_updated_at) then
    raise exception 'LIBRARY_BOOK_CONFLICT' using errcode='40001';
  end if;
  if p_action='delete' then
    delete from public.av_library_book_labels where book_id=p_book_id;
    delete from public.av_library_books where id=p_book_id;
    return jsonb_build_object('id',p_book_id,'deleted',true,'cover_version',v_book.cover_version);
  end if;
  if p_metadata is null or jsonb_typeof(p_metadata)<>'object' then raise exception 'LIBRARY_BOOK_METADATA_INVALID' using errcode='22023'; end if;
  v_labels=coalesce(p_metadata->'labels','[]'::jsonb);
  if jsonb_typeof(v_labels)<>'array' or jsonb_array_length(v_labels)>20 then
    raise exception 'LIBRARY_LABELS_INVALID' using errcode='22023';
  end if;
  update public.av_library_books set
    title=coalesce(p_metadata->>'title',''), subtitle=coalesce(p_metadata->>'subtitle',''),
    author_text=coalesce(p_metadata->>'author_text',''), edition=coalesce(p_metadata->>'edition',''),
    publisher=coalesce(p_metadata->>'publisher',''), description=coalesce(p_metadata->>'description',''),
    publication_year=nullif(p_metadata->>'publication_year','')::integer,
    cover_version=coalesce(p_cover_version,v_book.cover_version),
    updated_by_user_id=p_actor_user_id, updated_at=clock_timestamp()
    where id=p_book_id returning * into v_book;
  delete from public.av_library_book_labels where book_id=p_book_id;
  for v_label in select distinct on(lower(trim(value))) trim(value) from jsonb_array_elements_text(v_labels) order by lower(trim(value)) loop
    if char_length(v_label) not between 1 and 80 then raise exception 'LIBRARY_LABELS_INVALID' using errcode='22023'; end if;
    insert into public.av_library_labels(name,created_by_user_id,updated_by_user_id)
    values(v_label,p_actor_user_id,p_actor_user_id)
    on conflict (lower(trim(name))) do update set active=true
    returning id into v_label_id;
    insert into public.av_library_book_labels(book_id,label_id,assigned_by_user_id)
    values(p_book_id,v_label_id,p_actor_user_id);
  end loop;
  return to_jsonb(v_book)-'created_by_user_id'-'updated_by_user_id';
end
$function$;

revoke all on function av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz) from public,authenticated,anonymous;
grant execute on function av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz) to acms_recovery_bridge_login;

create or replace function av_internal.library_book_exists_v2(p_book_id uuid)
returns boolean language sql security definer set search_path=pg_catalog as $function$
  select exists(select 1 from public.av_library_books where id=p_book_id)
$function$;
revoke all on function av_internal.library_book_exists_v2(uuid) from public,authenticated,anonymous;
grant execute on function av_internal.library_book_exists_v2(uuid) to acms_recovery_bridge_login;

commit;
