-- Candidate only: apply through the separate Founder migration gate.
-- Worker verifies Encephalon access and supplies actor/admin; browser cannot execute.
begin;
alter table public.av_library_books
  add column if not exists source_revision uuid,
  add column if not exists cover_needs_generation boolean not null default false;
create or replace function av_internal.library_mutate_book_v3(
  p_book_id uuid,p_actor_user_id uuid,p_is_admin boolean,p_action text,
  p_metadata jsonb default null,p_cover_version integer default null,
  p_expected_updated_at timestamptz default null,p_expected_cover_version integer default null,
  p_source_revision uuid default null,p_cover_needs_generation boolean default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $function$
declare
  v_book public.av_library_books%rowtype;
  v_label text; v_label_id uuid; v_labels jsonb;
begin
  if p_book_id is null or p_actor_user_id is null or p_is_admin is null or
     p_action is null or p_action not in ('create','edit','delete','cover') then
    raise exception 'LIBRARY_BOOK_ARGUMENT_INVALID' using errcode='22023';
  end if;
  if p_action='create' then
    insert into public.av_library_books(id,created_by_user_id,updated_by_user_id)
    values(p_book_id,p_actor_user_id,p_actor_user_id);
  end if;
  select * into v_book from public.av_library_books where id=p_book_id for update;
  if not found then raise exception 'LIBRARY_BOOK_NOT_FOUND' using errcode='P0002'; end if;
  if not p_is_admin and v_book.created_by_user_id is distinct from p_actor_user_id then
    raise exception 'LIBRARY_BOOK_FORBIDDEN' using errcode='42501';
  end if;
  if p_action<>'create' and (p_expected_updated_at is null or v_book.updated_at<>p_expected_updated_at) then
    raise exception 'LIBRARY_BOOK_CONFLICT' using errcode='40001';
  end if;
  if p_action='delete' then
    delete from public.av_library_book_labels where book_id=p_book_id;
    delete from public.av_library_books where id=p_book_id;
    return jsonb_build_object('id',p_book_id,'deleted',true,'cover_version',v_book.cover_version);
  end if;
  if p_action='cover' then
    if p_metadata is not null or p_source_revision is not null or p_cover_needs_generation is not null or p_cover_version is null or p_cover_version<=v_book.cover_version then
      raise exception 'LIBRARY_COVER_ARGUMENT_INVALID' using errcode='22023';
    end if;
    if p_expected_cover_version is null or p_expected_cover_version<>v_book.cover_version then
      raise exception 'LIBRARY_BOOK_CONFLICT' using errcode='40001';
    end if;
    update public.av_library_books set cover_version=p_cover_version,cover_needs_generation=false,
      updated_by_user_id=p_actor_user_id,updated_at=clock_timestamp()
      where id=p_book_id returning * into v_book;
    return to_jsonb(v_book)-'created_by_user_id'-'updated_by_user_id'-'source_revision';
  end if;
  if p_metadata is null or jsonb_typeof(p_metadata)<>'object' then
    raise exception 'LIBRARY_BOOK_METADATA_INVALID' using errcode='22023';
  end if;
  if p_cover_version is not null and (p_cover_version<0 or (p_cover_version>0 and p_cover_version<v_book.cover_version)) then
    raise exception 'LIBRARY_COVER_ARGUMENT_INVALID' using errcode='22023';
  end if;
  v_labels=coalesce(p_metadata->'labels','[]'::jsonb);
  if jsonb_typeof(v_labels)<>'array' or jsonb_array_length(v_labels)>20 or
    exists(select 1 from jsonb_array_elements(v_labels) x where jsonb_typeof(x)<>'string') then
    raise exception 'LIBRARY_LABELS_INVALID' using errcode='22023';
  end if;
  update public.av_library_books set
    title=coalesce(p_metadata->>'title',''),subtitle=coalesce(p_metadata->>'subtitle',''),
    author_text=coalesce(p_metadata->>'author_text',''),edition=coalesce(p_metadata->>'edition',''),
    publisher=coalesce(p_metadata->>'publisher',''),description=coalesce(p_metadata->>'description',''),
    publication_year=nullif(p_metadata->>'publication_year','')::integer,
    cover_version=coalesce(p_cover_version,v_book.cover_version),
    source_revision=coalesce(p_source_revision,v_book.source_revision),
    cover_needs_generation=coalesce(p_cover_needs_generation,case when p_cover_version is not null then false else v_book.cover_needs_generation end),
    updated_by_user_id=p_actor_user_id,updated_at=clock_timestamp()
    where id=p_book_id returning * into v_book;
  delete from public.av_library_book_labels where book_id=p_book_id;
  for v_label in select distinct on(lower(trim(value))) trim(value)
    from jsonb_array_elements_text(v_labels) order by lower(trim(value)) loop
    if char_length(v_label) not between 1 and 80 then raise exception 'LIBRARY_LABELS_INVALID' using errcode='22023'; end if;
    if p_is_admin then
      insert into public.av_library_labels(name,created_by_user_id,updated_by_user_id)
      values(v_label,p_actor_user_id,p_actor_user_id)
      on conflict (lower(trim(name))) do update set active=true returning id into v_label_id;
    else
      select id into v_label_id from public.av_library_labels
        where lower(trim(name))=lower(v_label) and active for share;
      if not found then raise exception 'LIBRARY_LABELS_EXISTING_ONLY' using errcode='42501'; end if;
    end if;
    insert into public.av_library_book_labels(book_id,label_id,assigned_by_user_id)
      values(p_book_id,v_label_id,p_actor_user_id);
  end loop;
  return to_jsonb(v_book)-'created_by_user_id'-'updated_by_user_id'-'source_revision';
end
$function$;
revoke all on function av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean) from public,authenticated,anonymous;
grant execute on function av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean) to acms_recovery_bridge_login;

create or replace function av_internal.library_source_revision_v3(p_book_id uuid)
returns uuid language sql security definer set search_path=pg_catalog as $function$
  select source_revision from public.av_library_books where id=p_book_id and status='published'
$function$;
revoke all on function av_internal.library_source_revision_v3(uuid) from public,authenticated,anonymous;
grant execute on function av_internal.library_source_revision_v3(uuid) to acms_recovery_bridge_login;

create or replace function av_internal.library_book_permissions_v3(
  p_book_ids uuid[],p_actor_user_id uuid,p_is_admin boolean
) returns table(id uuid,can_edit boolean,can_delete boolean,can_change_source boolean)
language plpgsql security definer set search_path=pg_catalog as $function$
begin
  if p_actor_user_id is null or p_is_admin is null or p_book_ids is null or cardinality(p_book_ids)>1000 then
    raise exception 'LIBRARY_BOOK_ARGUMENT_INVALID' using errcode='22023';
  end if;
  return query select b.id,
    (p_is_admin or b.created_by_user_id=p_actor_user_id),
    (p_is_admin or b.created_by_user_id=p_actor_user_id),
    (p_is_admin or b.created_by_user_id=p_actor_user_id)
    from public.av_library_books b where b.id=any(p_book_ids);
end
$function$;
revoke all on function av_internal.library_book_permissions_v3(uuid[],uuid,boolean) from public,authenticated,anonymous;
grant execute on function av_internal.library_book_permissions_v3(uuid[],uuid,boolean) to acms_recovery_bridge_login;

-- Preserve shared published reads without exposing actor UUIDs through Data API.
revoke select on public.av_library_books,public.av_library_labels,public.av_library_book_labels from authenticated;
grant select(id,title,subtitle,author_text,edition,publisher,publication_year,description,
  cover_version,cover_needs_generation,status,published_at,created_at,updated_at) on public.av_library_books to authenticated;
grant select(id,name,description,active,created_at,updated_at) on public.av_library_labels to authenticated;
grant select(book_id,label_id,assigned_at) on public.av_library_book_labels to authenticated;
commit;
