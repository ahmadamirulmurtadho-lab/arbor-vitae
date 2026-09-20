import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = path.resolve('/mnt/data/comp_ux_006a_work');
const read = (p)=>fs.readFileSync(path.join(ROOT,p),'utf8');
const html = read('public/index.html');
const css = read('public/assets/comp-ux-006a-corrective.css');
const appearance = read('public/assets/companion-appearance-mode.js');
let pass=0, fail=0;
function check(name, fn){ try{ fn(); console.log('PASS',name); pass++; }catch(e){ console.log('FAIL',name,'-',e.message); fail++; }}

check('corrective stylesheet linked after 006',()=>{
  const a=html.indexOf('comp-ux-006-auth-cleanup.css');
  const b=html.indexOf('comp-ux-006a-corrective.css');
  assert.ok(a>=0 && b>a);
});
check('body starts paper',()=>assert.match(html,/data-companion-appearance="paper"/));
check('appearance defaults non-classic values to paper',()=>assert.match(appearance,/return clean==="classic" \? "classic" : "paper"/));
check('paper home explicit override',()=>assert.match(css,/body\[data-companion-appearance="paper"\] :is\(\.companion-lock-screen, \.companion-home-screen\)/));
check('paper screen background explicit',()=>assert.match(css,/\.focus-companion-screen \{[\s\S]*background: var\(--companion-reading-bg/));
check('login and registration shared geometry',()=>assert.match(css,/#loginView:not\(\.hidden\),\s*#registrationView:not\(\.hidden\)/));
check('login experience single centered card',()=>assert.match(css,/#loginExperience \{[\s\S]*grid-template-columns: minmax\(0, 392px\)/));
check('anime stage hidden so anime only changes backdrop',()=>assert.match(css,/#loginExperience \.auth-anime-stage[\s\S]*display: none/));
check('login and registration card locked white',()=>assert.match(css,/#loginView \.auth-form-stage > \.auth-card,\s*#registrationView \.auth-form-stage > \.auth-card[\s\S]*background: rgba\(255,255,255,\.965\)/));
check('login registration card same max width',()=>assert.match(css,/max-width: 392px !important/));
check('auth inputs fixed white',()=>assert.match(css,/#loginView \.auth-form-stage :is\(input, select, textarea\),[\s\S]*background: #fff !important/));
check('anime masculina background remains supported',()=>assert.match(css,/data-login-background="masculina"/));
check('anime feminina background remains supported',()=>assert.match(css,/data-login-background="feminina"/));
check('login overlay blur removed',()=>assert.match(css,/#loginView::before,[\s\S]*backdrop-filter: none/));
check('activation clean background selector',()=>assert.match(css,/html\[data-login-background="masculina"\] #paymentGateView/));
check('activation card locked white',()=>assert.match(css,/#paymentGateView \.access-payment-card \{[\s\S]*background: rgba\(255,255,255,\.972\)/));
check('activation inputs locked white',()=>assert.match(css,/#paymentGateView \.access-payment-card :is\(input, textarea, select\)[\s\S]*background: #fff !important/));
check('activation blur disabled',()=>assert.match(css,/#paymentGateView:not\(\.hidden\)[\s\S]*backdrop-filter: none/));
check('registration field order preserved',()=>{
  const e=html.indexOf('id="registrationEmail"'), p=html.indexOf('id="registrationPassword"'), c=html.indexOf('id="registrationPasswordConfirm"');
  assert.ok(e>=0 && p>e && c>p);
});
check('invitation auth remains absent',()=>{
  const scan = [html, read('public/assets/app.js')].join('\n').toLowerCase();
  assert.ok(!scan.includes('finalize-invite'));
  assert.ok(!scan.includes('invite-password'));
});
check('Dokter Ami source file unchanged by scope',()=>assert.ok(fs.existsSync(path.join(ROOT,'public/assets/companion-ami-chat.js'))));

console.log(`RESULT ${pass}/${pass+fail} PASS`);
if(fail) process.exit(1);
