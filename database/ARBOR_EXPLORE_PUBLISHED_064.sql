begin;
create or replace function av_internal.explore_published_catalog_v1()
returns jsonb language sql stable security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'books', coalesce((select jsonb_agg(jsonb_build_object(
      'id',b.id,'title',b.title,'subtitle',b.subtitle,'author_text',b.author_text,
      'edition',b.edition,'publisher',b.publisher,'publication_year',b.publication_year,
      'description',b.description,'cover_version',b.cover_version,
      'published_at',b.published_at,'created_at',b.created_at,'updated_at',b.updated_at,
      'can_edit',false,'can_delete',false,'can_change_source',false,
      'labels',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name) order by l.name)
        from public.av_library_book_labels bl join public.av_library_labels l on l.id=bl.label_id
        where bl.book_id=b.id and l.active), '[]'::jsonb)
    ) order by b.published_at desc,b.id) from public.av_library_books b where b.status='published'),'[]'::jsonb),
    'labels',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name)
      from public.av_library_labels where active),'[]'::jsonb)
  );
$$;
revoke all on function av_internal.explore_published_catalog_v1() from public;
grant execute on function av_internal.explore_published_catalog_v1() to acms_recovery_bridge_login;
commit;
