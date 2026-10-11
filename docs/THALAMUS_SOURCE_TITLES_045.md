# Thalamus source titles 045

Founder asks for separate Linktree and Google Drive resources with their platform names visible in the titles, and collection names matching their contents.

Baseline/rollback: main `a31a77a661d55c4afd461491f74def652cc36925`, Cloudflare `86b35124-0278-4fa3-9631-362f5089d37a`. Branch `fix/thalamus-source-titles-045`.

Prepared: rename the existing stable `bantu-maba` seed to `Linktree - Bantu Maba`. Existing stored catalogs receive the same correction only for the exact legacy ID, URL and original name; different curator titles, publication state and favorites are preserved. No duplicate Linktree entry and no catalog version bump or unrelated migration.

Validation: focused Thalamus/catalog/consent server tests 24/24 PASS, including new seed and legacy title correction, unchanged publication state, idempotence, preserved custom curator titles and stable favorite ID. Worker syntax and diff whitespace checks PASS. No browser deployment test is claimed for this candidate.

Required input: the Google Drive collection URL has not been provided in the available catalog/original package. Founder was asked for the exact link. Do not invent a Drive destination, reuse the Linktree URL under a Drive label or import unknown third-party files. The unrelated audio/browser kit is outside this request.

Runtime status: candidate only; neither this rename nor a Drive addition has been deployed. Drive is not added. No production data was changed. Next: obtain the Drive link and an accurate collection title; validate safely without logging private locators or reading private PDF contents, add a separate stable resource, run focused catalog/permission/favorite checks, then complete the authorized release via PowerShell. C: remains full; the working copy is in the permitted D: folder.
