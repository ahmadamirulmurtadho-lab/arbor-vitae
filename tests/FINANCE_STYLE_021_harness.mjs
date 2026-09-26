import fs from 'node:fs';
import assert from 'node:assert/strict';

const index=fs.readFileSync('public/index.html','utf8');
const css=fs.readFileSync('public/assets/finance-style-learning.css','utf8');
const controller=fs.readFileSync('public/assets/finance-style-controller.js','utf8');
const animePackage=fs.readFileSync('public/assets/anime-package-r7b-hotfix7b.js','utf8');
const animeSettings=fs.readFileSync('public/assets/anime-settings-hotfix7b.js','utf8');

const checks=[];
const ok=(name,condition)=>{assert.equal(Boolean(condition),true,name);checks.push(name);};

ok('style CSS loaded',index.includes('finance-style-learning.css?v=finance-style-023a'));
ok('style controller loaded after app',index.indexOf('finance-style-controller.js?v=finance-style-023a')>index.indexOf('assets/app.js?'));
ok('style settings panel exists',index.includes('id="financeStyleSettingsPanel"'));
ok('classic style option exists',index.includes('id="financeStyleClassic"'));
ok('learning style option exists',index.includes('id="financeStyleLearning"'));
ok('mobile style nav exists',index.includes('id="financeStyleBottomNav"'));
ok('desktop style nav exists',index.includes('id="financeStyleDesktopNav"'));
ok('mobile companion is present',index.includes('id="financeStyleBottomCompanion"'));
ok('desktop companion is present',index.includes('id="financeStyleDesktopCompanion"'));
ok('mobile companion follows transactions and precedes report',
  index.indexOf('id="financeStyleBottomCompanion"')>index.indexOf('data-finance-style-tab="transactions"')
  && index.indexOf('id="financeStyleBottomCompanion"')<index.lastIndexOf('data-finance-style-tab="report"'));
ok('style is distinct from theme key',!controller.includes('personalThemeKey') && !controller.includes('theme_key'));
ok('style persistence is user scoped',controller.includes('acms.finance-style.v1:') && controller.includes('getCurrentUser'));
ok('classic remains default',controller.includes("const DEFAULT_STYLE = 'classic'"));
ok('learning style opens Companion Home directly',controller.includes("summonDirect('home')"));
ok('companion path selects Focus host internally without a rendered Focus First frame',controller.includes("activateTab('focus', { preserveCompanion: true })")&&!controller.includes("activateTab('focus');\n    await new Promise((resolve) => requestAnimationFrame(resolve));"));
ok('learning CSS scopes to finance style',css.includes('body[data-finance-style="learning"] #appView'));
ok('022 stylesheet is loaded after legacy/deferred style placeholders',index.lastIndexOf('finance-style-learning.css?v=finance-style-023a')>index.lastIndexOf('comp-ux-008-pay-ux-003.css'));
ok('legacy page background is neutralized',css.includes('body[data-finance-style="learning"] #appView::before')&&css.includes('background-image:none!important'));
ok('Senja/Feminina Focus residue is explicitly isolated',css.includes('body[data-finance-style="learning"][data-acms-theme] #tab-focus'));
ok('personalization dark cards receive clean ownership',css.includes('.personalization-asset-card')&&css.includes('.stamp-settings-section'));
ok('screen report stays clean while print remains separate',css.includes('@media screen')&&css.includes('#tab-report .report-panel'));
ok('mobile nav follows Learning full-width dock pattern',css.includes('left:0!important')&&css.includes('border-top:1px solid var(--finance-learning-line)'));
ok('desktop topbar is removed in favor of workspace hero',css.includes('#appView .topbar{display:none!important}'));
ok('controller marks explicit learning surface class',controller.includes('finance-learning-style-surface'));
ok('controller release is 022',controller.includes("finance-style-023a"));
ok('mobile bottom navigation fixed',css.includes('.finance-style-bottom-nav') && css.includes('position:fixed'));
ok('desktop learning nav is vertical rail',css.includes('.finance-style-desktop-nav') && css.includes('flex-direction:column'));
ok('print hides style navigation',css.includes('@media print') && css.includes('.finance-style-bottom-nav'));
ok('anime package detects learning style',animePackage.includes('financeStyleLearning'));
ok('anime theme disabled under learning style',animePackage.includes('Boolean(visual.animeThemeActive) && !financeStyleLearning'));
ok('anime background disabled under learning style',animePackage.includes('Boolean(visual.animeBackgroundActive) && !financeStyleLearning'));
ok('anime settings explains character-only mode',animeSettings.includes('aktif sebagai karakter saja'));
ok('no database migration introduced',!index.includes('finance_style_key'));

console.log(`FINANCE_STYLE_021: ${checks.length} checks PASS`);
