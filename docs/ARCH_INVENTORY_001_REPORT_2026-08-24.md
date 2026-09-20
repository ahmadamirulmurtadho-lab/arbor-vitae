# ARCH-INVENTORY-001 — ACMS Package Inventory & Cleanup Map

Date: 2026-08-24
Parent baseline: `AMI_OWNER_LIBRARY_RUNTIME_001A_R2 — Citation Intent & Clean Response UX`
Live parent Worker Version ID: `57179472-15f5-47ac-ad58-5530d1f397f3`
Scope status: INVENTORY COMPLETE / NO BULK DELETE IN THIS WORK PACKAGE

## Purpose

Inventory the current baseline ZIP before deleting legacy/inactive material. The inventory deliberately separates runtime-active files, evidence/QA artifacts, development-in-progress assets, and high-confidence cleanup candidates. No feature is removed merely because its filename looks old.

## Package footprint before this work package

- Total files: 2,099
- Uncompressed bytes: 74,875,426
- `public/`: 1,818 files / 72,821,559 bytes
- root-level artifacts: 177 files / 1,032,283 bytes
- `tests/`: 58 files / 439,174 bytes
- `worker/`: 9 files / 246,978 bytes
- `docs/`: 27 files / 165,692 bytes
- `database/`: 4 files / 153,542 bytes

The large `public/` footprint is dominated by the canonical Dokter Ami owner-library runtime and is intentional. It must not be treated as junk.

## Findings

### ARCH-INV-001 — Historical release artifacts accumulated at package root
Status: VERIFIED
Priority: Medium
Evidence: 177 root-level files (~1.03 MB), including many historical QA notes, patch manifests, and release manifests.
Risk if deleted blindly: loss of audit/rollback history and regression evidence.
Recommendation: future `ARCH-CLEANUP-001` should move retained historical evidence into an `archive/` or `docs/history/` structure and exclude non-runtime history from deploy-oriented packages where safe.

### ARCH-INV-002 — Radio runtime removed, but historical radio artifacts remain
Status: VERIFIED
Priority: Low for runtime / Medium for package hygiene
Evidence: 11 root-level filenames containing `RADIO`, ~32 KB, plus the historical removal harness. No current production Radio JS/CSS/Worker runtime was found.
Additional residue: active asset URLs still contain stale cache-version tokens such as `radio=001` / `corr-radio=...`; these are metadata residue, not active Radio functionality.
Recommendation: clean historical Radio artifacts/cache tokens only in a dedicated cleanup pass after confirming regression references do not depend on them.

### ARCH-INV-003 — Superseded Companion R7 presence assets remain unreferenced
Status: HIGH-CONFIDENCE CLEANUP CANDIDATE
Priority: Medium
Evidence:
- `public/assets/companion-premium-presence-r7.js` — 13,571 bytes
- `public/assets/companion-premium-presence-r7.css` — 7,836 bytes
Current `index.html` loads R8 equivalents, and no runtime reference to these R7 assets was found.
Recommendation: delete in `ARCH-CLEANUP-001` after one final browser regression check.

### ARCH-INV-004 — Reminder alarm WAV appears runtime-unreferenced
Status: NEEDS FINAL VERIFICATION BEFORE DELETE
Priority: Low
Evidence: `public/assets/audio/acms-reminder-alarm.wav` — 198,494 bytes; no literal runtime reference found in `public/` or `worker/`.
Risk: path could theoretically be constructed indirectly outside literal static references.
Recommendation: verify reminder/alarm behavior live before deletion.

### ARCH-INV-005 — Audio provenance TXT files are not runtime dependencies
Status: VERIFIED AS NON-RUNTIME DOCUMENTATION
Priority: Low
Files include `COMPANION_AUDIO_SOURCE.txt`, `REMINDER_AUDIO_SOURCE.txt`, and `rain/AUDIO_SOURCE.txt`.
Recommendation: preserve provenance but move to documentation/archive instead of runtime `public/` where appropriate.

### ARCH-INV-006 — Release metadata at package root is stale relative to current live baseline
Status: VERIFIED
Priority: High documentation integrity
Evidence: `CURRENT_RELEASE.md` and root `DEPLOY_MANIFEST.json` still describe older M4A/R12-era state even though current live baseline is Ami Owner Library Runtime 001A R2.
Impact: future AI/engineer can infer the wrong parent/version from package-local metadata.
Recommendation: normalize canonical release metadata in a dedicated documentation corrective; do not rewrite historical manifests silently.

### ARCH-INV-007 — Companion boot CSS becomes dead after UX-COMP-001
Status: EXPECTED POST-CHANGE CLEANUP CANDIDATE
Priority: Low
Evidence: `.companion-boot-*` rules remain in `focus-companion-phone.css` but boot markup/runtime path is removed by UX-COMP-001.
Recommendation: remove these CSS rules in `ARCH-CLEANUP-001`, not in this minimal functional corrective, to keep rollback/diff narrow.

## Protected / do-not-delete categories

The following are explicitly protected from bulk cleanup without a separate evidence pass:
- `public/assets/ami-owner-library-v1/**` canonical owner-library runtime
- active Dokter Ami/Fifi/Fafa modules
- database/recovery/auth scripts
- System Maintainer/provider policy modules
- tests that still serve as regression contracts, even if named after historical fixes
- features explicitly still under development
- source/provenance records required for auditability

## Recommended next cleanup work package

`ARCH-CLEANUP-001 — Evidence-Guided Legacy Artifact Removal`

Suggested scope after Founder ACC:
1. delete only high-confidence unreferenced runtime assets;
2. move historical QA/release artifacts out of deploy-oriented root structure without destroying them;
3. remove stale Radio cache-version tokens;
4. remove dead Companion boot CSS left after UX-COMP-001;
5. update canonical current-release metadata;
6. run full targeted regression before and after, with byte/hash manifest and rollback ZIP.
