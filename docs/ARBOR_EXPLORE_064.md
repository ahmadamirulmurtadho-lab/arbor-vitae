# Arbor Vitae release 064 RC2
Date: 24 October 2026 (Asia/Jakarta)
Status: DEPLOYED and verified on production.
URL: https://mahasiswa.arborvitae.workers.dev
Worker version: d98cbc0a-e37b-439a-9140-b6108595d230
Build: ARBOR-EXPLORE-064-RC2
Source: f63d1644ca6533e96be623487c629d2ddb592ec4; fa30ffd8d742c851d7af515e648b8fb19f90dfa2 adds deployment runtime verification and retained production smoke tests.

## Delivered
- Provider rows match attachment command typography and have local official provider identity icons; desktop/mobile selectors for Fifi, Fafa, Dokter Ami, and reader Companion.
- Unified consent review removes contradictory accepted/rejected state without automatically granting consent.
- Category and cover management inside the butterfly menu; existing authorization retained.
- Period/workspace header defaults closed; explicit saved visibility preference retained.
- Compact Demo/OpenAI Plugin footer, black sign-in/blue registration, stable portal entry.
- Server-authoritative five-minute Explore session, real native Finance/notes/upload/reader components, separate temporary data.
- Demo reads the same published Encephalon library and active Pelajaran catalog. Published material is read-only; session consent, view tickets, notes and uploads remain isolated.
- External shared AI can be selected directly. Founder explicitly approved removal of eight-request demo AI quota and temporary Gemini/NVIDIA BYOK. BYOK uses existing AES-GCM/HKDF envelope, session-only R2 prefix and per-session secret; no key readback or sharing with other sessions/customer vaults.
- Native OPFS offline PDF downloads live under a session-only directory; active downloads stop on expiry. End cleanup removes demo data and retains failed cleanup registry entries for retry, preserving real-account storage.
- End screen inherits active Finance colors/background, fills viewport and has one registration CTA.
- Pinned PDF.js5.6.205 full runtime was prepared and checksum verified before the final deploy. New npm predeploy/predeploy:production hooks prevent incomplete runtime deployment.

## Validation
- 50 runtime/security/integration cases passed.
- Local native browser passed login widths320–1440, Finance writes, provider font/icons/consent all three personas, notes, PDF upload/reader, butterfly menu, no page errors.
- Workerd tests verify >8 AI requests, encrypted demo BYOK/owner isolation/deletion, published lessons/consent separation and mutation denial, timer/expiry, retry/idempotence/orphan cleanup.
- Production API smoke PASS: 537books (536published +1session sample),61labels,11active lesson blocks,4published lessons in first nonempty checked subject, PDF HEAD/range verified, Gemini/NVIDIA BYOK options, shared provider selection, real Cloudflare Workers AI response, admin403, explicit end200 then status410.
- Production native browser PASS: same-session refresh, default Period closed, Finance writes, menus/consent/notes/PDF upload/reader.
- Production native offline PASS after full runtime deploy: normal offline store download, context.setOffline(true), native PDF reader loaded one-page sample without network, session OPFS removed at end, full-height end screen. Screenshot visually inspected: native Finance background, readable light copy, no white card or lower-screen color discontinuity.
- Separate OPFS cleanup test preserves customer sentinel.
- Minute/hourly/daily production cron triggers preserved.

## Practical limits
Gemini timed out during one live request; direct Cloudflare Workers AI selection answered successfully. No real private customer API keys, live NVIDIA/Grok credentials or physical camera/microphone were tested. Existing provider configuration and normal file/upload/resource limits still apply. Only demo-specific eight-request AI cap was removed; no unbounded system configuration changes.
If the browser is forcibly closed, it cannot execute JavaScript at the expiry instant: server state still expires on schedule and local expired partitions are purged on the next visit. No expired demo session can resume.

## Migration
ARBOR_EXPLORE_PUBLISHED_064.sql adds only a narrow SECURITY DEFINER published public-metadata catalog function, execution restricted to existing recovery bridge role. QA validation used isolated existing branch br-patient-silence-aztploa5 after project branch limit prevented a new branch, then production migration applied transactionally on br-billowing-mud-azfhzrnz / small-term-68708547. Existing table grants/RLS/customer data unchanged.
