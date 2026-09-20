# CORR-MEM-FIFI-001-R1 — Static / Deterministic QA

Date: 2026-08-20  
Technical parent: `D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`  
Deployed version at corrective start: `e1d2f9ff-cf30-4f70-a587-86587f375996`

## Verdict

STATIC / DETERMINISTIC PASS. READY FOR RUNTIME QA.

Browser runtime QA: NOT RUN.  
Deployment: NOT RUN.  
Database/schema/RLS work: NONE.

## Root cause

1. Fifi's persona identity regex contained `kamu apa`; it matched the substring in `kamu apa saja`. `preparePersonalTurn()` and the early `prepared.handled` arbitration branch therefore preempted explicit recall.
2. Recall expressions did not include `ndak`, topic-free today/yesterday summaries, or several Indonesian continuation forms.
3. The language classifier and legacy transaction writer treated `catat` plus `transaksi` as mutation cues even when used retrospectively, such as `yang kamu catat hari ini`.
4. The canonical transaction-history read existed through `finance.search_transactions`, but the write owner was consulted before that read path.

## Files changed and hashes

| File | Before SHA-256 | After SHA-256 |
|---|---|---|
| `public/assets/companion-language-engine.js` | `3ec9003eb6ff9266e384d8ef2f40024c92b0a9e2863ad2aab1880f54d8ebeafe` | `995e8fa020eff70e6b43e5da92c55a7dd05690d3c93a570396506d35bbf7641e` |
| `public/assets/companion-fifi-generic-engine.js` | `d05f3d85b19cc89d722945b9b0c35e31835b367a2d5f858137033260956fd986` | `c3058f42aba48acac75b66e1b2fd940032a7aa8809a92d89cf7545608e73ac91` |
| `public/assets/companion-memory-retriever.js` | `4f4abc32d95ad83be8f02679194deb98ce381692289333f179146f0a4354ff4e` | `3ef9cf8366cdbe581e4e985f0ea739688e3360bcaba1504a71e1e15173faba0a` |
| `public/index.html` | `d90446b76fdccbcef91b5f2d6e39e60a1024cf4372dffa2261edda85dd18104a` | `d1cf8a829fa5bf9fc3793845c3459b45a932eb1f9ef16a8e2a5129391021a83a` |
| `tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` | absent | `cac0fd36aa02639e82545beaaf990b60e303b4eb9c5e190cefd69d60343422d3` |
| `CORR_MEM_FIFI_001_R1_QA.md` | absent | recorded in final handoff |

Exactly three existing functional runtime files changed. `public/index.html` changed only Companion cache tokens.

## Corrective behavior

- Explicit recall is evaluated before prepared persona fallback.
- `ingat ndak/nggak/gak/ga`, personal-story phrases, today command summaries, and `lanjut yang tadi/kemarin` are recognized without exact-spelling dependence.
- Topic-free today/yesterday recall uses a bounded temporal window and returns at most five relevant Fifi-history items.
- Retrospective transaction questions classify as `READ / TRANSACTION`.
- Fifi routes these questions to canonical `finance.search_transactions`; date and direction filters are bound when explicit.
- A transaction-history question clears an unrelated pending transaction draft instead of filling it.
- Conversation history cannot override current canonical transaction results.
- Mutation examples continue through the existing transaction writer and canonical action contract.

## Test results

| Gate | Result |
|---|---|
| Corrective routing harness | PASS `20/20` |
| MEM-FIFI-001 | PASS `26/26` |
| WP01 Hybrid Arbitration | PASS `32/32` |
| COMP-MULTI-001 | PASS `53/53` |
| BUG-COMP-004 | PASS `7/7` |
| AUTH-CORR-02 | PASS |
| AM2-C2 fast execution | PASS |
| AM2-C1 reload/identity/language | PASS |
| System Maintainer AM2 static | PASS |
| JavaScript / MJS syntax | PASS `91 files` |
| Browser runtime QA | NOT RUN |
| Deployment | NOT RUN |

## No-touch evidence

The following hashes were captured unchanged after implementation:

- `public/assets/companion-capability-registry.js`: `66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5`
- `public/assets/companion-chat-provider-gemini.js`: `777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb`
- `public/assets/app.js`: `8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470`
- `worker/index.js`: `b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b`
- `worker/recovery-auth.js`: `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713`
- `public/assets/invite-password.js`: `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`
- `public/assets/auth-early-startup.js`: `db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd`
- all four tracked `database/*.sql` files and `wrangler.jsonc`: unchanged; hashes are recorded in the final handoff.

## Scope preserved

No change to WP01 arbitration semantics outside the corrective precedence boundary; COMP-MULTI planner/executor, Risk-C/Risk-D, Gemini transport, Fafa, Conversation Vault encryption/account scoping, Auth/Invite, Worker, database, schema, RLS, secrets, and persistence semantics remain unchanged.

## Known limitations

- This is deterministic/static evidence only; signed-in browser behavior still needs runtime QA.
- Recall remains intentionally bounded to the existing Fifi Conversation Vault scan limit and five returned matches.
- Transaction-history truth depends on the canonical runtime snapshot being available; the existing graceful local error path remains in force when unavailable.
- No longitudinal-memory architecture, provider transport, or Fafa optimization was attempted.

## Rollback

Rollback parent is the current post-WP01/post-COMP-MULTI/post-MEM-FIFI tree. Reverse only this corrective diff:

1. Restore the four existing files to the exact pre-corrective hashes listed above.
2. Remove `tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` and this QA file.
3. Do not restore from the pre-WP01 ZIP and do not touch database state.
4. Re-run MEM-FIFI-001, WP01 `32/32`, COMP-MULTI `53/53`, BUG-COMP-004, AUTH-CORR-02, and JS syntax gates.

