import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const htmlPath = path.join(root,'public','index.html');
const html = fs.readFileSync(htmlPath,'utf8');
const headers = fs.readFileSync(path.join(root,'public','_headers'),'utf8');

const checks = [];
function ok(name, condition){
  checks.push([name, Boolean(condition)]);
  if(!condition) console.error(`FAIL: ${name}`);
}

const count = (re) => (html.match(re)||[]).length;

ok('single canonical <main> landmark', count(/<main\b/gi) === 1 && html.includes('<main id="acmsMainLandmark">'));
ok('legacy visual .main remains non-landmark div', html.includes('<div class="main">') && !html.includes('<main class="main">'));
ok('Indonesian document language', /<html\b[^>]*\blang="id"/i.test(html));
ok('meta description exists and is non-empty', /<meta\b[^>]*name="description"[^>]*content="[^"]{20,}"/i.test(html) || /<meta\b[^>]*content="[^"]{20,}"[^>]*name="description"/i.test(html));
ok('canonical URL points to canonical Worker root', html.includes('<link href="https://acms-companion-neon-preview.acmsreports.workers.dev/" rel="canonical"/>'));
ok('no meta refresh remains in ACMS source', !/<meta\b[^>]*http-equiv=["']?refresh/i.test(html));
ok('registration form has accessible name', html.includes('<form aria-labelledby="registrationTitle" autocomplete="on" class="auth-card access-registration-card" id="registrationForm">') && html.includes('<h1 id="registrationTitle">Daftar Arbor Vitae</h1>'));
ok('login form has accessible name', html.includes('<form aria-labelledby="loginAppName" autocomplete="on" class="auth-card" id="loginForm">'));
ok('payment proof form has accessible name', html.includes('<form aria-labelledby="paymentProofStepTitle" class="access-payment-proof-form" id="paymentProofForm">'));
ok('recovery form has accessible name', html.includes('<form aria-labelledby="recoveryPasswordTitle" autocomplete="off" id="recoveryPasswordForm">'));
ok('registration help relationships exist', html.includes('aria-describedby="registrationReferralHelp"') && html.includes('id="registrationReferralHelp"') && (html.match(/aria-describedby="registrationPasswordHelp"/g)||[]).length === 2 && html.includes('id="registrationPasswordHelp"'));
ok('payment upload help relationship exists', html.includes('aria-describedby="paymentProofFileHelp"') && html.includes('id="paymentProofFileHelp"'));
ok('auth/payment errors announce assertively', ['loginError','registrationError','paymentGateError'].every(id => new RegExp(`aria-live="assertive"[^>]*id="${id}"[^>]*role="alert"|id="${id}"[^>]*role="alert"[^>]*aria-live="assertive"`).test(html)));
ok('system maintainer readonly media output is named', html.includes('aria-label="Ringkasan konfigurasi media provider" id="systemMaintainerMediaProviderOutput"'));
ok('hidden memory file inputs have explicit names', html.includes('aria-label="Pilih file memori Fifi dan Fafa" hidden id="companionMemoryFile"') && html.includes('aria-label="Pilih file riwayat percakapan Fifi" hidden id="companionConversationImportFile"'));
ok('Stage 4 canonical build identity is present', (html.match(/ACMS-LAUNCH-FINALIZATION-008-STAGE4-20260830/g)||[]).length >= 5);
ok('critical assets remain revalidated, not one-year immutable', /\/assets\/\*\s*\n\s*Cache-Control:\s*public, max-age=0, must-revalidate/.test(headers) && !/max-age=31536000\s*,?\s*immutable/i.test(headers));

// Local HTML refs: href/src values beginning ./ or / must exist locally when they are files.
const refs = [];
for(const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) refs.push(m[1]);
let missing=[];
for(const raw of refs){
  const clean=raw.split('?')[0].split('#')[0];
  if(!clean || /^(https?:|data:|blob:|mailto:|tel:)/i.test(clean)) continue;
  if(clean === '/') continue;
  const rel=clean.startsWith('./')?clean.slice(2):clean.startsWith('/')?clean.slice(1):clean;
  if(!rel || rel.endsWith('/')) continue;
  const fp=path.join(root,'public',rel);
  if(!fs.existsSync(fp)) missing.push(raw);
}
ok('all local HTML asset refs resolve', missing.length===0);
if(missing.length) console.error('Missing refs:',missing);

// Duplicate IDs via regex, sufficient for deterministic source contract.
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const seen=new Set(), dup=[];
for(const id of ids){ if(seen.has(id)) dup.push(id); else seen.add(id); }
ok('no duplicate DOM IDs', dup.length===0);
if(dup.length) console.error('Duplicate IDs:',dup);

const passed=checks.filter(([,v])=>v).length;
for(const [name,v] of checks) console.log(`${v?'PASS':'FAIL'} ${name}`);
console.log(`\n${passed}/${checks.length} PASS`);
if(passed!==checks.length) process.exit(1);
