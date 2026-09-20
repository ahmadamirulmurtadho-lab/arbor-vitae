import fs from 'node:fs';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url).pathname;
const read=(p)=>fs.readFileSync(root+p,'utf8');
const html=read('public/index.html');
const app=read('public/assets/app.js');
const dash=read('public/assets/dashboard-r7-hotfix4.js');
const cash=read('public/assets/dashboard-hotfix7h.js');
const equity=read('public/assets/dashboard-equity-hotfix7i.js');
const trusted=read('public/assets/trusted-device-login.js');
const phone=read('public/assets/focus-companion-phone.js');
const tx=read('public/assets/companion-transaction-write.js');
const finance=read('public/assets/companion-finance-query.js');
const generic=read('public/assets/companion-fifi-generic-engine.js');
const cls=read('public/assets/classification-r7-hotfix4.js');
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name,e.message)}}

await check('01 password confirmation uses sentence case',()=>assert(html.includes('Konfirmasi sandi baru')&&!html.includes('Konfirmasi Sandi baru')));
await check('02 empty note state uses sentence case',()=>assert(html.includes('Belum ada catatan')&&!html.includes('Belum Ada Catatan')));
await check('03 dashboard metric uses Kas bersih',()=>assert(html.includes('Kas bersih')&&!html.includes('Kas Bersih')));
await check('04 dashboard prose lowercases common nouns',()=>assert(html.includes('Saldo awal, pemasukan, pengeluaran, kas bersih')));
await check('05 Dokter Ami button preserves proper name',()=>assert(html.includes('Aktifkan chat Dokter Ami')));
await check('06 admin password label uses common-noun casing',()=>assert(html.includes('Sandi administrator')));
await check('07 trusted login UI uses sentence case',()=>assert(html.includes('Simpan login')&&html.includes('Aktifkan simpan login')));
await check('08 transaction options use sentence case',()=>assert(html.includes('Transfer masuk')&&html.includes('Transfer keluar')&&html.includes('Perubahan nilai investasi')));
await check('09 transaction write labels match sentence case',()=>assert(tx.includes('label:"Transfer masuk"')&&tx.includes('label:"Penerimaan dividen"')));
await check('10 finance query labels match sentence case',()=>assert(finance.includes('income:"Transfer masuk"')&&finance.includes('valuation:"Perubahan nilai investasi"')));
await check('11 Fifi generic labels match sentence case',()=>assert(generic.includes('label:"Transfer masuk"')&&generic.includes('label:"Penerimaan pembayaran piutang"')));
await check('12 treasury liquid kind is normalized',()=>assert(html.includes('>Dana likuid</option>')&&app.includes('"Dana likuid"')));
await check('13 dashboard statuses avoid internal title case',()=>assert(dash.includes('Belum ada saldo positif')&&dash.includes('Periode telah ditutup')&&dash.includes('Saldo awal belum lengkap')));
await check('14 dashboard controls use sentence case',()=>assert(dash.includes('Tampilkan lengkap')&&dash.includes('Tampilkan ringkas')));
await check('15 cash-flow dynamic labels normalized',()=>assert(cash.includes('Kas bersih')&&cash.includes('Arus kas bersih')&&cash.includes('Pemasukan kumulatif')));
await check('16 equity prose normalizes investment-value phrase',()=>assert(equity.includes('Perubahan nilai investasi memengaruhi ekuitas')));
await check('17 classification prompts use sentence case',()=>assert(cls.includes('Edit nilai investasi')&&cls.includes('Hapus karakter pengeluaran ini secara permanen?')));
await check('18 device notification actions use sentence case',()=>assert(phone.includes('Aktifkan notifikasi perangkat')&&phone.includes('Izin ditolak — atur di browser')));
await check('19 protected proper names remain intact',()=>assert(html.includes('ACMS Personalized Treasury')&&html.includes('Focus First')&&html.includes('Recovery Key (Personal Key)')&&html.includes('System Maintainer')));
await check('20 changed runtime assets carry cache-bust token',()=>assert((html.match(/langcaps=001/g)||[]).length>=20));
await check('21 inline editing baseline remains loaded',()=>assert(html.includes('inline-personalization-edit.js?v=inline-edit-001')));

console.log(`LANG_CAPITALIZATION_001 ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
