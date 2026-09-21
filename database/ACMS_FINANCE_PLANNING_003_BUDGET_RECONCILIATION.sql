-- Arbor Vitae Finance Planning 003
-- Date: 2026-09-21
-- Scope: append-only Budget Adjustment / reconciliation layer.
-- Founder-approved implementation scope: preserve Original Budget, allow current/next-period adjustments,
-- and keep owner-blind privacy. Apply only through the tested Neon migration workflow.
--
-- Semantics:
--   Original Budget = acms_treasury_plans.budget_amount
--   Effective Budget = Original Budget + SUM(adjustment_amount for target period)
-- Adjustment amount may be positive or negative. The real amount and reason are encrypted client-side.
-- Plaintext columns remain owner-blind masks.

create table if not exists public.acms_treasury_budget_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.user_id()::uuid,
  account_id uuid not null,
  target_period_start date not null,
  source_period_start date,

  -- Owner-blind plaintext masks only. Real values live in *_cipher.
  adjustment_amount numeric(18,2) not null default 0,
  reason text not null default '',
  adjustment_amount_cipher text,
  reason_cipher text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  foreign key (account_id, user_id)
    references public.acms_accounts(id, user_id)
    on delete cascade,

  constraint acms_treasury_budget_adjustments_owner_blind_mask_check check (
    adjustment_amount = 0
    and reason = ''
  )
);

create index if not exists acms_treasury_budget_adjustments_user_target_idx
  on public.acms_treasury_budget_adjustments(user_id, target_period_start, created_at);

create index if not exists acms_treasury_budget_adjustments_account_target_idx
  on public.acms_treasury_budget_adjustments(account_id, target_period_start, created_at);

drop trigger if exists acms_treasury_budget_adjustments_updated_at on public.acms_treasury_budget_adjustments;
create trigger acms_treasury_budget_adjustments_updated_at
before update on public.acms_treasury_budget_adjustments
for each row execute function public.acms_set_updated_at();

alter table public.acms_treasury_budget_adjustments enable row level security;

drop policy if exists "ACMS treasury budget adjustments select own" on public.acms_treasury_budget_adjustments;
create policy "ACMS treasury budget adjustments select own" on public.acms_treasury_budget_adjustments
for select to authenticated
using ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury budget adjustments insert own" on public.acms_treasury_budget_adjustments;
create policy "ACMS treasury budget adjustments insert own" on public.acms_treasury_budget_adjustments
for insert to authenticated
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury budget adjustments update own" on public.acms_treasury_budget_adjustments;
create policy "ACMS treasury budget adjustments update own" on public.acms_treasury_budget_adjustments
for update to authenticated
using ((select auth.user_id()::uuid) = user_id)
with check ((select auth.user_id()::uuid) = user_id);

drop policy if exists "ACMS treasury budget adjustments delete own" on public.acms_treasury_budget_adjustments;
create policy "ACMS treasury budget adjustments delete own" on public.acms_treasury_budget_adjustments
for delete to authenticated
using ((select auth.user_id()::uuid) = user_id);

grant select, insert, update, delete on public.acms_treasury_budget_adjustments to authenticated;
revoke all on public.acms_treasury_budget_adjustments from anonymous;

-- ROLLBACK NOTES (manual only):
-- 1. Revert frontend references to acms_treasury_budget_adjustments.
-- 2. DROP TABLE public.acms_treasury_budget_adjustments;
-- No existing Treasury plan, transaction, balance, or account rows are modified by this migration.
