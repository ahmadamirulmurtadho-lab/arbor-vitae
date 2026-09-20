# AMI_MEDLINEPLUS_001A-R1 — Candidate Release Notes

**Date:** 2026-08-23  
**Type:** narrow live-runtime corrective  
**Target:** sanitize MedlinePlus XML-escaped presentation markup before any future Dokter Ami evidence merge.

## Why this corrective exists

The deployed 001A live probe successfully reached MedlinePlus but exposed query-highlight and summary HTML in normalized evidence. The fixture used by 001A represented literal inline HTML, while the real NLM payload uses XML-escaped HTML. This corrective aligns the parser with observed production evidence.

## Runtime files changed

1. `worker/ami-medlineplus.js`
2. `worker/index.js`

No frontend, DB, RLS, Auth, finance, Fifi/Fafa, or Dokter Ami chat-answer logic is changed.

## Functional result

Expected live transformation:

- `<span class="qt0">Fever</span>` → `Fever`
- encoded `<p>…</p>` → plain text
- encoded `<li>Medicines</li>` → `• Medicines`
- encoded MeSH highlight → clean MeSH text

The R1 cache namespace is intentionally new so dirty evidence cached by deployed 001A cannot survive the corrective deployment.

## Deployment gate

Use the existing ACMS PowerShell workflow:

1. `npm.cmd ci`
2. `npm.cmd run dry-run`
3. only after dry-run PASS: `npm.cmd run deploy`
4. run one authenticated System Maintainer `demam` probe and verify `AMI_MEDLINEPLUS_001A_R1` + clean plain-text fields.

## Promotion rule

R1 can close `AMI_MEDLINEPLUS_001A` only after the live probe passes. It does not itself connect MedlinePlus to Dokter Ami. That remains `AMI_MEDLINEPLUS_001B`.
