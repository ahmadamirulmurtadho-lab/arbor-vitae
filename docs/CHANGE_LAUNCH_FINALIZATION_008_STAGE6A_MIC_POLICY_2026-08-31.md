# CHANGE — LAUNCH FINALIZATION 008 STAGE 6A — WEB-CAP-MIC-008

Date: 2026-08-31  
Status: CANDIDATE / NOT DEPLOYED  
Build: `ACMS-LAUNCH-FINALIZATION-008-STAGE6A-20260831`

## Parent

`ACMS_LAUNCH_FINALIZATION_008_STAGE5_FRESHNESS_BUILD_MUSIC_CANDIDATE_2026-08-30.zip`  
SHA-256: `64d280aed7a5d86ef4c7b308090394cd32d0b6a3ab55fec0831ec5851d78e2c0`

## Confirmed problem

Stage-6 Full Launch QA found a direct configuration conflict:

```http
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)
```

ACMS has a first-party voice feature using `navigator.mediaDevices.getUserMedia({audio:true})`.
The deny-all microphone policy can prevent that feature from obtaining microphone access even when site/browser permission is otherwise granted.

## Minimal corrective

`public/_headers` now uses:

```http
Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=(), fullscreen=(self)
```

Security properties retained:
- microphone is same-origin only;
- no wildcard microphone access;
- camera remains disabled;
- geolocation remains disabled;
- Payment Request remains disabled;
- USB remains disabled;
- frame, CSP, HSTS, referrer, and MIME protections remain unchanged.

## Build identity

Because this is a new exact candidate, the build marker is synchronized to:

`ACMS-LAUNCH-FINALIZATION-008-STAGE6A-20260831`

Updated in:
- `public/index.html`
- `public/service-worker.js`
- `worker/index.js`

No application business logic was changed.

## Risk

Risk if left unchanged: voice recording can remain structurally blocked by response policy.  
Risk of corrective: low; microphone capability is enabled only for the same top-level origin and only existing application code can request it subject to normal browser/user permission.

## Rollback

Restore exact Stage-5 parent package. No database/storage rollback required.
