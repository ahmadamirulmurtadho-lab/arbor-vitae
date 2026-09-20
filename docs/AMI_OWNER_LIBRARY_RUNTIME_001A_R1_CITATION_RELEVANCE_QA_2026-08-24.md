# AMI_OWNER_LIBRARY_RUNTIME_001A_R1 — Citation Relevance Guard QA

Tanggal: 2026-08-24
Status: LOCAL TARGETED QA PASS / PACKAGED PENDING / NOT DEPLOYED / NOT BASELINE
Parent: `HCMS_AMI_OWNER_LIBRARY_RUNTIME_001A_CANDIDATE_2026-08-23.zip`
Live rollback point sebelum R1: Cloudflare Worker Version ID `fa4f90ea-9236-410b-babc-fbc483af06e9` (001A).

## Temuan

**BUG-AMI-CIT-001 — Irrelevant Citation Spillover**  
Prioritas: Tinggi  
Bukti live Founder: pertanyaan eksplisit meminta `Pathophysiology of Heart Disease` karya Leonard S. Lilly; isi jawaban dapat memakai Lilly, tetapi bagian `Rujukan` ikut menampilkan kandidat retrieval lain yang tidak relevan seperti De Jong/PPK.  
Akar masalah: runtime 001A mengambil beberapa evidence candidate lintas-pustaka dan deterministic citation decorator menampilkan seluruh evidence tersebut. Tidak ada explicit-source constraint yang membatasi retrieval + citation ketika pengguna menunjuk sumber tertentu.

## Corrective

1. `public/assets/companion-ami-knowledge.js`
   - menambahkan `ami-citation-relevance-001a-r1` guard;
   - mendeteksi permintaan sumber eksplisit melalui judul/author-or-organization identity;
   - menghasilkan `source_constraint = { mode: "explicit", source_ids: [...] }`;
   - memfilter curated + owner retrieval ke source yang diminta;
   - source-pinned retrieval menurunkan bobot token identitas buku sehingga topical term memilih halaman, bukan cover/title;
   - menambah alias konduksi jantung untuk query Indonesia (`konduksi`, `listrik`, `SA node`, `AV node`, `serabut Purkinje`);
   - generic medical query tanpa source identity tetap multi-source dan tidak dipin.

2. `worker/index.js`
   - preserve + sanitize `source_constraint`;
   - defense-in-depth `applyAmiCitationRelevanceGuard()` menggunakan source catalog server-side;
   - evidence non-target dibuang sebelum MedlinePlus/provider prompt;
   - system contract melarang membawa source lain pada turn dengan explicit source constraint;
   - deterministic source decorator hanya menampilkan evidence yang lolos constraint;
   - provenance sekarang mengeluarkan `source_constraint_mode` dan `source_constraint_ids`;
   - provider router, consent, auth, RLS, database, owner-blind, telemetry privacy tidak diubah.

3. `public/index.html`
   - cache-bust `companion-ami-knowledge.js` ke `clinic-kb-runtime-005-owner-library-001a-r1-citation-guard`.

4. `tests/AMI_OWNER_LIBRARY_RUNTIME_001A_R1_CITATION_RELEVANCE_harness.mjs`
   - regression khusus explicit source, source purity, page citation, false-pin guard, PERKI named-source, worker defense-in-depth, cache-bust.

## QA Result

- Citation Relevance R1: **17/17 PASS**
- Owner Library Runtime 001A: **43/43 PASS**
- Ami Source Context: **26/26 PASS**
- Ami MedlinePlus 001A: **22 checks PASS**
- Ami MedlinePlus 001B: **27/27 PASS**
- AI Provider Router 001D: **82/82 PASS**
- AI Provider Observability 001E_R1: **76/76 PASS**
- PRIV-AI-001: **72/72 PASS**
- System Maintainer Provider Control 001A: **38/38 PASS**
- Final Consolidation: **63/63 PASS**
- Source Coverage: **1172/1172 PASS**
- JavaScript syntax: **96/96 PASS**
- Full historical harness directory after R1: **57 harness; 34 PASS; 23 historical/stale FAIL**.
- Parent 001A QA recorded **56 harness; 33 PASS; 23 historical/stale FAIL**.
- New R1 harness adds one PASS; **new failing harness versus parent: 0**.

## Exact Regression Examples

### Explicit Lilly query
Query:
`Berdasarkan Pathophysiology of Heart Disease karya Leonard S. Lilly, jelaskan sistem konduksi listrik jantung dari SA node sampai serabut Purkinje.`

Result:
- constraint: `LILLY_PATHOPHYSIOLOGY_HEART_DISEASE_5E_2011` only;
- evidence source purity: PASS;
- topical page includes PDF p.23 (system conduction content);
- no PERKI/De Jong/PPK citation candidate survives the constraint.

### Generic heart-failure query
Query:
`gagal jantung dan mekanismenya`

Result:
- `source_constraint.mode = none`;
- multi-source retrieval remains active;
- no false pin to PERKI solely because the source title contains “gagal jantung”.

## Database / Security Impact

- Database migration: NONE.
- Supabase/Neon schema: NONE.
- RLS: NONE.
- Owner-blind/privacy: unchanged.
- External AI consent: unchanged.
- Provider policy/fallback: unchanged.
- Secrets/credentials: NONE added.
- Telemetry content policy: unchanged.

## Live QA Required After Deployment

1. Hard refresh.
2. Repeat explicit Lilly query.
3. Verify answer uses Lilly evidence and `Rujukan` contains Lilly only.
4. Inspect `response.ami_provenance.source_constraint_mode === "explicit"` and target source ID.
5. Run a generic query such as `gagal jantung dan mekanismenya`; verify it is not force-pinned to one source.
6. Recheck Dokter Ami provider success/latency and citation mode.

