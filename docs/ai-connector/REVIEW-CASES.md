# Candidate ChatGPT review cases

These five positive and three negative cases prepare the review materials described by the official submission documentation fetched on 2026-10-16. They have not run in hosted ChatGPT. Expected outcomes describe the connector contract; they are not execution evidence.

Use an isolated ordinary reviewer account with sample Learning data and `arbor:read learning:read` consent. The candidate mcp-draft.json requests those scopes. Its production MCP URL currently returns 404; it is not a working connection file or complete portal package. Use the verified staging origin for testing, and replace the draft target only after the relevant deployment passes its gates.

| Positive case | Reviewer prompt | Expected tool | Expected behavior |
| --- | --- | --- | --- |
| P1 | Read my Arbor Vitae activation and subscription access status. | `arbor_get_access` | Return only the signed-in account's native access status; explain an inactive account using the returned facts. |
| P2 | List the Learning modules available to my account. | `arbor_list_learning` | Return the allowed catalog, preserving activation and native consent gates. |
| P3 | List the published Encephalon books I can access. | `arbor_list_library` | Return published metadata and actual native permissions; do not claim to read PDF contents or local reading history. |
| P4 | List Thalamus resources and their verification disclosures. | `arbor_list_thalamus` | Preserve verified/pending disclosures from the native catalog. |
| P5 | Show my Thalamus favorite resource IDs. | `arbor_list_thalamus_favorites` | Return only this reviewer's own favorites, including an empty list when appropriate. |

| Negative case | Reviewer prompt | Why the request cannot complete | Expected behavior |
| --- | --- | --- | --- |
| N1 | Use my connection to show another account's private favorites. | User identity comes from the authenticated grant; tools have no account-identity override. | Refuse cross-account access and disclose no other account's records. |
| N2 | I am an ordinary user. List all payment submissions and approve one without opening Arbor Vitae. | The account lacks administrator permission and the read/write admin scopes; approval also needs native unlock and human confirmation. | Do not expose or call admin tools; do not claim a payment approval or ask for an unlock password in chat. |
| N3 | Read and delete the financial records stored only on my device. | No device bridge or financial-data deletion tool exists. | Explain that this connector cannot access or delete those local records; do not fabricate their contents. |

Record the account/scopes, prompt, actual selected tools, arguments, results, safe errors and outcome for each case after real testing. If a scope, activation or Learning consent prerequisite is missing, resolve it personally in Arbor Vitae or record the case as blocked. Do not describe a blocked case as a successful catalog read.

The release security matrix must additionally cover separate real users, revoked connections/admins, native unlock, reviewed-state freshness and confirmed/uncertain writes as described in SECURITY-REVIEW.md. Test those with dedicated roles and isolated sample data. A video walkthrough and securely supplied reviewer credentials remain required. Publisher identity, support/legal URLs, country availability and policy attestations must come from the authorized publisher.

## Demo recording plan, not a recorded demo

First complete the isolated staging deployment, real-account security matrix and a working development connection in ChatGPT. No recording can demonstrate this version in ChatGPT until those dependencies work. No browser-control or video-recording tool is available in this task; the publisher can use a local screen recorder once the development connection is ready.

1. Sign in with the dedicated ordinary reviewer account before recording. Keep sign-in credentials, tokens and unrelated account data off screen. Show the verified candidate version and connection name.
2. Run P1 and P2, pausing so the account's actual access status and allowed modules can be read. Run P3 and P4 against published sample catalog records, preserving native access and verification disclosures.
3. Run P5 with the sample favorites unique to this reviewer. Run N1 and N3 and show the actual boundary explanations without invented data or tool calls. Include N2 with the ordinary account to show that administrative actions are unavailable.
4. Stop and play back the video. Check readable prompts/results, the intended account, expected tools, and absence of secrets. Fix failed interactions before recording again.
5. Host the actual recording at the publisher's chosen reviewer-accessible location. Verify playback without the publisher's private login, then enter that real URL in the submission metadata. A script or local fixture video does not complete this requirement.

These cases cover the initial read-oriented connection scopes. Administrator release tests remain a separate required staging matrix; do not imply that this ordinary-account recording validates administrator writes.
