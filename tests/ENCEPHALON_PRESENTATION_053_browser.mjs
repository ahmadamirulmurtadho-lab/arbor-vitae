import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {lessonFixture,founder} from './helpers/lesson-fixture.mjs';
import {handleLibraryPresentation} from '../worker/learning-library-presentation.js';
import {handleLearningConsent} from '../worker/learning-consent.js';
import {inspectPdfHealth} from '../worker/learning-library-health.js';

const root=path.resolve('public'),html=await readFile(path.join(root,'index.html'),'utf8');
const start=html.indexOf('<section class="arbor-learning-panel hidden" data-learning-panel="encephalon"');
const shell=html.slice(start,html.indexOf('<section class="arbor-learning-panel hidden" data-learning-panel="lesson"',start)).replace('arbor-learning-panel hidden','arbor-learning-panel');
const labels=Array.from({length:35},(_,i)=>({id:'label-'+i,name:i===0?'Anatomi':i===1?'English':i===34?'Zoologi terakhir':'Kategori '+String(i).padStart(2,'0')}));
const books=Array.from({length:3},(_,i)=>({id:'00000000-0000-4000-8000-00000000000'+(i+1),title:i===0?'Fixture Anatomi dan Fisiologi':'Fixture Referensi '+i,author_text:'Penulis fixture',edition:'Edisi fixture',cover_version:0,updated_at:'2026-10-20T00:00:00Z',can_edit:true,labels:i===0?labels.slice(0,2):i===1?[labels[0]]:[labels[1]]}));
const csp=(await readFile(path.join(root,'_headers'),'utf8')).split('\n').find(line=>line.includes('Content-Security-Policy:')).split('Content-Security-Policy: ')[1].trim();
const setup=`const role=new URLSearchParams(location.search).get('role')||'admin';window.fixtureBooks=${JSON.stringify(books)};const request=async(url,options={})=>{if(options.method==='PATCH')window.lastPatch=options.body;const response=await fetch(url,{method:options.method||'GET',headers:{Authorization:'Bearer '+role,'Content-Type':'application/json'},body:options.body?JSON.stringify(options.body):undefined});const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error?.message||'Fixture error'),{code:data.error?.code,status:response.status});return data;};window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:role==='admin'?'${founder}':'10000000-0000-4000-8000-000000000002'}),requestLearningConsent:request,notify:()=>{},showToast:()=>{}};window.fixtureOptions={books:fixtureBooks,labels:${JSON.stringify(labels)},userId:ACMS_APP_BRIDGE.getCurrentUser().id,canManage:role==='admin',request,reload:async()=>ArborLibraryCatalog.render(fixtureOptions),open:id=>{window.lastOpenedBook=id}};document.addEventListener('DOMContentLoaded',()=>{ArborLibraryCatalog.render(fixtureOptions);document.querySelector('#learningEncephalonAdminAddBookButton').classList.toggle('hidden',role!=='admin');void ArborLibraryPresentation.load();});`;

async function fixture(run){
 const f=lessonFixture();const counts={sourceAdmin:0,presentationWrites:0};
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://'+req.headers.host);
   if(url.pathname.startsWith('/api/')){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);const request=new Request(url,{method:req.method,headers:req.headers,...(req.method!=='GET'?{body:Buffer.concat(chunks)}:{})});
    let response;
    if(url.pathname.endsWith('/presentation')){if(req.method==='POST')counts.presentationWrites++;response=await handleLibraryPresentation(request,f.env,f.deps);}
    else if(url.pathname.endsWith('/general-consent'))response=await handleLearningConsent(request,f.env,{authenticate:f.deps.authenticate,sameOrigin:f.deps.sameOrigin,readJson:f.deps.readJson,json:f.deps.json,fail:f.deps.fail});
    else if(url.pathname.endsWith('/favorites'))response=Response.json({ok:true,favorites:{ids:[]}});
    else if(url.pathname.endsWith('/admin-source')){counts.sourceAdmin++;response=req.headers.authorization==='Bearer admin'?Response.json({ok:true,source:{private_source_url:'https://drive.google.com/file/d/fixture_original_12345/view'}}):Response.json({ok:false},{status:403});}
    else if(url.pathname.endsWith('/health'))response=req.headers.authorization==='Bearer admin'?Response.json({ok:true,health:await inspectPdfHealth(request,{total_bytes:5000},{},{proxy:async()=>new Response('%PDF-1.7 fixture',{status:206})}),cover:{status:'COVER_MISSING'}}):Response.json({ok:false},{status:403});
    else if(req.method==='PATCH')response=Response.json({ok:true});
    else response=Response.json({ok:false},{status:404});
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
   }
   if(url.pathname==='/'){
    res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',csp);
    return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>.hidden,[hidden]{display:none!important}body{margin:16px;font-family:Arial;background:#edf4f6}.button{padding:10px;border:1px solid #7c8d94;background:white}input{font:inherit}</style><link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/arbor-learning-dashboard.css"><link rel="stylesheet" href="/assets/arbor-library-catalog.css"><link rel="stylesheet" href="/assets/learning-consent.css"><div id="learningWorkspaceView" data-learning-section="encephalon">'+shell+'</div><script src="/setup.js"></script><script src="/assets/arbor-library-cover-management.js"></script><script src="/assets/arbor-library-catalog.js"></script><script src="/assets/learning-consent.js"></script><script src="/assets/arbor-library-presentation.js"></script>');
   }
   if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
   const file=path.resolve(root,'.'+url.pathname);if(!file.startsWith(root+path.sep))throw Error('invalid path');
   res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.json')?'application/json':'text/javascript');res.end(await readFile(file));
  }catch(error){res.writeHead(500);res.end(error.message);}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;f.deps.sameOrigin=request=>request.headers.get('Origin')===base;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{await run(await browser.newPage(),base,browser,f,counts);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}

test('two-line description expands intact by keyboard across responsive widths, respects reduced motion and never writes data',async()=>fixture(async(admin,base,browser,f,counts)=>{
 await admin.goto(base);await admin.waitForFunction(()=>document.getElementById('learningEncephalonDescription').isContentEditable);
 const description='Teks fixture deskripsi asli yang harus tetap utuh, termasuk tanda baca dan baris baru. '.repeat(6)+('ReferensiTanpaSpasi'.repeat(12));
 await admin.locator('#learningEncephalonDescription').fill(description);await admin.locator('#learningEncephalonDescription').press('Enter');
 await admin.locator('#learningEncephalonPresentationStatus').filter({hasText:'Perubahan tersimpan'}).waitFor();
 const writes=counts.presentationWrites,viewer=await browser.newPage();const errors=[];viewer.on('pageerror',error=>errors.push(error.message));
 for(const reducedMotion of ['no-preference','reduce'])for(const width of [320,390,768,1024,1440]){
  await viewer.setViewportSize({width,height:900});await viewer.emulateMedia({reducedMotion});await viewer.goto(base+'/?role=user');
  const text=viewer.locator('#learningEncephalonDescription'),button=viewer.locator('#learningEncephalonDescriptionToggle');
  await button.waitFor({state:'visible'});assert.equal(await text.textContent(),description);
  assert.equal(await button.getAttribute('aria-expanded'),'false');assert.equal(await text.evaluate(node=>getComputedStyle(node).webkitLineClamp),'2');
  assert.ok(await text.evaluate(node=>node.getBoundingClientRect().height<=2*parseFloat(getComputedStyle(node).lineHeight)+1));
  await button.focus();await viewer.keyboard.press('Enter');
  if(reducedMotion==='no-preference')assert.ok(await text.evaluate(node=>node.getAnimations().some(animation=>animation.effect.getTiming().duration===220)));
  await viewer.waitForFunction(()=>!document.querySelector('#learningEncephalonDescription').classList.contains('description-animating'));
  assert.equal(await button.textContent(),'Tampilkan lebih sedikit');assert.equal(await button.getAttribute('aria-expanded'),'true');
  assert.equal(await text.textContent(),description);assert.ok(await text.evaluate(node=>node.clientHeight>=node.scrollHeight-1));
  assert.equal(await viewer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const textBox=await text.boundingBox(),toggleBox=await button.boundingBox();assert.ok(toggleBox.y>=textBox.y+textBox.height-1);
  await viewer.keyboard.press('Space');await viewer.waitForFunction(()=>!document.querySelector('#learningEncephalonDescription').classList.contains('description-animating'));
  assert.equal(await button.textContent(),'Baca selengkapnya');assert.equal(await text.textContent(),description);
  if(reducedMotion==='reduce')assert.equal(await text.evaluate(node=>node.getAnimations().length),0);
  assert.equal(await viewer.locator('#learningEncephalonConsentButton').isVisible(),true);assert.equal(await viewer.locator('#learningEncephalonFilterToggle').isVisible(),true);
 }
 await viewer.emulateMedia({reducedMotion:'no-preference'});
 await viewer.locator('#learningEncephalonDescriptionToggle').evaluate(button=>{button.click();button.click();button.click();});
 await viewer.waitForFunction(()=>!document.getElementById('learningEncephalonDescription').classList.contains('description-animating'));
 assert.equal(await viewer.locator('#learningEncephalonDescriptionToggle').getAttribute('aria-expanded'),'true');
 await viewer.locator('#learningEncephalonDescriptionToggle').click();
 await viewer.waitForFunction(()=>!document.getElementById('learningEncephalonDescription').classList.contains('description-animating'));
 await viewer.locator('#learningEncephalonDescriptionToggle').click();await viewer.setViewportSize({width:320,height:900});
 await viewer.waitForFunction(()=>!document.querySelector('#learningEncephalonDescription').classList.contains('description-animating'));
 assert.equal(await viewer.locator('#learningEncephalonDescription').textContent(),description);
 assert.equal(counts.presentationWrites,writes);assert.deepEqual(errors,[]);
}));

test('description disclosure preserves native admin editing, cancel, global readback and short-text behavior',async()=>fixture(async(admin,base,browser)=>{
 await admin.goto(base);await admin.waitForFunction(()=>document.getElementById('learningEncephalonDescription').isContentEditable);
 const text=admin.locator('#learningEncephalonDescription'),button=admin.locator('#learningEncephalonDescriptionToggle');
 const original=await text.textContent();assert.equal(await button.isVisible(),false);
 const description='Fixture panjang untuk memastikan administrator dapat mengedit seluruh deskripsi tanpa kehilangan teks. '.repeat(8).trim();
 await text.fill(description);await text.press('Enter');await admin.locator('#learningEncephalonPresentationStatus').filter({hasText:'Perubahan tersimpan'}).waitFor();
 await button.click();await admin.waitForFunction(()=>!document.getElementById('learningEncephalonDescription').classList.contains('description-animating'));
 assert.equal(await button.getAttribute('aria-expanded'),'false');
 await text.focus();assert.equal(await button.getAttribute('aria-expanded'),'true');assert.equal(await text.textContent(),description);
 await text.fill('Draf batal');await text.press('Escape');assert.equal(await text.textContent(),description);
 const viewer=await browser.newPage();await viewer.goto(base+'/?role=user');await viewer.waitForFunction(()=>document.getElementById('learningEncephalonDescription').textContent.startsWith('Fixture panjang'));
 assert.equal(await viewer.locator('#learningEncephalonDescription').evaluate(node=>node.isContentEditable),false);
 await button.click();await button.click();await button.click();await admin.waitForFunction(()=>!document.getElementById('learningEncephalonDescription').classList.contains('description-animating'));
 assert.equal(await text.textContent(),description);
 await text.fill(original);await text.press('Enter');await button.waitFor({state:'hidden'});assert.equal(await text.textContent(),original);
}));

test('all labels scroll, multi-select and deselect in sync with aligned filters; chosen cover icon and actions sit below title',async()=>fixture(async(tab,base)=>{
 await tab.goto(base);await tab.waitForFunction(()=>document.getElementById('learningEncephalonTitle').isContentEditable);
 assert.equal(await tab.locator('#learningEncephalonLabelBar button').count(),36);
 const bar=tab.locator('#learningEncephalonLabelBar');await tab.setViewportSize({width:390,height:844});assert.equal(await bar.evaluate(node=>node.scrollWidth>node.clientWidth),true);
 await tab.locator('[data-library-category="label-34"]').click();assert.equal(await bar.evaluate(node=>node.scrollLeft>0),true);await tab.locator('[data-library-category="label-34"]').click();
 await tab.locator('[data-library-category="label-0"]').click();await tab.locator('[data-library-category="label-1"]').click();assert.match(await tab.locator('#learningEncephalonBookCount').textContent(),/1 buku/);
 await tab.getByRole('button',{name:'Filter',exact:true}).click();assert.equal(await tab.locator('[data-library-filter="label-0"]').isChecked(),true);assert.equal(await tab.locator('[data-library-filter="label-1"]').isChecked(),true);
 await tab.locator('[data-library-filter="label-0"]').uncheck();assert.equal(await tab.locator('[data-library-category="label-0"]').getAttribute('aria-pressed'),'false');assert.match(await tab.locator('#learningEncephalonBookCount').textContent(),/2 buku/);
 await tab.getByRole('button',{name:'Filter',exact:true}).click();assert.equal(await tab.locator('#learningEncephalonFilters').isVisible(),false);
 await tab.locator('[data-library-category="label-1"]').click();assert.match(await tab.locator('#learningEncephalonBookCount').textContent(),/3 buku/);
 for(const width of [320,390,1024]){
  await tab.setViewportSize({width,height:844});const bounds=await tab.locator('.encephalon-compact-actions > button').evaluateAll(items=>items.map(x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
  assert.equal(bounds[0].y,bounds[1].y);assert.equal(bounds[1].y,bounds[2].y);assert.ok(Math.abs(bounds[2].x-bounds[1].x-bounds[1].w-8)<1);assert.ok(bounds.every(x=>x.w>=44&&x.h>=44));
  const title=await tab.locator('#learningEncephalonTitle').boundingBox();assert.ok(title.y+title.height<=bounds[0].y);assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 assert.equal(await tab.locator('#learningEncephalonManageCovers img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}),true);
 if(process.env.ARBOR_ADMIN_SCREENSHOT){await mkdir(path.dirname(process.env.ARBOR_ADMIN_SCREENSHOT),{recursive:true});await tab.screenshot({path:process.env.ARBOR_ADMIN_SCREENSHOT,fullPage:false});}
}));

test('inline admin edits persist globally; consent edits require renewed acceptance from administrator and ordinary user',async()=>fixture(async(tab,base,browser)=>{
 await tab.goto(base);await tab.waitForFunction(()=>document.getElementById('learningEncephalonTitle').isContentEditable);
 const viewer=await browser.newPage();await viewer.goto(base+'/?role=user');
 const accept=async page=>{for(const checkbox of await page.locator('#learningConsentDialog input[type=checkbox]').all())await checkbox.check();await page.locator('#learningConsentAgree').click();await page.locator('#learningConsentDialog').waitFor({state:'hidden'});};
 await viewer.evaluate(()=>{void ArborLearningConsent.ensure('encephalon');});await viewer.locator('#learningConsentDialog').waitFor();await accept(viewer);
 await tab.locator('#learningEncephalonTitle').fill('Pustaka Bersama');await tab.locator('#learningEncephalonTitle').press('Enter');await tab.locator('#learningEncephalonPresentationStatus').filter({hasText:'Perubahan tersimpan'}).waitFor();
 await viewer.evaluate(()=>ArborLibraryPresentation.load());assert.equal(await viewer.locator('#learningEncephalonTitle').textContent(),'Pustaka Bersama');assert.equal(await viewer.locator('#learningEncephalonTitle').evaluate(node=>node.isContentEditable),false);
 const title=await tab.locator('#learningEncephalonTitle').textContent();await tab.locator('#learningEncephalonTitle').fill('Batal');await tab.locator('#learningEncephalonTitle').press('Escape');assert.equal(await tab.locator('#learningEncephalonTitle').textContent(),title);
 await tab.locator('#learningEncephalonDescription').fill('<img src=x onerror="window.leaked=true">');await tab.locator('#learningEncephalonDescription').press('Enter');await tab.locator('#learningEncephalonPresentationStatus').filter({hasText:'Perubahan tersimpan'}).waitFor();assert.equal(await tab.locator('#learningEncephalonDescription img').count(),0);
 await tab.locator('#learningEncephalonConsentButton').click();const editor=tab.getByRole('dialog',{name:'Edit informed consent',exact:true});await editor.locator('textarea').fill((await editor.locator('textarea').inputValue())+'!');await editor.getByRole('button',{name:'Simpan versi baru',exact:true}).click();
 await tab.locator('#learningConsentDialog').waitFor();assert.match(await tab.locator('.learning-consent-meta').textContent(),/WIB/);assert.equal(await tab.locator('#learningConsentAgree').isEnabled(),false);await accept(tab);
 await viewer.evaluate(()=>{void ArborLearningConsent.ensure('encephalon');});await viewer.locator('#learningConsentDialog').waitFor();assert.equal(await viewer.locator('#learningConsentAgree').isEnabled(),false);await accept(viewer);
 await tab.evaluate(()=>{const title=document.getElementById('learningEncephalonTitle'),description=document.getElementById('learningEncephalonDescription');title.focus();title.textContent='Judul cepat';title.blur();description.focus();description.textContent='Deskripsi cepat';description.blur();});
 await tab.waitForFunction(async()=>{const data=await ACMS_APP_BRIDGE.requestLearningConsent('/api/learning/library/presentation');return data.presentation.title==='Judul cepat'&&data.presentation.description==='Deskripsi cepat';});
 assert.equal(await viewer.locator('#learningEncephalonManageCovers').isVisible(),true);
 assert.equal(await viewer.locator('#learningEncephalonManageCovers').isDisabled(),true);
}));

test('title search exposes bounded health diagnostics and opens the selected book; original source is admin-only and never rewrites metadata source',async()=>fixture(async(tab,base,browser,_f,counts)=>{
 await tab.goto(base);await tab.waitForFunction(()=>document.getElementById('learningEncephalonTitle').isContentEditable);
 await tab.getByRole('button',{name:'Kelola perpustakaan',exact:true}).click();await tab.getByRole('button',{name:'Kelola sampul',exact:true}).click();await tab.getByPlaceholder('Judul atau penulis buku…').fill('Anatomi');await tab.getByRole('button',{name:'Cek file dan sampul',exact:true}).click();await tab.getByRole('status').filter({hasText:'header PDF valid'}).waitFor();
 assert.match(await tab.getByRole('status').filter({hasText:'header PDF valid'}).textContent(),/belum membuktikan seluruh PDF/);
 await tab.getByRole('button',{name:'Uji reader',exact:true}).click();assert.equal(await tab.evaluate(()=>lastOpenedBook),books[0].id);
 const card=tab.locator('[data-library-book-id="'+books[0].id+'"]');await card.locator('summary').click();await card.getByRole('button',{name:'Edit buku',exact:true}).click();await tab.waitForFunction(()=>document.getElementById('learningEncephalonOriginalSource').value.includes('fixture_original'));
 assert.equal(await tab.locator('#learningEncephalonOriginalSource').getAttribute('readonly'),'');assert.equal(await tab.locator('#learningEncephalonEditForm [name=source]').inputValue(),'');
 await tab.locator('#learningEncephalonEditForm').getByRole('button',{name:'Simpan perubahan'}).click();await tab.locator('#learningEncephalonEditDialog').waitFor({state:'hidden'});assert.equal(await tab.evaluate(()=>lastPatch.source),undefined);
 const viewer=await browser.newPage();await viewer.goto(base+'/?role=user');const before=counts.sourceAdmin;const other=viewer.locator('[data-library-book-id="'+books[0].id+'"]');await other.locator('summary').click();await other.getByRole('button',{name:'Edit buku',exact:true}).click();assert.equal(await viewer.locator('#learningEncephalonOriginalSourceLabel').isVisible(),false);assert.equal(counts.sourceAdmin,before);
}));
