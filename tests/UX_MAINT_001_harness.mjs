import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/assets/styles.css'), 'utf8');

let pass = 0;
const check = (condition, message) => { assert.ok(condition, message); pass += 1; };

const cardIds = [
  'systemMaintainerCardAudit',
  'systemMaintainerCardAccount',
  'systemMaintainerCardPayment',
  'systemMaintainerCardProvider',
  'systemMaintainerCardObservability'
];
const criticalControlIds = [
  'runAIMaintainerAuditButton','runSystemMaintainerFunctionCheckButton','exportAIMaintainerSnapshotButton',
  'systemMaintainerToolSelect','executeSystemMaintainerActionButton','systemMaintainerTargetUserId',
  'loadSystemMaintainerAccountPolicyButton','applySystemMaintainerAccountPolicyButton',
  'systemMaintainerPaymentTitle','loadSystemMaintainerPaymentConfigButton','saveSystemMaintainerPaymentConfigButton',
  'loadSystemMaintainerPaymentSubmissionsButton','systemMaintainerSubscriptionAutoEnabled',
  'loadSystemMaintainerSubscriptionPolicyButton','saveSystemMaintainerSubscriptionPolicyButton',
  'systemMaintainerProviderPolicyEditor','loadSystemMaintainerProviderPolicyButton','applySystemMaintainerProviderPolicyButton',
  'loadSystemMaintainerProviderObservabilityButton','systemMaintainerProviderObservabilityOutput'
];

check(html.includes('class="system-maintainer-card-nav"'), 'Quick navigation must exist');
check((html.match(/class="system-maintainer-card-nav-link"/g) || []).length === 5, 'Exactly five navigation cards expected');
for (const id of cardIds) {
  check((html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1, `Card ${id} must exist exactly once`);
  check(html.includes(`href="#${id}"`), `Navigation must target ${id}`);
}
for (const id of criticalControlIds) {
  check((html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1, `Existing control ID ${id} must remain exactly once`);
}
check(!html.includes('<hr class="settings-divider"/>\n<div class="panel-heading"><div><h3>Kontrol Fitur Akun</h3>'), 'Legacy flat divider layout must be replaced');
check(html.includes('styles.css?v=1.6.0-alpha5-ux-maint-001'), 'Styles cache marker must be updated');
check(css.includes('#systemMaintainerContent[hidden]{display:none!important}'), 'Hidden administrator content must remain fail-closed visually');
check(css.includes('.system-maintainer-card-nav{display:grid'), 'Card navigation grid styles must exist');
check(css.includes('.system-maintainer-card{scroll-margin-top:'), 'Card target scroll offset must exist');
check(css.includes('@media(max-width:720px)'), 'Mobile responsive contract must exist');
check(css.includes('@media(max-width:480px)'), 'Small-mobile responsive contract must exist');
check(!css.includes('.system-maintainer-card{position:fixed'), 'Cards must not introduce fixed overlays');
check(!css.includes('.system-maintainer-card-nav{position:fixed'), 'Navigation must not introduce fixed overlays');

console.log(`UX-MAINT-001: ${pass}/${pass} PASS`);
