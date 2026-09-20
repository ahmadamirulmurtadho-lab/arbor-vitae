import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const html=read('public/index.html'), worker=read('worker/index.js'), sw=read('public/service-worker.js');
const pkg=JSON.parse(read('package.json')), manifest=JSON.parse(read('DEPLOY_MANIFEST.json'));
const BUILD='ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910';
let pass=0;
function t(name,fn){try{fn();pass++;console.log(`PASS ${String(pass).padStart(2,'0')} ${name}`);}catch(e){console.error(`FAIL ${name}\n${e.stack||e}`);process.exitCode=1;}}

t('final RC identity synchronized across HTML Worker and service worker',()=>{for(const s of [html,worker,sw])assert.ok(s.includes(BUILD));});
t('version endpoint reports Marathon 013',()=>assert.match(worker,/build_id:ACMS_BUILD_ID,work_package:"MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS"/));
t('manifest identifies 014A corrective and exact accepted Final 013 parent',()=>{assert.equal(manifest.status,'CORRECTIVE_RC1_NOT_DEPLOYED');assert.equal(manifest.direct_parent_sha256,'f8e7d1f300c0294171d85d18b3e74f4e5965d58d0745736bf28075fe382f2ce9');});
t('dependency override is explicitly absent',()=>{assert.equal(manifest.forced_dependency_override_used,false);assert.equal(pkg.overrides,undefined);});
t('package.json remains exact Stage D dependency definition',()=>assert.equal(hash('package.json'),'a7281cdbcbee912c5244b761333b47f4fd041953b0db4487e65013f14f39e2f8'));
t('package-lock.json remains exact Stage D dependency graph',()=>assert.equal(hash('package-lock.json'),'6648333e3b4cbb00d88d4b817e9159f92e893c399f0bcfe79e1a09f7ac6a727d'));
t('013A Camera/Gallery marker remains',()=>assert.match(read('public/assets/companion-ephemeral-media.js'),/MEDIA-GALLERY-013A/));
t('013B Voice preference marker remains',()=>assert.match(read('public/assets/companion-ephemeral-media.js'),/VOICE-TRANSCRIPT-PREFERENCE-013B/));
t('013C Persona Import marker remains',()=>assert.match(read('public/assets/companion-memory-importer.js'),/mem-canon-import-013c/i));
t('013D Native Persona marker remains',()=>assert.match(read('public/assets/companion-chat-personas.js'),/comp-persona-013d-native-identity-v1/));
t('no deployment is claimed for 014A candidate',()=>{assert.equal(manifest.deployment_performed,false);assert.equal(manifest.runtime_post_deploy_qa,'NOT_RUN_NOT_DEPLOYED');});

console.log(`MEDIA-VOICE-IMPORT-013 inherited under 014A harness: ${pass}/${pass} PASS`);
if(process.exitCode)process.exit(process.exitCode);
