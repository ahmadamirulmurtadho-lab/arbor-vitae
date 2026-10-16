create table public.av_library_books (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  subtitle text not null default '',
  author_text text not null default '',
  edition text not null default '',
  publisher text not null default '',
  publication_year integer,
  description text not null default '',
  status text not null default 'published' check (status in ('published','archived')),
  cover_version integer not null default 0,
  cover_needs_generation boolean not null default false,
  created_by_user_id uuid not null,
  updated_by_user_id uuid not null,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.av_library_labels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_by_user_id uuid not null,
  updated_by_user_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.av_library_book_labels (
  book_id uuid not null references public.av_library_books(id),
  label_id uuid not null references public.av_library_labels(id),
  assigned_by_user_id uuid not null,
  assigned_at timestamptz not null default now(),
  primary key (book_id,label_id)
);
alter table public.av_library_books enable row level security;
alter table public.av_library_labels enable row level security;
alter table public.av_library_book_labels enable row level security;
create policy connector_staging_books_read on public.av_library_books for select to authenticated using (status='published');
create policy connector_staging_labels_read on public.av_library_labels for select to authenticated using (active);
create policy connector_staging_mappings_read on public.av_library_book_labels for select to authenticated using (
  exists (select 1 from public.av_library_books b where b.id=book_id and b.status='published')
  and exists (select 1 from public.av_library_labels l where l.id=label_id and l.active)
);
grant usage on schema public to authenticated;
grant select on public.av_library_books,public.av_library_labels,public.av_library_book_labels to authenticated;
