# CHANGE FINANCE PLANNING 003

Date: 2026-09-21  
Area: Finance Planning, Treasury, Dashboard  
Priority: High

## Problem

Finance Planning 002 let users edit Budget and Potential Income, but reconciliation still risked being understood as editing the original plan. Dashboard Treasury also routed Budget management through the general Settings page.

## Decision

Keep Original Budget as the planned value. Reconciliation writes an append-only adjustment record for a target period. Runtime calculations derive Effective Budget from the original value and the adjustment ledger.

## User flow

Dashboard Treasury > Budget & Potential Income opens the Finance Planning editor for that Treasury directly.

When Defisit Pendanaan is greater than zero, Dashboard shows a clickable deficit notification. The notification opens Rekonsiliasi Budget for that Treasury.

Rekonsiliasi Budget lets the user:
- reduce or increase Effective Budget for the active period;
- target the next period;
- use the currently detected deficit as the adjustment amount;
- move the current deficit burden to the next period.

## Security and privacy

`acms_treasury_budget_adjustments` uses own-user RLS. Adjustment amount and reason are owner-blind encrypted. No service-role key is added.

## Risk

The primary risk is frontend integration around period targeting and modal state. Database risk is low because the migration only adds a new table and does not mutate existing financial rows.

## Test

CI must pass the Finance Planning 003 harness and existing regressions. Database migration must pass on a temporary Neon branch before production application.

## Rollback

Code can be reverted without changing Finance Planning 001/002 records. The new table is additive and should not be dropped automatically because it may contain user reconciliation history.
