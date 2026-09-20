# ACMS LAUNCH FINALIZATION 008 — STAGE 1 READ-ONLY AUDIT

**Date:** 2026-08-30  
**Mode:** READ-ONLY AUDIT — NO SOURCE MODIFICATION — NO DEPLOYMENT  
**Founder command:** Execute Stage 1  
**Scope:** Registration post-success handoff + Lighthouse/PageSpeed evidence + launch-critical incidental findings

---

## 1. Exact Baseline Verified

**Deployed package:** `ACMS_LAUNCH_AUTH_RELIABILITY_007_DEPLOYED_2026-08-30.zip`  
**SHA-256:** `0ee0c7a452c3bd6fb23c2005741277d75a885c0b546795228bd0f34ca9f0c998`

Recorded inside the deployed package:

- Canonical build: `ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`
- Cloudflare Worker Version ID: `2602aa24-c0e4-4d48-8903-ed76b7e9dd7f`
- Recorded deployment traffic: 100%
- Rollback Version ID: `d7a07366-e0fe-4652-9598-ee38aa3b4bce`
- Canonical live URL recorded by release docs:
  `https://acms-companion-neon-preview.acmsreports.workers.dev`

Source syntax checked read-only:
- `public/assets/app.js`: PASS
- `worker/index.js`: PASS
- `worker/recovery-auth.js`: PASS

The ZIP does not include installed `node_modules`; re-running the Node harness in this audit workspace stopped at missing `@neondatabase/serverless`. This is an audit-environment dependency state, not evidence of a source regression. The deployed package itself records the pre-deploy deterministic harness and Wrangler gates separately.

No source file was edited.

---

# 2. Executive Decision

## Stage-1 Result

**PASS TO PREPARE STAGE 2, WITH A CONFIRMED LAUNCH-BLOCKING POST-REGISTRATION STATE BUG.**

The runtime report from Founder does not contradict the previous `LAUNCH-AUTH-RELIABILITY-007` QA because its own QA report explicitly states:

> real production registration/login mutation was NOT TESTED.

Therefore the new Founder test closes a real QA gap rather than disproving a test that had actually covered the same live transaction.

---

# 3. BUG-REG-POSTSUCCESS-008 — Registration Account Succeeds but UI Does Not Complete Handoff

**Priority:** CRITICAL / P0  
**Status:** CONFIRMED STATE-MACHINE GAP

## Founder runtime evidence

Observed:

1. email entered;
2. password entered;
3. password confirmation entered;
4. **Daftar** pressed;
5. registration page remains;
6. payment page does not open;
7. account is nevertheless usable/recognized afterward;
8. returning to login allows continuation/PIN/login.

This strongly establishes that the important failure boundary is **after or around successful account/session creation**, not simply “Supabase failed to create the account”.

---

# 4. Canonical Registration Owners

Frontend:
- `public/assets/app.js`

Server Auth transaction:
- `worker/recovery-auth.js`

Access/payment gate:
- `worker/index.js`

Session/view guard:
- `public/assets/session-view-guard-corrective1.js`

Auth early-readiness gate:
- `public/assets/auth-early-startup.js`

Referral/access bonus:
- `worker/referral.js`

---

# 5. Confirmed Frontend State Gap

Current successful registration eventually calls:

```text
finishRegistration()
  -> registerCurrentAccessIntent()
  -> enforceAccessGate()
```

`enforceAccessGate()` has two important outcomes:

```text
access.allowed === false
  -> showPaymentGate()
  -> visible transition occurs

access.allowed === true
  -> return { allowed:true, access }
  -> NO showApp()
  -> NO Privacy/PIN unlock
  -> NO explicit post-registration terminal transition
```

This means the registration success state machine has **no terminal UI action for an immediately-allowed account**.

That is a deterministic code gap.

Possible immediately-allowed access cases include:
- referral signup bonus activating access;
- Administrator account;
- grandfathered/legacy account;
- an existing recovered entitlement already active.

In these cases, registration can succeed while the registration UI has no canonical next-view transition.

## Stage-2 requirement

Registration must always terminate in exactly one visible state:

```text
REGISTERING
  -> ACCOUNT_CREATED
  -> SESSION_READY
  -> ACCESS_RESOLVED
      -> PAYMENT_REQUIRED -> PAYMENT VIEW
      -> ACCESS_ALLOWED   -> PRIVACY/PIN -> APP
      -> ACCESS_UNAVAILABLE -> EXPLICIT RECOVERY VIEW
```

There must be no valid branch where the function simply returns while the user is still looking at the registration form.

---

# 6. BUG-REG-VERIFY-008 — Provisional Session Intentionally Leaves Registration Open

**Priority:** HIGH  
**Status:** CONFIRMED BY SOURCE; LIVE OCCURRENCE NOT YET TRACED

If the Worker creates the account and password sign-in succeeds but secondary `/auth/v1/user` verification is temporarily unavailable:

Server returns:
- `account_created:true`
- `session_ready:false`
- provisional `session`
- `recovery_pending:true`

Frontend then:

```text
state.user = null
stagePendingAuthVerification(...)
show notice
return
```

The registration view remains visible by design until verification succeeds.

This is security-correct, but the UX is weak for launch because it can look indistinguishable from “Daftar did nothing”, especially on mobile.

## Stage-2 requirement

If account creation is already confirmed, immediately switch the registration card into an explicit **post-create recovery state**, e.g.:

- “Akun berhasil dibuat.”
- “Menyiapkan sesi…”
- retry verification automatically with bounded policy;
- provide one explicit retry;
- never ask the user to create the Auth account again;
- do not leave the ordinary editable registration form looking like no progress occurred.

Do not weaken `/auth/v1/user` verification.

---

# 7. PAYMENT / REFERRAL POLICY INTERACTION

**ID:** `PAY-REFERRAL-008`  
**Priority:** HIGH  
**Status:** CONFIRMED POLICY INTERACTION — FOUNDER EXPECTATION MUST CONTROL FINAL UX

`worker/referral.js` can grant a configured signup referral bonus by writing:

```text
status: ACTIVE
source: REFERRAL_001C_SIGNUP_BONUS
activation_method: REFERRAL_SIGNUP_BONUS
```

Therefore when signup bonus is enabled, a referral can legitimately make the new account immediately `ACTIVE`.

That means “every registration must always go to payment” is not currently universally true under the existing business rules.

## Stage-2 rule

Do not silently destroy the signup-bonus behavior.

Instead make the post-registration router explicit:

- if payment is required -> Payment;
- if referral bonus already grants access -> Privacy/PIN/App;
- if Founder decides payment must still always be shown even with signup bonus, that is a business-rule change and must be implemented intentionally rather than accidentally.

The current bug is still real either way: the UI must transition somewhere deterministic.

---

# 8. TEST-GAP-008 — Existing Harness Does Not Test the Actual Browser Handoff

**Priority:** CRITICAL  
**Status:** CONFIRMED

`tests/LAUNCH_AUTH_RELIABILITY_007_harness.mjs` covers:
- server account creation;
- referral transient failure;
- resume_session;
- provisional verification;
- existing identity;
- password-policy error;
- early `AUTH_READY`;
- cache/music source guards.

It does **not** execute the browser transaction:

```text
registration form submit
-> app.js receives server success
-> state.user/session changes
-> access status resolves
-> registrationView hidden
-> paymentGateView OR Privacy/PIN/App becomes visible
```

Therefore the exact Founder bug was outside the previous deterministic test boundary.

## Mandatory Stage-2 test

Create a browser/DOM-oriented post-registration handoff harness that tests at least:

1. fresh account -> `PAYMENT_REQUIRED` -> payment page visible;
2. active access -> registration hidden -> Privacy/PIN/App continuation;
3. provisional session -> explicit post-create recovery state;
4. access status unavailable -> explicit safe gate, not stale registration form;
5. valid referral with bonus enabled;
6. valid referral without bonus;
7. no referral;
8. `finishRegistration()` must never resolve with `registrationView` still being the active ordinary form.

---

# 9. LIGHTHOUSE/PAGESPEED-008 — SUPPLIED SCORES ARE NOT A VALID ACMS BASELINE

**Priority:** HIGH  
**Status:** CONFIRMED EVIDENCE MISMATCH

Founder screenshots show:

- Performance 100
- Accessibility 76
- Best Practices 96
- SEO 82
- document HTTP status: **404**
- meta refresh `<meta http-equiv="refresh" content="30">`
- “document has no main landmark”
- “document has no meta description”
- first-party 404

However the exact deployed package's `public/index.html` contains:

```html
<meta name="description" ...>
```

and:

```html
<main class="main">
...
</main>
```

A repository-wide read-only search finds **no `<meta http-equiv="refresh">` in `public/`**.

The canonical root is also documented as HTTP 200 in the deployed package's deployment report.

Therefore the PageSpeed document shown in the screenshots is **not the current ACMS index document**.

The PageSpeed screenshot itself reports a 404 top-level document, which explains why Lighthouse is auditing:
- a meta-refresh page;
- no ACMS main landmark;
- no ACMS meta description;
- a first-party root 404.

The visible PageSpeed target in the screenshots also appears not to match the canonical Worker URL recorded by the release package.

## Important decision

**Do not patch ACMS accessibility/SEO based on these 76/82 scores yet.**

They are scores for a 404/error document, not reliable scores for the deployed ACMS application.

---

# 10. Correct Lighthouse Target

The next PageSpeed/Lighthouse run must use exactly:

`https://acms-companion-neon-preview.acmsreports.workers.dev/`

Before accepting a result, verify inside the audited response:

- HTTP root status = 200;
- build marker = `ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830` or the new Stage-2 build;
- ACMS title is visible;
- the report is not for a 404/error document.

Only after that should Accessibility and SEO findings be converted into coding work.

## Founder launch quality target retained

For the **correct canonical ACMS URL**:

- Performance > 90
- Accessibility > 90
- Best Practices > 90
- SEO > 90

The existing screenshot scores do not yet prove whether the real deployed ACMS is above or below those thresholds.

---

# 11. CURRENT SOURCE ALREADY CONTAINS SEVERAL EXPECTED LIGHTHOUSE FIXES

Exact baseline already contains:

- meta description;
- `<main>` landmark in application markup;
- favicon references;
- mobile viewport;
- canonical launch build marker;
- critical assets with `max-age=0, must-revalidate`;
- root/index with `no-store/no-cache`;
- no meta refresh in project source;
- previous QA records 180/180 local HTML references valid.

Therefore Stage 4 should begin by **measuring the correct URL**, not by immediately changing these items again.

---

# 12. CACHE/FRESHNESS STATUS

**ID:** `CACHE-008`  
**Status:** PREVIOUS 007 CORRECTIVE PRESENT IN SOURCE

`public/_headers` now uses:

```text
/assets/*
Cache-Control: public, max-age=0, must-revalidate
```

instead of the old one-year immutable policy.

The canonical build ID is also present in root HTML/body/meta.

Thus the previously identified stale-device mechanism has been corrected in the deployed source.

Whether a specific physical device still serves stale content after Release 007 remains a **runtime verification item**, not a new source bug proven in Stage 1.

---

# 13. INCIDENTAL LAUNCH-CRITICAL FINDING — MICROPHONE IS DISABLED BY HTTP PERMISSIONS POLICY

**ID:** `WEB-CAP-MIC-008`  
**Priority:** CRITICAL for voice feature  
**Status:** CONFIRMED CONFIGURATION CONFLICT  
**Scope:** Incidental finding; no patch performed in Stage 1

Current `public/_headers` contains:

```text
Permissions-Policy: camera=(), microphone=(), geolocation=(), ...
```

The product currently includes microphone/voice capture using `getUserMedia()`.

An empty microphone allowlist disables microphone access for the top-level document in browsers that enforce this Permissions Policy.

This is a direct configuration-level explanation for the earlier symptom:
- browser/site permission appears granted;
- ACMS still gets a microphone denial/failure.

## Corrective direction

The voice-enabled ACMS top-level document needs the smallest safe policy compatible with its own microphone feature, conceptually:

```text
microphone=(self)
```

Do not broaden to `*`.

Camera should remain restricted unless a direct `getUserMedia(video)` product path truly requires it.

This finding should be added to the next launch hardening scope, but Stage 1 made **no header change**.

---

# 14. Stage-2 Canonical Change Set Proposed

## P0 — Registration handoff

`BUG-REG-POSTSUCCESS-008`

- create one explicit post-registration continuation function;
- payment-required -> payment;
- access-allowed -> Privacy/PIN/App;
- access-unavailable -> explicit safe recovery;
- no successful branch remains on editable registration form.

## P0 — Registration recovery UX

`BUG-REG-VERIFY-008`

- explicit “account created / session verification pending” state;
- bounded retry;
- no second user create;
- preserve secondary identity verification.

## P0 — Test coverage

`TEST-REG-HANDOFF-008`

- DOM/browser-oriented transaction harness;
- payment, active, provisional, unavailable, referral/no-referral states.

## P1 — Microphone policy conflict

`WEB-CAP-MIC-008`

- replace only the contradictory microphone deny policy with same-origin allowance;
- regression security test verifies microphone is self-only, never wildcard.

## P1 — Lighthouse

`LIGHTHOUSE-CANONICAL-008`

- rerun correct canonical URL first;
- only patch actual remaining findings;
- all four score categories >90 required by Founder.

---

# 15. Files Likely to Change in Stage 2

Expected minimal owners:

- `public/assets/app.js`
- one focused Stage-2 test harness
- possibly auth/registration presentation CSS/HTML only if explicit recovery-state copy needs a small existing surface

Do not touch server Auth transaction unless Stage-2 characterization reveals a server-side issue beyond the confirmed frontend handoff gap.

`WEB-CAP-MIC-008`, if Founder keeps it in the next corrective scope:
- `public/_headers`
- focused header/security test

Do not modify:
- Supabase URL/key;
- service-role secrets;
- RLS;
- Treasury;
- payment business rules;
- referral reward economics;
- Administrator hierarchy;
- music catalog;
- Provider Router;
- database schema.

---

# 16. Stage-1 Final Status

**AUDIT STAGE 1: COMPLETE**

### Confirmed
- exact deployed parent;
- post-registration frontend state-machine terminal gap;
- provisional-session UX can legitimately leave registration visible;
- previous harness omitted browser payment/PIN handoff;
- PageSpeed screenshots audited a 404/error document, not the current ACMS index;
- current source already has meta description/main/no meta refresh;
- current cache freshness corrective is present;
- microphone HTTP Permissions Policy conflicts with ACMS voice capture.

### Not yet proven
- which exact post-registration branch occurred in the Founder test (`PAYMENT_REQUIRED`, `ACTIVE`, provisional verification, etc.);
- real Lighthouse scores for the canonical ACMS URL;
- whether stale-device behavior persists after Release 007.

### Recommendation
**Proceed to Stage 2 — Corrective Auth & Registration**, using the confirmed frontend handoff gap as the first patch target and adding characterization tests before changing wider Auth logic.

**No source code was modified.**
**No deployment was performed.**
