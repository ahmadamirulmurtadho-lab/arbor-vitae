# AMI_SOURCE_CONTEXT_001 — Candidate Release Note

Date: 2026-08-22
Purpose: Dokter Ami bibliography transparency + current-turn source isolation.

## User-visible behavior

- Transparent: the full registered bibliography can be listed, including books, public/official references, and lecture/PPT identities.
- Hybrid: books/atlases visible (plus CDC Yellow Book as a book-like reference); lecture/PPT, regulation, WHO, and other non-book references hidden.
- Generic: source identity generic.
- Off: public source details hidden.
- “List pustaka yang dipakai Dokter Ami” is answered from the canonical registered source catalog.
- “Dari buku mana?” uses the exact evidence from the preceding Ami answer.
- A new medical topic no longer inherits AKG/nutrition evidence solely because it contains generic referential wording.

## Scope preservation

Finance, FIN-EQ-001-R2, database, Auth, RLS, Privacy Vault, Owner-Blind, Fifi/Fafa and knowledge claims are unchanged.

## Release state

Static/deterministic candidate QA: PASS.
Cloudflare dry-run: NOT RUN in artifact environment.
Deployment: NOT PERFORMED.
Browser runtime QA: NOT RUN.
Do not mark baseline until post-deploy checks pass.
