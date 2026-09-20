import assert from "node:assert/strict";
import fs from "node:fs";

const read=(path)=>fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const html=read("public/index.html");
const personalization=read("public/assets/personalization-hotfix7g.js");
const logoCache=read("public/assets/login-logo-cache.js");

let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("Login presents Arbor Vitae as the global identity",()=>{
  const login=html.slice(html.indexOf('id="loginView"'),html.indexOf('id="registrationView"'));
  assert.match(login,/id="loginAppName">Arbor Vitae</);
  assert.match(login,/arbor-vitae-founder-20260917-640\.webp/);
  assert.doesNotMatch(login,/ACMS Personalized Treasury/);
  assert.match(login,/Masuk untuk melanjutkan ke layanan Arbor Vitae Anda/);
});

test("Registration presents Arbor Vitae as the ecosystem account identity",()=>{
  const registration=html.slice(html.indexOf('id="registrationView"'),html.indexOf('id="paymentGateView"'));
  assert.match(registration,/id="registrationTitle">Daftar Arbor Vitae</);
  assert.match(registration,/Auth Arbor Vitae/);
  assert.match(registration,/id="registrationButton"[^>]*>Buat Akun Arbor Vitae</);
  assert.doesNotMatch(registration,/placeholder="HCMS-/);
  assert.match(registration,/kode referral Arbor Vitae/i);
});

test("Forgot-password surface presents Arbor Vitae identity",()=>{
  const forgot=html.slice(html.indexOf('id="forgotPasswordView"'),html.indexOf('id="appView"'));
  assert.match(forgot,/forgot-password-kicker">Arbor Vitae/);
  assert.match(forgot,/Logo Arbor Vitae/);
});

test("Personalization no longer overwrites the global login identity with ACMS branding",()=>{
  assert.match(personalization,/applyText\("loginAppName", "Arbor Vitae"\)/);
  assert.match(personalization,/applyText\("loginAppSubtitle", "Ekosistem ACMS, Learning, dan Student Tools"\)/);
  assert.doesNotMatch(personalization,/\["loginBrandLogo", "configBrandLogo"\]/);
});

test("Legacy login-logo cache remains packaged but has no auth brand target",()=>{
  assert.match(logoCache,/const DEFAULT_LOGO = '.\/assets\/logos\/acms-founder-finance-tree-20260917-640\.webp'/);
  const login=html.slice(html.indexOf('id="loginView"'),html.indexOf('id="registrationView"'));
  assert.doesNotMatch(login,/id="loginBrandLogo"/);
});

test("Optimized Arbor Vitae auth asset is packaged",()=>{
  assert.equal(fs.existsSync(new URL("../public/assets/logos/arbor-vitae-founder-20260917-640.webp",import.meta.url)),true);
  const bytes=fs.statSync(new URL("../public/assets/logos/arbor-vitae-founder-20260917-640.webp",import.meta.url)).size;
  assert.ok(bytes<150*1024,`optimized logo too large: ${bytes}`);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-AUTH-IDENTITY-003: ${pass}/6 PASS`);
