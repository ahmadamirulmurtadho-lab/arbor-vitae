# Deploy prep — optional medical server bindings

These bindings are optional. The integrations retain no-key/degraded operation where supported. Do not place values in source, `public/config.js`, frontend storage, ZIP artifacts, or logs.

| Binding | Classification | Purpose |
|---|---|---|
| `NCBI_API_KEY` | Optional Worker secret | Raises the official NCBI request allowance from the no-key discipline to the keyed discipline. |
| `NCBI_TOOL_NAME` | Optional Worker environment binding | Identifies the calling tool to NCBI. Use a non-secret deployment identifier. |
| `NCBI_TOOL_EMAIL` | Optional Worker environment binding | NCBI operator contact. Configure manually; no Founder email is hard-coded. |
| `OPENFDA_API_KEY` | Optional Worker secret | Enables the official openFDA keyed access mode. |

Operational boundary:

- Configure values server-side only after Founder review.
- Never commit real values or add them to `wrangler.jsonc` `vars`.
- NCBI remains functional in bounded no-key mode.
- openFDA retains bounded no-key mode subject to official public limits.
- SATUSEHAT is not part of this corrective and remains `WAITING_FOR_OFFICIAL_CREDENTIAL`.
- This document does not authorize setting secrets or deploying.

