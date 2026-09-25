import fs from 'node:fs';
import assert from 'node:assert/strict';

const index = fs.readFileSync('public/index.html','utf8');
const css = fs.readFileSync('public/assets/finance-style-learning.css','utf8');
const controller = fs.readFileSync('public/assets/finance-style-controller.js','utf8');
const anime = fs.readFileSync('public/assets/anime-package-r7b-hotfix7b.js','utf8');

const checks = [];
const ok = (name, condition) => { assert.ok(condition, name); checks.push(name); };

ok('Finance Style CSS is explicitly loaded', index.includes('finance-style-learning.css?v=ui-021a'));
ok('Finance Style controller is explicitly loaded', index.includes('finance-style-controller.js?v=ui-021a'));
ok('Classic style choice exists', index.includes('id="financeStyleClassic"'));
ok('Arbor Learning style choice exists', index.includes('id="financeStyleLearning"'));
ok('Mobile Finance navigation exists', index.includes('id="financeStyleMobileNav"'));
ok('Mobile Companion is the center action', /financeStyleMobileTransactions[\s\S]*financeStyleMobileCompanion[\s\S]*financeStyleMobileReport/.test(index));
ok('Desktop Companion control exists', index.includes('id="financeStyleDesktopCompanion"'));
ok('Style preference is independent from theme_key', controller.includes('acms.finance-style.v1') && !controller.includes('theme_key'));
ok('Style uses independent data-finance-style contract', controller.includes('dataset.financeStyle') && css.includes('data-finance-style="learning"'));
ok('Companion action opens Home', controller.includes("summonDirect('home')"));
ok('Mobile style uses bottom navigation', css.includes('position:fixed') && css.includes('.finance-style-mobile-nav'));
ok('Desktop style uses existing sidebar rather than duplicating app shell', css.includes('#appView .desktop-sidebar'));
ok('Desktop Companion is third in style navigation', css.includes('.finance-style-desktop-companion') && css.includes('order:3'));
ok('Print hides style navigation and settings surface', /@media print[\s\S]*finance-style-mobile-nav[\s\S]*finance-style-desktop-companion/.test(css));
ok('Anime package detects Finance Style ownership', anime.includes('styleOwnsPresentation'));
ok('Arbor Learning disables Anime theme takeover', anime.includes('Boolean(visual.animeThemeActive) && !styleOwnsPresentation'));
ok('Arbor Learning disables Anime background takeover', anime.includes('Boolean(visual.animeBackgroundActive) && !styleOwnsPresentation'));
ok('Anime character package remains active independently', anime.includes('node.dataset.animePackageActive = mode'));
ok('Classic/Senja/Feminina values are not deleted from personalization markup', ['neon','senja','feminina'].every(value => index.includes(`option value="${value}"`)));

console.log(`FINANCE_STYLE_021: ${checks.length} checks PASS`);
