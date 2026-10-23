# Companion provider choice and NeuroScribe 063

Base: b4b945da7310c8c2c5cd718374e1716bd3373ac5. Production target: `mahasiswa`, config `wrangler.mahasiswa.jsonc`.

Implemented:
- Vertical provider selection under the attachment menu; existing attachment items remain.
- Gemini/NVIDIA BYOK with connection test, encrypted account-bound storage, replacement/deletion, and no shared-key fallback.
- Main chat resolves System Maintainer credential overrides. NVIDIA and Grok chat adapters are registered; shared availability still follows administrator policy.
- NVIDIA image/audio adapter uses `google/gemma-3n-e4b-it`; requests are bounded and capability/upstream failures are reported. Actual provider entitlements/quotas require live verification with valid keys.
- Renewed consent names NVIDIA and Grok. Existing consent is not silently extended.
- Compact note icons, normalized source identity, stable source-note IDs, preservation of concurrent capture additions, print and offline PDF download.
- Companion receives bounded relevant local note excerpts from the active account. External plugin note/consultation reads use existing paired-device review and result-sharing controls; server backups stay encrypted.
- Title/category/description/spelling ranking for Thalamus and Encephalon. Plugin book search includes a match field.
- Actual paginated HTML/text lesson reading through the native lesson authorization/consent path.
- Plugin Thalamus category add/rename/delete with replacement category, resource deletion, and native revision checks.
- Plugin shared-music import/title/delete through administrator permissions. Import accepts direct public audio from upload.wikimedia.org, cdn.pixabay.com, archive.org only; redirects/login pages are rejected. Native file upload remains available for other sources.

Also implemented: independent Encephalon category management (add, rename, deactivate/reactivate), admin class plugin tools, and lesson metadata editing with revision checks. Category deletion hides it and preserves book assignments. The SQL migration was tested on the existing isolated QA branch with all test data rolled back, then installed on production; authenticated browser roles cannot execute it directly.

Existing functions retained: administrator class management; Encephalon metadata and book-label assignment; Finance reads/writes; paired calendar/alarm/Focus notes; admin-first NeuroScribe sync with explicit non-admin grants.

Validation: 49 targeted runtime tests passed (including connector security regressions), including existing Learning/delegation regression suites. NeuroScribe browser suite passed with multi-page PDF parsing, print, source pages across sessions, concurrent tabs, owner isolation and responsive widths. Provider-choice browser suite passed. Full production-config Wrangler dry-run passed.

Not yet verified: live Gemini/NVIDIA/Grok credentials, real camera/microphone hardware, post-deployment plugin tool refresh. Worker deployment and unauthenticated production smoke checks succeeded. Live provider/media verification with account keys remains required.

The PDF download embeds rendered page images to preserve browser-supported glyphs offline; text is not selectable. Printing uses browser text and pagination.

Server prerequisites: ACMS_SYSTEM_VAULT and one persistent ACMS_PROVIDER_VAULT_KEY (at least 32 characters). Never rotate the vault key casually; existing stored provider credentials depend on it. No API key is returned to clients or written into source.

Startup: plugin schemas compile lazily on first validation, preserving AJV validation and avoiding Cloudflare startup CPU exhaustion.
