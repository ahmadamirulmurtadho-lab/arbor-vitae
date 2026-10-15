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
