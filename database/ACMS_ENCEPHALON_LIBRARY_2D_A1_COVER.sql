-- Candidate migration. Production application requires the Founder migration gate.
-- The six-argument function remains available for clients without a cover.
begin;

create function av_internal.library_create_book_v1(
  p_book_id uuid,
  p_actor_user_id uuid,
  p_title text,
  p_author_text text,
  p_edition text,
  p_description text,
  p_cover_version integer
)
returns table (
  id uuid,title text,author_text text,edition text,description text,status text,
  published_at timestamptz,created_at timestamptz,updated_at timestamptz,
  cover_version integer
)
language plpgsql
security definer
set search_path = pg_catalog
as $function$
begin
  if p_book_id is null or p_actor_user_id is null or p_cover_version is null or p_cover_version < 0 then
    raise exception 'LIBRARY_BOOK_ARGUMENT_INVALID' using errcode='22023';
  end if;
  if char_length(coalesce(p_title,'')) > 240 then raise exception 'LIBRARY_BOOK_TITLE_TOO_LONG' using errcode='22023'; end if;
  if char_length(coalesce(p_author_text,'')) > 300 then raise exception 'LIBRARY_BOOK_AUTHOR_TOO_LONG' using errcode='22023'; end if;
  if char_length(coalesce(p_edition,'')) > 80 then raise exception 'LIBRARY_BOOK_EDITION_TOO_LONG' using errcode='22023'; end if;
  if char_length(coalesce(p_description,'')) > 5000 then raise exception 'LIBRARY_BOOK_DESCRIPTION_TOO_LONG' using errcode='22023'; end if;
  return query
  insert into public.av_library_books as b (
    id,title,author_text,edition,description,cover_version,status,
    created_by_user_id,updated_by_user_id,published_at,created_at,updated_at
  ) values (
    p_book_id,coalesce(p_title,''),coalesce(p_author_text,''),coalesce(p_edition,''),
    coalesce(p_description,''),p_cover_version,'published',
    p_actor_user_id,p_actor_user_id,now(),now(),now()
  ) returning b.id,b.title,b.author_text,b.edition,b.description,b.status,
    b.published_at,b.created_at,b.updated_at,b.cover_version;
end
$function$;

revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text,integer) from public;
revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text,integer) from authenticated;
revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text,integer) from anonymous;
grant execute on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text,integer) to acms_recovery_bridge_login;

commit;
