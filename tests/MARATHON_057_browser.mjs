import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {fixture as connectorFixture,grant,USER_A,jwt} from './AI_CONNECTOR_001_helpers.mjs';
import {handleConnector} from '../worker/connector/index.js';

const publicRoot=path.resolve('public'),index=await readFile(path.join(publicRoot,'index.html'),'utf8'),app=await readFile(path.join(publicRoot,'assets/app.js'),'utf8');
function section(id){const start=index.lastIndexOf('<section',index.indexOf('id="'+id+'"')),tags=/<\/?section\b[^>]*>/g;tags.lastIndex=start;let depth=0,match;while((match=tags.exec(index))){depth+=match[0].startsWith('</')?-1:1;if(depth===0)return index.slice(start,tags.lastIndex);}throw Error('Missing section '+id);}
function sourceFunction(name){const match=app.match(new RegExp('  function '+name+'\\([^]*?\\n  \\}'));if(!match)throw Error(name);return match[0];}
const homeSetup=`const el=id=>document.getElementById(id);window.owner='fixture-a';const state={user:{id:owner,email:'account.with.a.long.name.for.responsive.fixture@example.test'},access:{allowed:true,administrator:true,services:{learning:{allowed:false}}},learningBlockId:'block-a',learningCatalog:{blocks:[{id:'block-a',name:'Foundation Medicine I',subjects:[{id:'one',name:'Bismillah'},{id:'two',name:'Kelas kedua'}]},{id:'block-b',name:'Foundation Medicine II',subjects:[{id:'one',name:'Bismillah blok kedua'}]}]}};window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner})};window.ACMSLoginAppearance={getCurrent:()=>({anime:'feminina'})};const currentLearningBlock=()=>state.learningCatalog.blocks.find(x=>x.id===state.learningBlockId);const readLearningBlockPreference=()=>null;const syncEncephalonAdminPanel=()=>{};window.__opened=[];const setLearningSection=section=>{window.__opened.push(section);el('learningWorkspaceView').dataset.learningSection=section;document.querySelector('.learning-rg-hero').hidden=section!=='home';};window.ArborLessons={open:ctx=>window.__lesson=ctx};${sourceFunction('syncLearningContextLabels')} ${sourceFunction('renderLearningIdentity')} ${sourceFunction('renderLearningCatalog')} el('loginView')?.classList.add('hidden');el('learningWorkspaceView').classList.remove('hidden');renderLearningIdentity();renderLearningCatalog();el('learningSearchInput').oninput=renderLearningCatalog;el('learningBlockSelect').onchange=()=>{state.learningBlockId=el('learningBlockSelect').value;renderLearningCatalog();};document.querySelectorAll('[data-learning-section]').forEach(button=>button.onclick=()=>setLearningSection(button.dataset.learningSection));window.fixtureRole=admin=>{state.access.administrator=admin;renderLearningIdentity();};`;
async function fixture(kind,run){
 const setup=kind==='home'?homeSetup:`window.owner='fixture-a';window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner}),isDemoMode:()=>false};localStorage.setItem('acms.focus.pomodoro.state.v1',JSON.stringify({legacy:'retain me'}));`;
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://'+req.headers.host);
  if(url.pathname==='/'){
   res.setHeader('Content-Type','text/html');
   const markup=kind==='home'?section('learningWorkspaceView').replace('arbor-launcher-screen hidden','arbor-launcher-screen'):'<span id="pomodoroTime"></span><button id="pomodoroStartPauseButton"></button>';
   const styles=kind==='home'?['styles.css','arbor-learning-dashboard.css','arbor-lessons.css']:[];
   const scripts=kind==='home'?['arbor-surface.js','anime-runtime-loader-hotfix7b.js']:['arbor-calendar-schedule.js','focus-calendar.js','focus-pomodoro.js'];
   return res.end('<!doctype html><html data-acms-theme="feminina"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>.hidden,[hidden]{display:none!important}body{margin:0}</style>'+styles.map(name=>'<link rel="stylesheet" href="/assets/'+name+'">').join('')+'</head><body>'+markup+'<script src="/setup.js"></script>'+scripts.map(name=>'<script src="/assets/'+name+'"></script>').join('')+'</body></html>');
  }
  if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
  const file=path.resolve(publicRoot,'.'+url.pathname);if(!file.startsWith(publicRoot+path.sep))throw Error();
  res.setHeader('Content-Type',file.endsWith('.css')?'text/css':/\.(m?js)$/.test(file)?'text/javascript':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webp')?'image/webp':file.endsWith('.png')?'image/png':'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{await run(await browser.newPage(),`http://127.0.0.1:${server.address().port}`,browser);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}

test('Learning Home uses real components, one shortcut, reachable original modules, readable account/header and no Finance anime loads',async()=>fixture('home',async(tab,base)=>{
 const requests=[],errors=[];tab.on('request',request=>requests.push(request.url()));tab.on('pageerror',error=>errors.push(error.message));await tab.goto(base);
 const screenshots=path.join(process.env.ARBOR_EVIDENCE_DIR||os.tmpdir(),'marathon057-screenshots');await mkdir(screenshots,{recursive:true});
 for(const width of [320,360,390,430,768,1024,1366]){
  await tab.setViewportSize({width,height:920});await tab.screenshot({path:path.join(screenshots,'home-'+width+'.png'),fullPage:true});
  assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await tab.locator('.learning-rg-quick-grid button').count(),1);assert.equal(await tab.locator('.learning-rg-quick-grid button').textContent(),'NeuroMetric');
  const hero=await tab.locator('.learning-rg-hero').boundingBox(),search=await tab.locator('#learningSearchInput').boundingBox(),avatar=await tab.locator('#learningCharacterButton').boundingBox();assert.ok(search.width>100&&search.x>=hero.x&&search.x+search.width<=hero.x+hero.width);assert.ok(avatar.width>=44&&avatar.height>=44);
  assert.ok(await tab.locator('#learningSubjectGrid .learning-subject-icon img').first().evaluate(img=>img.complete&&img.naturalWidth>0));
 }
 assert.equal(await tab.locator('#learningAccessBadge').textContent(),'Administrator');await tab.evaluate(()=>fixtureRole(false));assert.equal(await tab.locator('#learningAccessBadge').textContent(),'Akses aktif');
 await tab.locator('#learningSearchInput').fill('kedua');assert.equal(await tab.locator('.learning-subject-button').count(),1);await tab.locator('#learningSearchInput').fill('');
 await tab.locator('#learningBlockSelect').selectOption('block-b');await tab.locator('.learning-subject-button').click();assert.equal(await tab.evaluate(()=>__lesson.blockId),'block-b');assert.equal(await tab.evaluate(()=>__lesson.subjectId),'one');
 await tab.evaluate(()=>{document.querySelector('.learning-rg-hero').hidden=false;});
 for(const [id,section]of [['learningMenuEncephalon','encephalon'],['learningMenuArea17','area17'],['learningMenuNeuroScribe','neuroscribe'],['learningMenuThalamus','thalamus']]){await tab.locator('#'+id).click();assert.equal(await tab.evaluate(()=>__opened.at(-1)),section);}
 assert.equal(requests.some(url=>/assets\/anime\/(?:feminina|masculina)\//.test(url)),false);assert.equal(requests.some(url=>/anime-package-r7b|anime-controller-hotfix/.test(url)),false);assert.equal(errors.length,0,errors.join('\n'));
}));

test('native encrypted recurring calendar, Jakarta time, real delivery history and account-scoped focus survive reload without touching legacy keys',async()=>fixture('native',async(tab,base)=>{
 await tab.clock.install({time:new Date('2030-10-20T00:00:00Z')});await tab.goto(base);
 const result=await tab.evaluate(async()=>{
  const calendar=ACMSFocusCalendar,created=await calendar.createEventCanonical({title:'Private recurring fixture',note:'Do not leak ciphertext',location:'Ruang belajar',related_note_id:'note-one',date:'2030-10-21',start_time:'09:00',end_time:'10:00',time_zone:'Asia/Jakarta',alarm_enabled:true,schedule_type:'alarm',recurrence:{frequency:'weekly',interval:1,weekdays:[1],until:'2030-11-18'},mutation_id:'calendar_057'});
  const records=await calendar.getEventsInRange({start:'2030-10-20',end:'2030-11-20'});await calendar.markAlarmFired(records[0].id);await calendar.markAlarmStopped(records[0].id);const history=await calendar.getAlarmHistory();
  const snoozed=await calendar.snoozeAlarm({event_id:records[0].id,minutes:5});const pending=await calendar.pendingReminders();
  ACMSFocusPomodoro.configure({focusMinutes:5,shortMinutes:2});ACMSFocusPomodoro.start();
  return {created,records,history,snoozed,pending,timer:ACMSFocusPomodoro.getState(),legacy:localStorage.getItem('acms.focus.pomodoro.state.v1')};
 });
 assert.equal(result.records.length,5);assert.equal(result.records[0].alarmAt,Date.parse('2030-10-21T02:00:00Z'));assert.equal(result.records[0].location,'Ruang belajar');assert.equal(result.history.length,1);assert.equal(result.history[0].id,result.records[0].id);assert.ok(result.pending.some(row=>row.id===result.records[0].id&&row.dueAt===result.snoozed.snoozed_until));assert.ok(result.timer.running);assert.ok(result.legacy.includes('retain me'));
 const stored=await tab.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('ACMS_COMPANION_CALENDAR_V1');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});return new Promise(resolve=>{const r=db.transaction('events').objectStore('events').getAll();r.onsuccess=()=>{db.close();resolve(JSON.stringify(r.result));};});});assert.ok(!stored.includes('Private recurring fixture'));assert.ok(!stored.includes('Ruang belajar'));
 await tab.evaluate(()=>{owner='fixture-b';dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:owner}}));});assert.equal(await tab.evaluate(()=>ACMSFocusPomodoro.getState().running),false);assert.equal(await tab.evaluate(async()=>(await ACMSFocusCalendar.getEventsInRange({start:'2030-10-20',end:'2030-11-20'})).length),0);
 await tab.clock.fastForward(6*60*1000);await tab.evaluate(()=>{owner='fixture-a';dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:owner}}));});assert.equal(await tab.evaluate(()=>ACMSFocusPomodoro.getHistory().length),1);
 await tab.reload();assert.equal(await tab.evaluate(()=>ACMSFocusPomodoro.getHistory().length),1);assert.equal(await tab.evaluate(async()=>(await ACMSFocusCalendar.getEventsInRange({start:'2030-10-20',end:'2030-11-20'})).length),5);assert.ok(await tab.evaluate(()=>localStorage.getItem('acms.focus.pomodoro.state.v1').includes('retain me')));
}));

test('calendar first-use concurrency keeps one encryption key and rejects changed idempotent payloads after reload',async()=>fixture('native',async(tab,base)=>{
 await tab.goto(base);
 const input={title:'Concurrent encrypted calendar A',date:'2030-10-21',mutation_id:'native_calendar_idempotent_057'};
 const saved=await tab.evaluate(async input=>{
  const [first,second]=await Promise.all([ACMSFocusCalendar.createEventCanonical(input),ACMSFocusCalendar.createEventCanonical({...input,title:'Concurrent encrypted calendar B',mutation_id:'native_calendar_second_057'})]);
  let changed=false;try{await ACMSFocusCalendar.createEventCanonical({...input,title:'Different payload'});}catch(error){changed=error.code==='IDEMPOTENCY_CONFLICT';}
  return {first,second,changed};
 },input);
 assert.equal(saved.changed,true);assert.notEqual(saved.first.id,saved.second.id);
 await tab.reload();
 const result=await tab.evaluate(async input=>{
  const duplicate=await ACMSFocusCalendar.createEventCanonical(input),rows=await ACMSFocusCalendar.getEventsInRange({start:'2030-10-21',end:'2030-10-21'});
  let changed=false,invalid=false;
  try{await ACMSFocusCalendar.createEventCanonical({...input,title:'Changed after reload'});}catch(error){changed=error.code==='IDEMPOTENCY_CONFLICT';}
  try{await ACMSFocusCalendar.createEventCanonical({title:'Invalid repeat',date:'2030-10-21',recurrence:{frequency:'daily',until:'2030-10-20'}});}catch(error){invalid=error.code==='INVALID_ARGUMENT';}
  return {duplicate,rows,changed,invalid};
 },input);
 assert.equal(result.duplicate.id,saved.first.id);assert.equal(result.duplicate.duplicate,true);assert.equal(result.rows.length,2);assert.ok(result.rows.every(row=>!row.decryption_failed));assert.equal(result.changed,true);assert.equal(result.invalid,true);
}));

test('GPT productivity pairing and reviewed execution run through the real coordinator, work across tabs, and never repeat the saved calendar item',async()=>{
 const f=connectorFixture(),handler=request=>handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async()=>Response.json({ok:true,access:{allowed:true}})}),g=await grant(handler,USER_A,'arbor:read productivity:read productivity:write');
 const tool=async(name,args)=>{const r=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));const value=await r.json();return value.result?.structuredContent?.data;};
 const pair=await tool('arbor_pair_productivity_device',{allow_write:true,request_id:'browser_pair_057'});
 const setup=`window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:${JSON.stringify(USER_A)}}),isDemoMode:()=>false,requestThalamus:async(path,options)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)});const data=await r.json();if(!r.ok)throw Error(data.error||'fixture error');return data;}};`;
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://'+req.headers.host);
  if(url.pathname.startsWith('/oauth/device/')){const chunks=[];for await(const chunk of req)chunks.push(chunk);const result=await handler(new Request('https://arbor.test'+url.pathname,{method:'POST',headers:{Origin:'https://arbor.test',Authorization:'Bearer '+jwt(USER_A),'Content-Type':'application/json'},body:Buffer.concat(chunks)}));res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()));}
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><script src="/setup.js"></script><script src="/assets/arbor-calendar-schedule.js"></script><script src="/assets/focus-calendar.js"></script><script type="module" src="/assets/ai-connector-productivity.js"></script>');}
  if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
  const file=path.resolve(publicRoot,'.'+url.pathname);if(!file.startsWith(publicRoot+path.sep))throw Error();res.setHeader('Content-Type','text/javascript');res.end(await readFile(file));
 }catch{res.writeHead(500);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext(),tab=await context.newPage();await tab.goto(base+'/#ai-study-device='+pair.device_id);await tab.getByRole('button',{name:'Muat permintaan',exact:true}).click();await tab.getByRole('checkbox').nth(0).check();await tab.getByRole('checkbox').nth(1).check();await tab.getByRole('textbox',{name:'Ketik SETUJU untuk menyetujui permintaan'}).fill('SETUJU');await tab.getByRole('button',{name:'Setujui permintaan ini',exact:true}).click();await tab.getByRole('status').filter({hasText:'Perangkat terhubung.'}).waitFor();
  const args={device_id:pair.device_id,input:{title:'Cross-tab native review fixture',date:'2030-10-21',start_time:'09:00',time_zone:'Asia/Jakarta'},request_id:'browser_calendar_create_057'},prepared=await tool('arbor_calendar_create',args);assert.equal(prepared.state,'pending');
  const operation=await context.newPage();await operation.goto(base+'/#ai-study-operation='+prepared.operation_id);await operation.getByRole('button',{name:'Muat permintaan',exact:true}).click();await operation.getByRole('status').filter({hasText:'Periksa tindakan dan akun.'}).waitFor();await operation.getByRole('textbox',{name:'Ketik SETUJU untuk menyetujui permintaan'}).fill('SETUJU');await operation.getByRole('button',{name:'Setujui permintaan ini',exact:true}).click();await operation.getByRole('status').filter({hasText:'Operasi native selesai.'}).waitFor();
  assert.equal((await tool('arbor_calendar_create',args)).state,'complete');assert.equal(await operation.evaluate(async()=>(await ACMSFocusCalendar.getEventsInRange({start:'2030-10-21',end:'2030-10-21'})).length),1);
  await operation.reload();await operation.getByRole('button',{name:'Muat permintaan',exact:true}).click();await operation.getByRole('status').filter({hasText:'tindakan tidak diulang'}).waitFor();assert.equal(await operation.evaluate(async()=>(await ACMSFocusCalendar.getEventsInRange({start:'2030-10-21',end:'2030-10-21'})).length),1);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
