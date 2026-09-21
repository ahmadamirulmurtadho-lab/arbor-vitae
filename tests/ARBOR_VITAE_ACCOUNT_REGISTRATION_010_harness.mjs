import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../public/assets/app.js', import.meta.url), 'utf8');

const tests = [];
function test(name, fn){ tests.push([name, fn]); }

test('Registration is branded as Arbor Vitae ecosystem account', () => {
  assert.match(html, /id="registrationTitle">Daftar Arbor Vitae</);
  assert.match(html, /Buat akun baru untuk ekosistem Arbor Vitae/);
  assert.match(html, /id="registrationButton"[^>]*>Buat Akun Arbor Vitae</);
  assert.match(html, /id="openRegistrationButton"[^>]*>Daftar Arbor Vitae</);
});

test('Referral field no longer presents ACMS/HCMS as account identity', () => {
  const section = html.match(/id="registrationView">[\s\S]*?<\/section>/)?.[0] || '';
  assert.ok(section);
  assert.doesNotMatch(section, /kode referral ACMS/i);
  assert.doesNotMatch(section, /placeholder="HCMS-/i);
  assert.match(section, /kode referral Arbor Vitae/i);
});

test('Completed registration returns to Arbor Vitae login instead of launcher', () => {
  assert.match(app, /async function completeArborRegistrationToLogin/);
  assert.match(app, /showLogin\(\);/);
  assert.match(app, /writeArborNavigation\("login",\{mode:"replace"\}\)/);
  assert.match(app, /destination:"LOGIN"/);
  assert.match(app, /Akun Arbor Vitae berhasil dibuat\. Silakan masuk; status aktivasi akan diperiksa sebelum Learning atau Finance dapat dibuka\./);
  assert.doesNotMatch(app, /async function continuePostRegistrationAccess/);
});

test('Registration completion ends provisional auth session before login screen', () => {
  const fn = app.match(/async function completeArborRegistrationToLogin[\s\S]*?return \{completed:true,destination:"LOGIN"[\s\S]*?\n  \}/)?.[0] || '';
  assert.ok(fn);
  assert.match(fn, /state\.api\?\.signOut/);
  assert.match(fn, /clearSession\(\)/);
});

test('ACMS access intent is deferred until ACMS is actually opened', () => {
  const openAcms = app.match(/async function openAcmsWorkspace[\s\S]*?\n  \}/)?.[0] || '';
  assert.ok(openAcms);
  assert.match(openAcms, /registerCurrentAccessIntent\(\)/);
  const registration = app.match(/el\("registrationForm"\)[\s\S]*?el\("loginForm"\)/)?.[0] || '';
  assert.ok(registration);
  assert.doesNotMatch(registration, /registerCurrentAccessIntent\(\)/);
});

test('Existing backend registration/auth endpoints are preserved', () => {
  assert.match(app, /\/api\/auth\/register-self/);
  assert.match(app, /\/api\/access\/register/);
  assert.match(app, /\/api\/access\/status/);
});

let passed=0;
for (let i=0;i<tests.length;i++){
  const [name, fn] = tests[i];
  try { fn(); passed++; console.log(`PASS ${i+1}: ${name}`); }
  catch (e){ console.error(`FAIL ${i+1}: ${name}: ${e.message}`); process.exitCode=1; }
}
if (process.exitCode) process.exit(process.exitCode);
console.log(`\n${passed}/${tests.length} PASS`);
