# AI_PROVIDER_OBSERVABILITY_001E_R1 — Release Notes

Date: 2026-08-23
Purpose: corrective for live telemetry persistence.

## Problem
001E UI and aggregation logic were valid locally, but real Cloudflare traffic did not reliably update telemetry because the R2 write promise was fire-and-forget and not tied to the Worker request lifecycle.

## Changed files
- worker/index.js
- worker/ai/provider-observability.js
- public/assets/system-maintainer-provider-observability.js
- public/index.html
- tests/AI_PROVIDER_OBSERVABILITY_001E_harness.mjs

## Behavior change
Telemetry writes are now lifecycle-safe through `ExecutionContext.waitUntil()`. User-facing response latency remains decoupled from R2 persistence in Cloudflare Workers. A fallback `await` is used only when no execution context is available.

## Privacy
No expansion of telemetry content. Chat prompt, AI answer, nominal, transaction contents, tokens, passwords, and API keys remain excluded.

## Database / storage impact
No schema migration. Existing private R2 namespaces are reused. Recent event window remains bounded.

## Rollback
Rollback to official baseline AI_PROVIDER_ROUTER_001D deployment `eaf32a76-e9c7-4f21-a8f1-0399495121ed` if the corrective fails live QA.

## Status
LOCAL CORRECTIVE QA PASS / PACKAGED / NOT DEPLOYED / NOT BASELINE.
