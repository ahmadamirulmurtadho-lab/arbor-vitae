import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const css=read('public/assets/comp-ux-008-pay-ux-003.css');
const app=read('public/assets/app.js');
let pass=0; const check=(cond,msg)=>{assert.ok(cond,msg);pass++;};

check(html.includes('data-acms-build="A08P3"'),'build marker advanced');
check(html.includes('comp-ux-008-pay-ux-003.css?v=comp-ux-008-pay-ux-003'),'corrective stylesheet linked');
check(html.indexOf('comp-ux-008-pay-ux-003.css') > html.indexOf('comp-ux-007-pay-ux-002.css'),'corrective CSS loads after 007');

// Recovery page: image backdrop only, no theme veil/blur contamination.
check(css.includes('#forgotPasswordView {'),'forgot password surface scoped');
check(css.includes('background-image: url("./acms-background.jpg") !important'),'recovery fallback background defined');
check(css.includes('html[data-login-background="masculina"] #forgotPasswordView'),'recovery supports Masculina backdrop');
check(css.includes('html[data-login-background="feminina"] #forgotPasswordView'),'recovery supports Feminina backdrop');
check(css.includes('#forgotPasswordView::before') && css.includes('#forgotPasswordView::after'),'recovery pseudo overlays neutralized');
check(css.includes('backdrop-filter: none !important'),'blur explicitly disabled');
check(css.includes('#forgotPasswordView .forgot-password-card {'),'recovery card lock present');
check(css.includes('#forgotPasswordView :is(input, textarea, select) {'),'recovery controls lock present');
check(css.includes('#forgotPasswordView #recoverPasswordButton'),'recovery primary button Neon locked');
check(css.includes('#forgotPasswordView #forgotPasswordBackButton'),'recovery secondary button locked');

// Payment Step 1: redundant non-configurable top block is removed from ordinary payment-required UX.
check(css.includes('#paymentGateView .access-payment-brand,\n#paymentGateView .access-account-summary'),'static brand/account blocks hidden');
check(css.includes('#paymentGateView .access-status-badge,\n#paymentGateView .access-payment-lead'),'default static status/lead hidden');
check(css.includes('.access-payment-card:not([data-payment-access-status="PAYMENT_REQUIRED"]) .access-status-badge'),'exception status remains available');
check(app.includes('setAttribute("data-payment-access-status",status)'),'runtime exposes access status for presentation');
for(const id of ['paymentGateConfigTitle','paymentGateAmount','paymentGateInstructions','paymentGateQrWrap','paymentGateAdditionalMessage']){
  check((html.match(new RegExp(`id="${id}"`,'g'))||[]).length===1,`${id} configurable surface preserved exactly once`);
}

// Step frame parity + fixed navigation geometry.
check(css.includes('height: min(800px, calc(100dvh - 32px)) !important'),'desktop payment card fixed height');
check(css.includes('#paymentGateView .access-payment-step:not([hidden])'),'visible payment step uses stable flex frame');
check(css.includes('height: 100% !important'),'step fills fixed card');
check(css.includes('position: sticky !important') && css.includes('bottom: 0 !important'),'navigation footer fixed/sticky');
check(css.includes('grid-template-columns: repeat(2, minmax(0, 1fr)) !important'),'two equal navigation columns');
check(css.includes('height: 48px !important') && css.includes('min-height: 48px !important'),'desktop navigation buttons exact equal height');
for(const id of ['paymentGateNextButton','paymentGateLogoutButton','paymentGateBackButton','paymentGateRefreshButton']){
  check((html.match(new RegExp(`id="${id}"`,'g'))||[]).length===1,`${id} preserved exactly once`);
}
check(css.includes('#paymentGateView #paymentGateNextButton'),'forward control locked blue');
check(css.includes('#paymentGateView :is(#paymentGateLogoutButton, #paymentGateBackButton, #paymentGateRefreshButton)'),'secondary payment controls theme-isolated');

// Existing step controller and backend-linked form remain untouched/present.
for(const id of ['paymentGateStep1','paymentGateStep2','paymentProofForm','paymentProofName','paymentProofEmail','paymentProofFile','paymentProofSubmitButton','paymentGateError']){
  check((html.match(new RegExp(`id="${id}"`,'g'))||[]).length===1,`${id} backend/flow node preserved exactly once`);
}

console.log(`COMP-UX-008 + PAY-UX-003: ${pass}/${pass} PASS`);
