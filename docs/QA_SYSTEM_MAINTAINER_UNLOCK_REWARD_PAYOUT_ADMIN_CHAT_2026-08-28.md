# QA — System Maintainer Unlock, Reward Payout 001B, Admin Chat 003

Date: 2026-08-28  
Status: **CANDIDATE — NOT DEPLOYED**

## Baseline verification

- Founder-approved root: `HCMS_REFERRAL_001A_R1_001B_ACMS_REWARD_CONFIRMED_PAYMENT_CANDIDATE_2026-08-27.zip`.
- Root SHA-256: `2e0aef5328aefa7d6ef7f39be271b24b6a849d41e0bff65120ae704ee6da0ede`.
- Exact direct parent: `HCMS_REFERRAL_001C_REWARD_PAYOUT_001A_CANDIDATE_2026-08-28.zip`.
- Direct-parent SHA-256: `1bdb0d0811a5b293428d1d0c654b3d80e31873d09b9513eaf0db0c088797724b`.
- Implementation used a fresh extraction; no earlier working folder was reused.

## Root cause

The payout account mutation built HTTP conditional headers and passed a `Headers` instance into Cloudflare R2 `put(..., { onlyIf })`. R2 expects its native conditional object, so production rejected the request with `Invalid ETag in if-match header`. The corrective passes `{ etagMatches: etag }` for updates and `{ etagDoesNotMatch: "*" }` for creation.

Maintainer authentication was also fragmented: each action repeated a password and/or typed Founder ACC phrase. The payout form had no canonical bank/e-wallet provider field, and the Reward page had no direct Administrator support channel.

## Architecture decision

- Password step-up remains server-verifiable, but occurs once when opening System Maintainer.
- The server returns a random 256-bit tab token once. The browser keeps it only in module memory; R2 stores only its SHA-256 hash plus Administrator user ID and validated Supabase `session_id`.
- Protected mutations validate the header token against the same user/session. Logout performs best-effort server revocation; logout, trusted exit, refresh, and tab close all remove the usable browser token.
- Existing risk-D blocks and single-use controlled-action permits remain; destructive chat cleanup still requires an explicit action confirmation.
- Payout method, provider name, holder, and destination are one canonical request record. Provider name is server-normalized and cannot be changed by the Administrator renderer.
- Chat reuses the existing private R2 message system with deterministic channels: `AMI` and `ACMS_REWARD`. Reward topics are allowlisted and Wellness attachment is rejected outside `AMI`.

## Focused tests

| Harness | Result |
|---|---:|
| `REWARD_PAYOUT_001B_R2_CONDITIONAL_harness.mjs` | 5/5 PASS |
| `SYSTEM_MAINTAINER_UNLOCK_001A_runtime_harness.mjs` | 11/11 PASS |
| `ADMIN_CHAT_003_reward_runtime_harness.mjs` | 11/11 PASS |
| `SYSTEM_MAINTAINER_REWARD_CHAT_001A_static_integrity_harness.mjs` | 27/27 PASS |
| `REWARD_PAYOUT_001A_runtime_harness.mjs` | 14/14 PASS |
| `REFERRAL_001C_REWARD_PAYOUT_001A_harness.mjs` | 48/48 PASS |
| `REFERRAL_001C_REWARD_PAYOUT_001A_static_integrity_harness.mjs` | 41/41 PASS |
| `REFERRAL_001A_harness.mjs` | 30/30 PASS |
| `REFERRAL_001B_harness.mjs` | 41/41 PASS |
| `SUBSCRIPTION_001C_runtime_harness.mjs` | 16/16 PASS |
| `OBS_UX_001_harness.mjs` | 25/25 PASS |
| `PAY_RETENTION_001D_harness.mjs` | 47/47 PASS |
| `system_maintainer_am2_worker_runtime_harness.mjs` | 7/7 PASS |

Focused total: **323/323 assertions PASS across 13/13 harnesses**.

Additional gates:

- JavaScript syntax: **114/114 PASS**.
- Duplicate DOM IDs: **0**.
- Missing HTML/static references: **0**.
- Missing relative Worker imports: **0**.
- Raw unlock token persisted: **0**.
- Repeated System Maintainer password fields: **0** beyond the single central field.
- Repeated Founder ACC phrases in current code/UI: **0**.
- New Reward message rendering through `innerHTML`: **0**.

## Full suite comparison

- Direct-parent record: **105 files — 45 PASS / 60 FAIL**.
- Current candidate: **108 files — 48 PASS / 60 FAIL**.
- Delta: **+3 passing harness files, +0 failing harness files**.

The same 60 historical failures remain and are **PRE-EXISTING / NO DELTA**. Their exact names are preserved in `QA_REFERRAL_001C_REWARD_PAYOUT_001A_2026-08-28.md`; none of those expected assertions was edited merely to manufacture a pass. Existing harnesses were updated only where the approved contract changed: native R2 conditional shape, central unlock, and required payout provider name.

## Security / privacy

- Raw unlock token is never logged or stored in R2/localStorage/sessionStorage.
- Unlock is not transferable to a different Administrator or Supabase session ID.
- Same-origin and existing Administrator authorization remain.
- Chat is non-AI and attaches no finance/health data automatically.
- ACMS Reward channel rejects Wellness snapshots.
- Payout provider/destination remain in authenticated private control paths; user history retains existing destination masking.
- No secrets, user UUID telemetry, payment proof, referral balance, or chat body were added to general observability.

## Browser / network

- Local browser visual QA: **NOT TESTED** — browser-control host initialization failed before navigation.
- Production deployment/browser mutation: **NOT PERFORMED**.
- Medical live network probes: **NOT RETESTED** in this UI/auth delta. The direct parent's separately recorded NCBI, OpenMedCalc, RxNorm, and openFDA live results are preserved; SATUSEHAT remains disabled.

## Official references

- Cloudflare R2 Worker API: `https://developers.cloudflare.com/r2/api/workers/workers-api-reference/`.
- Supabase Auth sessions: `https://supabase.com/docs/guides/auth/sessions`.

## Limitations

- A hard tab close cannot notify the server. The raw token disappears, so the remaining hash record is unusable, but orphaned hash records do not yet have an automatic retention cleanup.
- Administrator chat supports text only; attachments and automatic payout-proof linking are intentionally absent.
- No live production UI test was performed and no deployment was authorized.

## Rollback

Restore `HCMS_REFERRAL_001C_REWARD_PAYOUT_001A_CANDIDATE_2026-08-28.zip` with SHA-256 `1bdb0d0811a5b293428d1d0c654b3d80e31873d09b9513eaf0db0c088797724b`. No migration, Auth, or RLS rollback is required.

## Deployment

**NOT DEPLOYED**
