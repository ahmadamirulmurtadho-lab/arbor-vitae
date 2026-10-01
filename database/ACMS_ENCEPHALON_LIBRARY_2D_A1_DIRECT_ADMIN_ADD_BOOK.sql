-- ACMS / Arbor Vitae
-- ENCEPHALON-2D-A1 — Direct Administrator Add Book bridge
-- Candidate only. Do not apply to production without a separate Founder migration gate.
--
-- Product authorization lives in the Worker:
-- signed-in Arbor Vitae Administrator -> learning.manage -> Add Book.
-- This PostgreSQL role is only a technical runtime identity for the Worker.
-- It is NOT a new application/user role and introduces no extra Administrator login.

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname='av_library_worker_runtime') then
    create role av_library_worker_runtime
      login
      nosuperuser
      nocreatedb
      nocreaterole
      noreplication
      nobypassrls;
  end if;
end
$$;

create schema if not exists av_internal;
revoke all on schema av_internal from public;
grant usage on schema av_internal to av_library_worker_runtime;

create or replace function av_internal.library_create_book_v1(
  p_book_id uuid,
  p_actor_user_id uuid,
  p_title text default '',
  p_author_text text default '',
  p_edition text default '',
  p_description text default ''
)
returns table (
  id uuid,
  title text,
  author_text text,
  edition text,
  description text,
  status text,
  published_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_title text := coalesce(p_title,'');
  v_author text := coalesce(p_author_text,'');
  v_edition text := coalesce(p_edition,'');
  v_description text := coalesce(p_description,'');
begin
  if p_book_id is null or p_actor_user_id is null then
    raise exception 'LIBRARY_BOOK_ARGUMENT_INVALID' using errcode='22023';
  end if;
  if char_length(v_title) > 240 then raise exception 'LIBRARY_BOOK_TITLE_TOO_LONG' using errcode='22023'; end if;
  if char_length(v_author) > 300 then raise exception 'LIBRARY_BOOK_AUTHOR_TOO_LONG' using errcode='22023'; end if;
  if char_length(v_edition) > 80 then raise exception 'LIBRARY_BOOK_EDITION_TOO_LONG' using errcode='22023'; end if;
  if char_length(v_description) > 5000 then raise exception 'LIBRARY_BOOK_DESCRIPTION_TOO_LONG' using errcode='22023'; end if;

  return query
  insert into public.av_library_books (
    id,title,author_text,edition,description,cover_version,status,
    created_by_user_id,updated_by_user_id,published_at,created_at,updated_at
  )
  values (
    p_book_id,v_title,v_author,v_edition,v_description,0,'published',
    p_actor_user_id,p_actor_user_id,now(),now(),now()
  )
  returning
    av_library_books.id,
    av_library_books.title,
    av_library_books.author_text,
    av_library_books.edition,
    av_library_books.description,
    av_library_books.status,
    av_library_books.published_at,
    av_library_books.created_at,
    av_library_books.updated_at;
end
$function$;

revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text) from public;
revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text) from authenticated;
revoke all on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text) from anonymous;
grant execute on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text) to av_library_worker_runtime;

comment on function av_internal.library_create_book_v1(uuid,uuid,text,text,text,text)
is 'ENCEPHALON-2D-A1: Worker-only technical bridge for direct Arbor Vitae Administrator Add Book.';

commit;
