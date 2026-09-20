-- ============================================================================
-- ACMS RC35NR-A1 — GREENFIELD NEON DATA API INSTALLER
-- Derived from the ACMS v1.5.10 canonical owner-blind PostgreSQL installer.
-- Target: Neon PostgreSQL + Neon Data API, authenticated by Supabase JWT/JWKS.
-- No legacy data migration. No Supabase Storage. No dependency on Supabase Auth schema tables.
-- REQUIRED BEFORE RUNNING: Enable Neon Data API and configure Supabase JWKS provider.
-- RLS identity: auth.user_id() mapped from JWT sub.
-- ============================================================================

-- ============================================================================
-- ACMS PERSONALIZED TREASURY v1.2 MULTI-USER — INSTALASI SUPABASE LENGKAP
-- Jalankan pada proyek Supabase baru. Aman dijalankan ulang untuk memperbarui kebijakan v1.2.
-- Tidak berisi email, saldo, transaksi, URL proyek, maupun key milik pembuat.
-- ============================================================================


-- RC35NR-A1 prerequisite role/schema grants. Neon Data API creates authenticated/anonymous roles.
grant usage on schema public to authenticated;

-- =============================================================
-- ACMS CASHFLOW — NEON DATA API DATABASE SETUP
-- Jalankan seluruh skrip ini di Supabase Dashboard > SQL Editor.
-- =============================================================

create extension if not exists pgcrypto;

create or replace function public.acms_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.acms_settings (
  user_id uuid primary key default auth.user_id()::uuid,
  period_start_day smallint not null default 1 check (period_start_day between 1 and 28),
  base_date date not null default current_date,
  report_note text not null default '',
  acms_logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.acms_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  name text not null check (char_length(trim(name)) between 1 and 120),
  kind text not null default 'cash' check (kind in ('cash', 'investment')),
  opening_balance numeric(18,2) not null default 0,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table if not exists public.acms_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  name text not null check (char_length(trim(name)) between 1 and 120),
  group_kind text not null default 'other' check (group_kind in ('income', 'expense', 'transfer', 'debt', 'other')),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table if not exists public.acms_recurring_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  name text not null check (char_length(trim(name)) between 1 and 160),
  from_account_id uuid not null,
  to_account_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  due_day smallint not null default 15 check (due_day between 1 and 31),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_account_id <> to_account_id),
  foreign key (from_account_id, user_id) references public.acms_accounts(id, user_id) on delete restrict,
  foreign key (to_account_id, user_id) references public.acms_accounts(id, user_id) on delete restrict
);

create table if not exists public.acms_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  transaction_date date not null,
  transaction_type text not null check (
    transaction_type in ('income', 'expense', 'transfer', 'valuation', 'debt_increase', 'debt_payment')
  ),
  amount numeric(18,2) not null check (amount > 0),
  from_account_id uuid,
  to_account_id uuid,
  category_id uuid,
  valuation_direction smallint not null default 1 check (valuation_direction in (-1, 1)),
  compliance_status text not null default 'Patuh' check (
    compliance_status in ('Patuh', 'Perlu Tinjau', 'Tidak Patuh', 'Darurat/Keadaan Memaksa')
  ),
  purpose text,
  evaluation text,
  reconciliation_plan text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (from_account_id, user_id) references public.acms_accounts(id, user_id) on delete restrict,
  foreign key (to_account_id, user_id) references public.acms_accounts(id, user_id) on delete restrict,
  foreign key (category_id, user_id) references public.acms_categories(id, user_id) on delete restrict,
  check (
    (transaction_type = 'income' and from_account_id is null and to_account_id is not null)
    or (transaction_type = 'expense' and from_account_id is not null and to_account_id is null)
    or (transaction_type = 'transfer' and from_account_id is not null and to_account_id is not null and from_account_id <> to_account_id)
    or (transaction_type = 'valuation' and from_account_id is null and to_account_id is not null)
    or (transaction_type = 'debt_increase' and from_account_id is null and to_account_id is not null)
    or (transaction_type = 'debt_payment' and from_account_id is not null and to_account_id is null)
  )
);

create index if not exists acms_accounts_user_idx on public.acms_accounts(user_id);
create index if not exists acms_categories_user_idx on public.acms_categories(user_id);
-- Pastikan instalasi lama yang masih membatasi tanggal 1–28 ikut diperbarui.
alter table public.acms_recurring_transfers
  drop constraint if exists acms_recurring_transfers_due_day_check;
alter table public.acms_recurring_transfers
  add constraint acms_recurring_transfers_due_day_check
  check (due_day between 1 and 31);

create index if not exists acms_recurring_user_idx on public.acms_recurring_transfers(user_id);
create index if not exists acms_transactions_user_date_idx on public.acms_transactions(user_id, transaction_date desc);
create index if not exists acms_transactions_from_idx on public.acms_transactions(from_account_id);
create index if not exists acms_transactions_to_idx on public.acms_transactions(to_account_id);
create index if not exists acms_transactions_category_idx on public.acms_transactions(category_id);

-- Updated-at triggers

drop trigger if exists acms_settings_updated_at on public.acms_settings;
create trigger acms_settings_updated_at before update on public.acms_settings
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_accounts_updated_at on public.acms_accounts;
create trigger acms_accounts_updated_at before update on public.acms_accounts
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_categories_updated_at on public.acms_categories;
create trigger acms_categories_updated_at before update on public.acms_categories
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_recurring_updated_at on public.acms_recurring_transfers;
create trigger acms_recurring_updated_at before update on public.acms_recurring_transfers
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_transactions_updated_at on public.acms_transactions;
create trigger acms_transactions_updated_at before update on public.acms_transactions
for each row execute function public.acms_set_updated_at();

-- Row Level Security
alter table public.acms_settings enable row level security;
alter table public.acms_accounts enable row level security;
alter table public.acms_categories enable row level security;
alter table public.acms_recurring_transfers enable row level security;
alter table public.acms_transactions enable row level security;

-- Settings policies
drop policy if exists "ACMS settings select own" on public.acms_settings;
create policy "ACMS settings select own" on public.acms_settings
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS settings insert own" on public.acms_settings;
create policy "ACMS settings insert own" on public.acms_settings
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS settings update own" on public.acms_settings;
create policy "ACMS settings update own" on public.acms_settings
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

-- Accounts policies
drop policy if exists "ACMS accounts select own" on public.acms_accounts;
create policy "ACMS accounts select own" on public.acms_accounts
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS accounts insert own" on public.acms_accounts;
create policy "ACMS accounts insert own" on public.acms_accounts
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS accounts update own" on public.acms_accounts;
create policy "ACMS accounts update own" on public.acms_accounts
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS accounts delete own" on public.acms_accounts;
create policy "ACMS accounts delete own" on public.acms_accounts
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

-- Categories policies
drop policy if exists "ACMS categories select own" on public.acms_categories;
create policy "ACMS categories select own" on public.acms_categories
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS categories insert own" on public.acms_categories;
create policy "ACMS categories insert own" on public.acms_categories
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS categories update own" on public.acms_categories;
create policy "ACMS categories update own" on public.acms_categories
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS categories delete own" on public.acms_categories;
create policy "ACMS categories delete own" on public.acms_categories
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

-- Recurring-transfer policies
drop policy if exists "ACMS recurring select own" on public.acms_recurring_transfers;
create policy "ACMS recurring select own" on public.acms_recurring_transfers
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS recurring insert own" on public.acms_recurring_transfers;
create policy "ACMS recurring insert own" on public.acms_recurring_transfers
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS recurring update own" on public.acms_recurring_transfers;
create policy "ACMS recurring update own" on public.acms_recurring_transfers
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS recurring delete own" on public.acms_recurring_transfers;
create policy "ACMS recurring delete own" on public.acms_recurring_transfers
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

-- Transaction policies
drop policy if exists "ACMS transactions select own" on public.acms_transactions;
create policy "ACMS transactions select own" on public.acms_transactions
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS transactions insert own" on public.acms_transactions;
create policy "ACMS transactions insert own" on public.acms_transactions
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS transactions update own" on public.acms_transactions;
create policy "ACMS transactions update own" on public.acms_transactions
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS transactions delete own" on public.acms_transactions;
create policy "ACMS transactions delete own" on public.acms_transactions
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

-- Explicit privileges for authenticated clients.
grant select, insert, update, delete on public.acms_settings to authenticated;
grant select, insert, update, delete on public.acms_accounts to authenticated;
grant select, insert, update, delete on public.acms_categories to authenticated;
grant select, insert, update, delete on public.acms_recurring_transfers to authenticated;
grant select, insert, update, delete on public.acms_transactions to authenticated;

-- No table access is granted to anonymous. Login is required.
revoke all on public.acms_settings from anonymous;
revoke all on public.acms_accounts from anonymous;
revoke all on public.acms_categories from anonymous;
revoke all on public.acms_recurring_transfers from anonymous;
revoke all on public.acms_transactions from anonymous;

-- =============================================================
-- ACMS CASHFLOW V2.0 — SALDO BULANAN, REKONSILIASI, DAN IKON
-- Aman dijalankan pada proyek yang sudah memakai skema v1.
-- =============================================================

alter table public.acms_accounts
  add column if not exists icon_key text not null default 'acms';

alter table public.acms_accounts
  drop constraint if exists acms_accounts_icon_key_check;

alter table public.acms_accounts
  add constraint acms_accounts_icon_key_check
  check (icon_key in ('generic','acms','acms-alt','jago','wondr','bsi','bibit','stockbit','gopay','shopeepay','cash','education','business','bca','brimo','brimo-alt','mandiri','qris','seabank','dana','ovo','ajaib','sedekah-subuh','keluarga','ketahanan-pangan','nabung-emas','pdip','gerindra','pan','prabowo','jokowi','anies'));

-- Isi ikon untuk akun lama berdasarkan nama, tanpa menghapus pilihan manual yang sudah ada.
update public.acms_accounts set icon_key = 'jago'
where icon_key = 'acms' and (
  lower(name) like '%personal treasury%'
  or lower(name) like '%kantong belanja%'
  or lower(name) like '%bank jago%'
);

update public.acms_accounts set icon_key = 'bsi'
where icon_key = 'acms' and (
  lower(name) like '%education treasury%'
  or lower(name) like '%bsi%'
  or lower(name) like '%syariah%'
);

update public.acms_accounts set icon_key = 'wondr'
where icon_key = 'acms' and (lower(name) like '%wonder%' or lower(name) like '%wondr%' or lower(name) like '%bni%');

update public.acms_accounts set icon_key = 'stockbit'
where icon_key = 'acms' and (lower(name) like '%stockbit%' or lower(name) like '%rdn%');

update public.acms_accounts set icon_key = 'gopay'
where icon_key = 'acms' and lower(name) like '%gopay%';

update public.acms_accounts set icon_key = 'shopeepay'
where icon_key = 'acms' and (lower(name) like '%shopee pay%' or lower(name) like '%shopeepay%');

create table if not exists public.acms_period_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  account_id uuid not null,
  period_start date not null,
  opening_balance numeric(18,2) not null default 0,
  actual_closing_balance numeric(18,2),
  status text not null default 'draft' check (status in ('draft','finalized')),
  source text not null default 'manual' check (source in ('manual','carry_forward','legacy')),
  notes text not null default '',
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, account_id, period_start),
  foreign key (account_id, user_id) references public.acms_accounts(id, user_id) on delete cascade
);

create index if not exists acms_period_balances_user_period_idx
  on public.acms_period_balances(user_id, period_start, account_id);

create index if not exists acms_period_balances_account_idx
  on public.acms_period_balances(account_id, period_start desc);

drop trigger if exists acms_period_balances_updated_at on public.acms_period_balances;
create trigger acms_period_balances_updated_at before update on public.acms_period_balances
for each row execute function public.acms_set_updated_at();

alter table public.acms_period_balances enable row level security;

drop policy if exists "ACMS period balances select own" on public.acms_period_balances;
create policy "ACMS period balances select own" on public.acms_period_balances
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS period balances insert own" on public.acms_period_balances;
create policy "ACMS period balances insert own" on public.acms_period_balances
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS period balances update own" on public.acms_period_balances;
create policy "ACMS period balances update own" on public.acms_period_balances
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS period balances delete own" on public.acms_period_balances;
create policy "ACMS period balances delete own" on public.acms_period_balances
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_period_balances to authenticated;
revoke all on public.acms_period_balances from anonymous;

-- Menutup satu periode dan membawa saldo akhir menjadi saldo awal periode berikutnya
-- dalam satu transaksi database. Saldo aktual dipakai jika diisi; jika kosong,
-- saldo terhitung dari transaksi dipakai sebagai saldo akhir.
create or replace function public.acms_finalize_period(
  p_period_start date,
  p_next_period_start date,
  p_balances jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_item jsonb;
  v_account_id uuid;
  v_opening numeric(18,2);
  v_theoretical numeric(18,2);
  v_actual numeric(18,2);
  v_final numeric(18,2);
  v_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Pengguna belum terautentikasi';
  end if;

  if p_period_start is null or p_next_period_start is null or p_next_period_start <= p_period_start then
    raise exception 'Periode tidak valid';
  end if;

  if jsonb_typeof(p_balances) <> 'array' then
    raise exception 'p_balances harus berupa array JSON';
  end if;

  for v_item in select value from jsonb_array_elements(p_balances)
  loop
    v_account_id := (v_item ->> 'account_id')::uuid;
    v_opening := coalesce((v_item ->> 'opening_balance')::numeric, 0);
    v_theoretical := coalesce((v_item ->> 'theoretical_closing_balance')::numeric, v_opening);
    v_actual := case
      when v_item ? 'actual_closing_balance'
       and nullif(v_item ->> 'actual_closing_balance', '') is not null
      then (v_item ->> 'actual_closing_balance')::numeric
      else null
    end;
    v_final := coalesce(v_actual, v_theoretical);

    if not exists (
      select 1 from public.acms_accounts
      where id = v_account_id and user_id = v_user_id
    ) then
      raise exception 'Treasury/instrumen tidak ditemukan atau bukan milik pengguna';
    end if;

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance,
      actual_closing_balance, status, source, finalized_at
    ) values (
      v_user_id, v_account_id, p_period_start, v_opening,
      v_final, 'finalized', 'manual', now()
    )
    on conflict (user_id, account_id, period_start)
    do update set
      opening_balance = excluded.opening_balance,
      actual_closing_balance = excluded.actual_closing_balance,
      status = 'finalized',
      finalized_at = now();

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance,
      actual_closing_balance, status, source, finalized_at
    ) values (
      v_user_id, v_account_id, p_next_period_start, v_final,
      null, 'draft', 'carry_forward', null
    )
    on conflict (user_id, account_id, period_start)
    do update set
      opening_balance = excluded.opening_balance,
      actual_closing_balance = null,
      status = 'draft',
      source = 'carry_forward',
      finalized_at = null;

    v_count := v_count + 1;
  end loop;

  return jsonb_build_object(
    'period_start', p_period_start,
    'next_period_start', p_next_period_start,
    'accounts_processed', v_count
  );
end;
$$;

grant execute on function public.acms_finalize_period(date, date, jsonb) to authenticated;
revoke all on function public.acms_finalize_period(date, date, jsonb) from anonymous;



alter table if exists public.acms_settings
  add column if not exists acms_logo_path text;

-- =============================================================
-- ACMS CASHFLOW v2.2.0 — LOGO KUSTOM, BIBIT, DAN STORAGE
-- Jalankan setelah supabase_v2_migration.sql pada proyek yang sama.
-- =============================================================

alter table public.acms_accounts
  add column if not exists custom_logo_path text;

alter table public.acms_accounts
  drop constraint if exists acms_accounts_icon_key_check;

alter table public.acms_accounts
  add constraint acms_accounts_icon_key_check
  check (icon_key in ('generic','acms','acms-alt','jago','wondr','bsi','bibit','stockbit','gopay','shopeepay','cash','education','business','bca','brimo','brimo-alt','mandiri','qris','seabank','dana','ovo','ajaib','sedekah-subuh','keluarga','ketahanan-pangan','nabung-emas','pdip','gerindra','pan','prabowo','jokowi','anies'));

-- RDN Wallet memakai identitas Bibit sebagai logo bawaan.
update public.acms_accounts
set icon_key = 'bibit'
where lower(name) like '%rdn%' and custom_logo_path is null;

-- [RC35NR-A1] Supabase Storage section removed; private user assets use Cloudflare R2.

-- ============================================================================
-- PERSONALISASI IDENTITAS, LATAR, CAP, DAN BRANDING PER PENGGUNA
-- ============================================================================

alter table public.acms_settings
  add column if not exists report_title text not null default 'Laporan Keuangan',
  add column if not exists signatory_name text not null default 'Isikan nama Anda',
  add column if not exists signatory_role text not null default 'Founder',
  add column if not exists custom_stamp_path text,
  add column if not exists selected_builtin_stamp text,
  add column if not exists show_powered_by boolean not null default true;

alter table public.acms_settings
  drop constraint if exists acms_settings_selected_builtin_stamp_check;

alter table public.acms_settings
  add constraint acms_settings_selected_builtin_stamp_check
  check (
    selected_builtin_stamp is null
    or selected_builtin_stamp in (
      'agree','approved','verified','reviewed','paid',
      'butterfly','cat','bee','flower','panda','custom'
    )
  );

-- Satu baris branding untuk setiap pengguna Auth.
-- Tabel ini tidak dapat dibaca sebelum login sehingga halaman login tetap generik.
create table if not exists public.acms_user_branding (
  user_id uuid primary key default auth.user_id()::uuid,
  app_name text not null default 'Isikan Nama Sistem Anda' check (char_length(trim(app_name)) between 1 and 80),
  app_short_name text not null default 'FT' check (char_length(trim(app_short_name)) between 1 and 12),
  app_subtitle text not null default 'Treasury dan Pelaporan Keuangan' check (char_length(trim(app_subtitle)) between 1 and 120),
  logo_path text,
  background_path text,
  use_custom_background boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists acms_user_branding_updated_at on public.acms_user_branding;
create trigger acms_user_branding_updated_at before update on public.acms_user_branding
for each row execute function public.acms_set_updated_at();

alter table public.acms_user_branding enable row level security;

drop policy if exists "ACMS user branding select own" on public.acms_user_branding;
create policy "ACMS user branding select own" on public.acms_user_branding
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS user branding insert own" on public.acms_user_branding;
create policy "ACMS user branding insert own" on public.acms_user_branding
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS user branding update own" on public.acms_user_branding;
create policy "ACMS user branding update own" on public.acms_user_branding
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS user branding delete own" on public.acms_user_branding;
create policy "ACMS user branding delete own" on public.acms_user_branding
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_user_branding to authenticated;
revoke all on public.acms_user_branding from anonymous;

-- Migrasi otomatis dari v1.0.2 bila tabel branding tunggal masih ada.
do $$
begin
  if to_regclass('public.acms_public_branding') is not null then
    execute $migration$
      insert into public.acms_user_branding (
        user_id, app_name, app_short_name, app_subtitle,
        logo_path, background_path, use_custom_background,
        created_at, updated_at
      )
      select
        owner_id, app_name, app_short_name, app_subtitle,
        logo_path, background_path, use_custom_background,
        created_at, updated_at
      from public.acms_public_branding
      on conflict (user_id) do nothing
    $migration$;
    execute 'drop table public.acms_public_branding cascade';
  end if;
end;
$$;

-- [RC35NR-A1] Supabase branding Storage section removed; private user assets use Cloudflare R2.

-- ============================================================================
-- PAPAN FOKUS v1.2
-- Catatan privat terpisah untuk setiap pengguna Auth.
-- ============================================================================

create table if not exists public.acms_focus_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  title text not null default '',
  content text not null,
  color text not null default 'blue',
  is_pinned boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint acms_focus_notes_title_length check (char_length(title) <= 100),
  constraint acms_focus_notes_content_length check (char_length(trim(content)) between 1 and 1000),
  constraint acms_focus_notes_color_check check (color in ('blue','cyan','green','amber','rose','violet')),
  constraint acms_focus_notes_sort_order_check check (sort_order between 0 and 1000000)
);

create index if not exists acms_focus_notes_user_order_idx
  on public.acms_focus_notes(user_id, is_pinned desc, sort_order asc, updated_at desc);

drop trigger if exists acms_focus_notes_updated_at on public.acms_focus_notes;
create trigger acms_focus_notes_updated_at
before update on public.acms_focus_notes
for each row execute function public.acms_set_updated_at();

alter table public.acms_focus_notes enable row level security;

drop policy if exists "ACMS focus notes select own" on public.acms_focus_notes;
create policy "ACMS focus notes select own" on public.acms_focus_notes
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS focus notes insert own" on public.acms_focus_notes;
create policy "ACMS focus notes insert own" on public.acms_focus_notes
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS focus notes update own" on public.acms_focus_notes;
create policy "ACMS focus notes update own" on public.acms_focus_notes
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS focus notes delete own" on public.acms_focus_notes;
create policy "ACMS focus notes delete own" on public.acms_focus_notes
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_focus_notes to authenticated;
revoke all on public.acms_focus_notes from anonymous;

-- Tidak ada INSERT data pengguna di installer ini.
-- Akun Auth dibuat melalui alur registrasi mandiri ACMS menggunakan Supabase Auth.
-- Pengguna membuat kata sandinya sendiri pada halaman Daftar ACMS.

-- [RC35NR-A1] Supabase Auth profile-sync section omitted in greenfield Neon database.

-- ============================================================================
-- ACMS PERSONALIZED TREASURY v1.2 -> v1.3 MULTI-USER
-- Migrasi aditif dan idempoten. Tidak mengubah tabel, policy, trigger, fungsi,
-- RPC, atau data bisnis versi lama.
-- Jalankan pada Supabase SQL Editor untuk database ACMS v1.2 yang sudah aktif.
-- ============================================================================

begin;

-- --------------------------------------------------------------------------
-- 1. Taksonomi pengeluaran dan status perencanaan
-- --------------------------------------------------------------------------

create table if not exists public.acms_spending_characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  label text not null check (char_length(trim(label)) between 1 and 60),
  color text not null default 'blue'
    check (color in ('blue','cyan','green','amber','rose','violet')),
  sort_order integer not null default 0 check (sort_order >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, label)
);

create table if not exists public.acms_planning_statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  system_key text,
  label text not null check (char_length(trim(label)) between 1 and 60),
  color text not null default 'blue'
    check (color in ('blue','cyan','green','amber','rose','violet')),
  sort_order integer not null default 0 check (sort_order >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (system_key is null or system_key = 'ideal'),
  unique (id, user_id),
  unique (user_id, system_key),
  unique (user_id, label)
);

create table if not exists public.acms_category_classifications (
  category_id uuid primary key,
  user_id uuid not null default auth.user_id()::uuid,
  spending_character_id uuid,
  planning_status_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id)
    references public.acms_categories(id, user_id) on delete cascade,
  foreign key (spending_character_id, user_id)
    references public.acms_spending_characters(id, user_id) on delete restrict,
  foreign key (planning_status_id, user_id)
    references public.acms_planning_statuses(id, user_id) on delete restrict
);

create table if not exists public.acms_transaction_classifications (
  transaction_id uuid primary key references public.acms_transactions(id) on delete cascade,
  user_id uuid not null default auth.user_id()::uuid,
  source_category_id uuid,
  spending_character_id uuid,
  planning_status_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (source_category_id, user_id)
    references public.acms_categories(id, user_id) on delete restrict,
  foreign key (spending_character_id, user_id)
    references public.acms_spending_characters(id, user_id) on delete restrict,
  foreign key (planning_status_id, user_id)
    references public.acms_planning_statuses(id, user_id) on delete restrict
);

-- --------------------------------------------------------------------------
-- 2. Snapshot Saldo Utang per periode
-- --------------------------------------------------------------------------

create table if not exists public.acms_period_debt_summary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  period_start date not null,
  outstanding_amount numeric(18,2) not null check (outstanding_amount >= 0),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period_start)
);

-- --------------------------------------------------------------------------
-- 3. Log finalisasi v1.3 untuk provenance carry-forward dan safe reopen
-- --------------------------------------------------------------------------

create table if not exists public.acms_period_closure_log_v1_3 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  period_start date not null,
  next_period_start date not null,
  status text not null default 'finalized'
    check (status in ('finalized','reopened')),
  request_balances jsonb not null default '[]'::jsonb
    check (jsonb_typeof(request_balances) = 'array'),
  current_before_rows jsonb not null default '[]'::jsonb
    check (jsonb_typeof(current_before_rows) = 'array'),
  current_finalized_rows jsonb not null default '[]'::jsonb
    check (jsonb_typeof(current_finalized_rows) = 'array'),
  carry_forward_rows jsonb not null default '[]'::jsonb
    check (jsonb_typeof(carry_forward_rows) = 'array'),
  finalized_at timestamptz not null default now(),
  reopened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (next_period_start > period_start),
  unique (user_id, period_start)
);

-- --------------------------------------------------------------------------
-- 4. Indeks query yang digunakan frontend dan laporan
-- --------------------------------------------------------------------------

create index if not exists acms_spending_characters_user_active_order_idx
  on public.acms_spending_characters(user_id, active, sort_order, created_at);

create index if not exists acms_planning_statuses_user_active_order_idx
  on public.acms_planning_statuses(user_id, active, sort_order, created_at);

create index if not exists acms_category_classifications_user_idx
  on public.acms_category_classifications(user_id, category_id);

create index if not exists acms_transaction_classifications_user_idx
  on public.acms_transaction_classifications(user_id, transaction_id);

create index if not exists acms_transaction_classifications_planning_idx
  on public.acms_transaction_classifications(user_id, planning_status_id);

create index if not exists acms_period_debt_summary_user_period_idx
  on public.acms_period_debt_summary(user_id, period_start desc);

create index if not exists acms_period_closure_log_user_period_idx
  on public.acms_period_closure_log_v1_3(user_id, period_start desc, status);

-- --------------------------------------------------------------------------
-- 5. Updated-at dan penjagaan integritas objek baru
-- --------------------------------------------------------------------------

drop trigger if exists acms_spending_characters_updated_at on public.acms_spending_characters;
create trigger acms_spending_characters_updated_at
before update on public.acms_spending_characters
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_planning_statuses_updated_at on public.acms_planning_statuses;
create trigger acms_planning_statuses_updated_at
before update on public.acms_planning_statuses
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_category_classifications_updated_at on public.acms_category_classifications;
create trigger acms_category_classifications_updated_at
before update on public.acms_category_classifications
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_transaction_classifications_updated_at on public.acms_transaction_classifications;
create trigger acms_transaction_classifications_updated_at
before update on public.acms_transaction_classifications
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_period_debt_summary_updated_at on public.acms_period_debt_summary;
create trigger acms_period_debt_summary_updated_at
before update on public.acms_period_debt_summary
for each row execute function public.acms_set_updated_at();

drop trigger if exists acms_period_closure_log_updated_at on public.acms_period_closure_log_v1_3;
create trigger acms_period_closure_log_updated_at
before update on public.acms_period_closure_log_v1_3
for each row execute function public.acms_set_updated_at();

create or replace function public.acms_protect_planning_core_v1_3()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE')
     and new.system_key = 'ideal'
     and new.active is not true then
    raise exception 'Status Perencanaan inti tidak dapat diarsipkan';
  end if;

  if tg_op = 'DELETE' and old.system_key = 'ideal' then
    raise exception 'Status Perencanaan inti tidak dapat dihapus';
  end if;

  if tg_op = 'UPDATE' and old.system_key = 'ideal' then
    if new.system_key is distinct from 'ideal' then
      raise exception 'system_key status inti tidak dapat diubah';
    end if;
    if new.active is not true then
      raise exception 'Status Perencanaan inti tidak dapat diarsipkan';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists acms_planning_statuses_protect_core_v1_3 on public.acms_planning_statuses;
create trigger acms_planning_statuses_protect_core_v1_3
before insert or update or delete on public.acms_planning_statuses
for each row execute function public.acms_protect_planning_core_v1_3();

create or replace function public.acms_validate_transaction_classification_owner_v1_3()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.acms_transactions t
    where t.id = new.transaction_id
      and t.user_id = new.user_id
  ) then
    raise exception 'Transaksi klasifikasi bukan milik pengguna yang sama';
  end if;
  return new;
end;
$$;

drop trigger if exists acms_transaction_classifications_owner_v1_3
  on public.acms_transaction_classifications;
create trigger acms_transaction_classifications_owner_v1_3
before insert or update on public.acms_transaction_classifications
for each row execute function public.acms_validate_transaction_classification_owner_v1_3();

-- --------------------------------------------------------------------------
-- 6. Row Level Security: setiap pengguna hanya dapat mengakses datanya sendiri
-- --------------------------------------------------------------------------

alter table public.acms_spending_characters enable row level security;
alter table public.acms_planning_statuses enable row level security;
alter table public.acms_category_classifications enable row level security;
alter table public.acms_transaction_classifications enable row level security;
alter table public.acms_period_debt_summary enable row level security;
alter table public.acms_period_closure_log_v1_3 enable row level security;

drop policy if exists "ACMS v13 spending characters select own" on public.acms_spending_characters;
create policy "ACMS v13 spending characters select own"
on public.acms_spending_characters for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 spending characters insert own" on public.acms_spending_characters;
create policy "ACMS v13 spending characters insert own"
on public.acms_spending_characters for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 spending characters update own" on public.acms_spending_characters;
create policy "ACMS v13 spending characters update own"
on public.acms_spending_characters for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 spending characters delete own" on public.acms_spending_characters;
create policy "ACMS v13 spending characters delete own"
on public.acms_spending_characters for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 planning statuses select own" on public.acms_planning_statuses;
create policy "ACMS v13 planning statuses select own"
on public.acms_planning_statuses for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 planning statuses insert own" on public.acms_planning_statuses;
create policy "ACMS v13 planning statuses insert own"
on public.acms_planning_statuses for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 planning statuses update own" on public.acms_planning_statuses;
create policy "ACMS v13 planning statuses update own"
on public.acms_planning_statuses for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 planning statuses delete own" on public.acms_planning_statuses;
create policy "ACMS v13 planning statuses delete own"
on public.acms_planning_statuses for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 category classifications select own" on public.acms_category_classifications;
create policy "ACMS v13 category classifications select own"
on public.acms_category_classifications for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 category classifications insert own" on public.acms_category_classifications;
create policy "ACMS v13 category classifications insert own"
on public.acms_category_classifications for insert to authenticated
with check (
  (select auth.user_id()::uuid) = user_id
  and exists (
    select 1 from public.acms_categories c
    where c.id = category_id and c.user_id = (select auth.user_id()::uuid)
  )
);

drop policy if exists "ACMS v13 category classifications update own" on public.acms_category_classifications;
create policy "ACMS v13 category classifications update own"
on public.acms_category_classifications for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check (
  (select auth.user_id()::uuid) = user_id
  and exists (
    select 1 from public.acms_categories c
    where c.id = category_id and c.user_id = (select auth.user_id()::uuid)
  )
);

drop policy if exists "ACMS v13 category classifications delete own" on public.acms_category_classifications;
create policy "ACMS v13 category classifications delete own"
on public.acms_category_classifications for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 transaction classifications select own" on public.acms_transaction_classifications;
create policy "ACMS v13 transaction classifications select own"
on public.acms_transaction_classifications for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 transaction classifications insert own" on public.acms_transaction_classifications;
create policy "ACMS v13 transaction classifications insert own"
on public.acms_transaction_classifications for insert to authenticated
with check (
  (select auth.user_id()::uuid) = user_id
  and exists (
    select 1 from public.acms_transactions t
    where t.id = transaction_id and t.user_id = (select auth.user_id()::uuid)
  )
);

drop policy if exists "ACMS v13 transaction classifications update own" on public.acms_transaction_classifications;
create policy "ACMS v13 transaction classifications update own"
on public.acms_transaction_classifications for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check (
  (select auth.user_id()::uuid) = user_id
  and exists (
    select 1 from public.acms_transactions t
    where t.id = transaction_id and t.user_id = (select auth.user_id()::uuid)
  )
);

drop policy if exists "ACMS v13 transaction classifications delete own" on public.acms_transaction_classifications;
create policy "ACMS v13 transaction classifications delete own"
on public.acms_transaction_classifications for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 debt summary select own" on public.acms_period_debt_summary;
create policy "ACMS v13 debt summary select own"
on public.acms_period_debt_summary for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 debt summary insert own" on public.acms_period_debt_summary;
create policy "ACMS v13 debt summary insert own"
on public.acms_period_debt_summary for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 debt summary update own" on public.acms_period_debt_summary;
create policy "ACMS v13 debt summary update own"
on public.acms_period_debt_summary for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS v13 debt summary delete own" on public.acms_period_debt_summary;
create policy "ACMS v13 debt summary delete own"
on public.acms_period_debt_summary for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

-- Log finalisasi hanya dibaca langsung. Penulisan dilakukan oleh RPC v1.3.
drop policy if exists "ACMS v13 closure log select own" on public.acms_period_closure_log_v1_3;
create policy "ACMS v13 closure log select own"
on public.acms_period_closure_log_v1_3 for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_spending_characters to authenticated;
grant select, insert, update, delete on public.acms_planning_statuses to authenticated;
grant select, insert, update, delete on public.acms_category_classifications to authenticated;
grant select, insert, update, delete on public.acms_transaction_classifications to authenticated;
grant select, insert, update, delete on public.acms_period_debt_summary to authenticated;
grant select on public.acms_period_closure_log_v1_3 to authenticated;

revoke all on public.acms_spending_characters from anonymous;
revoke all on public.acms_planning_statuses from anonymous;
revoke all on public.acms_category_classifications from anonymous;
revoke all on public.acms_transaction_classifications from anonymous;
revoke all on public.acms_period_debt_summary from anonymous;
revoke all on public.acms_period_closure_log_v1_3 from anonymous;

-- --------------------------------------------------------------------------
-- 7. RPC finalisasi aman, pemeriksaan reopen, dan reopen atomik
-- --------------------------------------------------------------------------

create or replace function public.acms_finalize_period_v1_3(
  p_period_start date,
  p_next_period_start date,
  p_balances jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_item jsonb;
  v_account_id uuid;
  v_opening numeric(18,2);
  v_theoretical numeric(18,2);
  v_actual numeric(18,2);
  v_final numeric(18,2);
  v_count integer := 0;
  v_seen_accounts uuid[] := array[]::uuid[];
  v_had_current boolean;
  v_current_before public.acms_period_balances%rowtype;
  v_current_after public.acms_period_balances%rowtype;
  v_next_after public.acms_period_balances%rowtype;
  v_before_rows jsonb := '[]'::jsonb;
  v_finalized_rows jsonb := '[]'::jsonb;
  v_carry_rows jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception 'Pengguna belum terautentikasi';
  end if;
  if p_period_start is null or p_next_period_start is null
     or p_next_period_start <= p_period_start then
    raise exception 'Periode tidak valid';
  end if;
  if p_next_period_start <> (p_period_start + interval '1 month')::date then
    raise exception 'Periode berikutnya harus tepat satu bulan setelah periode yang ditutup';
  end if;
  if jsonb_typeof(p_balances) <> 'array' or jsonb_array_length(p_balances) = 0 then
    raise exception 'p_balances harus berupa array JSON yang tidak kosong';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 130));

  if exists (
    select 1 from public.acms_transactions
    where user_id = v_user_id
      and transaction_date >= p_next_period_start
      and transaction_date < (p_next_period_start + interval '1 month')::date
  ) then
    raise exception 'Periode berikutnya sudah memiliki transaksi';
  end if;

  if exists (
    select 1 from public.acms_period_balances
    where user_id = v_user_id and period_start = p_next_period_start
  ) then
    raise exception 'Periode berikutnya sudah memiliki saldo; finalisasi diblokir agar data tidak tertimpa';
  end if;

  if exists (
    select 1 from public.acms_period_balances
    where user_id = v_user_id
      and period_start > p_period_start
      and status = 'finalized'
  ) then
    raise exception 'Terdapat periode setelahnya yang sudah ditutup';
  end if;

  for v_item in select value from jsonb_array_elements(p_balances)
  loop
    v_account_id := nullif(v_item ->> 'account_id', '')::uuid;
    if v_account_id is null or v_account_id = any(v_seen_accounts) then
      raise exception 'Daftar treasury tidak valid atau berisi duplikat';
    end if;
    v_seen_accounts := array_append(v_seen_accounts, v_account_id);

    if not exists (
      select 1 from public.acms_accounts
      where id = v_account_id and user_id = v_user_id
    ) then
      raise exception 'Treasury/instrumen tidak ditemukan atau bukan milik pengguna';
    end if;

    v_opening := coalesce((v_item ->> 'opening_balance')::numeric, 0);
    v_theoretical := coalesce((v_item ->> 'theoretical_closing_balance')::numeric, v_opening);
    v_actual := case
      when v_item ? 'actual_closing_balance'
       and nullif(v_item ->> 'actual_closing_balance', '') is not null
      then (v_item ->> 'actual_closing_balance')::numeric
      else null
    end;
    v_final := coalesce(v_actual, v_theoretical);

    select * into v_current_before
    from public.acms_period_balances
    where user_id = v_user_id
      and account_id = v_account_id
      and period_start = p_period_start
    for update;
    v_had_current := found;

    v_before_rows := v_before_rows || jsonb_build_array(
      jsonb_build_object(
        'account_id', v_account_id,
        'existed', v_had_current,
        'row', case when v_had_current then to_jsonb(v_current_before) else null end
      )
    );

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance,
      actual_closing_balance, status, source, finalized_at
    ) values (
      v_user_id, v_account_id, p_period_start, v_opening,
      v_final, 'finalized', 'manual', now()
    )
    on conflict (user_id, account_id, period_start)
    do update set
      opening_balance = excluded.opening_balance,
      actual_closing_balance = excluded.actual_closing_balance,
      status = 'finalized',
      finalized_at = excluded.finalized_at
    returning * into v_current_after;

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance,
      actual_closing_balance, status, source, finalized_at
    ) values (
      v_user_id, v_account_id, p_next_period_start, v_final,
      null, 'draft', 'carry_forward', null
    )
    returning * into v_next_after;

    v_finalized_rows := v_finalized_rows || jsonb_build_array(to_jsonb(v_current_after));
    v_carry_rows := v_carry_rows || jsonb_build_array(to_jsonb(v_next_after));
    v_count := v_count + 1;
  end loop;

  insert into public.acms_period_closure_log_v1_3 (
    user_id, period_start, next_period_start, status,
    request_balances, current_before_rows, current_finalized_rows,
    carry_forward_rows, finalized_at, reopened_at
  ) values (
    v_user_id, p_period_start, p_next_period_start, 'finalized',
    p_balances, v_before_rows, v_finalized_rows,
    v_carry_rows, now(), null
  )
  on conflict (user_id, period_start)
  do update set
    next_period_start = excluded.next_period_start,
    status = 'finalized',
    request_balances = excluded.request_balances,
    current_before_rows = excluded.current_before_rows,
    current_finalized_rows = excluded.current_finalized_rows,
    carry_forward_rows = excluded.carry_forward_rows,
    finalized_at = excluded.finalized_at,
    reopened_at = null;

  return jsonb_build_object(
    'period_start', p_period_start,
    'next_period_start', p_next_period_start,
    'accounts_processed', v_count
  );
end;
$$;

create or replace function public.acms_check_reopen_period_v1_3(
  p_period_start date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_item jsonb;
  v_expected_count integer;
begin
  if v_user_id is null then
    return jsonb_build_object('can_reopen', false, 'reason', 'Pengguna belum terautentikasi');
  end if;

  select * into v_log
  from public.acms_period_closure_log_v1_3
  where user_id = v_user_id and period_start = p_period_start;

  if not found then
    return jsonb_build_object(
      'can_reopen', false,
      'reason', 'Periode legacy tidak memiliki log provenance v1.3 dan tidak dapat dibuka otomatis.'
    );
  end if;
  if v_log.status <> 'finalized' then
    return jsonb_build_object('can_reopen', false, 'reason', 'Periode ini sudah dibuka kembali.');
  end if;
  if exists (
    select 1 from public.acms_period_balances
    where user_id = v_user_id
      and period_start > p_period_start
      and status = 'finalized'
  ) then
    return jsonb_build_object('can_reopen', false, 'reason', 'Terdapat periode setelahnya yang sudah ditutup.');
  end if;
  if exists (
    select 1 from public.acms_transactions
    where user_id = v_user_id
      and transaction_date >= v_log.next_period_start
      and transaction_date < (v_log.next_period_start + interval '1 month')::date
  ) then
    return jsonb_build_object('can_reopen', false, 'reason', 'Periode berikutnya sudah memiliki transaksi.');
  end if;

  v_expected_count := jsonb_array_length(v_log.carry_forward_rows);
  if (
    select count(*) from public.acms_period_balances
    where user_id = v_user_id and period_start = v_log.next_period_start
  ) <> v_expected_count then
    return jsonb_build_object('can_reopen', false, 'reason', 'Saldo periode berikutnya telah berubah atau memiliki input manual.');
  end if;

  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    if not exists (
      select 1 from public.acms_period_balances p
      where p.id = (v_item ->> 'id')::uuid
        and p.user_id = v_user_id
        and p.account_id = (v_item ->> 'account_id')::uuid
        and p.period_start = v_log.next_period_start
        and p.opening_balance = (v_item ->> 'opening_balance')::numeric
        and p.actual_closing_balance is null
        and p.status = 'draft'
        and p.source = 'carry_forward'
    ) then
      return jsonb_build_object('can_reopen', false, 'reason', 'Carry-forward otomatis tidak lagi identik dengan log finalisasi.');
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(v_log.current_finalized_rows)
  loop
    if not exists (
      select 1 from public.acms_period_balances p
      where p.id = (v_item ->> 'id')::uuid
        and p.user_id = v_user_id
        and p.account_id = (v_item ->> 'account_id')::uuid
        and p.period_start = p_period_start
        and p.opening_balance = (v_item ->> 'opening_balance')::numeric
        and p.actual_closing_balance is not distinct from (v_item ->> 'actual_closing_balance')::numeric
        and p.status = 'finalized'
    ) then
      return jsonb_build_object('can_reopen', false, 'reason', 'Saldo periode yang ditutup telah berubah dari snapshot finalisasi.');
    end if;
  end loop;

  return jsonb_build_object(
    'can_reopen', true,
    'reason', 'Periode berikutnya kosong dan seluruh carry-forward terverifikasi.',
    'next_period_start', v_log.next_period_start
  );
end;
$$;

create or replace function public.acms_reopen_period_v1_3(
  p_period_start date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_check jsonb;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_item jsonb;
  v_before jsonb;
  v_deleted integer := 0;
  v_restored integer := 0;
begin
  if v_user_id is null then
    raise exception 'Pengguna belum terautentikasi';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 130));
  v_check := public.acms_check_reopen_period_v1_3(p_period_start);
  if coalesce((v_check ->> 'can_reopen')::boolean, false) is not true then
    raise exception '%', coalesce(v_check ->> 'reason', 'Periode tidak dapat dibuka kembali');
  end if;

  select * into strict v_log
  from public.acms_period_closure_log_v1_3
  where user_id = v_user_id and period_start = p_period_start
  for update;

  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    delete from public.acms_period_balances
    where id = (v_item ->> 'id')::uuid and user_id = v_user_id;
    v_deleted := v_deleted + 1;
  end loop;

  for v_item in select value from jsonb_array_elements(v_log.current_before_rows)
  loop
    v_before := v_item -> 'row';
    if coalesce((v_item ->> 'existed')::boolean, false) then
      update public.acms_period_balances
      set
        opening_balance = (v_before ->> 'opening_balance')::numeric,
        actual_closing_balance = nullif(v_before ->> 'actual_closing_balance', '')::numeric,
        status = v_before ->> 'status',
        source = v_before ->> 'source',
        notes = coalesce(v_before ->> 'notes', ''),
        finalized_at = nullif(v_before ->> 'finalized_at', '')::timestamptz
      where id = (v_before ->> 'id')::uuid
        and user_id = v_user_id;
    else
      delete from public.acms_period_balances
      where user_id = v_user_id
        and account_id = (v_item ->> 'account_id')::uuid
        and period_start = p_period_start;
    end if;
    v_restored := v_restored + 1;
  end loop;

  update public.acms_period_closure_log_v1_3
  set status = 'reopened', reopened_at = now()
  where id = v_log.id and user_id = v_user_id;

  return jsonb_build_object(
    'period_start', p_period_start,
    'carry_forward_rows_deleted', v_deleted,
    'current_rows_restored', v_restored
  );
end;
$$;

revoke all on function public.acms_finalize_period_v1_3(date, date, jsonb) from public, anonymous;
revoke all on function public.acms_check_reopen_period_v1_3(date) from public, anonymous;
revoke all on function public.acms_reopen_period_v1_3(date) from public, anonymous;

grant execute on function public.acms_finalize_period_v1_3(date, date, jsonb) to authenticated;
grant execute on function public.acms_check_reopen_period_v1_3(date) to authenticated;
grant execute on function public.acms_reopen_period_v1_3(date) to authenticated;


-- --------------------------------------------------------------------------
-- 10. Penghapusan aman laporan lama (dua periode terbaru dilindungi)
-- --------------------------------------------------------------------------

-- ============================================================================
-- ACMS v1.3.1 — PENGHAPUSAN AMAN DATA LAPORAN LAMA
--
-- Aturan:
-- - Dua periode terbaru yang masih memiliki data selalu dilindungi.
-- - Hanya periode peringkat ke-3 dan yang lebih lama yang dapat dihapus massal.
-- - Penghapusan dilakukan melalui RPC agar pemeriksaan kembali berlangsung di
--   database, bukan hanya di antarmuka.
-- - Snapshot saldo awal periode berikutnya yang masih dipertahankan dibuat
--   hanya untuk rekening yang belum memiliki snapshot, agar kesinambungan
--   laporan dua periode terbaru tidak berubah.
-- ============================================================================

create or replace function public.acms_period_start_for_date_v1_3_1(
  p_date date,
  p_start_day integer
)
returns date
language sql
immutable
strict
set search_path = public
as $$
  select case
    when extract(day from p_date)::integer >= greatest(1, least(28, p_start_day))
      then make_date(
        extract(year from p_date)::integer,
        extract(month from p_date)::integer,
        greatest(1, least(28, p_start_day))
      )
    else (
      make_date(
        extract(year from p_date)::integer,
        extract(month from p_date)::integer,
        greatest(1, least(28, p_start_day))
      ) - interval '1 month'
    )::date
  end;
$$;

create or replace function public.acms_report_period_delete_status_v1_3_1(
  p_period_start date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_start_day integer := 15;
  v_period_end date;
  v_rank integer;
  v_period_count integer := 0;
  v_protected_periods date[] := array[]::date[];
  v_transaction_count integer := 0;
  v_classification_count integer := 0;
  v_balance_count integer := 0;
  v_debt_count integer := 0;
  v_closure_count integer := 0;
  v_reason text;
begin
  if v_user_id is null then
    raise exception 'Pengguna belum terautentikasi';
  end if;
  if p_period_start is null then
    raise exception 'Periode laporan wajib dipilih';
  end if;

  select greatest(1, least(28, coalesce(period_start_day, 1)))
  into v_start_day
  from public.acms_settings
  where user_id = v_user_id;
  v_start_day := coalesce(v_start_day, 15);

  if extract(day from p_period_start)::integer <> v_start_day then
    raise exception 'Tanggal awal periode tidak sesuai pengaturan bulan ACMS';
  end if;

  v_period_end := (p_period_start + interval '1 month')::date;

  with data_periods as (
    select distinct b.period_start
    from public.acms_period_balances b
    where b.user_id = v_user_id

    union

    select distinct public.acms_period_start_for_date_v1_3_1(t.transaction_date, v_start_day)
    from public.acms_transactions t
    where t.user_id = v_user_id

    union

    select distinct d.period_start
    from public.acms_period_debt_summary d
    where d.user_id = v_user_id

    union

    select distinct l.period_start
    from public.acms_period_closure_log_v1_3 l
    where l.user_id = v_user_id
  ), ranked as (
    select period_start, row_number() over (order by period_start desc)::integer as period_rank
    from data_periods
  )
  select
    (select period_rank from ranked where period_start = p_period_start),
    (select count(*)::integer from ranked),
    coalesce((select array_agg(period_start order by period_start desc) from ranked where period_rank <= 2), array[]::date[])
  into v_rank, v_period_count, v_protected_periods;

  select count(*)::integer into v_transaction_count
  from public.acms_transactions
  where user_id = v_user_id
    and transaction_date >= p_period_start
    and transaction_date < v_period_end;

  select count(*)::integer into v_classification_count
  from public.acms_transaction_classifications c
  join public.acms_transactions t on t.id = c.transaction_id
  where c.user_id = v_user_id
    and t.user_id = v_user_id
    and t.transaction_date >= p_period_start
    and t.transaction_date < v_period_end;

  select count(*)::integer into v_balance_count
  from public.acms_period_balances
  where user_id = v_user_id
    and period_start = p_period_start;

  select count(*)::integer into v_debt_count
  from public.acms_period_debt_summary
  where user_id = v_user_id
    and period_start = p_period_start;

  select count(*)::integer into v_closure_count
  from public.acms_period_closure_log_v1_3
  where user_id = v_user_id
    and period_start = p_period_start;

  v_reason := case
    when v_rank is null then 'no_data'
    when v_rank <= 2 then 'protected_latest_two'
    else 'eligible'
  end;

  return jsonb_build_object(
    'eligible', coalesce(v_rank > 2, false),
    'reason', v_reason,
    'target_rank', v_rank,
    'period_count', v_period_count,
    'protected_periods', to_jsonb(v_protected_periods),
    'transaction_count', v_transaction_count,
    'classification_count', v_classification_count,
    'balance_count', v_balance_count,
    'debt_count', v_debt_count,
    'closure_count', v_closure_count,
    'total_rows', v_transaction_count + v_classification_count + v_balance_count + v_debt_count + v_closure_count
  );
end;
$$;

create or replace function public.acms_delete_financial_period_v1_3_1(
  p_period_start date,
  p_next_opening_balances jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_status jsonb;
  v_period_end date;
  v_next_period_has_data boolean := false;
  v_preserved_balances integer := 0;
  v_transactions_deleted integer := 0;
  v_classifications_deleted integer := 0;
  v_balances_deleted integer := 0;
  v_debt_deleted integer := 0;
  v_closures_deleted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Pengguna belum terautentikasi';
  end if;
  if p_period_start is null then
    raise exception 'Periode laporan wajib dipilih';
  end if;
  if jsonb_typeof(coalesce(p_next_opening_balances, '[]'::jsonb)) <> 'array' then
    raise exception 'Snapshot saldo berikutnya harus berupa array JSON';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 131));

  v_status := public.acms_report_period_delete_status_v1_3_1(p_period_start);
  if coalesce((v_status ->> 'eligible')::boolean, false) is not true then
    if v_status ->> 'reason' = 'protected_latest_two' then
      raise exception 'Dua periode laporan terbaru dilindungi dan tidak dapat dihapus';
    elsif v_status ->> 'reason' = 'no_data' then
      raise exception 'Periode ini tidak memiliki data laporan yang dapat dihapus';
    else
      raise exception 'Periode ini tidak memenuhi syarat penghapusan';
    end if;
  end if;

  v_period_end := (p_period_start + interval '1 month')::date;

  select exists (
    select 1 from public.acms_period_balances b
      where b.user_id = v_user_id and b.period_start = v_period_end
    union all
    select 1 from public.acms_transactions t
      where t.user_id = v_user_id
        and t.transaction_date >= v_period_end
        and t.transaction_date < (v_period_end + interval '1 month')::date
    union all
    select 1 from public.acms_period_debt_summary d
      where d.user_id = v_user_id and d.period_start = v_period_end
    union all
    select 1 from public.acms_period_closure_log_v1_3 l
      where l.user_id = v_user_id and l.period_start = v_period_end
  ) into v_next_period_has_data;

  if v_next_period_has_data then
    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance,
      actual_closing_balance, status, source, notes
    )
    select
      v_user_id,
      a.id,
      v_period_end,
      j.opening_balance,
      null,
      'draft',
      'carry_forward',
      'Snapshot batas otomatis sebelum data periode lama dihapus.'
    from jsonb_to_recordset(coalesce(p_next_opening_balances, '[]'::jsonb))
      as j(account_id uuid, opening_balance numeric)
    join public.acms_accounts a
      on a.id = j.account_id and a.user_id = v_user_id
    where j.opening_balance is not null
    on conflict (user_id, account_id, period_start) do nothing;

    get diagnostics v_preserved_balances = row_count;
  end if;

  select count(*)::integer into v_classifications_deleted
  from public.acms_transaction_classifications c
  join public.acms_transactions t on t.id = c.transaction_id
  where c.user_id = v_user_id
    and t.user_id = v_user_id
    and t.transaction_date >= p_period_start
    and t.transaction_date < v_period_end;

  delete from public.acms_transactions
  where user_id = v_user_id
    and transaction_date >= p_period_start
    and transaction_date < v_period_end;
  get diagnostics v_transactions_deleted = row_count;

  delete from public.acms_period_debt_summary
  where user_id = v_user_id
    and period_start = p_period_start;
  get diagnostics v_debt_deleted = row_count;

  delete from public.acms_period_closure_log_v1_3
  where user_id = v_user_id
    and period_start = p_period_start;
  get diagnostics v_closures_deleted = row_count;

  delete from public.acms_period_balances
  where user_id = v_user_id
    and period_start = p_period_start;
  get diagnostics v_balances_deleted = row_count;

  return jsonb_build_object(
    'period_start', p_period_start,
    'next_period_start', v_period_end,
    'transactions_deleted', v_transactions_deleted,
    'classification_rows_deleted', v_classifications_deleted,
    'balances_deleted', v_balances_deleted,
    'debt_rows_deleted', v_debt_deleted,
    'closure_rows_deleted', v_closures_deleted,
    'next_opening_balances_preserved', v_preserved_balances,
    'total_rows_deleted', v_transactions_deleted + v_classifications_deleted + v_balances_deleted + v_debt_deleted + v_closures_deleted
  );
end;
$$;

revoke all on function public.acms_period_start_for_date_v1_3_1(date, integer) from public, anonymous;
revoke all on function public.acms_report_period_delete_status_v1_3_1(date) from public, anonymous;
revoke all on function public.acms_delete_financial_period_v1_3_1(date, jsonb) from public, anonymous;

grant execute on function public.acms_report_period_delete_status_v1_3_1(date) to authenticated;
grant execute on function public.acms_delete_financial_period_v1_3_1(date, jsonb) to authenticated;

commit;

-- Catatan:
-- - Tidak ada treasury, kategori, transaksi, atau Saldo Utang contoh yang dibuat.
-- - Frontend membuat taksonomi awal secara idempoten untuk pengguna aktif.
-- - Periode legacy tanpa provenance v1.3 sengaja diblokir dari safe reopen.

-- ==========================================================================
-- ACMS REPORTS v1.4.0 OWNER-BLIND ENCRYPTION
-- Data sensitif dienkripsi di browser pengguna dengan AES-GCM.
-- Database hanya menyimpan ciphertext dan nilai tampilan yang telah dimasking.
-- Kunci data tidak disimpan dalam bentuk terbuka di Supabase.
-- ==========================================================================

begin;

-- --------------------------------------------------------------------------
-- 1. Vault per pengguna: hanya berisi DEK yang telah dibungkus PIN/recovery key
-- --------------------------------------------------------------------------
create table if not exists public.acms_privacy_vaults (
  user_id uuid primary key default auth.user_id()::uuid,
  vault_version integer not null default 1 check (vault_version = 1),
  kdf_algorithm text not null default 'PBKDF2-SHA256' check (kdf_algorithm = 'PBKDF2-SHA256'),
  kdf_iterations integer not null check (kdf_iterations between 100000 and 2000000),
  kdf_salt text not null,
  pin_wrap_iv text not null,
  wrapped_dek_pin text not null,
  recovery_wrap_iv text not null,
  wrapped_dek_recovery text not null,
  verification_iv text not null,
  verification_ciphertext text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists acms_privacy_vaults_updated_at on public.acms_privacy_vaults;
create trigger acms_privacy_vaults_updated_at
before update on public.acms_privacy_vaults
for each row execute function public.acms_set_updated_at();

alter table public.acms_privacy_vaults enable row level security;
drop policy if exists "ACMS privacy vault select own" on public.acms_privacy_vaults;
create policy "ACMS privacy vault select own" on public.acms_privacy_vaults
for select to authenticated using ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS privacy vault insert own" on public.acms_privacy_vaults;
create policy "ACMS privacy vault insert own" on public.acms_privacy_vaults
for insert to authenticated with check ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS privacy vault update own" on public.acms_privacy_vaults;
create policy "ACMS privacy vault update own" on public.acms_privacy_vaults
for update to authenticated using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS privacy vault delete own" on public.acms_privacy_vaults;
create policy "ACMS privacy vault delete own" on public.acms_privacy_vaults
for delete to authenticated using ((select auth.user_id()::uuid) = user_id);
grant select, insert, update, delete on public.acms_privacy_vaults to authenticated;
revoke all on public.acms_privacy_vaults from anonymous;

-- --------------------------------------------------------------------------
-- 2. Kolom ciphertext. Kolom lama dipertahankan hanya sebagai nilai masking
--    agar struktur frontend dan hasil laporan yang sudah benar tetap kompatibel.
-- --------------------------------------------------------------------------
alter table public.acms_settings
  add column if not exists report_note_cipher text,
  add column if not exists report_title_cipher text,
  add column if not exists signatory_name_cipher text,
  add column if not exists signatory_role_cipher text;

alter table public.acms_accounts
  add column if not exists name_cipher text,
  add column if not exists kind_cipher text,
  add column if not exists opening_balance_cipher text;

alter table public.acms_categories
  add column if not exists name_cipher text,
  add column if not exists group_kind_cipher text;

alter table public.acms_recurring_transfers
  add column if not exists name_cipher text,
  add column if not exists from_account_id_cipher text,
  add column if not exists to_account_id_cipher text,
  add column if not exists amount_cipher text;

alter table public.acms_transactions
  add column if not exists transaction_type_cipher text,
  add column if not exists amount_cipher text,
  add column if not exists from_account_id_cipher text,
  add column if not exists to_account_id_cipher text,
  add column if not exists category_id_cipher text,
  add column if not exists valuation_direction_cipher text,
  add column if not exists compliance_status_cipher text,
  add column if not exists purpose_cipher text,
  add column if not exists evaluation_cipher text,
  add column if not exists reconciliation_plan_cipher text,
  add column if not exists notes_cipher text;

alter table public.acms_period_balances
  add column if not exists opening_balance_cipher text,
  add column if not exists actual_closing_balance_cipher text,
  add column if not exists notes_cipher text;

alter table public.acms_period_debt_summary
  add column if not exists outstanding_amount_cipher text,
  add column if not exists note_cipher text;

alter table public.acms_transaction_classifications
  add column if not exists source_category_id_cipher text,
  add column if not exists spending_character_id_cipher text,
  add column if not exists planning_status_id_cipher text;

alter table public.acms_focus_notes
  add column if not exists title_cipher text,
  add column if not exists content_cipher text;

-- Nama plaintext semua sama setelah masking; uniqueness nama lama tidak relevan.
alter table public.acms_accounts drop constraint if exists acms_accounts_user_id_name_key;
alter table public.acms_categories drop constraint if exists acms_categories_user_id_name_key;

-- Referensi dan nilai transfer rutin disimpan dalam ciphertext.
alter table public.acms_recurring_transfers alter column from_account_id drop not null;
alter table public.acms_recurring_transfers alter column to_account_id drop not null;
alter table public.acms_recurring_transfers drop constraint if exists acms_recurring_transfers_amount_check;

-- Bentuk transaksi plaintext lama diganti marker aman.
alter table public.acms_transactions drop constraint if exists acms_transactions_transaction_type_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_amount_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_compliance_status_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_check;

alter table public.acms_transactions drop constraint if exists acms_transactions_owner_blind_type_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_owner_blind_amount_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_owner_blind_refs_check;
alter table public.acms_transactions drop constraint if exists acms_transactions_owner_blind_compliance_check;

alter table public.acms_transactions
  add constraint acms_transactions_owner_blind_type_check check (transaction_type = 'encrypted'),
  add constraint acms_transactions_owner_blind_amount_check check (amount = 0),
  add constraint acms_transactions_owner_blind_refs_check check (
    from_account_id is null and to_account_id is null and category_id is null
  ),
  add constraint acms_transactions_owner_blind_compliance_check check (compliance_status = 'encrypted');

-- Cegah klien lama menyimpan nilai sensitif sebagai plaintext.
alter table public.acms_settings drop constraint if exists acms_settings_owner_blind_mask_check;
alter table public.acms_accounts drop constraint if exists acms_accounts_owner_blind_mask_check;
alter table public.acms_categories drop constraint if exists acms_categories_owner_blind_mask_check;
alter table public.acms_recurring_transfers drop constraint if exists acms_recurring_owner_blind_mask_check;
alter table public.acms_period_balances drop constraint if exists acms_period_balances_owner_blind_mask_check;
alter table public.acms_period_debt_summary drop constraint if exists acms_debt_owner_blind_mask_check;
alter table public.acms_transaction_classifications drop constraint if exists acms_tx_class_owner_blind_mask_check;
alter table public.acms_focus_notes drop constraint if exists acms_focus_owner_blind_mask_check;

alter table public.acms_settings
  add constraint acms_settings_owner_blind_mask_check check (
    report_note = '' and report_title = '••••••' and signatory_name = '••••••' and signatory_role = '••••••'
  );
alter table public.acms_accounts
  add constraint acms_accounts_owner_blind_mask_check check (
    name = '••••••' and kind = 'cash' and opening_balance = 0
  );
alter table public.acms_categories
  add constraint acms_categories_owner_blind_mask_check check (
    name = '••••••' and group_kind = 'other'
  );
alter table public.acms_recurring_transfers
  add constraint acms_recurring_owner_blind_mask_check check (
    name = '••••••' and amount = 0 and from_account_id is null and to_account_id is null
  );
alter table public.acms_period_balances
  add constraint acms_period_balances_owner_blind_mask_check check (
    opening_balance = 0 and actual_closing_balance is null and notes = ''
  );
alter table public.acms_period_debt_summary
  add constraint acms_debt_owner_blind_mask_check check (
    outstanding_amount = 0 and note = ''
  );
alter table public.acms_transaction_classifications
  add constraint acms_tx_class_owner_blind_mask_check check (
    source_category_id is null and spending_character_id is null and planning_status_id is null
  );
alter table public.acms_focus_notes
  add constraint acms_focus_owner_blind_mask_check check (
    title = '' and content = '••••••'
  );

-- --------------------------------------------------------------------------
-- 3. Finalisasi terenkripsi: PostgreSQL hanya memindahkan ciphertext dan tidak
--    pernah menerima nominal terbuka.
-- --------------------------------------------------------------------------
create or replace function public.acms_finalize_period_v1_3(
  p_period_start date,
  p_next_period_start date,
  p_balances jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_item jsonb;
  v_account_id uuid;
  v_opening_cipher text;
  v_actual_cipher text;
  v_next_cipher text;
  v_count integer := 0;
  v_seen_accounts uuid[] := array[]::uuid[];
  v_had_current boolean;
  v_current_before public.acms_period_balances%rowtype;
  v_current_after public.acms_period_balances%rowtype;
  v_next_after public.acms_period_balances%rowtype;
  v_before_rows jsonb := '[]'::jsonb;
  v_finalized_rows jsonb := '[]'::jsonb;
  v_carry_rows jsonb := '[]'::jsonb;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if p_period_start is null or p_next_period_start is null or p_next_period_start <= p_period_start then
    raise exception 'Periode tidak valid';
  end if;
  if p_next_period_start <> (p_period_start + interval '1 month')::date then
    raise exception 'Periode berikutnya harus tepat satu bulan setelah periode yang ditutup';
  end if;
  if jsonb_typeof(p_balances) <> 'array' or jsonb_array_length(p_balances) = 0 then
    raise exception 'p_balances harus berupa array JSON yang tidak kosong';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 130));

  if exists (
    select 1 from public.acms_transactions
    where user_id = v_user_id
      and transaction_date >= p_next_period_start
      and transaction_date < (p_next_period_start + interval '1 month')::date
  ) then raise exception 'Periode berikutnya sudah memiliki transaksi'; end if;

  if exists (
    select 1 from public.acms_period_balances
    where user_id = v_user_id and period_start = p_next_period_start
  ) then raise exception 'Periode berikutnya sudah memiliki saldo; finalisasi diblokir agar data tidak tertimpa'; end if;

  if exists (
    select 1 from public.acms_period_balances
    where user_id = v_user_id and period_start > p_period_start and status = 'finalized'
  ) then raise exception 'Terdapat periode setelahnya yang sudah ditutup'; end if;

  for v_item in select value from jsonb_array_elements(p_balances)
  loop
    v_account_id := nullif(v_item ->> 'account_id', '')::uuid;
    v_opening_cipher := nullif(v_item ->> 'opening_balance_cipher', '');
    v_actual_cipher := nullif(v_item ->> 'actual_closing_balance_cipher', '');
    v_next_cipher := nullif(v_item ->> 'next_opening_balance_cipher', '');
    if v_account_id is null or v_account_id = any(v_seen_accounts) then
      raise exception 'Daftar treasury tidak valid atau berisi duplikat';
    end if;
    if v_opening_cipher is null or v_actual_cipher is null or v_next_cipher is null then
      raise exception 'Ciphertext saldo tidak lengkap';
    end if;
    v_seen_accounts := array_append(v_seen_accounts, v_account_id);
    if not exists (select 1 from public.acms_accounts where id = v_account_id and user_id = v_user_id) then
      raise exception 'Treasury/instrumen tidak ditemukan atau bukan milik pengguna';
    end if;

    select * into v_current_before
    from public.acms_period_balances
    where user_id = v_user_id and account_id = v_account_id and period_start = p_period_start
    for update;
    v_had_current := found;

    v_before_rows := v_before_rows || jsonb_build_array(jsonb_build_object(
      'account_id', v_account_id,
      'existed', v_had_current,
      'row', case when v_had_current then to_jsonb(v_current_before) else null end
    ));

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance, actual_closing_balance,
      status, source, notes, finalized_at,
      opening_balance_cipher, actual_closing_balance_cipher, notes_cipher
    ) values (
      v_user_id, v_account_id, p_period_start, 0, null,
      'finalized', 'manual', '', now(),
      v_opening_cipher, v_actual_cipher, null
    )
    on conflict (user_id, account_id, period_start)
    do update set
      opening_balance = 0,
      actual_closing_balance = null,
      status = 'finalized',
      source = 'manual',
      notes = '',
      finalized_at = now(),
      opening_balance_cipher = excluded.opening_balance_cipher,
      actual_closing_balance_cipher = excluded.actual_closing_balance_cipher
    returning * into v_current_after;

    insert into public.acms_period_balances (
      user_id, account_id, period_start, opening_balance, actual_closing_balance,
      status, source, notes, finalized_at,
      opening_balance_cipher, actual_closing_balance_cipher, notes_cipher
    ) values (
      v_user_id, v_account_id, p_next_period_start, 0, null,
      'draft', 'carry_forward', '', null,
      v_next_cipher, null, null
    ) returning * into v_next_after;

    v_finalized_rows := v_finalized_rows || jsonb_build_array(to_jsonb(v_current_after));
    v_carry_rows := v_carry_rows || jsonb_build_array(to_jsonb(v_next_after));
    v_count := v_count + 1;
  end loop;

  insert into public.acms_period_closure_log_v1_3 (
    user_id, period_start, next_period_start, status,
    request_balances, current_before_rows, current_finalized_rows,
    carry_forward_rows, finalized_at, reopened_at
  ) values (
    v_user_id, p_period_start, p_next_period_start, 'finalized',
    p_balances, v_before_rows, v_finalized_rows, v_carry_rows, now(), null
  )
  on conflict (user_id, period_start)
  do update set
    next_period_start = excluded.next_period_start,
    status = 'finalized',
    request_balances = excluded.request_balances,
    current_before_rows = excluded.current_before_rows,
    current_finalized_rows = excluded.current_finalized_rows,
    carry_forward_rows = excluded.carry_forward_rows,
    finalized_at = excluded.finalized_at,
    reopened_at = null;

  return jsonb_build_object('period_start', p_period_start, 'next_period_start', p_next_period_start, 'accounts_processed', v_count);
end;
$$;

create or replace function public.acms_finalize_period(
  p_period_start date,
  p_next_period_start date,
  p_balances jsonb
)
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.acms_finalize_period_v1_3(p_period_start, p_next_period_start, p_balances);
$$;

create or replace function public.acms_check_reopen_period_v1_3(p_period_start date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_item jsonb;
  v_expected_count integer;
begin
  if v_user_id is null then return jsonb_build_object('can_reopen', false, 'reason', 'Pengguna belum terautentikasi'); end if;
  select * into v_log from public.acms_period_closure_log_v1_3
  where user_id = v_user_id and period_start = p_period_start;
  if not found then return jsonb_build_object('can_reopen', false, 'reason', 'Periode tidak memiliki log provenance terenkripsi.'); end if;
  if v_log.status <> 'finalized' then return jsonb_build_object('can_reopen', false, 'reason', 'Periode ini sudah dibuka kembali.'); end if;
  if exists (select 1 from public.acms_period_balances where user_id=v_user_id and period_start>p_period_start and status='finalized') then
    return jsonb_build_object('can_reopen', false, 'reason', 'Terdapat periode setelahnya yang sudah ditutup.');
  end if;
  if exists (select 1 from public.acms_transactions where user_id=v_user_id and transaction_date>=v_log.next_period_start and transaction_date<(v_log.next_period_start+interval '1 month')::date) then
    return jsonb_build_object('can_reopen', false, 'reason', 'Periode berikutnya sudah memiliki transaksi.');
  end if;

  v_expected_count := jsonb_array_length(v_log.carry_forward_rows);
  if (select count(*) from public.acms_period_balances where user_id=v_user_id and period_start=v_log.next_period_start) <> v_expected_count then
    return jsonb_build_object('can_reopen', false, 'reason', 'Saldo periode berikutnya telah berubah atau memiliki input manual.');
  end if;

  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    if not exists (
      select 1 from public.acms_period_balances p
      where p.id=(v_item->>'id')::uuid and p.user_id=v_user_id
        and p.account_id=(v_item->>'account_id')::uuid and p.period_start=v_log.next_period_start
        and p.opening_balance_cipher is not distinct from (v_item->>'opening_balance_cipher')
        and p.actual_closing_balance_cipher is null
        and p.status='draft' and p.source='carry_forward'
    ) then return jsonb_build_object('can_reopen', false, 'reason', 'Carry-forward terenkripsi tidak lagi identik dengan log finalisasi.'); end if;
  end loop;

  for v_item in select value from jsonb_array_elements(v_log.current_finalized_rows)
  loop
    if not exists (
      select 1 from public.acms_period_balances p
      where p.id=(v_item->>'id')::uuid and p.user_id=v_user_id
        and p.account_id=(v_item->>'account_id')::uuid and p.period_start=p_period_start
        and p.opening_balance_cipher is not distinct from (v_item->>'opening_balance_cipher')
        and p.actual_closing_balance_cipher is not distinct from (v_item->>'actual_closing_balance_cipher')
        and p.status='finalized'
    ) then return jsonb_build_object('can_reopen', false, 'reason', 'Saldo terenkripsi periode telah berubah dari snapshot finalisasi.'); end if;
  end loop;

  return jsonb_build_object('can_reopen', true, 'reason', 'Periode berikutnya kosong dan ciphertext carry-forward terverifikasi.', 'next_period_start', v_log.next_period_start);
end;
$$;

create or replace function public.acms_reopen_period_v1_3(p_period_start date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_check jsonb;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_item jsonb;
  v_before jsonb;
  v_deleted integer := 0;
  v_restored integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 130));
  v_check := public.acms_check_reopen_period_v1_3(p_period_start);
  if coalesce((v_check->>'can_reopen')::boolean,false) is not true then
    raise exception '%', coalesce(v_check->>'reason','Periode tidak dapat dibuka kembali');
  end if;
  select * into strict v_log from public.acms_period_closure_log_v1_3
  where user_id=v_user_id and period_start=p_period_start for update;

  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    delete from public.acms_period_balances where id=(v_item->>'id')::uuid and user_id=v_user_id;
    v_deleted := v_deleted + 1;
  end loop;

  for v_item in select value from jsonb_array_elements(v_log.current_before_rows)
  loop
    v_before := v_item->'row';
    if coalesce((v_item->>'existed')::boolean,false) then
      update public.acms_period_balances set
        opening_balance=0,
        actual_closing_balance=null,
        status=v_before->>'status',
        source=v_before->>'source',
        notes='',
        finalized_at=nullif(v_before->>'finalized_at','')::timestamptz,
        opening_balance_cipher=v_before->>'opening_balance_cipher',
        actual_closing_balance_cipher=nullif(v_before->>'actual_closing_balance_cipher',''),
        notes_cipher=nullif(v_before->>'notes_cipher','')
      where id=(v_before->>'id')::uuid and user_id=v_user_id;
    else
      delete from public.acms_period_balances
      where user_id=v_user_id and account_id=(v_item->>'account_id')::uuid and period_start=p_period_start;
    end if;
    v_restored := v_restored + 1;
  end loop;

  update public.acms_period_closure_log_v1_3 set status='reopened', reopened_at=now()
  where id=v_log.id and user_id=v_user_id;
  return jsonb_build_object('period_start',p_period_start,'carry_forward_rows_deleted',v_deleted,'current_rows_restored',v_restored);
end;
$$;

-- --------------------------------------------------------------------------
-- 4. Penghapusan periode lama tetap menjaga carry-forward dalam ciphertext.
-- --------------------------------------------------------------------------
create or replace function public.acms_delete_financial_period_v1_3_1(
  p_period_start date,
  p_next_opening_balances jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_status jsonb;
  v_period_end date;
  v_next_period_has_data boolean := false;
  v_preserved_balances integer := 0;
  v_transactions_deleted integer := 0;
  v_classifications_deleted integer := 0;
  v_balances_deleted integer := 0;
  v_debt_deleted integer := 0;
  v_closures_deleted integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if p_period_start is null then raise exception 'Periode laporan wajib dipilih'; end if;
  if jsonb_typeof(coalesce(p_next_opening_balances,'[]'::jsonb)) <> 'array' then
    raise exception 'Snapshot saldo berikutnya harus berupa array JSON';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text,131));
  v_status := public.acms_report_period_delete_status_v1_3_1(p_period_start);
  if coalesce((v_status->>'eligible')::boolean,false) is not true then
    if v_status->>'reason'='protected_latest_two' then raise exception 'Dua periode laporan terbaru dilindungi dan tidak dapat dihapus';
    elsif v_status->>'reason'='no_data' then raise exception 'Periode ini tidak memiliki data laporan yang dapat dihapus';
    else raise exception 'Periode ini tidak memenuhi syarat penghapusan'; end if;
  end if;
  v_period_end := (p_period_start + interval '1 month')::date;

  select exists (
    select 1 from public.acms_period_balances b where b.user_id=v_user_id and b.period_start=v_period_end
    union all select 1 from public.acms_transactions t where t.user_id=v_user_id and t.transaction_date>=v_period_end and t.transaction_date<(v_period_end+interval '1 month')::date
    union all select 1 from public.acms_period_debt_summary d where d.user_id=v_user_id and d.period_start=v_period_end
    union all select 1 from public.acms_period_closure_log_v1_3 l where l.user_id=v_user_id and l.period_start=v_period_end
  ) into v_next_period_has_data;

  if v_next_period_has_data then
    insert into public.acms_period_balances (
      user_id,account_id,period_start,opening_balance,actual_closing_balance,status,source,notes,
      opening_balance_cipher,actual_closing_balance_cipher,notes_cipher
    )
    select v_user_id,a.id,v_period_end,0,null,'draft','carry_forward','',j.opening_balance_cipher,null,null
    from jsonb_to_recordset(coalesce(p_next_opening_balances,'[]'::jsonb))
      as j(account_id uuid, opening_balance_cipher text)
    join public.acms_accounts a on a.id=j.account_id and a.user_id=v_user_id
    where nullif(j.opening_balance_cipher,'') is not null
    on conflict (user_id,account_id,period_start) do nothing;
    get diagnostics v_preserved_balances = row_count;
  end if;

  select count(*)::integer into v_classifications_deleted
  from public.acms_transaction_classifications c join public.acms_transactions t on t.id=c.transaction_id
  where c.user_id=v_user_id and t.user_id=v_user_id and t.transaction_date>=p_period_start and t.transaction_date<v_period_end;
  delete from public.acms_transactions where user_id=v_user_id and transaction_date>=p_period_start and transaction_date<v_period_end;
  get diagnostics v_transactions_deleted = row_count;
  delete from public.acms_period_debt_summary where user_id=v_user_id and period_start=p_period_start;
  get diagnostics v_debt_deleted = row_count;
  delete from public.acms_period_closure_log_v1_3 where user_id=v_user_id and period_start=p_period_start;
  get diagnostics v_closures_deleted = row_count;
  delete from public.acms_period_balances where user_id=v_user_id and period_start=p_period_start;
  get diagnostics v_balances_deleted = row_count;

  return jsonb_build_object(
    'period_start',p_period_start,'next_period_start',v_period_end,
    'transactions_deleted',v_transactions_deleted,'classification_rows_deleted',v_classifications_deleted,
    'balances_deleted',v_balances_deleted,'debt_rows_deleted',v_debt_deleted,
    'closure_rows_deleted',v_closures_deleted,'next_opening_balances_preserved',v_preserved_balances,
    'total_rows_deleted',v_transactions_deleted+v_classifications_deleted+v_balances_deleted+v_debt_deleted+v_closures_deleted
  );
end;
$$;

revoke all on function public.acms_finalize_period(date,date,jsonb) from public, anonymous;
revoke all on function public.acms_finalize_period_v1_3(date,date,jsonb) from public, anonymous;
revoke all on function public.acms_check_reopen_period_v1_3(date) from public, anonymous;
revoke all on function public.acms_reopen_period_v1_3(date) from public, anonymous;
revoke all on function public.acms_delete_financial_period_v1_3_1(date,jsonb) from public, anonymous;
grant execute on function public.acms_finalize_period(date,date,jsonb) to authenticated;
grant execute on function public.acms_finalize_period_v1_3(date,date,jsonb) to authenticated;
grant execute on function public.acms_check_reopen_period_v1_3(date) to authenticated;
grant execute on function public.acms_reopen_period_v1_3(date) to authenticated;
grant execute on function public.acms_delete_financial_period_v1_3_1(date,jsonb) to authenticated;

commit;

-- Setelah setup, Table Editor hanya menampilkan marker seperti 0, encrypted,
-- atau •••••• beserta kolom ciphertext acak. PIN dan recovery key tidak pernah
-- dikirim ke Supabase. Kehilangan keduanya menyebabkan data tidak dapat dibuka.


-- ============================================================================
-- ACMS REPORTS v1.5.1 — FINAL OPTIMIZATION DAN PERBAIKAN AUDIT
-- Jalankan setelah setup ACMS lama pada proyek Supabase yang sudah ada. Aman untuk instalasi v1.4.2 yang sebelumnya gagal karena overlap periode.
-- Aman dijalankan ulang. Tidak menambahkan role admin dan tetap owner-blind.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Kolom preferensi non-sensitif dan metadata sumber saldo
-- ---------------------------------------------------------------------------
alter table public.acms_settings
  add column if not exists starter_categories_seeded boolean;
-- Pada pemasangan pertama upgrade, baris lama mendapat NULL dan ditandai selesai
-- agar akun lama yang sengaja kosong tidak dipaksa menerima kategori contoh.
-- Baris akun baru memakai default FALSE dan tidak diubah saat SQL dijalankan ulang.
update public.acms_settings set starter_categories_seeded=true
where starter_categories_seeded is null;
alter table public.acms_settings
  alter column starter_categories_seeded set default false,
  alter column starter_categories_seeded set not null,
  alter column period_start_day set default 1;

alter table public.acms_user_branding
  add column if not exists theme_key text not null default 'neon';

alter table public.acms_user_branding
  drop constraint if exists acms_user_branding_theme_key_check;
alter table public.acms_user_branding
  add constraint acms_user_branding_theme_key_check
  check (theme_key in ('neon','senja','feminina'));

alter table public.acms_period_balances
  add column if not exists source_period_start date,
  add column if not exists source_period_deleted boolean not null default false,
  add column if not exists actual_balance_date date;

alter table public.acms_period_balances
  drop constraint if exists acms_period_balances_source_check;
alter table public.acms_period_balances
  add constraint acms_period_balances_source_check
  check (source in ('manual','carry_forward','legacy','actual','calculated'));

-- ---------------------------------------------------------------------------
-- 2. Tabel rentang periode eksplisit
-- ---------------------------------------------------------------------------
create table if not exists public.acms_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','finalized')),
  period_kind text not null default 'regular' check (period_kind in ('regular','transition')),
  is_active boolean not null default false,
  opening_source text not null default 'manual'
    check (opening_source in ('manual','actual','calculated','carry_forward','legacy')),
  source_period_start date,
  source_period_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (user_id, period_start)
);

create index if not exists acms_periods_user_range_idx
  on public.acms_periods(user_id, period_start, period_end);
-- Indeks satu periode aktif dibuat setelah migrasi selesai agar instalasi lama
-- yang sempat memiliki lebih dari satu marker aktif dapat dinormalisasi dahulu.
drop index if exists public.acms_periods_one_active_per_user_idx;

drop trigger if exists acms_periods_updated_at on public.acms_periods;
create trigger acms_periods_updated_at
before update on public.acms_periods
for each row execute function public.acms_set_updated_at();

create or replace function public.acms_guard_period_range_v1_4()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.user_id is null then new.user_id := auth.user_id()::uuid; end if;
  if new.period_end < new.period_start then
    raise exception 'Akhir periode tidak boleh sebelum awal periode';
  end if;
  if exists (
    select 1 from public.acms_periods p
    where p.user_id = new.user_id
      and p.id <> coalesce(new.id, gen_random_uuid())
      and daterange(p.period_start, p.period_end, '[]') && daterange(new.period_start, new.period_end, '[]')
  ) then
    raise exception 'Rentang periode tumpang tindih dengan periode lain';
  end if;
  return new;
end;
$$;

-- Trigger overlap dinonaktifkan sementara selama migrasi metadata lama.
-- Setelah seluruh rentang dinormalisasi, trigger dibuat kembali.
drop trigger if exists acms_periods_guard_range on public.acms_periods;

alter table public.acms_periods enable row level security;
drop policy if exists "ACMS periods select own" on public.acms_periods;
create policy "ACMS periods select own" on public.acms_periods
for select to authenticated using ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS periods insert own" on public.acms_periods;
create policy "ACMS periods insert own" on public.acms_periods
for insert to authenticated with check ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS periods update own" on public.acms_periods;
create policy "ACMS periods update own" on public.acms_periods
for update to authenticated using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);
drop policy if exists "ACMS periods delete own" on public.acms_periods;
create policy "ACMS periods delete own" on public.acms_periods
for delete to authenticated using ((select auth.user_id()::uuid) = user_id);
grant select, insert, update, delete on public.acms_periods to authenticated;
revoke all on public.acms_periods from anonymous;

-- ---------------------------------------------------------------------------
-- 3. Migrasi metadata periode lama menjadi rentang eksplisit
-- ---------------------------------------------------------------------------
insert into public.acms_periods (
  user_id, period_start, period_end, status, period_kind, is_active,
  opening_source, source_period_start, source_period_deleted
)
select distinct
  b.user_id,
  b.period_start,
  (b.period_start + interval '1 month' - interval '1 day')::date,
  case when b.status = 'finalized' then 'finalized' else 'draft' end,
  'regular', false,
  case when b.source in ('manual','carry_forward','legacy','actual','calculated') then b.source else 'legacy' end,
  b.source_period_start,
  b.source_period_deleted
from public.acms_period_balances b
on conflict (user_id, period_start) do nothing;

-- Buat metadata hanya pada celah yang belum ditutupi periode lain.
-- Rentang kandidat dipotong terhadap periode sebelum/sesudah agar tidak overlap.
with uncovered as (
  select distinct
    t.user_id,
    t.transaction_date,
    date_trunc('month',t.transaction_date)::date as month_start,
    (date_trunc('month',t.transaction_date)+interval '1 month - 1 day')::date as month_end
  from public.acms_transactions t
  where not exists (
    select 1 from public.acms_periods p
    where p.user_id=t.user_id and t.transaction_date between p.period_start and p.period_end
  )
), clipped as (
  select
    u.user_id,
    greatest(
      u.month_start,
      coalesce((select max(p.period_end)+1 from public.acms_periods p where p.user_id=u.user_id and p.period_end<u.transaction_date),u.month_start)
    )::date as period_start,
    least(
      u.month_end,
      coalesce((select min(p.period_start)-1 from public.acms_periods p where p.user_id=u.user_id and p.period_start>u.transaction_date),u.month_end)
    )::date as period_end
  from uncovered u
)
insert into public.acms_periods (
  user_id, period_start, period_end, status, period_kind, is_active, opening_source
)
select distinct user_id,period_start,period_end,'draft','transition',false,'legacy'
from clipped
where period_end>=period_start
on conflict (user_id, period_start) do nothing;

insert into public.acms_periods (
  user_id, period_start, period_end, status, period_kind, is_active, opening_source
)
select distinct d.user_id, d.period_start,
  (d.period_start + interval '1 month' - interval '1 day')::date,
  'draft', 'regular', false, 'legacy'
from public.acms_period_debt_summary d
where not exists (
  select 1 from public.acms_periods p
  where p.user_id=d.user_id and d.period_start between p.period_start and p.period_end
)
on conflict (user_id, period_start) do nothing;

insert into public.acms_periods (
  user_id, period_start, period_end, status, period_kind, is_active, opening_source
)
select distinct l.user_id, l.period_start,
  (l.next_period_start - interval '1 day')::date,
  case when l.status = 'finalized' then 'finalized' else 'draft' end,
  'regular', false, 'carry_forward'
from public.acms_period_closure_log_v1_3 l
where not exists (
  select 1 from public.acms_periods p
  where p.user_id=l.user_id and l.period_start between p.period_start and p.period_end
)
on conflict (user_id, period_start) do nothing;

-- Tandai satu periode aktif per pengguna: periode yang mencakup hari ini, atau terbaru.
update public.acms_periods set is_active = false where is_active;
with candidates as (
  select p.id, p.user_id,
    row_number() over (
      partition by p.user_id
      order by
        case when current_date between p.period_start and p.period_end then 0 else 1 end,
        p.period_start desc
    ) as rn
  from public.acms_periods p
)
update public.acms_periods p
set is_active = true
from candidates c
where p.id = c.id and c.rn = 1;

-- Normalisasi defensif untuk instalasi lama yang pernah menghasilkan rentang overlap.
-- Setiap periode berhenti satu hari sebelum periode berikutnya. Metadata keuangan tidak
-- dihapus; hanya batas rentang yang dirapikan agar satu tanggal tidak masuk dua periode.
with ordered as (
  select id,user_id,period_start,period_end,
         lead(period_start) over(partition by user_id order by period_start,id) as next_start
  from public.acms_periods
)
update public.acms_periods p
set period_end = o.next_start - 1,
    period_kind = 'transition'
from ordered o
where p.id=o.id and o.next_start is not null and p.period_end>=o.next_start;

delete from public.acms_periods where period_end<period_start;

create unique index if not exists acms_periods_one_active_per_user_idx
  on public.acms_periods(user_id) where is_active;

-- Setelah migrasi bersih, aktifkan kembali penjaga overlap.
drop trigger if exists acms_periods_guard_range on public.acms_periods;
create trigger acms_periods_guard_range
before insert or update of period_start, period_end on public.acms_periods
for each row execute function public.acms_guard_period_range_v1_4();

-- Isi tanggal saldo aktual lama menggunakan akhir periode sebagai asumsi migrasi.
update public.acms_period_balances b
set actual_balance_date=p.period_end
from public.acms_periods p
where p.user_id=b.user_id and p.period_start=b.period_start
  and b.actual_balance_date is null
  and (b.actual_closing_balance is not null or b.actual_closing_balance_cipher is not null);

-- ---------------------------------------------------------------------------
-- 4. Pastikan periode tersedia untuk tanggal tertentu
-- ---------------------------------------------------------------------------
create or replace function public.acms_ensure_period_for_date_v1_4(
  p_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_date date := coalesce(p_date, current_date);
  v_period public.acms_periods%rowtype;
  v_start date;
  v_end date;
  v_prev_end date;
  v_next_start date;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 141));

  select * into v_period
  from public.acms_periods
  where user_id = v_user_id and v_date between period_start and period_end
  order by period_start desc limit 1;

  if found then
    update public.acms_periods set is_active = false
    where user_id = v_user_id and is_active and id <> v_period.id;
    update public.acms_periods set is_active = true
    where user_id = v_user_id and id = v_period.id;
    return to_jsonb(v_period) || jsonb_build_object('is_active', true, 'created', false);
  end if;

  v_start := date_trunc('month', v_date)::date;
  v_end := (date_trunc('month', v_date) + interval '1 month - 1 day')::date;

  select max(period_end) into v_prev_end
  from public.acms_periods where user_id = v_user_id and period_end < v_date;
  select min(period_start) into v_next_start
  from public.acms_periods where user_id = v_user_id and period_start > v_date;

  if v_prev_end is not null then v_start := greatest(v_start, v_prev_end + 1); end if;
  if v_next_start is not null then v_end := least(v_end, v_next_start - 1); end if;
  if v_date < v_start or v_date > v_end then
    raise exception 'Tanggal berada pada jeda yang tidak dapat dibuat otomatis';
  end if;

  update public.acms_periods set is_active = false where user_id = v_user_id and is_active;
  insert into public.acms_periods (
    user_id, period_start, period_end, status, period_kind, is_active, opening_source
  ) values (
    v_user_id, v_start, v_end, 'draft',
    case when v_start = date_trunc('month', v_start)::date and v_end = (date_trunc('month', v_end) + interval '1 month - 1 day')::date then 'regular' else 'transition' end,
    true, 'manual'
  ) returning * into v_period;

  return to_jsonb(v_period) || jsonb_build_object('created', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Pratinjau dan penerapan perubahan periode aktif
-- ---------------------------------------------------------------------------
create or replace function public.acms_preview_period_split_v1_4(
  p_old_period_start date,
  p_new_start date,
  p_new_end date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_old public.acms_periods%rowtype;
  v_pre_start date;
  v_pre_end date;
  v_post_start date;
  v_post_end date;
  v_pre_count integer := 0;
  v_new_count integer := 0;
  v_post_count integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if p_old_period_start is null or p_new_start is null or p_new_end is null then
    raise exception 'Periode lama, awal periode, dan akhir periode wajib diisi';
  end if;
  if p_new_end < p_new_start then raise exception 'Akhir periode tidak boleh sebelum awal periode'; end if;

  select * into strict v_old from public.acms_periods
  where user_id = v_user_id and period_start = p_old_period_start;

  if v_old.status = 'finalized' then raise exception 'Periode yang sudah ditutup tidak dapat diubah'; end if;
  if p_new_start < v_old.period_start or p_new_end > v_old.period_end then
    raise exception 'Rentang baru harus berada di dalam periode aktif yang sedang diubah';
  end if;
  if exists (
    select 1 from public.acms_periods p
    where p.user_id = v_user_id and p.id <> v_old.id
      and daterange(p.period_start, p.period_end, '[]') && daterange(p_new_start, p_new_end, '[]')
  ) then raise exception 'Rentang baru tumpang tindih dengan periode lain'; end if;

  if p_new_start > v_old.period_start then
    v_pre_start := v_old.period_start; v_pre_end := p_new_start - 1;
    select count(*)::integer into v_pre_count from public.acms_transactions
    where user_id = v_user_id and transaction_date between v_pre_start and v_pre_end;
  end if;
  select count(*)::integer into v_new_count from public.acms_transactions
  where user_id = v_user_id and transaction_date between p_new_start and p_new_end;
  if p_new_end < v_old.period_end then
    v_post_start := p_new_end + 1; v_post_end := v_old.period_end;
    select count(*)::integer into v_post_count from public.acms_transactions
    where user_id = v_user_id and transaction_date between v_post_start and v_post_end;
  end if;

  return jsonb_build_object(
    'old_period', jsonb_build_object('start',v_old.period_start,'end',v_old.period_end,'status',v_old.status),
    'before_period', case when v_pre_start is null then null else jsonb_build_object('start',v_pre_start,'end',v_pre_end,'transaction_count',v_pre_count) end,
    'active_period', jsonb_build_object('start',p_new_start,'end',p_new_end,'transaction_count',v_new_count),
    'after_period', case when v_post_start is null then null else jsonb_build_object('start',v_post_start,'end',v_post_end,'transaction_count',v_post_count) end,
    'opening_balance_date', p_new_start - 1,
    'has_gap', false,
    'has_overlap', false
  );
end;
$$;

create or replace function public.acms_split_active_period_v1_4(
  p_old_period_start date,
  p_new_start date,
  p_new_end date,
  p_opening_balances jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_old public.acms_periods%rowtype;
  v_preview jsonb;
  v_item jsonb;
  v_source text;
  v_period_source text := 'calculated';
  v_inserted integer := 0;
  v_expected integer := 0;
  v_seen_accounts uuid[] := array[]::uuid[];
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if jsonb_typeof(coalesce(p_opening_balances,'[]'::jsonb)) <> 'array' then
    raise exception 'Saldo awal periode baru harus berupa array JSON';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 142));
  v_preview := public.acms_preview_period_split_v1_4(p_old_period_start,p_new_start,p_new_end);

  select * into strict v_old from public.acms_periods
  where user_id = v_user_id and period_start = p_old_period_start for update;

  if p_new_start > v_old.period_start then
    select count(*)::integer into v_expected
    from public.acms_accounts where user_id=v_user_id and active;
    if jsonb_array_length(coalesce(p_opening_balances,'[]'::jsonb)) <> v_expected then
      raise exception 'Saldo awal harus tersedia tepat satu kali untuk setiap treasury aktif';
    end if;
    select case
      when count(*) filter (where value->>'source'='manual') > 0 then 'manual'
      when count(*) > 0 and count(*) filter (where value->>'source'='actual') = count(*) then 'actual'
      else 'calculated'
    end into v_period_source
    from jsonb_array_elements(coalesce(p_opening_balances,'[]'::jsonb));
  end if;

  update public.acms_periods set is_active = false
  where user_id = v_user_id and is_active;

  if p_new_start = v_old.period_start then
    update public.acms_periods set
      period_end = p_new_end,
      period_kind = case when p_new_start = date_trunc('month',p_new_start)::date
        and p_new_end = (date_trunc('month',p_new_end)+interval '1 month - 1 day')::date
        then 'regular' else 'transition' end,
      is_active = true
    where id = v_old.id and user_id = v_user_id;
  else
    update public.acms_periods set
      period_end = p_new_start - 1,
      period_kind = 'transition',
      is_active = false
    where id = v_old.id and user_id = v_user_id;

    insert into public.acms_periods (
      user_id,period_start,period_end,status,period_kind,is_active,
      opening_source,source_period_start,source_period_deleted
    ) values (
      v_user_id,p_new_start,p_new_end,'draft','transition',true,
      v_period_source,v_old.period_start,false
    );

    for v_item in select value from jsonb_array_elements(coalesce(p_opening_balances,'[]'::jsonb))
    loop
      v_source := coalesce(nullif(v_item->>'source',''),'calculated');
      if v_source not in ('manual','actual','calculated') then v_source := 'calculated'; end if;
      if nullif(v_item->>'account_id','') is null or nullif(v_item->>'opening_balance_cipher','') is null then
        raise exception 'Saldo awal terenkripsi tidak lengkap';
      end if;
      if (v_item->>'account_id')::uuid = any(v_seen_accounts) then
        raise exception 'Saldo awal treasury berisi duplikat';
      end if;
      v_seen_accounts := array_append(v_seen_accounts,(v_item->>'account_id')::uuid);
      if not exists (
        select 1 from public.acms_accounts a
        where a.id = (v_item->>'account_id')::uuid and a.user_id = v_user_id
      ) then raise exception 'Treasury bukan milik pengguna'; end if;

      insert into public.acms_period_balances (
        user_id,account_id,period_start,opening_balance,actual_closing_balance,
        status,source,notes,finalized_at,
        opening_balance_cipher,actual_closing_balance_cipher,notes_cipher,
        source_period_start,source_period_deleted,actual_balance_date
      ) values (
        v_user_id,(v_item->>'account_id')::uuid,p_new_start,0,null,
        'draft',v_source,'',null,
        v_item->>'opening_balance_cipher',null,null,
        v_old.period_start,false,null
      )
      on conflict (user_id,account_id,period_start) do update set
        opening_balance=0,actual_closing_balance=null,status='draft',source=excluded.source,
        notes='',finalized_at=null,opening_balance_cipher=excluded.opening_balance_cipher,
        actual_closing_balance_cipher=null,notes_cipher=null,
        source_period_start=excluded.source_period_start,source_period_deleted=false,actual_balance_date=null;
      v_inserted := v_inserted + 1;
    end loop;
  end if;

  if p_new_end < v_old.period_end then
    insert into public.acms_periods (
      user_id,period_start,period_end,status,period_kind,is_active,opening_source,source_period_start
    ) values (
      v_user_id,p_new_end+1,v_old.period_end,'draft','transition',false,'calculated',p_new_start
    ) on conflict (user_id,period_start) do nothing;
  end if;

  return v_preview || jsonb_build_object('opening_balance_rows_written',v_inserted,'applied',true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Pratinjau penghapusan: seluruh periode, aktif, atau rentang
-- ---------------------------------------------------------------------------
create or replace function public.acms_period_delete_preview_v1_4(
  p_mode text,
  p_active_start date default null,
  p_from_start date default null,
  p_to_start date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_starts date[];
  v_periods jsonb := '[]'::jsonb;
  v_tx integer := 0;
  v_class integer := 0;
  v_bal integer := 0;
  v_debt integer := 0;
  v_close integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if p_mode not in ('all','active','range') then raise exception 'Mode penghapusan tidak valid'; end if;
  if p_mode='active' and p_active_start is null then raise exception 'Periode aktif wajib dipilih'; end if;
  if p_mode='range' and (p_from_start is null or p_to_start is null or p_to_start < p_from_start) then
    raise exception 'Rentang periode tidak valid';
  end if;

  select array_agg(p.period_start order by p.period_start),
         coalesce(jsonb_agg(jsonb_build_object(
           'start',p.period_start,'end',p.period_end,'active',p.is_active,'status',p.status
         ) order by p.period_start),'[]'::jsonb)
  into v_starts,v_periods
  from public.acms_periods p
  where p.user_id=v_user_id and (
    p_mode='all'
    or (p_mode='active' and p.period_start=p_active_start)
    or (p_mode='range' and p.period_start between p_from_start and p_to_start)
  );

  if coalesce(array_length(v_starts,1),0)=0 then
    return jsonb_build_object('mode',p_mode,'periods','[]'::jsonb,'total_rows',0,'reason','no_data');
  end if;

  if p_mode='all' then
    select count(*)::integer into v_tx from public.acms_transactions where user_id=v_user_id;
    select count(*)::integer into v_class from public.acms_transaction_classifications where user_id=v_user_id;
    select count(*)::integer into v_bal from public.acms_period_balances where user_id=v_user_id;
    select count(*)::integer into v_debt from public.acms_period_debt_summary where user_id=v_user_id;
    select count(*)::integer into v_close from public.acms_period_closure_log_v1_3 where user_id=v_user_id;
  else
    select count(*)::integer into v_tx
    from public.acms_transactions t
    where t.user_id=v_user_id and exists (
      select 1 from public.acms_periods p
      where p.user_id=v_user_id and p.period_start=any(v_starts)
        and t.transaction_date between p.period_start and p.period_end
    );
    select count(*)::integer into v_class
    from public.acms_transaction_classifications c
    join public.acms_transactions t on t.id=c.transaction_id and t.user_id=v_user_id
    where c.user_id=v_user_id and exists (
      select 1 from public.acms_periods p
      where p.user_id=v_user_id and p.period_start=any(v_starts)
        and t.transaction_date between p.period_start and p.period_end
    );
    select count(*)::integer into v_bal from public.acms_period_balances
      where user_id=v_user_id and period_start=any(v_starts);
    select count(*)::integer into v_debt from public.acms_period_debt_summary
      where user_id=v_user_id and period_start=any(v_starts);
    select count(*)::integer into v_close from public.acms_period_closure_log_v1_3
      where user_id=v_user_id and period_start=any(v_starts);
  end if;

  return jsonb_build_object(
    'mode',p_mode,'periods',v_periods,'period_count',coalesce(array_length(v_starts,1),0),
    'transaction_count',v_tx,'classification_count',v_class,'balance_count',v_bal,
    'debt_count',v_debt,'closure_count',v_close,
    'total_rows',v_tx+v_class+v_bal+v_debt+v_close
  );
end;
$$;

create or replace function public.acms_delete_periods_v1_4(
  p_mode text,
  p_active_start date default null,
  p_from_start date default null,
  p_to_start date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_preview jsonb;
  v_starts date[];
  v_active_start date;
  v_active_end date;
  v_active_selected boolean := false;
  v_tx integer := 0;
  v_class integer := 0;
  v_bal integer := 0;
  v_debt integer := 0;
  v_close integer := 0;
  v_period_count integer := 0;
  v_marked integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 143));
  v_preview := public.acms_period_delete_preview_v1_4(p_mode,p_active_start,p_from_start,p_to_start);
  if coalesce((v_preview->>'period_count')::integer,0)=0 then return v_preview || jsonb_build_object('applied',false); end if;

  select array_agg(p.period_start order by p.period_start)
  into v_starts
  from public.acms_periods p
  where p.user_id=v_user_id and (
    p_mode='all'
    or (p_mode='active' and p.period_start=p_active_start)
    or (p_mode='range' and p.period_start between p_from_start and p_to_start)
  );

  select period_start,period_end into v_active_start,v_active_end
  from public.acms_periods where user_id=v_user_id and is_active limit 1;
  v_active_selected := v_active_start is not null and v_active_start=any(v_starts);

  if p_mode='all' then
    select count(*)::integer into v_class from public.acms_transaction_classifications where user_id=v_user_id;
    delete from public.acms_transactions where user_id=v_user_id; get diagnostics v_tx=row_count;
    delete from public.acms_period_debt_summary where user_id=v_user_id; get diagnostics v_debt=row_count;
    delete from public.acms_period_closure_log_v1_3 where user_id=v_user_id; get diagnostics v_close=row_count;
    delete from public.acms_period_balances where user_id=v_user_id; get diagnostics v_bal=row_count;
    delete from public.acms_periods where user_id=v_user_id; get diagnostics v_period_count=row_count;

    insert into public.acms_periods (
      user_id,period_start,period_end,status,period_kind,is_active,opening_source
    ) values (
      v_user_id,date_trunc('month',current_date)::date,
      (date_trunc('month',current_date)+interval '1 month - 1 day')::date,
      'draft','regular',true,'manual'
    );
  else
    select count(*)::integer into v_class
    from public.acms_transaction_classifications c
    join public.acms_transactions t on t.id=c.transaction_id and t.user_id=v_user_id
    where c.user_id=v_user_id and exists (
      select 1 from public.acms_periods p
      where p.user_id=v_user_id and p.period_start=any(v_starts)
        and t.transaction_date between p.period_start and p.period_end
    );

    delete from public.acms_transactions t
    where t.user_id=v_user_id and exists (
      select 1 from public.acms_periods p
      where p.user_id=v_user_id and p.period_start=any(v_starts)
        and t.transaction_date between p.period_start and p.period_end
    ); get diagnostics v_tx=row_count;

    delete from public.acms_period_debt_summary where user_id=v_user_id and period_start=any(v_starts);
    get diagnostics v_debt=row_count;
    delete from public.acms_period_closure_log_v1_3 where user_id=v_user_id and period_start=any(v_starts);
    get diagnostics v_close=row_count;
    delete from public.acms_period_balances where user_id=v_user_id and period_start=any(v_starts);
    get diagnostics v_bal=row_count;

    update public.acms_period_balances set source_period_deleted=true
    where user_id=v_user_id and source_period_start=any(v_starts)
      and period_start<>all(v_starts);
    get diagnostics v_marked=row_count;

    update public.acms_periods set source_period_deleted=true
    where user_id=v_user_id and source_period_start=any(v_starts)
      and period_start<>all(v_starts);

    delete from public.acms_periods where user_id=v_user_id and period_start=any(v_starts);
    get diagnostics v_period_count=row_count;

    if v_active_selected then
      insert into public.acms_periods (
        user_id,period_start,period_end,status,period_kind,is_active,opening_source
      ) values (
        v_user_id,v_active_start,v_active_end,'draft','transition',true,'manual'
      ) on conflict (user_id,period_start) do update set
        period_end=excluded.period_end,status='draft',is_active=true,opening_source='manual',
        source_period_start=null,source_period_deleted=false;
    elsif not exists (select 1 from public.acms_periods where user_id=v_user_id and is_active) then
      update public.acms_periods set is_active=true
      where id=(select id from public.acms_periods where user_id=v_user_id order by period_start desc limit 1);
    end if;
  end if;

  return v_preview || jsonb_build_object(
    'applied',true,'transactions_deleted',v_tx,'classification_rows_deleted',v_class,
    'balances_deleted',v_bal,'debt_rows_deleted',v_debt,'closure_rows_deleted',v_close,
    'period_metadata_deleted',v_period_count,'preserved_openings_marked',v_marked,
    'total_rows_deleted',v_tx+v_class+v_bal+v_debt+v_close
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Finalisasi dan buka kembali untuk rentang fleksibel, tetap ciphertext-only
-- ---------------------------------------------------------------------------
create or replace function public.acms_finalize_period_v1_4(
  p_period_start date,
  p_next_period_start date,
  p_balances jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_current_period public.acms_periods%rowtype;
  v_next_period public.acms_periods%rowtype;
  v_next_existing_start date;
  v_next_end date;
  v_item jsonb;
  v_account_id uuid;
  v_opening_cipher text;
  v_actual_cipher text;
  v_next_cipher text;
  v_count integer := 0;
  v_seen_accounts uuid[] := array[]::uuid[];
  v_had_current boolean;
  v_current_before public.acms_period_balances%rowtype;
  v_current_after public.acms_period_balances%rowtype;
  v_next_after public.acms_period_balances%rowtype;
  v_before_rows jsonb := '[]'::jsonb;
  v_finalized_rows jsonb := '[]'::jsonb;
  v_carry_rows jsonb := '[]'::jsonb;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  if p_period_start is null or p_next_period_start is null or p_next_period_start <= p_period_start then
    raise exception 'Periode tidak valid';
  end if;
  if jsonb_typeof(p_balances) <> 'array' or jsonb_array_length(p_balances)=0 then
    raise exception 'p_balances harus berupa array JSON yang tidak kosong';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 144));

  select * into strict v_current_period from public.acms_periods
  where user_id=v_user_id and period_start=p_period_start for update;
  if v_current_period.status='finalized' then raise exception 'Periode sudah ditutup'; end if;
  if p_next_period_start <> v_current_period.period_end + 1 then
    raise exception 'Periode berikutnya harus dimulai satu hari setelah akhir periode aktif';
  end if;

  select * into v_next_period from public.acms_periods
  where user_id=v_user_id and period_start=p_next_period_start for update;
  if not found then
    v_next_end := (date_trunc('month',p_next_period_start)+interval '1 month - 1 day')::date;
    select min(period_start) into v_next_existing_start
    from public.acms_periods
    where user_id=v_user_id and period_start>p_next_period_start;
    if v_next_existing_start is not null then
      v_next_end := least(v_next_end,v_next_existing_start-1);
    end if;
    if v_next_end < p_next_period_start then
      raise exception 'Tidak tersedia rentang aman untuk periode berikutnya';
    end if;
    insert into public.acms_periods (
      user_id,period_start,period_end,status,period_kind,is_active,opening_source,source_period_start
    ) values (
      v_user_id,p_next_period_start,v_next_end,
      'draft',case when p_next_period_start=date_trunc('month',p_next_period_start)::date
        and v_next_end=(date_trunc('month',p_next_period_start)+interval '1 month - 1 day')::date
        then 'regular' else 'transition' end,
      false,'carry_forward',p_period_start
    ) returning * into v_next_period;
  end if;

  if exists (
    select 1 from public.acms_transactions
    where user_id=v_user_id and transaction_date between v_next_period.period_start and v_next_period.period_end
  ) then raise exception 'Periode berikutnya sudah memiliki transaksi'; end if;
  if exists (
    select 1 from public.acms_period_balances
    where user_id=v_user_id and period_start=p_next_period_start
  ) then raise exception 'Periode berikutnya sudah memiliki saldo; finalisasi diblokir agar data tidak tertimpa'; end if;
  if exists (
    select 1 from public.acms_periods
    where user_id=v_user_id and period_start>p_period_start and status='finalized'
  ) then raise exception 'Terdapat periode setelahnya yang sudah ditutup'; end if;

  for v_item in select value from jsonb_array_elements(p_balances)
  loop
    v_account_id := nullif(v_item->>'account_id','')::uuid;
    v_opening_cipher := nullif(v_item->>'opening_balance_cipher','');
    v_actual_cipher := nullif(v_item->>'actual_closing_balance_cipher','');
    v_next_cipher := nullif(v_item->>'next_opening_balance_cipher','');
    if v_account_id is null or v_account_id=any(v_seen_accounts) then raise exception 'Daftar treasury tidak valid atau berisi duplikat'; end if;
    if v_opening_cipher is null or v_actual_cipher is null or v_next_cipher is null then raise exception 'Ciphertext saldo tidak lengkap'; end if;
    v_seen_accounts := array_append(v_seen_accounts,v_account_id);
    if not exists (select 1 from public.acms_accounts where id=v_account_id and user_id=v_user_id) then raise exception 'Treasury bukan milik pengguna'; end if;

    select * into v_current_before from public.acms_period_balances
    where user_id=v_user_id and account_id=v_account_id and period_start=p_period_start for update;
    v_had_current := found;
    v_before_rows := v_before_rows || jsonb_build_array(jsonb_build_object(
      'account_id',v_account_id,'existed',v_had_current,
      'row',case when v_had_current then to_jsonb(v_current_before) else null end
    ));

    insert into public.acms_period_balances (
      user_id,account_id,period_start,opening_balance,actual_closing_balance,
      status,source,notes,finalized_at,
      opening_balance_cipher,actual_closing_balance_cipher,notes_cipher,
      source_period_start,source_period_deleted,actual_balance_date
    ) values (
      v_user_id,v_account_id,p_period_start,0,null,'finalized','manual','',now(),
      v_opening_cipher,v_actual_cipher,null,
      v_current_before.source_period_start,coalesce(v_current_before.source_period_deleted,false),v_current_period.period_end
    )
    on conflict (user_id,account_id,period_start) do update set
      opening_balance=0,actual_closing_balance=null,status='finalized',notes='',finalized_at=now(),
      opening_balance_cipher=excluded.opening_balance_cipher,
      actual_closing_balance_cipher=excluded.actual_closing_balance_cipher,
      actual_balance_date=excluded.actual_balance_date
    returning * into v_current_after;

    insert into public.acms_period_balances (
      user_id,account_id,period_start,opening_balance,actual_closing_balance,
      status,source,notes,finalized_at,
      opening_balance_cipher,actual_closing_balance_cipher,notes_cipher,
      source_period_start,source_period_deleted,actual_balance_date
    ) values (
      v_user_id,v_account_id,p_next_period_start,0,null,'draft','carry_forward','',null,
      v_next_cipher,null,null,p_period_start,false,null
    ) returning * into v_next_after;

    v_finalized_rows := v_finalized_rows || jsonb_build_array(to_jsonb(v_current_after));
    v_carry_rows := v_carry_rows || jsonb_build_array(to_jsonb(v_next_after));
    v_count := v_count+1;
  end loop;

  insert into public.acms_period_closure_log_v1_3 (
    user_id,period_start,next_period_start,status,request_balances,
    current_before_rows,current_finalized_rows,carry_forward_rows,finalized_at,reopened_at
  ) values (
    v_user_id,p_period_start,p_next_period_start,'finalized',p_balances,
    v_before_rows,v_finalized_rows,v_carry_rows,now(),null
  ) on conflict (user_id,period_start) do update set
    next_period_start=excluded.next_period_start,status='finalized',request_balances=excluded.request_balances,
    current_before_rows=excluded.current_before_rows,current_finalized_rows=excluded.current_finalized_rows,
    carry_forward_rows=excluded.carry_forward_rows,finalized_at=excluded.finalized_at,reopened_at=null;

  update public.acms_periods set status='finalized',is_active=false
  where id=v_current_period.id and user_id=v_user_id;
  update public.acms_periods set is_active=false
  where user_id=v_user_id and is_active;
  update public.acms_periods set is_active=true,opening_source='carry_forward',source_period_start=p_period_start
  where user_id=v_user_id and period_start=p_next_period_start;

  return jsonb_build_object('period_start',p_period_start,'period_end',v_current_period.period_end,
    'next_period_start',p_next_period_start,'next_period_end',v_next_period.period_end,'accounts_processed',v_count);
end;
$$;

create or replace function public.acms_check_reopen_period_v1_4(p_period_start date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_next public.acms_periods%rowtype;
  v_item jsonb;
  v_expected integer;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  select * into v_log from public.acms_period_closure_log_v1_3
  where user_id=v_user_id and period_start=p_period_start and status='finalized';
  if not found then return jsonb_build_object('can_reopen',false,'reason','Log finalisasi tidak ditemukan.'); end if;
  if exists (select 1 from public.acms_periods where user_id=v_user_id and period_start>p_period_start and status='finalized') then
    return jsonb_build_object('can_reopen',false,'reason','Terdapat periode setelahnya yang sudah ditutup.');
  end if;
  select * into v_next from public.acms_periods where user_id=v_user_id and period_start=v_log.next_period_start;
  if found and exists (select 1 from public.acms_transactions where user_id=v_user_id and transaction_date between v_next.period_start and v_next.period_end) then
    return jsonb_build_object('can_reopen',false,'reason','Periode berikutnya sudah memiliki transaksi.');
  end if;
  v_expected := jsonb_array_length(v_log.carry_forward_rows);
  if (select count(*) from public.acms_period_balances where user_id=v_user_id and period_start=v_log.next_period_start) <> v_expected then
    return jsonb_build_object('can_reopen',false,'reason','Saldo periode berikutnya telah berubah atau memiliki input manual.');
  end if;
  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    if not exists (
      select 1 from public.acms_period_balances p
      where p.id=(v_item->>'id')::uuid and p.user_id=v_user_id
        and p.account_id=(v_item->>'account_id')::uuid and p.period_start=v_log.next_period_start
        and p.opening_balance_cipher is not distinct from (v_item->>'opening_balance_cipher')
        and p.actual_closing_balance_cipher is null and p.status='draft' and p.source='carry_forward'
    ) then return jsonb_build_object('can_reopen',false,'reason','Carry-forward terenkripsi tidak lagi identik dengan log finalisasi.'); end if;
  end loop;
  return jsonb_build_object('can_reopen',true,'reason','Periode berikutnya kosong dan carry-forward terverifikasi.','next_period_start',v_log.next_period_start);
end;
$$;

create or replace function public.acms_reopen_period_v1_4(p_period_start date)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.user_id()::uuid;
  v_check jsonb;
  v_log public.acms_period_closure_log_v1_3%rowtype;
  v_item jsonb;
  v_before jsonb;
  v_deleted integer := 0;
  v_restored integer := 0;
begin
  if v_user_id is null then raise exception 'Pengguna belum terautentikasi'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text,145));
  v_check := public.acms_check_reopen_period_v1_4(p_period_start);
  if coalesce((v_check->>'can_reopen')::boolean,false) is not true then
    raise exception '%',coalesce(v_check->>'reason','Periode tidak dapat dibuka kembali');
  end if;
  select * into strict v_log from public.acms_period_closure_log_v1_3
  where user_id=v_user_id and period_start=p_period_start for update;

  for v_item in select value from jsonb_array_elements(v_log.carry_forward_rows)
  loop
    delete from public.acms_period_balances where id=(v_item->>'id')::uuid and user_id=v_user_id;
    v_deleted:=v_deleted+1;
  end loop;
  for v_item in select value from jsonb_array_elements(v_log.current_before_rows)
  loop
    v_before:=v_item->'row';
    if coalesce((v_item->>'existed')::boolean,false) then
      update public.acms_period_balances set
        opening_balance=0,actual_closing_balance=null,status=v_before->>'status',source=v_before->>'source',
        notes='',finalized_at=nullif(v_before->>'finalized_at','')::timestamptz,
        opening_balance_cipher=v_before->>'opening_balance_cipher',
        actual_closing_balance_cipher=nullif(v_before->>'actual_closing_balance_cipher',''),
        actual_balance_date=nullif(v_before->>'actual_balance_date','')::date,
        notes_cipher=nullif(v_before->>'notes_cipher',''),
        source_period_start=nullif(v_before->>'source_period_start','')::date,
        source_period_deleted=coalesce((v_before->>'source_period_deleted')::boolean,false)
      where id=(v_before->>'id')::uuid and user_id=v_user_id;
    else
      delete from public.acms_period_balances
      where user_id=v_user_id and account_id=(v_item->>'account_id')::uuid and period_start=p_period_start;
    end if;
    v_restored:=v_restored+1;
  end loop;

  update public.acms_period_closure_log_v1_3 set status='reopened',reopened_at=now()
  where id=v_log.id and user_id=v_user_id;
  update public.acms_periods set is_active=false
  where user_id=v_user_id and is_active;
  update public.acms_periods set status='draft',is_active=true
  where user_id=v_user_id and period_start=p_period_start;
  update public.acms_periods set is_active=false
  where user_id=v_user_id and period_start=v_log.next_period_start;

  return jsonb_build_object('period_start',p_period_start,'carry_forward_rows_deleted',v_deleted,'current_rows_restored',v_restored);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Contoh kategori awal dibuat oleh browser setelah Privacy Vault terbuka
-- ---------------------------------------------------------------------------
-- Nama kategori, jenis transaksi, dan relasi klasifikasi adalah data sensitif.
-- Karena itu data contoh TIDAK boleh dibuat oleh SQL dalam bentuk plaintext.
-- Frontend memasukkannya melalui REST normal sehingga privacy-vault.js mengenkripsi
-- field sensitif sebelum dikirim dan tetap memenuhi constraint OWNER-BLIND.
drop function if exists public.acms_seed_starter_categories_v1_4();

-- ---------------------------------------------------------------------------
-- 9. Hak eksekusi RPC owner-blind
-- ---------------------------------------------------------------------------
revoke all on function public.acms_ensure_period_for_date_v1_4(date) from public, anonymous;
revoke all on function public.acms_preview_period_split_v1_4(date,date,date) from public, anonymous;
revoke all on function public.acms_split_active_period_v1_4(date,date,date,jsonb) from public, anonymous;
revoke all on function public.acms_period_delete_preview_v1_4(text,date,date,date) from public, anonymous;
revoke all on function public.acms_delete_periods_v1_4(text,date,date,date) from public, anonymous;
revoke all on function public.acms_finalize_period_v1_4(date,date,jsonb) from public, anonymous;
revoke all on function public.acms_check_reopen_period_v1_4(date) from public, anonymous;
revoke all on function public.acms_reopen_period_v1_4(date) from public, anonymous;

grant execute on function public.acms_ensure_period_for_date_v1_4(date) to authenticated;
grant execute on function public.acms_preview_period_split_v1_4(date,date,date) to authenticated;
grant execute on function public.acms_split_active_period_v1_4(date,date,date,jsonb) to authenticated;
grant execute on function public.acms_period_delete_preview_v1_4(text,date,date,date) to authenticated;
grant execute on function public.acms_delete_periods_v1_4(text,date,date,date) to authenticated;
grant execute on function public.acms_finalize_period_v1_4(date,date,jsonb) to authenticated;
grant execute on function public.acms_check_reopen_period_v1_4(date) to authenticated;
grant execute on function public.acms_reopen_period_v1_4(date) to authenticated;

-- Nonaktifkan endpoint mutasi periode lama agar klien hanya memakai mesin v1.4.
-- Fungsi lama tidak dihapus untuk menghindari masalah dependensi pada instalasi lama,
-- tetapi tidak lagi dapat dieksekusi oleh pengguna aplikasi.
do $$
declare
  v_signature text;
begin
  foreach v_signature in array array[
    'public.acms_finalize_period(date,date,jsonb)',
    'public.acms_finalize_period_v1_3(date,date,jsonb)',
    'public.acms_check_reopen_period_v1_3(date)',
    'public.acms_reopen_period_v1_3(date)',
    'public.acms_report_period_delete_status_v1_3_1(date)',
    'public.acms_delete_financial_period_v1_3_1(date,jsonb)'
  ]
  loop
    if to_regprocedure(v_signature) is not null then
      execute format('revoke all on function %s from public, anonymous, authenticated', v_signature);
    end if;
  end loop;
end;
$$;

-- Default baru tanggal 1 untuk akun yang masih menggunakan nilai bawaan lama 15.
update public.acms_settings set period_start_day=1 where period_start_day=15;

commit;

