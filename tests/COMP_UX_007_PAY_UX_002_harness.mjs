import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const css=read('public/assets/comp-ux-007-pay-ux-002.css');
const authJs=read('public/assets/comp-ux-007-auth-character.js');
const payJs=read('public/assets/pay-ux-002.js');
const appearance=read('public/assets/companion-appearance-mode.js');
let pass=0; const check=(cond,msg)=>{assert.ok(cond,msg);pass++;};

check(html.includes('data-acms-build="A07P2"'),'build marker');
check(html.includes('comp-ux-007-pay-ux-002.css?v=comp-ux-007-pay-ux-002'),'new stylesheet linked');
check(html.includes('comp-ux-007-auth-character.js?v=comp-ux-007'),'registration character runtime linked');
check(html.includes('pay-ux-002.js?v=pay-ux-002'),'payment step runtime linked');

check(html.includes('id="registrationAnimeStage"'),'registration anime stage exists');
check(css.includes('#loginView #loginAnimeStage .auth-anime-character[data-anime-context="login"]'),'login character anchored override');
check(css.includes('#registrationView #registrationAnimeStage .auth-anime-character[data-anime-context="registration"]'),'registration character anchored override');
check(css.includes('left: calc(50% - 196px - clamp(132px, 10vw, 166px))'),'anime placed immediately left of centered auth card');
check(css.includes('#loginExperience,\n  #loginView .auth-form-stage,\n  #registrationView .auth-form-stage'),'login/register shared desktop geometry');
check(css.includes('width: 392px !important') && css.includes('height: min(620px, calc(100dvh - 32px)) !important'),'auth cards use same fixed desktop frame');
check(authJs.includes('feminina_front.png'),'Feminina full-body registration asset');
check(authJs.includes('masculina_turn_0000_front_neutral.png'),'Masculina full-body registration asset');
check(authJs.includes('acms:login-appearance-change'),'registration character follows auth appearance');

check(html.includes('data-companion-appearance="paper"'),'body starts in Paper');
check(appearance.includes('return clean==="classic" ? "classic" : "paper"'),'Paper remains default normalization');
check(css.includes('body[data-companion-appearance="paper"] .focus-companion-panel :is('),'Paper full Companion surface selector');
for(const token of ['.companion-screen-surface','.companion-lock-screen','.companion-home-screen','.companion-app','.companion-settings-app','.companion-calendar-app','.companion-app-podomoro','.companion-ami-app'])check(css.includes(token),`Paper includes ${token}`);
check(css.includes('background-image: none !important'),'Paper removes themed background inside Companion surfaces');

check(html.includes('id="paymentGateStep1"'),'payment step 1 exists');
check(html.includes('id="paymentGateStep2"'),'payment step 2 exists');
check(html.includes('Langkah 1 dari 2'),'step 1 indicator');
check(html.includes('Langkah 2 dari 2'),'step 2 indicator');
check(html.includes('id="paymentGateNextButton"'),'next button exists');
check(html.includes('id="paymentGateBackButton"'),'back button exists');
check(html.indexOf('id="paymentGateQrWrap"') < html.indexOf('id="paymentGateNextButton"'),'QR stays in payment information step');
check(html.indexOf('id="paymentProofName"') > html.indexOf('id="paymentGateStep2"'),'proof form is in step 2');
check(payJs.includes('setStep(2)'),'next activates step 2');
check(payJs.includes('setStep(1)'),'back/reset activates step 1');
check(payJs.includes('MutationObserver'),'payment flow resets safely on gate open');
check(css.includes('.access-payment-step[hidden]'),'hidden payment step enforced');
check(css.includes('max-height: calc(100dvh - 32px)'),'payment card viewport-safe');

// Existing backend-linked IDs must stay present exactly once.
for(const id of ['paymentGateStatusBadge','paymentGateUserName','paymentGateUserEmail','paymentGateConfigTitle','paymentGateAmount','paymentGateInstructions','paymentGateQrWrap','paymentGateQrImage','paymentGateAdditionalMessage','paymentProofForm','paymentProofName','paymentProofEmail','paymentProofPhone','paymentProofFile','paymentProofNote','paymentProofSubmitButton','paymentSubmissionStatus','paymentGatePolicyNotice','paymentGateRefreshButton','paymentGateLogoutButton','paymentGateError']){
  const count=(html.match(new RegExp(`id="${id}"`,'g'))||[]).length;
  check(count===1,`${id} preserved exactly once`);
}

console.log(`COMP-UX-007 + PAY-UX-002: ${pass}/${pass} PASS`);
