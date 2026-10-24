# Release 064 RC2

User explicitly approved removal of the eight-request demo AI cap and session BYOK on 24 October 2026. Implemented using existing account-provider AES-GCM/HKDF vault under __explore/v1/sessions/SESSION/private-api/; per-session vault key in DO, all removed at expiry. No shared/customer vault writes.

50 regression tests passed, including >8 demo AI calls, encrypted BYOK storage/isolation/delete, published lessons/consent scope, cleanup/retry/orphans. Native browser suite passed before latest BYOK UI change; final rerun pending result. End-page/OPFS browser passed: full720px viewport, transparent card, sole registration CTA, demo OPFS directory removed, customer sentinel preserved.

Published read migration applied after QA-branch validation. Restricted bridge reads536 published books/61 active labels in production. No existing RLS/table grants modified.

Source RC2 awaiting production deploy and live verification. Prior preview remainsRC1; no production deployment claimed. Hardware camera/mic and real NVIDIA/Grok/BYOK keys not tested.
