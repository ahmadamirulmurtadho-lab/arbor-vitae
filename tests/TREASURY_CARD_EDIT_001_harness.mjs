import fs from 'node:fs';

const app=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const dashboard=fs.readFileSync(new URL('../public/assets/dashboard-r7-hotfix4.js',import.meta.url),'utf8');
const styles=fs.readFileSync(new URL('../public/assets/styles.css',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const invite=fs.readFileSync(new URL('../public/assets/invite-password.js',import.meta.url));

const checks=[
  ['dashboard card keeps existing account-card visual owner',/class="account-card"/.test(dashboard)],
  ['existing visible arrow pseudo is preserved',/\.account-card::after\{[\s\S]*?content:"→"/.test(styles)],
  ['transparent click target overlays existing arrow',/\.account-card-edit-hitbox\{[\s\S]*?right:17px;bottom:17px[\s\S]*?width:28px;height:28px[\s\S]*?background:transparent[\s\S]*?opacity:0/.test(styles)],
  ['dashboard card carries account-specific edit target',/data-dashboard-edit-account="\$\{escapeHtml\(account\.id\)\}"/.test(dashboard)],
  ['dashboard click routes to treasury editor helper',/openTreasuryEditorFromDashboard\(button\.dataset\.dashboardEditAccount\)/.test(app)],
  ['helper opens existing settings tab',/function openTreasuryEditorFromDashboard[\s\S]*?setTab\("settings"\)/.test(app)],
  ['helper reuses existing treasury-settings-editor',/function revealAccountEditor[\s\S]*?treasury-settings-editor/.test(app)],
  ['selected editor remains open through settings rerender',/if\(state\.openAccountEditorId\)revealAccountEditor\(state\.openAccountEditorId\)/.test(app)],
  ['leaving settings clears transient editor selection',/if\(name!=="settings"\)state\.openAccountEditorId=null/.test(app)],
  ['cache tokens updated for changed assets',/treasury-card-edit-001/.test(index)&&/treasuryedit=001/.test(index)],
];
let passed=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(ok)passed++;}
console.log(`TREASURY-CARD-EDIT-001: ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exit(1);
