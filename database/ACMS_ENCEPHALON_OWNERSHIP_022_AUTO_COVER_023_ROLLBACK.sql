-- Apply only with Worker rolled back to v2; does not remove book/cover data.
begin;
-- Restore immutable source revisions into legacy fixed R2 source records BEFORE rollback.
-- Refuse to discard active private pointers until that migration-back is explicitly complete.
do $guard$ begin
  if exists(select 1 from public.av_library_books where source_revision is not null) then
    raise exception 'Restore legacy R2 sources and explicitly clear source_revision before rollback';
  end if;
end $guard$;
drop function if exists av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean);
drop function if exists av_internal.library_source_revision_v3(uuid);
drop function if exists av_internal.library_book_permissions_v3(uuid[],uuid,boolean);
alter table public.av_library_books drop column source_revision,drop column cover_needs_generation;
grant select on public.av_library_books,public.av_library_labels,public.av_library_book_labels to authenticated;
commit;
