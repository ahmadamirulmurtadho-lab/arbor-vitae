import fs from 'node:fs';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../public/assets/dashboard-r7-hotfix4.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/assets/dashboard-order-hotfix7j.css',import.meta.url),'utf8');
const checks=[
  ['Treasury section tetap existing', html.includes('id="dashboardTreasurySummarySection"')],
  ['Account cards tetap existing', html.includes('id="accountCards"')],
  ['Judul besar Treasury di atas kartu dihapus', !html.includes('<h2>Treasury dan instrumen keuangan</h2>')],
  ['Deskripsi kecil Treasury di atas kartu dihapus', !html.includes('Posisi setiap treasury/instrumen setelah seluruh grafik dan aktivitas operasional.')],
  ['Pager tetap menamai slide Treasury', js.includes('Treasury dan Instrumen Keuangan')],
  ['Urutan slide Treasury tetap nomor 3', js.includes('const slides = [primary, expensePanel, treasury, cashflowPanel, equityPanel].filter(Boolean)')],
  ['Previous tetap existing', js.includes('>Previous</button>')],
  ['Next tetap existing', js.includes('>Next</button>')],
  ['CSS pager tidak disentuh', css.includes('.dashboard-analysis-pager')],
];
let pass=0;
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`); if(ok)pass++;}
console.log(`TREASURY-SLIDE-HEADING-REMOVE-001: ${pass}/${checks.length} PASS`);
if(pass!==checks.length)process.exit(1);
