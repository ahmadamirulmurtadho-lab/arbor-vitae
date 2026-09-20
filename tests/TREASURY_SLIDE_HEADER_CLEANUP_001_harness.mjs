import fs from 'node:fs';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../public/assets/dashboard-r7-hotfix4.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/assets/dashboard-order-hotfix7j.css',import.meta.url),'utf8');
const checks=[
  ['Treasury section tetap existing', html.includes('id="dashboardTreasurySummarySection"')],
  ['Account cards tetap existing', html.includes('id="accountCards"')],
  ['Heading besar Treasury tetap tidak dikembalikan', !html.includes('<h2>Treasury dan instrumen keuangan</h2>')],
  ['Deskripsi kecil Treasury tetap tidak dikembalikan', !html.includes('Posisi setiap treasury/instrumen setelah seluruh grafik dan aktivitas operasional.')],
  ['Pager slide 3 memakai label Treasury dan Instrumen', js.includes('panel === treasury') && js.includes('? "Treasury dan Instrumen"')],
  ['Fallback Analisis tetap hanya untuk slide tanpa judul lain', js.includes('`Analisis ${index + 1}`')],
  ['Urutan Treasury tetap slide nomor 3', js.includes('const slides = [primary, expensePanel, treasury, cashflowPanel, equityPanel].filter(Boolean)')],
  ['Border residual Treasury dihapus', /\.dashboard-treasury-summary-section\s*\{[^}]*border-top:\s*0;/s.test(css)],
  ['Pager Previous tetap existing', js.includes('>Previous</button>')],
  ['Pager Next tetap existing', js.includes('>Next</button>')],
  ['Cache token JS diputar', html.includes('dashboard-r7-hotfix4.js?v=treasury-slide-header-cleanup-001')],
  ['Cache token CSS diputar', html.includes('dashboard-order-hotfix7j.css?v=treasury-slide-header-cleanup-001')],
  ['Quick action Treasury tetap existing', html.includes('id="treasuryQuickActionsModal"') && html.includes('id="treasuryQuickEditBalanceButton"') && html.includes('id="treasuryQuickArchiveButton"') && html.includes('id="treasuryQuickDeleteButton"')],
];
let pass=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`); if(ok)pass++;}
console.log(`TREASURY-SLIDE-HEADER-CLEANUP-001: ${pass}/${checks.length} PASS`);
if(pass!==checks.length)process.exit(1);
