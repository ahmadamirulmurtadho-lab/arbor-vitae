import fs from 'node:fs';
import assert from 'node:assert/strict';

const index=fs.readFileSync('public/index.html','utf8');
const css=fs.readFileSync('public/assets/finance-style-learning.css','utf8');
const controller=fs.readFileSync('public/assets/finance-style-controller.js','utf8');

const checks=[];
const ok=(name,condition)=>{assert.equal(Boolean(condition),true,name);checks.push(name);};

ok('024 cache contract is loaded',index.includes('finance-style-learning.css?v=finance-style-024b')&&index.includes('finance-style-controller.js?v=finance-style-024b'));
ok('controller release is 024a',controller.includes("const VERSION = 'finance-style-024b'"));
ok('visible Learning FT badge is removed',!index.includes('class="finance-learning-brand-kicker">FT</span>'));
ok('canonical hidden Classic short-name hook remains available',index.includes('id="workspaceAppShortName"'));
ok('Finance Companion portal exists',index.includes('id="financeCompanionPortal"')&&index.includes('aria-label="Arbor Vitae Finance Companion"'));
ok('Finance Companion portal is full-screen and above app chrome',css.includes('#financeCompanionPortal')&&css.includes('z-index:2380!important'));
ok('Finance Companion panel moves into portal',controller.includes("portal.appendChild(panel)"));
ok('Finance direct entry no longer selects Focus First tab',!controller.includes("activateTab('focus', { preserveCompanion: true })"));
ok('Finance direct entry still opens Companion Home',controller.includes("summonDirect('home')"));
ok('Companion Home is not labelled Focus First',index.includes('<strong>Companion</strong>')&&!index.includes('<strong>Focus First</strong>\n            <small>Pilih aplikasi</small>'));
ok('Companion panel restores to original parent on exit',controller.includes('restoreFinanceCompanionPanel')&&controller.includes('financeCompanionOriginalParent.appendChild(panel)'));
ok('legacy floating Companion orb is hidden in Learning Style',css.includes('#acmsCompanionOrb')&&css.includes('display:none!important'));
ok('mobile header is reduced to compact height',css.includes('min-height:128px!important')&&css.includes('min-height:132px!important'));
ok('desktop header is reduced to compact height',css.includes('min-height:144px!important'));
ok('mobile time chip remains at safe 48px target',css.includes('min-height:48px')&&css.includes('max-width:190px'));
ok('Classic ACMS remains default rollback',controller.includes("const DEFAULT_STYLE = 'classic'"));
ok('No DB field introduced',!index.includes('finance_companion_portal_state'));

console.log(`FINANCE_STYLE_024: ${checks.length} checks PASS`);
