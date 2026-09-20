# AMI_OWNER_LIBRARY_RUNTIME_001A_R1 — Citation Relevance Guard

Version target: ACMS/HCMS `1.6.0-alpha5` corrective candidate
Tanggal: 2026-08-24
Purpose: memperbaiki `BUG-AMI-CIT-001` agar Dokter Ami tidak menampilkan buku kandidat retrieval yang tidak relevan sebagai rujukan ketika pengguna secara eksplisit menunjuk buku/sumber tertentu.

## Files Changed

- `public/assets/companion-ami-knowledge.js`
- `worker/index.js`
- `public/index.html`
- added `tests/AMI_OWNER_LIBRARY_RUNTIME_001A_R1_CITATION_RELEVANCE_harness.mjs`
- added R1 QA/release documentation.

Tidak ada file canonical owner-library JSON/shard yang diubah. 136 owner source / 17.561 page record tetap sama.

## Behavioral Change

Sebelum R1:
`explicit source query -> top evidence lintas pustaka -> provider -> deterministic Rujukan menampilkan semua kandidat evidence`.

Sesudah R1:
`explicit source query -> resolve source identity -> source constraint -> topical retrieval hanya dalam source target -> server-side guard -> provider -> deterministic Rujukan hanya source target`.

Permintaan generic tanpa source identity tetap menggunakan multi-source retrieval.

## Risk

- False positive source pin jika nama sumber sangat ambigu. Mitigasi: explicit cue/title/name threshold + regression generic `gagal jantung dan mekanismenya` harus tetap unconstrained.
- False negative bila pengguna menyebut sumber dengan alias yang sama sekali tidak ada di title/source ID. Dampak: kembali ke multi-source retrieval, tidak merusak runtime. Alias dapat ditambah incremental bila ditemukan live.
- Citation quality tetap bergantung pada text-layer page evidence; visual-only pages tetap mengikuti existing `needs_visual_extraction` policy.

## Rollback

Jika R1 menimbulkan regresi:
1. rollback Cloudflare Worker ke Version ID live 001A: `fa4f90ea-9236-410b-babc-fbc483af06e9`, atau
2. redeploy `HCMS_AMI_OWNER_LIBRARY_RUNTIME_001A_CANDIDATE_2026-08-23.zip`.

Tidak ada rollback database karena tidak ada perubahan database.

## Deployment Gate

Candidate belum dideploy oleh AI. Setelah Founder ACC deploy:

`npm.cmd ci`  
`npm.cmd run dry-run`  
Jika PASS: `npm.cmd run deploy`

Jangan menyatakan baseline sebelum live citation regression PASS.
