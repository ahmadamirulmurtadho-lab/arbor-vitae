-- Arbor Vitae Finance Planning 001
-- Date: 2026-09-21
-- Scope: non-destructive planning layer for Treasury Budget / Non-Budget.
-- IMPORTANT: schema only. Do not apply automatically. Founder approval + database QA required.
-- Owner-blind rule: planning amounts and planning mode are encrypted client-side.
-- Dynamic Budget is DERIVED in the frontend and is intentionally not persisted.

begin;

alter table public.acms_accounts
  add column if not exists planning_mode text not null default 'non_budget'
    check (planning_mode in ('budget','non_budget')),
  add column if not exists planning_mode_cipher text;

-- Existing owner-blind account rows must never persist the real planning mode in plaintext.
alter table public.acms_accounts
  drop constraint if exists acms_accounts_owner_blind_mask_check;

alter table public.acms_accounts
  add constraint acms_accounts_owner_blind_mask_check check (
    name = '••••••'
    and kind = 'cash'
    and opening_balance = 0
    and planning_mode = 'non_budget'
  );

create table if not exists public.acms_treasury_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  account_id uuid not null,
  period_start date not null,

  -- Plaintext values are masks only. Real values live in the *_cipher columns.
  budget_amount numeric(18,2) not null default 0,
  budget_is_set boolean not null default false,
  potential_income_amount numeric(18,2) not null default 0,
  potential_income_is_set boolean not null default false,

  budget_amount_cipher text,
  budget_is_set_cipher text,
  potential_income_amount_cipher text,
  potential_income_is_set_cipher text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (user_id, account_id, period_start),
  foreign key (account_id, user_id)
    references public.acms_accounts(id, user_id)
    on delete cascade,
  foreign key (user_id, period_start)
    references public.acms_periods(user_id, period_start)
    on delete cascade,

  constraint acms_treasury_plans_owner_blind_mask_check check (
    budget_amount = 0
    and budget_is_set = false
    and potential_income_amount = 0
    and potential_income_is_set = false
  )
);

create index if not exists acms_treasury_plans_user_period_idx
  on public.acms_treasury_plans(user_id, period_start);

create index if not exists acms_treasury_plans_account_period_idx
  on public.acms_treasury_plans(account_id, period_start);

drop trigger if exists acms_treasury_plans_updated_at on public.acms_treasury_plans;
create trigger acms_treasury_plans_updated_at
before update on public.acms_treasury_plans
for each row execute function public.acms_set_updated_at();

alter table public.acms_treasury_plans enable row level security;

drop policy if exists "ACMS treasury plans select own" on public.acms_treasury_plans;
create policy "ACMS treasury plans select own" on public.acms_treasury_plans
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury plans insert own" on public.acms_treasury_plans;
create policy "ACMS treasury plans insert own" on public.acms_treasury_plans
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury plans update own" on public.acms_treasury_plans;
create policy "ACMS treasury plans update own" on public.acms_treasury_plans
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury plans delete own" on public.acms_treasury_plans;
create policy "ACMS treasury plans delete own" on public.acms_treasury_plans
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_treasury_plans to authenticated;
revoke all on public.acms_treasury_plans from anonymous;

comment on table public.acms_treasury_plans is
  'Per-Treasury per-period planning record. Real planning values are owner-blind ciphertext; Dynamic Budget is derived and never stored.';

commit;

-- ROLLBACK NOTES (manual only; do not run automatically):
-- 1. DROP TABLE public.acms_treasury_plans;
-- 2. DROP planning_mode_cipher/planning_mode only after reverting frontend privacy mapping.
-- 3. Restore the previous acms_accounts_owner_blind_mask_check definition.
