import fs from 'node:fs';
import assert from 'node:assert/strict';

const index=fs.readFileSync('public/index.html','utf8');
const css=fs.readFileSync('public/assets/finance-style-learning.css','utf8');
const controller=fs.readFileSync('public/assets/finance-style-controller.js','utf8');
const animePackage=fs.readFileSync('public/assets/anime-package-r7b-hotfix7b.js','utf8');

const checks=[];
const ok=(name,condition)=>{assert.equal(Boolean(condition),true,name);checks.push(name);};

ok('baseline style selector remains Classic/Arbor Learning',index.includes('value="classic"')&&index.includes('value="learning"'));
ok('022 cache-busted CSS',index.includes('finance-style-learning.css?v=finance-style-022a'));
ok('022 cache-busted controller',index.includes('finance-style-controller.js?v=finance-style-022a'));
ok('022 CSS is last stylesheet in head',index.lastIndexOf('finance-style-learning.css?v=finance-style-022a')>index.lastIndexOf('comp-ux-008-pay-ux-003.css'));
ok('CSS owns clean light page',css.includes('--finance-learning-page:#eef3f7')&&css.includes('color-scheme:light!important'));
ok('CSS neutralizes body/app background layers',css.includes('body[data-finance-style="learning"] #appView::before')&&css.includes('.rain-polish-layer'));
ok('CSS neutralizes generic legacy surfaces',css.includes('.modal-card')&&css.includes('.table-shell')&&css.includes('.personalization-panel'));
ok('CSS neutralizes legacy form skins',css.includes(':is(input,select,textarea)')&&css.includes('select option'));
ok('CSS neutralizes legacy table skins',css.includes('#appView th')&&css.includes('#appView td'));
ok('CSS keeps semantic warning/danger/good colors',css.includes('.notice.warning')&&css.includes('.finance-deficit-notice')&&css.includes('.period-banner.good'));
ok('CSS gives desktop distinct rail/workspace layout',css.includes('@media (min-width:921px)')&&css.includes('margin:0 0 0 236px!important'));
ok('desktop nav remains vertical',css.includes('.finance-style-desktop-nav')&&css.includes('flex-direction:column'));
ok('desktop topbar removed to reduce duplicate chrome',css.includes('#appView .topbar{display:none!important}'));
ok('workspace header becomes Learning-like blue hero',css.includes('linear-gradient(120deg,var(--finance-learning-cyan),var(--finance-learning-blue)'));
ok('period cluster is rebuilt as a dedicated Learning-style control',css.includes('UI-022C — modern Learning-style period cluster')&&css.includes('.period-controls')&&css.includes('border-radius:20px!important'));
ok('period display uses a clean white surface with blue emphasis',css.includes('.period-display')&&css.includes('background:#fff!important')&&css.includes('color:var(--finance-learning-blue-dark)!important'));
ok('period arrows keep circular 44px touch targets',css.includes('.period-arrow.button')&&css.includes('width:44px!important')&&css.includes('border-radius:50%!important'));
ok('current-period action is a lightweight pill',css.includes('.current-period-button.button')&&css.includes('border-radius:999px!important'));
ok('period cluster is rebuilt as a dedicated Learning-style control',css.includes('UI-022C — modern Learning-style period cluster')&&css.includes('.period-display')&&css.includes('border-radius:20px!important'));
ok('period label uses a clean white surface with blue emphasis',css.includes('background:#fff!important')&&css.includes('color:var(--finance-learning-blue-dark)!important'));
ok('period arrows stay circular 44px touch targets',css.includes('.period-arrow.button')&&css.includes('width:44px!important')&&css.includes('border-radius:50%!important'));
ok('current-period action is a lightweight pill',css.includes('.current-period-button.button')&&css.includes('border-radius:999px!important'));
ok('mobile nav is full width Learning-like dock',css.includes('.finance-style-bottom-nav')&&css.includes('left:0;')&&css.includes('right:0;')&&css.includes('border-radius:0'));
ok('mobile Companion remains raised center orb',css.includes('margin-top:-24px'));
ok('nav uses inline SVG instead of text glyphs',index.includes('finance-style-nav-icon" aria-hidden="true"><svg'));
ok('Companion remains third mobile action',index.indexOf('id="financeStyleBottomCompanion"')>index.lastIndexOf('data-finance-style-tab="transactions"')&&index.indexOf('id="financeStyleBottomCompanion"')<index.lastIndexOf('data-finance-style-tab="report"'));
ok('Companion still opens Home',controller.includes("summonDirect('home')"));
ok('Style remains distinct from conventional theme persistence',!controller.includes('theme_key')&&!controller.includes('personalThemeKey'));
ok('Anime visual package remains suppressed while Learning Style active',animePackage.includes('&& !financeStyleLearning'));
ok('Classic remains default rollback',controller.includes("const DEFAULT_STYLE = 'classic'"));
ok('print hides Style chrome',css.includes('@media print')&&css.includes('.finance-style-bottom-nav'));
ok('no DB style field introduced',!index.includes('finance_style_key'));

console.log(`FINANCE_STYLE_022: ${checks.length} checks PASS`);
