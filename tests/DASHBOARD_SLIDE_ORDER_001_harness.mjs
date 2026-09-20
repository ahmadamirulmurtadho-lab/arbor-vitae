import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const js = fs.readFileSync(path.join(root,'public/assets/dashboard-r7-hotfix4.js'),'utf8');
const html = fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const css = fs.readFileSync(path.join(root,'public/assets/dashboard-order-hotfix7j.css'),'utf8');

let pass=0, fail=0;
function check(name, condition){ if(condition){console.log('PASS ',name);pass++;}else{console.log('FAIL ',name);fail++;} }

check('Treasury slide ID tetap existing', html.includes('id="dashboardTreasurySummarySection"'));
check('Account cards ID tetap existing', html.includes('id="accountCards"'));
check('Heading Treasury tidak diubah', html.includes('<h2>Treasury dan instrumen keuangan</h2>'));
check('Pager Previous tetap existing', js.includes('>Previous</button>'));
check('Pager Next tetap existing', js.includes('>Next</button>'));
check('Treasury direuse, bukan dibuat ulang', js.includes('const treasury = el("dashboardTreasurySummarySection")'));
check('Treasury diposisikan setelah expense', js.includes('chartGrid.insertBefore(treasury, expensePanel.nextSibling)'));
check('Urutan slides nomor 3 Treasury', js.includes('const slides = [primary, expensePanel, treasury, cashflowPanel, equityPanel].filter(Boolean)'));
check('Companion dashboard view nomor 3 Treasury', /expense_category[\s\S]*treasury[\s\S]*cashflow[\s\S]*equity/.test(js));
check('Account cards dirender sebelum pager', /renderAccountCards\(context\);\s*setupDashboardPager\(\);/.test(js));
check('Compact tidak menghapus accountCards', !/\["summaryCards",\s*"accountCards"/.test(js));
check('CSS pager UX Previous/Next tetap ada', css.includes('.dashboard-analysis-pager'));
check('Tidak ada perubahan label kartu treasury', js.includes('class="account-card"') && js.includes('account-card-edit-hitbox'));
check('Cache token baru aktif', html.includes('dashboard-r7-hotfix4.js?v=dashboard-slide-order-001'));

console.log(`RESULT PASS ${pass} | FAIL ${fail}`);
process.exit(fail?1:0);
