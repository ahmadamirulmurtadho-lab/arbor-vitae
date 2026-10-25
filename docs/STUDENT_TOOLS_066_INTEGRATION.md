# Student Tools 066: official integrations, preview only

Founder approval: “acc.mulai”, 25 October 2026, after the proposed official integration approach. Production publication remains outside this change's authorization under the supplied Student Tools specification.

The nine approved services, original logos, order, two-column mobile grid and three-column desktop grid are preserved. The shell keeps back, refresh, site information and close controls. Official origins are visible in site information. It neither rewrites provider security headers nor proxies third-party website HTML.

## Integration contracts

| Service | Route used | Scope |
| --- | --- | --- |
| PDF24 | `https://tools.pdf24.org/id/{tool}-widget` | Official merge, split, compress, convert-to/from and rotate widgets. Selecting files sends them to PDF24. |
| diagrams.net | `https://embed.diagrams.net/?embed=1&proto=json` | Official editor. Strict message origin and source validation, import `.drawio`, session-memory changes, explicit XML download. Closing a modified diagram warns first. No persistent draft retention is claimed. |
| MolView | `https://embed.molview.org/v1/?cid=...` | Official molecular viewer, numeric PubChem CID, representations and example compounds. This is not the full structure editor. |
| LanguageTool | `https://api.languagetoolplus.com/v2/check` | Manual text checking through the Worker and a provisioned commercial API account. No automatic calls to the restricted public free endpoint. |
| DeepL | `https://api-free.deepl.com/v2/translate` or `https://api.deepl.com/v2/translate` | Text translation through the Worker; source language autodetection. No document translation claim. |
| iLovePDF, MyBib, Excalidraw, Photopea | Existing official root URLs | Still partial pending full function-level compatibility validation. |

PDF24's documented widget loader was inspected: it constructs the same `/{lang}/{tool}-widget` iframe URLs. Arbor uses its own small, origin-checked message adapter rather than running a third-party script in the main authenticated application page. Provider frames are sandboxed without popups or top navigation. The CSP adds only the two required official embed origins.

## API configuration

The preview worker requires these Cloudflare secrets, absent keys are shown as unconfigured and processing stays disabled:

- `DEEPL_API_KEY`
- `LANGUAGETOOL_USERNAME` and `LANGUAGETOOL_API_KEY`

For DeepL API Pro, set `AV_DEEPL_PLAN` to `pro` in the preview configuration before a tested preview deployment. Default is API Free. The LanguageTool account must permit the intended application usage; a normal website subscription is not assumed to grant API access. Self-hosted LanguageTool is a later alternative, not provisioned by this change.

From an actual checkout of this branch, use PowerShell:

```powershell
.\scripts\configure-student-tools-preview.ps1 -Provider DeepL
.\scripts\configure-student-tools-preview.ps1 -Provider LanguageTool
```

The helper verifies that the worker name is `mahasiswa-explore-preview`. It prompts through Wrangler and does not place keys in source, client JavaScript, chat, command arguments, or readback responses. Do not run production secret/deploy commands as part of this preview review.

## Access and data handling

- New authenticated routes: GET `/api/student-tools/status`, POST `/api/student-tools/process`.
- Real accounts require authenticated Learning access. Cross-origin requests are rejected; request fields cannot override identity, endpoint or credential.
- Demo calls pass through the existing Durable Object authorization and hard expiry. UI closes/clears when the demo expires or the account changes. Text, translations and diagram XML are held only in the open panel's memory; users can explicitly download outputs.
- API submission requires explicit provider consent and a submit action. Maximum 5,000 UTF-16 code units; no background checking, automatic retries or alternate-provider fallback.
- Real-account API reservation is atomic through R2 conditional writes: five-second spacing, twenty requests per account per hour. The fixed-size rate record stores counts/timestamps only. Demo reservation stores count/timestamp in its expiring session, with the same spacing and twenty-process ceiling.
- Fixed upstream hosts, redirects rejected, bounded responses, twenty-second upstream timeout, sanitized errors. Upstream response bodies and credentials are not logged or returned on failures.
- Provider-side retention/cookies for embedded websites follow each provider's own policy. Arbor demo cleanup cannot promise to delete data stored by third-party sites or user-downloaded files.

## Evidence and limitations

The original five blocked homepages must not be confused with the dedicated integration endpoints. Direct fetch returned HTTP 200 without X-Frame-Options/frame-ancestors restrictions for PDF24 widgets, diagrams.net embed and MolView embed. HTTP 200 is not a completed functional test.

`tests/STUDENT_TOOLS_066.mjs` covers auth/origin denial, configuration and secret readback, consent, request bounds, fixed endpoints, Unicode offsets, error redaction, quota races and actual demo dispatch/expiry. Provider success tests use explicitly fake fixtures; they do not establish live DeepL/LanguageTool availability. Live credentialed validation requires provisioned API accounts.

Browser evidence and preview deployment identifiers are recorded separately after testing. This document does not claim all nine services or their complete websites are fully compatible.

Official references:

- https://tools.pdf24.org/en/widgets
- https://www.drawio.com/docs/reference/embed-mode/
- https://molview.org/ (Tools → Embed)
- https://github.com/molview/molview/releases (v1 embed endpoint)
- https://dev.languagetool.org/public-http-api.html
- https://languagetool.org/http-api/
- https://developers.deepl.com/docs/best-practices/cors-requests
- https://developers.deepl.com/api-reference/translate
