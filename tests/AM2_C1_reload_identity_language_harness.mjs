import fs from 'node:fs';
import assert from 'node:assert/strict';

const app=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const personalization=fs.readFileSync(new URL('../public/assets/personalization-hotfix7g.js',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');

const reloadStart=app.indexOf('async function performFullReload()');
const reloadEnd=app.indexOf('async function syncCurrentData()',reloadStart);
assert.ok(reloadStart>0&&reloadEnd>reloadStart,'performFullReload must exist');
const reloadBlock=app.slice(reloadStart,reloadEnd);
assert.match(reloadBlock,/\/api\/app-hard-refresh/);
assert.match(reloadBlock,/cache:\"no-store\"/);
assert.match(reloadBlock,/window\.location\.reload\(\)/);
assert.doesNotMatch(reloadBlock,/localStorage\.(?:clear|removeItem)/);
assert.doesNotMatch(reloadBlock,/sessionStorage\.(?:clear|removeItem)/);

assert.match(worker,/url\.pathname === \"\/api\/app-hard-refresh\"/);
assert.match(worker,/Clear-Site-Data\":\"\\\"cache\\\"\"/);
assert.doesNotMatch(worker,/Clear-Site-Data\":\"\\\"(?:cookies|storage|executionContexts)/);

assert.match(personalization,/IDENTITY_SESSION_CACHE_VERSION = \"v1\"/);
assert.match(personalization,/identity-cache:\$\{IDENTITY_SESSION_CACHE_VERSION\}:\$\{safeUserId\}/);
assert.match(personalization,/sessionStorage\.setItem\(key, JSON\.stringify\(safe\)\)/);
assert.match(personalization,/const cachedIdentity = readIdentitySessionCache\(userId\)/);
assert.match(personalization,/writeIdentitySessionCache\(state\.userBranding, userId\)/);
assert.match(personalization,/if \(cached\) state\.userBranding = \{ \.\.\.state\.userBranding, \.\.\.cached \}/);

const visibleIndex=index.replace(/<[^>]+>/g,' ');
assert.match(visibleIndex,/Muat ulang/);
assert.match(visibleIndex,/pemuatan ulang menyeluruh dan menyegarkan cache aplikasi tanpa menghapus identitas atau data tersimpan/);
assert.match(visibleIndex,/Pomodoro/);
assert.doesNotMatch(visibleIndex,/Podomoro/);
assert.match(visibleIndex,/Antarperiode/);
assert.doesNotMatch(visibleIndex,/Buat Kata Sandi Anda/);
assert.doesNotMatch(visibleIndex,/Tautan Tidak Dapat Digunakan/);
assert.doesNotMatch(visibleIndex,/Latar Belakang Website/);
assert.doesNotMatch(visibleIndex,/immersive/);

const maintainerStart=index.indexOf('id="aiMaintainerPanel"');
const maintainerEnd=index.indexOf('id="privacyStatusPanel"',maintainerStart);
assert.ok(maintainerStart>0&&maintainerEnd>maintainerStart);
const maintainerVisible=index.slice(maintainerStart,maintainerEnd).replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&');
assert.match(maintainerVisible,/System Maintainer/);
assert.match(maintainerVisible,/ONLY FOR ADMINISTRATOR\./);
assert.doesNotMatch(maintainerVisible,/\bAI\b|Gemini|\bprovider\b|UUID|Founder ID/i);

assert.match(index,/app\.js\?v=auth-corr-01-session-provisioning-integrity/);
for(const file of ['personalization-hotfix7g.js','ai-maintainer-companion-map.js','app-display-mode.js']){
  assert.ok(index.includes(`${file}?v=am2-c1-hard-refresh-identity-language`),`${file} must retain the C1 cache-bust contract`);
}

console.log(JSON.stringify({ok:true,hard_reload_cache_only:true,identity_session_fallback:true,indonesian_ui_corrective:true,maintainer_visible_ai_free:true},null,2));
