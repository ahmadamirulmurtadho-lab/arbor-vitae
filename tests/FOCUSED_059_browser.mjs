import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const root=path.resolve('public'),html=await readFile(path.join(root,'index.html'),'utf8');
const A='10000000-0000-4000-8000-000000000001';
const setup=`
window.owner='${A}';window.calls=[];window.notices=[];window.failPeriod=false;window.periodStart='2026-10-01';window.pausePeriod=null;window.periodGate=null;
window.setView=id=>{for(const name of ['launcherView','appView','loginView','learningWorkspaceView','registrationView']){const el=document.getElementById(name);el.hidden=name!==id;el.classList.toggle('hidden',name!==id);}};
const statuses=[{id:'ideal',system_key:'ideal',label:'Ideal',color:'green'},{id:'not',label:'Tidak ideal',color:'rose'}];
const characters=['Produktif','Kebutuhan Rutin','Konsumtif','Impulsif','Darurat'].map((label,i)=>({id:String(i),label,color:'blue'}));
const select=async(table)=>{calls.push(table);if(table==='acms_transaction_classifications'&&periodGate)await periodGate;if(failPeriod&&table==='acms_transaction_classifications')throw Object.assign(Error('Controlled outage'),{status:503});return table==='acms_planning_statuses'?statuses:table==='acms_spending_characters'?characters:[];};
window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner}),getSnapshot:()=>({accounts:[],categories:[],transactions:[],period:{start:periodStart,end:'2026-10-31'},periods:[]}),renderCurrentTab:()=>{},notify:(message)=>notices.push(message),selectAllMany:qs=>Promise.all(qs.map(q=>select(q.table))),restRequest:async(path,options)=>({data:path.startsWith('rpc/')?{can_reopen:false}:await select(path)}),requestAIMaintainer:(path,options)=>fetch('/fixture'+path,{signal:options?.signal})};
setView(new URL(location.href).searchParams.get('view')||'launcherView');
`;
function wav(){const samples=24000,bytes=Buffer.alloc(44+samples*2);bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(16000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)bytes.writeInt16LE(Math.sin(i*.2)*3000,44+i*2);return bytes;}
async function fixture(run){
 const stats={requests:{},aborted:0};
 const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://'+req.headers.host);
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/data-href=/g,'href=').replace('</body>','<script src="/setup059.js"></script><script src="/assets/arbor-surface.js"></script><script src="/assets/classification-r7-hotfix4.js"></script><script src="/assets/settings-music.js"></script><script src="/assets/arbor-portal.js"></script></body>'));}
  if(url.pathname==='/setup059.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
  if(url.pathname==='/fixture/api/shared-music'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({ok:true,items:[{music_id:'one',title:'One'},{music_id:'two',title:'Two'},{music_id:'three',title:'Three'},{music_id:'stream',title:'Progressive MP3'}],global_default:{kind:'shared',music_id:'one'}}));}
  if(url.pathname==='/fixture/api/shared-music/file'){
   const id=url.searchParams.get('music_id');stats.requests[id]=(stats.requests[id]||0)+1;res.setHeader('Content-Type','audio/wav');res.on('close',()=>{if(!res.writableEnded)stats.aborted++;});
   if(id==='stream'){const data=await readFile(path.join(root,'assets/audio/a-gloomy-day-default.mp3'));res.setHeader('Content-Type','audio/mpeg');res.setHeader('Content-Length',String(data.length));res.write(data.subarray(0,65536));await new Promise(resolve=>setTimeout(resolve,2500));if(!res.destroyed){stats.streamFinished=true;res.end(data.subarray(65536));}return;}
   if(id==='two')await new Promise(resolve=>setTimeout(resolve,1500));if(!res.destroyed)res.end(wav());return;
  }
  const file=path.resolve(root,'.'+url.pathname);if(!file.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{const tab=await browser.newPage({viewport:{width:390,height:844}});await tab.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());await run(tab,'http://127.0.0.1:'+server.address().port,stats);}
 finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}

test('059 Finance does not initialize on portal/Learning, shares concurrent refresh and drops late failures after navigation',{timeout:30000},()=>fixture(async(tab,base)=>{
 await tab.goto(base);await tab.evaluate(()=>dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:owner}})));assert.equal(await tab.evaluate(()=>calls.length),0);
 await tab.evaluate(async()=>{setView('appView');await ACMS_V13.initialize({force:true});});assert.equal(await tab.evaluate(()=>ACMS_V13.isAvailable()),true);
 const state=await tab.evaluate(async()=>{calls.length=0;await Promise.all([ACMS_V13.refreshForCurrentPeriod(),ACMS_V13.refreshForCurrentPeriod(),ACMS_V13.refreshForCurrentPeriod()]);return calls.filter(t=>t==='acms_transaction_classifications').length;});assert.equal(state,1);
 await tab.evaluate(()=>{periodGate=new Promise(resolve=>pausePeriod=resolve);failPeriod=true;window.pendingRefresh=ACMS_V13.refreshForCurrentPeriod();});
 await tab.evaluate(()=>setView('launcherView'));await tab.waitForFunction(()=>document.body.dataset.arborSurface==='portal');
 await tab.evaluate(async()=>{pausePeriod();await pendingRefresh;});assert.equal(await tab.evaluate(()=>notices.length),0);
 await tab.evaluate(()=>{setView('learningWorkspaceView');calls.length=0;dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:owner}}));dispatchEvent(new Event('acms:period-change'));});assert.equal(await tab.evaluate(()=>calls.length),0);
}));

test('059 real browser Audio: pause and latest selection interrupt slow downloads, cached revisit avoids a new request and compact controls remain accessible',{timeout:30000},()=>fixture(async(tab,base,stats)=>{
 await tab.goto(base);await tab.waitForFunction(()=>ACMS_MUSIC.getState().catalogState==='READY'&&ACMS_MUSIC.getState().playing);
 await tab.getByRole('button',{name:'Musik Universal',exact:true}).first().click();
 for(const width of [320,390,768,1366]){await tab.setViewportSize({width,height:844});const rect=await tab.locator('.portal-music-panel').boundingBox();assert.ok(rect.width<=(width<768?330:430));assert.ok(rect.x>=0&&rect.x+rect.width<=width);assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 await tab.setViewportSize({width:390,height:844});await tab.evaluate(()=>void ACMS_MUSIC.selectTrack('shared:two'));await tab.waitForFunction(()=>ACMS_MUSIC.getState().loadingTrack);
 const start=Date.now();await tab.getByRole('button',{name:'Jeda',exact:true}).click();await tab.waitForFunction(()=>ACMS_MUSIC.getState().pausedByUser&&!ACMS_MUSIC.getState().loadingTrack);assert.ok(Date.now()-start<700);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().playing),false);
 await tab.evaluate(()=>{void ACMS_MUSIC.selectTrack('shared:two');});await tab.waitForFunction(()=>ACMS_MUSIC.getState().loadingTrack);await tab.getByRole('button',{name:'Berikutnya',exact:true}).click();await tab.waitForFunction(()=>ACMS_MUSIC.getState().selectedTrackId==='shared:three'&&ACMS_MUSIC.getState().playing);
 await tab.waitForTimeout(1700);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().selectedTrackId),'shared:three');assert.ok(stats.aborted>=1);
 const before=stats.requests.three;await tab.evaluate(async()=>{await ACMS_MUSIC.selectTrack('shared:one');await ACMS_MUSIC.selectTrack('shared:three');});assert.equal(stats.requests.three,before);
 await tab.getByRole('button',{name:'Pengaturan musik',exact:true}).click();await tab.getByRole('checkbox',{name:'Mode acak',exact:true}).check();await tab.keyboard.press('Escape');
 assert.equal(await tab.getByRole('button',{name:'Pengaturan musik'}).locator('path').getAttribute('d'),'M12 5h.01M12 12h.01M12 19h.01');
 await mkdir('/workspace/.cache/focused059-screenshots',{recursive:true});await tab.screenshot({path:'/workspace/.cache/focused059-screenshots/music-390.png'});
 await tab.locator('html').evaluate(el=>el.style.fontSize='200%');assert.equal(await tab.evaluate(()=>document.querySelector('.portal-music-panel').scrollWidth<=document.querySelector('.portal-music-panel').clientWidth),true);
}));

test('059 login paints Anime styling before delayed appearance/runtime scripts; explicit OFF uses Senja and login fields stay usable',{timeout:30000},()=>fixture(async(tab,base)=>{
 await tab.goto(base+'/?view=loginView');
 const initial=await tab.locator('#loginView').evaluate(el=>({anime:el.dataset.loginAnime,bg:getComputedStyle(el).backgroundImage,card:getComputedStyle(document.getElementById('loginForm')).backgroundColor}));
 assert.equal(initial.anime,'masculina');assert.match(initial.bg,/experience-background-founder.*webp/);
 assert.equal(await tab.locator('#loginEmail').isVisible(),true);await tab.locator('#loginEmail').fill('test@example.test');
 await tab.addScriptTag({url:base+'/assets/login-appearance-hotfix7b.js'});await tab.waitForFunction(()=>Boolean(window.ACMSLoginAppearance));await tab.evaluate(()=>ACMSLoginAppearance.setAnime('off'));
 const off=await tab.locator('#loginView').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,image:getComputedStyle(el).backgroundImage}));assert.equal(off.bg,'rgb(239, 229, 216)');assert.equal(off.image,'none');
}));

test('059 Focus Notes recovery dialog uses the original encrypted Vault proof locally and reads the original note without rewriting it',{timeout:30000},()=>fixture(async(tab,base)=>{
 await tab.goto(base+'/?view=appView');await tab.addScriptTag({url:base+'/assets/privacy-vault.js'});
 const recovery=await tab.evaluate(async()=>{
  const enc=new TextEncoder(),b64=buffer=>btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const raw=crypto.getRandomValues(new Uint8Array(32)),dek=crypto.getRandomValues(new Uint8Array(32));
  const key=await crypto.subtle.importKey('raw',dek,'AES-GCM',false,['encrypt','decrypt']),wrap=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
  const encrypt=async(k,text,aad)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),value=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},k,text);return {iv:b64(iv),value:b64(value)};};
  const proof=await encrypt(key,enc.encode('ACMS-VAULT-OK:'+owner),'ACMS|VAULT-VERIFY|v1|'+owner),wrapped=await encrypt(wrap,dek,'ACMS|WRAP-RECOVERY|v1|'+owner);
  window.vaultRecord={user_id:owner,verification_iv:proof.iv,verification_ciphertext:proof.value,recovery_wrap_iv:wrapped.iv,wrapped_dek_recovery:wrapped.value};
  const field=async(name,value)=>{const packed=await encrypt(key,enc.encode(JSON.stringify(value)),'ACMS|OWNER-BLIND|v1|'+owner+'|acms_focus_notes|'+name);return 'v1.'+packed.iv+'.'+packed.value;};
  window.originalNote={id:'original',user_id:owner,title:'',content:'••••••',title_cipher:await field('title','Original preserved note'),content_cipher:await field('content','Existing encrypted contents'),updated_at:'2026-10-21T00:00:00Z'};
  window.rawCalls=[];const api={rawRestRequest:async(path,options)=>{rawCalls.push({path,options});return {data:[vaultRecord]};}};
  ACMS_APP_BRIDGE.unlockLegacyNotes=value=>ACMS_PRIVACY.unlockWithRecoveryKey(api,{id:owner},value);
  const original=ACMS_APP_BRIDGE.restRequest;ACMS_APP_BRIDGE.restRequest=async(path,options)=>{if(path!=='acms_focus_notes')return original(path,options);if(options?.method&&options.method!=='GET')throw Error('Unexpected note mutation');await ACMS_PRIVACY.unlock(api,{id:owner});return {data:await ACMS_PRIVACY.processResponse(path,[originalNote])};};
  return [...raw].map(byte=>byte.toString(16).padStart(2,'0')).join('');
 });
 await tab.addScriptTag({url:base+'/assets/focus-board.js'});await tab.evaluate(()=>ACMSFocusBoard.reload());
 await tab.getByRole('button',{name:'Buka dengan Recovery Key lama',exact:true}).click();await tab.locator('#notesRecoveryKey').fill('0'.repeat(64));await tab.getByRole('button',{name:'Buka catatan',exact:true}).click();
 await tab.getByRole('status').filter({hasText:'Kunci belum dapat membuka catatan.'}).waitFor();assert.equal(await tab.evaluate(()=>ACMS_PRIVACY.isUnlocked()),false);
 await tab.locator('#notesRecoveryKey').fill(recovery);await tab.getByRole('button',{name:'Buka catatan',exact:true}).click();
 await tab.getByRole('heading',{name:'Original preserved note',exact:true}).waitFor();assert.equal(await tab.locator('.focus-note-content').textContent(),'Existing encrypted contents');assert.equal(await tab.locator('#notesRecoveryKey').count(),0);
 const evidence=await tab.evaluate(()=>({calls:rawCalls,note:originalNote,storage:[...Object.values(localStorage),...Object.values(sessionStorage)]}));
 assert.ok(evidence.note.content_cipher.startsWith('v1.'));assert.ok(!JSON.stringify(evidence.calls).includes(recovery));assert.ok(!JSON.stringify(evidence.storage).includes(recovery));
}));

test('059 pressing Play after autoplay denial executes one user action instead of the gesture handler cancelling it',{timeout:30000},()=>fixture(async(tab,base)=>{
 await tab.addInitScript(()=>{const original=HTMLMediaElement.prototype.play;let first=true;HTMLMediaElement.prototype.play=function(){if(first){first=false;return Promise.reject(new DOMException('Controlled autoplay denial','NotAllowedError'));}return original.call(this);};});
 await tab.goto(base);await tab.waitForFunction(()=>ACMS_MUSIC.getState().waitingForGesture);
 await tab.evaluate(()=>document.querySelector('.portal-music-toggle').click());
 await tab.getByRole('button',{name:'Putar',exact:true}).click();await tab.waitForFunction(()=>ACMS_MUSIC.getState().playing&&!ACMS_MUSIC.getState().pausedByUser);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().waitingForGesture),false);
}));

test('059 authorized MP3 starts before the response finishes and a repeated session event does not restart its active stream',{timeout:30000},()=>fixture(async(tab,base,stats)=>{
 await tab.addInitScript(()=>{const NativeAudio=Audio;window.Audio=function(...args){const audio=new NativeAudio(...args);window.audioProbe=audio;return audio;};});
 await tab.goto(base);await tab.waitForFunction(()=>ACMS_MUSIC.getState().playing);
 await tab.evaluate(()=>void ACMS_MUSIC.selectTrack('shared:stream'));await tab.waitForFunction(()=>ACMS_MUSIC.getState().selectedTrackId==='shared:stream'&&audioProbe.currentTime>.05&&!audioProbe.paused);assert.notEqual(stats.streamFinished,true,'Native audio time advances before full download');
 await tab.evaluate(()=>dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:owner}})));assert.equal(stats.requests.stream,1);
 await tab.waitForFunction(()=>ACMS_MUSIC.getState().playing);await tab.evaluate(()=>ACMS_MUSIC.togglePlayback());assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().playing),false);
 await tab.evaluate(()=>void ACMS_MUSIC.togglePlayback());await tab.waitForFunction(()=>audioProbe.currentTime>.05&&!audioProbe.paused);assert.equal(stats.requests.stream,2,'An interrupted progressive source is fetched again safely');
 await tab.waitForTimeout(2800);assert.equal(stats.streamFinished,true);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().playbackError),'');
 await tab.evaluate(()=>ACMS_MUSIC.selectTrack('shared:one'));await tab.waitForFunction(()=>ACMS_MUSIC.getState().playing&&ACMS_MUSIC.getState().selectedTrackId==='shared:one');
 await tab.evaluate(()=>ACMS_MUSIC.selectTrack('shared:stream'));assert.equal(stats.requests.stream,2,'A fully received MP3 reuses the bounded account cache');
}));
