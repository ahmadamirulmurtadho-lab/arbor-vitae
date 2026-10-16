# Consent UI delivery gate

## Native login return delta, 16 October 2026

Direction and dials remain the existing Arbor Vitae login/consent surface: ENERGY 1 / RHYTHM 1 / MOTION 1. The only new visible text uses the existing native login notice; no layout, imagery, color, typography or motion is added.

- Hard/functionality gate PASS: the full native application fixture reproduces Back causing actual native logout and cleared tab storage, then follows the real login form through verified fixture Auth to automatic same-origin consent return. It checks that no connection exists until explicit approval and then exchanges the PKCE code successfully.
- States/security PASS: return is limited to an exact opaque pending ID and a fixed local path. The helper requires a native user and matching unexpired stored session, excludes demo mode and gives a native warning if storage is unavailable. It never grants consent automatically or changes logout/persistence rules.
- Responsive/keyboard/contrast PASS: the new notice wraps at 320/900/1440 in both themes and 200% text at 320. Existing consent keyboard approval, fallback link, focus, 44px targets and theme checks remain covered by the browser suite. The new notice reuses native styles and adds no color pairing.
- Purpose/liveliness/craftsmanship/copy PASS: the notice describes the actual automatic return and explicitly avoids the native Back/logout trap. Existing brand identity and functional hierarchy are retained. Fixture accounts are not described as real ChatGPT accounts; no success or security claim is fabricated.

## Consent recovery delta, 16 October 2026

Direction retains the existing tree mark, reading typography and green/ivory consent surface. ENERGY 1 / RHYTHM 1 / MOTION 1. Feedback moves beside the decision because a long scope list previously left it offscreen. No new visual asset or layout system is introduced.

- Hard gate PASS: Chromium exercises disabled/login-required consent, nested Auth errors, a stalled request, no automatic replay, successful approval, delayed callback recovery, denial, revocation and expired requests. All returned account/client text remains textContent.
- Responsive and keyboard PASS: 320/600/900/1440 widths, light/dark themes, 200% text at 320, minimum 44px targets, approval and fallback-link activation with Enter. The updated status is visible beside the controls.
- States PASS: disabled controls use the default cursor, active requests set aria-busy, network/body reads have a 20-second deadline, and an uncertain result requires a new client authorization rather than automatic consent retry.
- Session recovery PASS: fixture pageshow/focus events reread the existing tab session after login and clear stale account text after logout. Reading a session never grants consent automatically.
- Contrast PASS: existing enabled text, focus, boundary and theme colors are unchanged; ratios remain those calculated below. Reduced-opacity controls are inactive, with the reason given in text.
- Purpose/liveliness PASS: the existing mark identifies Arbor Vitae; the action accent and structural spacing serve a single consent decision. No decorative technique, animation, marketing claim or invented evidence was added.
- Craftsmanship/copy PASS: native controls retain handlers; the returned client link is shown only after a server decision and allows HTTPS or native-supported local development callbacks. Unknown outcomes are distinguished from saved consent. These fixture checks do not establish a real ChatGPT grant.

Design direction: reuse Arbor Vitae's existing tree mark and a restrained green/ivory reading surface. The screen's job is to let the user identify the requesting client, account and granted scopes before approving, then revoke a connection when needed. ENERGY 1 / RHYTHM 1 / MOTION 1. The existing mark identifies the account ecosystem; green identifies the consent action and keyboard focus. Georgia supports the short reading/consent flow without adding a font dependency. Both system color schemes are supported. No animation, gradient, decorative dashboard or invented social proof is used.

- Hard gate PASS: no invented claims/assets or marketing statistics; the existing Arbor Vitae logo is reused. Chromium checks approval, denial, revocation accept/cancel, reload, login destination and expired pending state. Client names render with textContent, including an HTML-injection fixture.
- R-03/R-35 PASS: Chromium checks 320/600/900/1440 widths with zero page overflow, and 200% text at 320px after the header reflow correction. This is browser coverage, not a physical-device keyboard test.
- R-25 PASS: computed text contrast is 11.55:1 (ink/ivory), 7.27:1 (green/ivory), 13.82:1 (dark text pairing) and 9.73:1 (dark accent pairing). Boundary contrasts are 5.10:1 and 6.87:1, exceeding the 3:1 component threshold.
- R-26/R-27 PASS: controls invoke actual endpoints in the browser fixture; loading, empty, login-required and request-error states have text feedback. No disabled placeholder feature is presented as functional.
- R-32/R-34 PASS: keyboard Enter approves consent, focus has a visible outline, controls have at least 44px height, and both light/dark states pass responsive checks.
- Purpose gate PASS: the mark identifies Arbor Vitae; the accent identifies an action/focus; sections separate one consent decision from connection management. There are no ornamental visual techniques requiring an exception.
- Liveliness PASS: the existing tree mark and reading typography establish identity, the consent heading/action supplies focus, spacing separates the account decision from connection management, and motion is limited to a pressed-state response.
- Craftsmanship PASS: native controls, labelled live feedback and wrapping text support the actual permission decision. Scope names and client destination are real backend values. No account, testimonial or platform-approval claim is fabricated.
- Code-comment gate PASS: connector source adds no decorative or explanatory boilerplate comments. Existing application comments are preserved.

Scope of this gate is the new consent/connection screen. It does not certify the rest of the application or adopt draft legal text. The browser's fixture accounts and mock callback are testing infrastructure, never claimed as real reviewer accounts.

## Administrator review dialog, 0.2

Direction continues the existing Arbor Vitae palette, typography and native button behavior. ENERGY 1 / RHYTHM 1 / MOTION 1. The focal decision is whether to confirm the displayed administrative action; details are structured text, not a new dashboard or marketing section.

- Hard gate PASS: controls call real confirmation/status endpoints through the existing native browser bridge in the fixture. The phrase input, review, confirm, reject, close and Settings handoff have actual behavior; no password or unlock input was added.
- Responsive/accessibility PASS: Chromium checks narrow/intermediate/wide widths in both system color schemes, keyboard Enter/Escape, and 200% text at 320px without dialog overflow. Native dialog focus containment is retained. The review launcher is in the System Maintainer flow and does not cover bottom navigation.
- Contrast PASS: ivory/green and dark green/light green use the same previously computed AA pairs. The input uses dark ink on white; both normal and dark button/focus states are explicitly styled. Text communicates loading, unlock-required, stale/error, completed, rejected and uncertain states.
- Purpose/liveliness PASS: the existing app identity is preserved; spacing separates facts from the confirmation controls. The only extra control is the review launcher beside the native maintenance panel.
- Craftsmanship PASS: state and actor identity come from the backend, textContent renders dynamic details, and confirmation never happens on load or unlock events. Closing the dialog performs no mutation. Native business and authorization regressions are checked separately.

## Finance device review, 0.3

Direction: reuse the existing green/ivory native review dialog, not a new dashboard. ENERGY 1 / RHYTHM 1 / MOTION 1. The task is one decision: pair this account/tab or approve the displayed canonical operation. No new imagery, font dependency, animation or product claim is introduced.

- Hard gate PASS: no invented balances, accounts or success results; fixture values are labelled test infrastructure. Device results render with textContent. Separate bounded-summary sharing needs its own button and confirmation.
- R-03/R-35 PASS: device fixture Chromium checked 320/900/1440 in both themes, 200% text at 320, wrapping details, at least 44px buttons and zero dialog overflow. Hosted production checked six width/theme combinations; this is not a physical-mobile keyboard test.
- R-25 PASS: the reused computed text ratios are 11.55:1 ink/ivory, 7.27:1 button/ivory and 13.82:1 dark text/background. No new color pairing was added. Labels provide the checkbox interaction area.
- R-26/R-27 PASS: pairing/read/write choices, review, execution, receipt retry, revoke and close have actual handlers. Offline, missing login/vault/data, stale review and uncertain outcome have text states. There is no background approval.
- R-32/R-34 PASS: native dialog, labelled fields, live status, keyboard Enter and Escape, visible focus and source DOM order. Hosted login remains visible after closing review. Opening a deep link shows context before login but never grants execution permission.
- Purpose/liveliness PASS: identity and typography are reused; details precede confirmation; no decoration, fabricated dashboard metrics or marketing filler. The contrast accent marks actions/focus only.
- Craftsmanship PASS: device execution calls canonical Finance functions; separate network assertions verify no raw financial result leaves the tab and only the selected query summary is transmitted after user approval. Native readiness tests reject failed/incomplete loads and account changes.
- Comment gate PASS: new source avoids decorative/narrative comments; the native app patch adds only account-bound readiness state and a bridge getter, preserving existing comments and business logic.

This gate covers the new device review surface and does not certify the entire native application. Hosted authenticated account/device/Finance/admin tests remain outstanding.
