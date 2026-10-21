import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {handleFocusNotes} from '../worker/focus-notes.js';

const A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002';
test('060 native Focus UI creates and reads encrypted Notes without PIN across browsers, hides another account and preserves legacy ciphertext',async()=>{
 const app=await readFile('public/assets/app.js','utf8'),html=await readFile('public/index.html','utf8');
 const native=app.slice(app.indexOf('  class AcmsHybridDataClient'),app.indexOf('  let memorySession'));
 const focusStart=html.indexOf('<section class="tab-panel focus-tab-panel'),focusEnd=html.indexOf('<section class="tab-panel',focusStart+20),modalStart=html.lastIndexOf('<div ',html.indexOf('id="focusNoteModal"')),modalEnd=html.indexOf('</form>',modalStart)+7;
 const setup=`let authSessionEpoch=0,noteServerStatus=null;const state={user:{id:${JSON.stringify(A)}},session:{user:{id:${JSON.stringify(A)}},access_token:${JSON.stringify(A)},expires_at:9999999999}};${native}
 const api=new AcmsHybridDataClient('https://auth.fixture.test','fixture','https://fixture.neon.test/rest/v1');
 window.notices=[];window.ACMS_APP_BRIDGE={getCurrentUser:()=>state.user,isDemoMode:()=>false,selectFocusNotes:query=>api.selectAll('acms_focus_notes',query),restRequest:async(path,options)=>{try{return await api.restRequest(path,options);}catch(error){console.error('Fixture transport cause',error.code,error.message);throw error;}},notify:text=>notices.push(text)};
 window.switchAccount=id=>{authSessionEpoch++;state.user={id};state.session={user:{id},access_token:id,expires_at:9999999999};window.dispatchEvent(new CustomEvent('acms:session-change',{detail:{userId:id,authenticated:true}}));};
 window.ACMS_PRIVACY={unlock:async()=>false,processResponse:async()=>{throw Object.assign(Error('Historical key absent'),{code:'LEGACY_KEY_UNAVAILABLE'});}};`;
 const rows=new Map(),objects=new Map(),nativeFetch=globalThis.fetch;
 const env={AV_CONNECTOR_SESSION_KEY:'ab'.repeat(32),ACMS_NEON_DATA_API_URL:'https://fixture.neon.test/rest/v1',ACMS_USER_ASSETS:{get:async key=>objects.has(key)?{json:async()=>JSON.parse(objects.get(key)),etag:'fixture'}:null,put:async(key,value,options)=>{if(options?.onlyIf?.etagDoesNotMatch==='*'&&objects.has(key))return null;objects.set(key,value);return{etag:'fixture'};}}};
 let revision=0;
 globalThis.fetch=async(input,options={})=>{
  const url=new URL(input);if(url.hostname!=='fixture.neon.test')return nativeFetch(input,options);
  const owner=new Headers(options.headers).get('Authorization').slice(7),method=options.method||'GET';
  let found=[...rows.values()].filter(row=>row.user_id===owner);
  for(const field of ['id','updated_at'])if(url.searchParams.has(field))found=found.filter(row=>row[field]===url.searchParams.get(field).slice(3));
  if(url.searchParams.has('content_cipher'))found=found.filter(row=>row.content_cipher?.startsWith('sv2.'));
  if(method==='GET')return Response.json(found.slice(0,Number(url.searchParams.get('limit')||500)));
  if(method==='POST'){const input=JSON.parse(options.body);if(input.some(row=>rows.has(row.id)))return Response.json({}, {status:409});found=input.map(row=>({...row,updated_at:new Date(1800000000000+(++revision)*1000).toISOString()}));for(const row of found)rows.set(row.id,row);}
  if(method==='PATCH'){found=found.map(row=>({...row,...JSON.parse(options.body),updated_at:new Date(1800000000000+(++revision)*1000).toISOString()}));for(const row of found)rows.set(row.id,row);}
  if(method==='DELETE')for(const row of found)rows.delete(row.id);
  return Response.json(found);
 };
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://'+req.headers.host);
   if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><style>.hidden{display:none!important}.modal-overlay{position:fixed;inset:0;background:white;z-index:10}</style><div id="appView">'+html.slice(focusStart,focusEnd)+'</div>'+html.slice(modalStart,modalEnd)+'</div><script src="/setup.js"></script><script src="/assets/focus-board.js"></script>');}
   if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
   if(url.pathname==='/api/focus-notes'){
    const parts=[];for await(const part of req)parts.push(part);
    const request=new Request(url,{method:req.method,headers:req.headers,body:Buffer.concat(parts)});
    const response=await handleFocusNotes(request,env,{authenticate:async r=>({user:{id:r.headers.get('Authorization')?.slice(7)}}),dispatch:async()=>Response.json({access:{allowed:true}})});
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
   }
   if(url.pathname==='/assets/focus-board.js'){res.setHeader('Content-Type','text/javascript');return res.end(await readFile('public/assets/focus-board.js'));}
   res.writeHead(404);res.end();
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;env.AV_CONNECTOR_ORIGIN=base;env.AV_CONNECTOR_DEV='true';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const first=await browser.newPage();first.on('pageerror',error=>console.log('Fixture page error:',error.message));first.on('console',message=>{if(message.type()==='error')console.log('Fixture console:',message.text());});await first.goto(base);
  await first.locator('#addFocusNoteButton').click();await first.locator('#focusNoteTitle').fill('Private title');await first.locator('#focusNoteContent').fill('Saved without PIN');await first.locator('#saveFocusNoteButton').click();
  await first.waitForFunction(()=>notices.length>0);assert.ok((await first.evaluate(()=>notices)).includes('Catatan berhasil disimpan.'),JSON.stringify(await first.evaluate(()=>notices)));
  assert.match(await first.locator('#focusNotesGrid').textContent(),/Saved without PIN/);assert.ok([...rows.values()][0].content_cipher.startsWith('sv2.'));assert.ok(!JSON.stringify([...objects.values()]).includes('Saved without PIN'));
  const isolated=await browser.newContext(),second=await isolated.newPage();await second.goto(base);await second.waitForFunction(()=>document.querySelector('#focusNotesGrid').textContent.includes('Saved without PIN'));
  const note=await second.evaluate(async()=>{const note=(await ACMSFocusBoard.listNotes())[0];return (await ACMSFocusBoard.updateNoteCanonical({note_id:note.id,content:'Updated on device two'})).note;});assert.equal(note.content,'Updated on device two');
  await second.evaluate(id=>switchAccount(id),B);await second.waitForFunction(()=>!document.querySelector('#focusNotesGrid').textContent.includes('Updated on device two'));assert.equal((await second.evaluate(()=>ACMSFocusBoard.listNotes())).length,0);
  rows.set('30000000-0000-4000-8000-000000000003',{id:'30000000-0000-4000-8000-000000000003',user_id:A,title:'',content:'••••••',content_cipher:'v1.original.cipher',title_cipher:'v1.original.title',updated_at:new Date().toISOString()});
  await first.reload();await first.waitForFunction(()=>document.querySelector('#focusNotesGrid').textContent.includes('Catatan lama terenkripsi'));assert.equal(rows.get('30000000-0000-4000-8000-000000000003').content_cipher,'v1.original.cipher');
  assert.equal((await first.evaluate(()=>ACMSFocusBoard.createNoteCanonical({content:'New beside locked legacy'}))).note.content,'New beside locked legacy');
  await isolated.close();
 }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));globalThis.fetch=nativeFetch;}
});
