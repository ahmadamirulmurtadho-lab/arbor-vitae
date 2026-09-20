# CHANGE — BUG-REFERRAL-PAYWALL-BYPASS-009

**Date:** 2026-08-31  
**Status:** Candidate / NOT DEPLOYED  
**Priority:** CRITICAL

## Problem

When signup referral bonus was enabled (for example +7 days), `grantRegistrationReferralBonus()` immediately wrote an `ACTIVE` access entitlement with:

- `source = REFERRAL_001C_SIGNUP_BONUS`
- `activation_method = REFERRAL_SIGNUP_BONUS`

The access resolver then correctly interpreted that `ACTIVE` record as allowed, so a newly registered referred user could bypass the Payment Gate.

## Founder decision

A signup referral bonus must never by itself unlock the product.

The referred user must still pass the payment/subscription flow. Bonus days are added only after legitimate payment/subscription activation.

## Implementation

### `worker/referral.js`
- Signup bonus capture now queues a `PENDING_PAYMENT` event.
- Registration no longer creates `ACTIVE` access.
- Added `applyRegistrationReferralBonusAfterPayment()`.
- Added idempotency using `signup_bonus_event_id`.
- Added delayed-capture handling for users who have already completed payment.
- Added `repairLegacyReferralSignupBonusBypass()` for exact old referral-only active records.

### `worker/index.js`
- Access resolution repairs legacy referral-only bypass records before returning public access.
- `activateSubscriptionForSubmission()` applies pending referral bonus only after subscription activation.

### `public/assets/system-maintainer-payment.js`
- Updated Administrator wording to state that signup bonus applies after payment/activation.

## Risk controls

- Existing payment source and activation method are preserved.
- Referral reward percentage and payout logic are not changed.
- No database/RLS/Auth migration.
- Legacy repair is narrowly keyed to the old referral-only source/activation signature.
- Bonus replay does not add the same days twice.
