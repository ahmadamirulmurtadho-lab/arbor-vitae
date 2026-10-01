-- ACMS / Arbor Vitae
-- ENCEPHALON-LIBRARY-2A — Database Core
-- 2026-10-01
--
-- Founder decisions implemented:
-- - Encephalon is the block-independent General Library.
-- - Google Drive source is handled outside PostgreSQL by the Worker/R2 layer.
-- - Book metadata is manual and optional: title, author, edition, description.
-- - New books default to published.
-- - Cover binaries are not stored in PostgreSQL; only cover_version metadata lives here.
-- - No hard-delete grant for books or labels.
-- - No database-health observability changes are part of this migration.
--
-- Apply only through the project migration gate after temporary-branch validation.

begin;

create table public.av_library_books (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  author_text text not null default '',
  edition text not null default '',
  description text not null default '',
  cover_version integer not null default 0,
  status text not null default 'published',
  created_by_user_id uuid not null,
  updated_by_user_id uuid not null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint av_library_books_title_check check (char_length(title) <= 240),
  constraint av_library_books_author_check check (char_length(author_text) <= 300),
  constraint av_library_books_edition_check check (char_length(edition) <= 80),
  constraint av_library_books_description_check check (char_length(description) <= 5000),
  constraint av_library_books_cover_version_check check (cover_version >= 0),
  constraint av_library_books_status_check check (status in ('published','archived'))
);

create table public.av_library_labels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_by_user_id uuid not null,
  updated_by_user_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint av_library_labels_name_check check (char_length(trim(name)) between 1 and 80),
  constraint av_library_labels_description_check check (char_length(description) <= 500)
);

create unique index av_library_labels_name_unique_ci
  on public.av_library_labels (lower(trim(name)));

create index av_library_books_catalog_idx
  on public.av_library_books (status, published_at desc, created_at desc);

create index av_library_labels_active_name_idx
  on public.av_library_labels (active, name);

create table public.av_library_book_labels (
  book_id uuid not null references public.av_library_books(id) on delete restrict,
  label_id uuid not null references public.av_library_labels(id) on delete restrict,
  assigned_by_user_id uuid not null,
  assigned_at timestamptz not null default now(),
  primary key (book_id,label_id)
);

create index av_library_book_labels_label_idx
  on public.av_library_book_labels (label_id,book_id);

alter table public.av_library_books enable row level security;
alter table public.av_library_labels enable row level security;
alter table public.av_library_book_labels enable row level security;

create policy av_library_books_read on public.av_library_books
for select to authenticated
using (
  status='published'
  or (
    (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
    and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  )
);

create policy av_library_books_insert on public.av_library_books
for insert to authenticated
with check (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  and created_by_user_id=auth.user_id()::uuid
  and updated_by_user_id=auth.user_id()::uuid
);

create policy av_library_books_update on public.av_library_books
for update to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
)
with check (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  and updated_by_user_id=auth.user_id()::uuid
);

create policy av_library_labels_read on public.av_library_labels
for select to authenticated
using (
  active
  or (
    (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
    and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  )
);

create policy av_library_labels_insert on public.av_library_labels
for insert to authenticated
with check (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  and created_by_user_id=auth.user_id()::uuid
  and updated_by_user_id=auth.user_id()::uuid
);

create policy av_library_labels_update on public.av_library_labels
for update to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
)
with check (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  and updated_by_user_id=auth.user_id()::uuid
);

create policy av_library_book_labels_read on public.av_library_book_labels
for select to authenticated
using (
  (
    (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
    and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  )
  or (
    exists(select 1 from public.av_library_books b where b.id=book_id and b.status='published')
    and exists(select 1 from public.av_library_labels l where l.id=label_id and l.active)
  )
);

create policy av_library_book_labels_insert on public.av_library_book_labels
for insert to authenticated
with check (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
  and assigned_by_user_id=auth.user_id()::uuid
);

create policy av_library_book_labels_delete on public.av_library_book_labels
for delete to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
  and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
);

revoke all on public.av_library_books from authenticated;
revoke all on public.av_library_labels from authenticated;
revoke all on public.av_library_book_labels from authenticated;

grant select,insert on public.av_library_books to authenticated;
grant update (
  title,author_text,edition,description,cover_version,status,
  updated_by_user_id,published_at,updated_at
) on public.av_library_books to authenticated;

grant select,insert on public.av_library_labels to authenticated;
grant update (
  name,description,active,updated_by_user_id,updated_at
) on public.av_library_labels to authenticated;

grant select,insert,delete on public.av_library_book_labels to authenticated;

create view public.av_library_catalog_v1
with (security_invoker=true)
as
select
  b.id,b.title,b.author_text,b.edition,b.description,b.cover_version,b.status,
  b.published_at,b.created_at,b.updated_at,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object('id',l.id,'name',l.name)
        order by l.name
      )
      from public.av_library_book_labels bl
      join public.av_library_labels l on l.id=bl.label_id
      where bl.book_id=b.id
        and (
          l.active
          or (
            (auth.jwt() -> 'app_metadata' ->> 'av_library_manage_scope')='learning.manage'
            and nullif(auth.jwt() -> 'app_metadata' ->> 'av_library_manage_until','')::timestamptz > now()
          )
        )
    ),
    '[]'::jsonb
  ) as labels
from public.av_library_books b;

grant select on public.av_library_catalog_v1 to authenticated;

commit;
