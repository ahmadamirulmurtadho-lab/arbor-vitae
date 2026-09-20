# AMI_OWNER_LIBRARY_RUNTIME_001A — QA Report

Tanggal: 2026-08-23
Parent: `AI_PROVIDER_OBSERVABILITY_001E_R1`

## Targeted QA
- `AMI_OWNER_LIBRARY_RUNTIME_001A_harness.mjs`: **43/43 PASS**
- Source/page/text parity against canonical JSON_001–007: **136/136 sources, 17.561/17.561 pages, 28.021.802 chars, 0 mismatch**
- JavaScript syntax (`public/assets` + `worker`): **94/94 PASS**
- `AMI_CLINIC_KB_002_SOURCE_COVERAGE_harness.mjs`: **1172/1172 PASS**
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION_harness.mjs`: **63/63 PASS**
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**
- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**
- `AI_PROVIDER_OBSERVABILITY_001E_harness.mjs`: **76/76 PASS**
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**
- `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`: **38/38 PASS**

## Exact-parent regression comparison
Full historical harness directory:
- Parent 001E_R1: 55 harness, 32 PASS, 23 historical/stale FAIL.
- Candidate 001A: 56 harness, 33 PASS, 23 FAIL.
- **New failing harness versus parent: 0.**
- Tambahan 1 harness baru untuk owner-library runtime: PASS.

23 failure lama identik pada parent dan candidate, sehingga tidak diperkenalkan oleh work package ini.

## Retrieval checks
Targeted retrieval membuktikan source-bound/page-citation bekerja untuk contoh:
- gagal jantung → PERKI/Lilly/rujukan kardiovaskular
- malaria pada anak → IDAI/medical parasitology/PPK
- informed consent → forensik/etika kedokteran dengan current-law caution
- Bates physical examination abdomen → Bates source retrievable
- diabetes mellitus tipe 2 → PERKENI/Kemenkes PPK
- resusitasi neonatus → algoritma IDAI menjadi source dengan title-match priority

## Limitation / pending live QA
- `npm ci` pada artifact environment timeout; `node_modules` partial telah dibuang dari candidate.
- Wrangler dry-run belum dilakukan pada candidate ini.
- Live browser QA belum dilakukan.
- 3.822 page records masih visual-dependent; 388+ halaman tertentu dari source scan/visual-only tidak punya usable text layer. Runtime tidak mengarang isi tersebut.

## Live QA minimum setelah deploy
1. Dokter Ami pertanyaan konsep buku: pastikan jawaban + source page benar pada Transparent.
2. Pertanyaan sumber lanjutan “jawaban tadi dari mana?” harus memakai exact previous evidence.
3. Pertanyaan current treatment/guideline harus tetap memicu current-search policy.
4. Pertanyaan hukum current-state tidak boleh menjadikan buku hukum lama sebagai authority terkini tanpa verifikasi.
5. `Daftar pustaka apa saja?` pada Transparent harus mengenali registry 161 sumber.
6. MedlinePlus enrichment dan provider routing/fallback tetap bekerja.
7. Observability 001E tetap mencatat traffic Dokter Ami tanpa menyimpan prompt/jawaban.
