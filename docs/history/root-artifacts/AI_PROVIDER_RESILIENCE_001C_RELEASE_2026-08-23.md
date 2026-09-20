# AI_PROVIDER_RESILIENCE_001C — Release Notes

Date: 2026-08-23
Target: ACMS/HCMS provider resilience track
Parent: `PRIV-AI-001`
Status: Candidate; live Mistral verification pending

## Purpose

Add Mistral as the next independently testable external AI provider without changing current production routing.

## Functional change

HCMS now contains a dedicated Mistral Chat Completions adapter and an Administrator-only synthetic shadow probe. The adapter normalizes Mistral output into `hcms.ai-provider-contract.v1` and maps provider availability errors into the existing provider failure taxonomy.

The adapter supports the 001C benchmark scope:

- text chat conversion;
- system instruction;
- bounded synthetic evidence context;
- normalized output, finish reason, token usage, status, latency, and error code;
- provider-neutral consent gate for any future non-benchmark external processing.

The adapter intentionally does **not** execute HCMS tools in 001C. Although Mistral models may support function calling upstream, Fifi/Fafa tool-call parity is a separate HCMS authorization/integration problem and remains blocked until explicitly implemented and regression-tested.

## Production routing

Unchanged:

- Gemini: current production provider.
- Cloudflare Workers AI: shadow-only.
- Mistral: shadow-only.
- Provider router: disabled.
- Automatic failover: disabled.
- OpenAI Premium / Gemini Premium: reserved slots only.

## Configuration

Non-secret model variable:

`ACMS_MISTRAL_SHADOW_MODEL="mistral-small-2603"`

Secret required for live probe:

`MISTRAL_API_KEY`

The secret must be created through Cloudflare/Wrangler secret storage and must never be committed to ZIP/source/documentation.

## Database impact

None.

## User-visible impact

None expected. No user route is changed and no new Mistral selector is exposed to users.

## Privacy impact

No new consent version is required for this package because `PRIV-AI-001` already explicitly included `mistral` in the approved external-provider set. However 001C itself does not activate Mistral user traffic.

## Deployment gate

Candidate may be deployed only after local `npm ci` and Wrangler dry-run pass. After deployment, Administrator synthetic Mistral probes must pass before 001C is eligible for Founder baseline promotion.

## Next phase after 001C

Do not enable automatic fallback immediately. First run the planned provider benchmark/parity work: Indonesian quality, evidence fidelity, latency, failure normalization, safety behavior, and—separately—HCMS tool-call semantics for Fifi/Fafa. Only after that should a router/fallback work package be proposed.
