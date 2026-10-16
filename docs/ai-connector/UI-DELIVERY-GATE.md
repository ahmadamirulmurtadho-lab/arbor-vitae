# Consent UI delivery gate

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
