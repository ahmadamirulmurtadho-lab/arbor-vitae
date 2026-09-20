# AMI-CLINIC-KB-002 — Final Consolidation QA

**Tanggal:** 22 Agustus 2026  
**Status:** STATIC/DETERMINISTIC QA PASS — belum deploy  
**Parent:** CORR-AMI-QUOTA-LOCAL-FALLBACK-R1

## Scope

- Seluruh **24 sumber yang diberikan Founder** memiliki representasi knowledge runtime aktif.
- Ditambah **1 referensi eksternal terverifikasi WHO** khusus klasifikasi IMT dewasa agar provenance kategori IMT personal tidak anonim.
- Total registry: **25 sumber**.
- Static knowledge: **290 entry turunan/parafrasa**.
- Dataset AKG: **21 kelompok umur/jenis kelamin**, ditambah metadata kehamilan/menyusui yang sudah ada di dataset.
- PDF/buku asli **tidak dibundel** ke public runtime.
- Ami generic membaca profil kesehatan terenkripsi lokal milik akun aktif, lalu membawa age/sex/weight/height/activity dan data opsional tekanan darah/lipid ke konteks Ami.
- Ami menghitung dan menginterpretasikan IMT personal, kategori IMT dewasa (atau menolak kategori dewasa untuk <18 tahun), BMR/TDEE estimatif, dan membandingkannya dengan AKG kelompok umur/jenis kelamin.

## Hasil QA

- Stage A Personal Health: **14/14 PASS**
- Stage A Contract: **16/16 PASS**
- Stage B Physiology: **13/13 PASS**
- Stage C Anatomy/Nutrition: **9/9 PASS**
- Stage D Clinical: **15/15 PASS**
- Source Coverage: **1172/1172 PASS**
- Final Consolidation: **63/63 PASS**
- Quota Local Fallback: **16/16 PASS**
- System Maintainer P1: **30/30 PASS**
- UX Classic: **18/18 PASS**
- Language Capitalization: **21/21 PASS**
- Inline Personalization: **21/21 PASS**
- Remove Radio: **17/17 PASS**
- Music: **26/26 PASS**
- Changed JS syntax: **5/5 PASS**
- Invitation implementation SHA-256 tetap `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.
- Database aggregate SHA-256 relatif tetap `07a0f5fa3f9b43b452cd8b97d68a0ef9dbe15aa218cde1f049ab9a62bea9f88d`.

## Source coverage

| Source ID | Sumber | Asal | Status | Runtime scope |
|---|---|---|---|---:|
| `PERMENKES_28_2019_AKG` | Peraturan Menteri Kesehatan Republik Indonesia Nomor 28 Tahun 2019 tentang Angka Kecukupan Gizi yang Dianjurkan untuk Masyarakat Indonesia | Founder | ACTIVE_COMPLETE_TABLE1 | AKG 21 baris terstruktur |
| `ISI_PIRINGKU_GUIDE` | Panduan Isi Piringku | Founder | ACTIVE_STAGE_C | 8 entry |
| `GUYTON_HALL_12` | Guyton and Hall Textbook of Medical Physiology | Founder | ACTIVE_STAGE_B | 16 entry |
| `HARRISON_INFECTIOUS_2010` | Harrison's Infectious Diseases | Founder | ACTIVE_STAGE_D | 18 entry |
| `CDC_YELLOW_BOOK_2018` | CDC Yellow Book 2018: Health Information for International Travel | Founder | ACTIVE_STAGE_D | 16 entry |
| `SILBERNAGL_LANG_PATHOPHYS` | Teks & Atlas Berwarna Patofisiologi — Silbernagl & Lang | Founder | ACTIVE_STAGE_D | 17 entry |
| `PRICE_WILSON_6_V1` | Patofisiologi: Konsep Klinis Proses-Proses Penyakit, Edisi 6 Volume 1 — Price & Wilson | Founder | ACTIVE_STAGE_D | 16 entry |
| `PRICE_WILSON_6_V2` | Patofisiologi: Konsep Klinis Proses-Proses Penyakit, Edisi 6 Volume 2 — Price & Wilson | Founder | ACTIVE_STAGE_D | 16 entry |
| `IPD_FKUI_ED6_2014` | Buku Ajar Ilmu Penyakit Dalam FKUI Edisi VI | Founder | ACTIVE_STAGE_D | 16 entry |
| `SILVERTHORN_5` | Human Physiology: An Integrated Approach, 5th Edition — Silverthorn | Founder | ACTIVE_STAGE_B | 18 entry |
| `GANONG_24` | Ganong's Review of Medical Physiology, 24th Edition | Founder | ACTIVE_STAGE_B | 18 entry |
| `SHERWOOD_7` | Human Physiology: From Cells to Systems, 7th Edition — Sherwood | Founder | ACTIVE_STAGE_B | 20 entry |
| `NETTER_NEURO_2002` | Atlas of Neuroanatomy and Neurophysiology — Netter | Founder | ACTIVE_STAGE_C | 18 entry |
| `MARTINI_NATH_9_2012` | Fundamentals of Anatomy & Physiology, 9th Edition — Martini, Nath & Bartholomew | Founder | ACTIVE_STAGE_C | 20 entry |
| `WILLIAMS_HEMATOLOGY_9_2017` | Williams Manual of Hematology, Ninth Edition | Founder | ACTIVE_STAGE_D | 21 entry |
| `AMI_REF_LECTURE_001` | Bahan rujukan Ami 001 | Founder | ACTIVE_STAGE_C | 16 entry |
| `AMI_REF_LECTURE_002` | Bahan rujukan Ami 002 | Founder | ACTIVE_PARTIAL | 4 entry |
| `AMI_REF_LECTURE_003` | Bahan rujukan Ami 003 | Founder | ACTIVE_PARTIAL | 7 entry |
| `AMI_REF_LECTURE_004` | Bahan rujukan Ami 004 | Founder | ACTIVE_PARTIAL | 5 entry |
| `AMI_REF_LECTURE_005` | Bahan rujukan Ami 005 | Founder | ACTIVE_PARTIAL | 7 entry |
| `AMI_REF_LECTURE_006` | Bahan rujukan Ami 006 | Founder | ACTIVE_PARTIAL | 2 entry |
| `AMI_REF_LECTURE_007` | Bahan rujukan Ami 007 | Founder | ACTIVE_PARTIAL | 4 entry |
| `AMI_REF_LECTURE_008` | Bahan rujukan Ami 008 | Founder | ACTIVE_PARTIAL | 3 entry |
| `AMI_REF_LECTURE_009` | Bahan rujukan Ami 009 | Founder | ACTIVE_PARTIAL | 3 entry |
| `WHO_BMI_ADULT` | World Health Organization — Adult BMI classification | Eksternal terverifikasi | ACTIVE_EXTERNAL_REFERENCE | 1 entry |

## Batas klaim

“Terinstal” pada candidate ini berarti sumber tersebut **sudah mempunyai representasi knowledge runtime yang dapat diretrieval**, bukan salinan full-text setiap halaman. Konten runtime berupa knowledge turunan/parafrasa dan provenance. Original source tidak dikirim ke browser. Gemini tetap dapat melakukan elaborasi/penelusuran sesuai kebijakan source-first + controlled elaboration, dengan atribusi yang jujur.

## Deploy gate

Source-install gate sudah terpenuhi dan final deterministic QA PASS. **Belum ada deployment dari sandbox.** Percobaan `npm ci` di sandbox timeout, sehingga Wrangler dry-run harus dijalankan Founder secara lokal sebelum deploy.
