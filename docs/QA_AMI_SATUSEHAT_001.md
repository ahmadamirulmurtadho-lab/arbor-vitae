# QA — AMI-SATUSEHAT-001

Date: 2026-08-27  
Status: **WAITING_FOR_OFFICIAL_CREDENTIAL — disabled skeleton — NOT DEPLOYED**

## Parent

`AMI-OPENFDA-001 PASS candidate`  
SHA-256: `c0ccea83fb1bf2c67c988973da4a4ebe55d025563724188f369839907b2b5689`

## Implemented continuity scope

- Canonical disabled status/adaptor metadata in `worker/ami-satusehat.js`.
- Exact explicit router intent `indonesia_health_api` returns disabled without external traffic.
- Official OAuth2 `client_credentials` model and staging/production token endpoints are recorded separately.
- No token request function, `fetch`, credential read, live probe, frontend storage, or resource API integration exists.

## QA

- Isolated disabled-skeleton harness: 12/12 PASS.
- Cumulative active gate: 18/18 harnesses, 570/570 assertions PASS.
- A mock fetch counter proves an explicit SATUSEHAT request causes 0 external calls.

## Exact next-step plan

1. Founder obtains official SATUSEHAT credentials and defines sandbox vs production plus Organization/resource scope.
2. Founder explicitly authorizes use in a separate work package; credential values are installed only as Worker secrets.
3. Implement server-side token acquisition with bounded timeout, redaction, short-lived in-memory/cache strategy, and no frontend/token logging.
4. Implement only the approved FHIR/resource operation with minimum necessary data and explicit user action.
5. Add isolated auth/resource mocks, privacy/redaction/error gates, then a synthetic sandbox probe authorized by Founder.
6. Create an `AMI-SATUSEHAT-001` PASS checkpoint only after all gates succeed. Production remains a separate Founder deployment decision.

## Rollback

Restore the AMI-OPENFDA-001 parent SHA above.

