import fs from 'node:fs';
import assert from 'node:assert/strict';

const index=fs.readFileSync('public/index.html','utf8');
const css=fs.readFileSync('public/assets/finance-style-learning.css','utf8');
const controller=fs.readFileSync('public/assets/finance-style-controller.js','utf8');

const checks=[];
const ok=(name,condition)=>{assert.equal(Boolean(condition),true,name);checks.push(name);};

ok('023 cache contract is loaded',index.includes('finance-style-learning.css?v=finance-style-024a')&&index.includes('finance-style-controller.js?v=finance-style-024a'));
ok('controller release is 023a',controller.includes("const VERSION = 'finance-style-024a'"));
ok('Classic theme selector is dormant in Learning',index.includes('classic-theme-only-setting')&&index.includes('Tema Classic ACMS'));
ok('Learning hides Classic theme-only settings',css.includes('#tab-settings .classic-theme-only-setting')&&css.includes('display:none!important'));
ok('Learning settings own clean white panel surfaces',css.includes('#appView #tab-settings :is(')&&css.includes('background:#fff!important'));
ok('Learning settings remove pseudo glow residue',css.includes(')::before')&&css.includes('filter:none!important'));
ok('Learning settings normalize nested surfaces',css.includes('.music-settings-block')&&css.includes('.settings-anime-card')&&css.includes('.cashflow-data-date-settings'));
ok('Learning settings force light controls',css.includes('color-scheme:light!important'));
ok('Anime copy is character-only in Learning',index.includes('Pada Arbor Learning hanya karakter yang dirender')&&index.includes('<strong>Fifi</strong>')&&index.includes('<strong>Fafa</strong>'));
ok('Companion direct mode exists',controller.includes('finance-companion-direct-mode')&&controller.includes('setCompanionDirectMode'));
ok('Companion does not wait a rendered Focus frame',!controller.includes("activateTab('focus');\n    await new Promise((resolve) => requestAnimationFrame(resolve));"));
ok('Direct launch uses dedicated Finance portal and Companion Home',controller.includes("el('financeCompanionPortal')")&&controller.includes("portal.appendChild(panel)")&&controller.includes("summonDirect('home')"));
ok('Companion nav gets active state',controller.includes('syncCompanionNavState')&&controller.includes("aria-current','page'"));
ok('Direct mode renders a dedicated full-screen Finance Companion portal',css.includes('#financeCompanionPortal')&&css.includes('z-index:2380!important'));
ok('Dismissal clears direct mode',controller.includes("attributeFilter:['hidden']")&&controller.includes('setCompanionDirectMode(false)'));
ok('Direct-mode dismissal suppresses the legacy premium orb',controller.includes("const orb = el('acmsCompanionOrb')")&&controller.includes('orb.hidden = true'));
ok('Navigation away can dismiss Companion safely',controller.includes('emergencyDismiss')&&controller.includes('preserveCompanion = false'));
ok('Classic rollback remains default',controller.includes("const DEFAULT_STYLE = 'classic'"));
ok('No DB field introduced',!index.includes('finance_companion_direct_mode'));

console.log(`FINANCE_STYLE_023: ${checks.length} checks PASS`);
