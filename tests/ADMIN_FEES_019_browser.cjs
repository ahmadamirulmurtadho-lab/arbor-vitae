/* All accounts and API responses below are local fixtures. No production writes. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=process.env.FEES_QA_OUTPUT||path.join(root,'qa-local');
const user='00000000-0000-4000-8000-000000000019';
const hook=`
  bindEvents();
  window.__feesQA={
    setup:async()=>{
      state.user={id:'${user}',email:'fees-qa@example.test'};
      state.session={access_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user:state.user};
      state.settings={user_id:state.user.id,base_date:'2026-09-01',period_start_day:1,report_note:'Catatan tetap QA',report_title:'Laporan QA',signatory_name:'',signatory_role:''};
      state.currentPeriodStart='2026-09-01';state.networkTodayISO='2026-09-25';
      state.accounts=[{id:'00000000-0000-4000-8000-000000000001',name:'Kas QA',kind:'cash',active:true,opening_balance:500000,icon_key:'generic'},{id:'00000000-0000-4000-8000-000000000002',name:'Bank QA',kind:'cash',active:true,opening_balance:0,icon_key:'generic'}];
      state.api=new AcmsHybridDataClient(location.origin,'fixture',location.origin+'/data');
      await window.__unlockFeesQA(state.user.id);
      document.querySelectorAll('link[data-href]').forEach(link=>{link.href=link.dataset.href;});
      showApp();setTab('transactions');clearTransactionForm();el('transactionDate').value='2026-09-25';
    },
    summary:()=>summarizePeriod(),rows:()=>state.transactions,settings:()=>state.settings,
    reload:async()=>{state.transactions=await state.api.selectAll('acms_transactions');const settings=await state.api.selectAll('acms_settings');if(settings[0])state.settings={...state.settings,...settings[0]};renderAll();},
    tab:setTab,csv:()=>transactionsToCsv(transactionsForPeriod()),
    canonicalDelete:deleteCanonicalTransaction,restore:restoreCanonicalTransaction,update:updateCanonicalTransaction,
    notes:async()=>{await state.api.update('acms_settings','${user}',{report_note:'Catatan baru'});},
    changeUser:()=>{state.user={id:'00000000-0000-4000-8000-000000000020'};state.settings={base_date:'2026-09-01'};renderAdminFeeChoices();}
  };
`;
const app=fs.readFileSync(path.join(root,'public/assets/app.js'),'utf8').replace('  init();',hook);
const vault=fs.readFileSync(path.join(root,'public/assets/privacy-vault.js'),'utf8').replace('  window.ACMS_PRIVACY =',`  window.__unlockFeesQA=async(id)=>{user={id};dataKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);};\n  window.ACMS_PRIVACY =`);
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'public','.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
 res.end(pathname==='/assets/app.js'?app:pathname==='/assets/privacy-vault.js'?vault:fs.readFileSync(file));
});
const records=[];
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote']});
 try{
  for(const width of [360,390,1024,1440]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
   const tables={acms_transactions:new Map(),acms_settings:new Map()},writes=[],errors=[];let fail=false;
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    const reply=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
    if(url.origin!==base)return route.abort();
    if(url.pathname.startsWith('/data/')){
     const table=url.pathname.split('/').pop(),db=tables[table]||new Map(),method=req.method();
     if(method==='GET')return reply([...db.values()]);
     if(fail)return reply({message:'Fixture offline'},503);
     const body=req.postDataJSON();writes.push({table,method,body});
     if(method==='DELETE'){const query=url.searchParams.get('id'),ids=query.startsWith('in.')?query.slice(4,-1).split(','):[query.slice(3)];ids.forEach(id=>db.delete(id));return route.fulfill({status:204});}
     const items=Array.isArray(body)?body:[body],result=items.map(row=>{const id=row.id||row.user_id||url.searchParams.get('id')?.slice(3);return {...db.get(id),...row,id};});
     for(const row of result){
      if(table==='acms_transactions'){assert.equal(row.amount,0);assert.equal(row.transaction_type,'encrypted');assert.equal(row.notes,null);assert.ok(row.notes_cipher.startsWith('v1.'));assert.equal(row.from_account_id,null);assert.equal(row.to_account_id,null);assert.equal(row.admin_fee_id,undefined);assert.equal(row.admin_parent_id,undefined);}
      if(table==='acms_settings'){assert.equal(row.report_note,'');assert.ok(row.report_note_cipher.startsWith('v1.'));assert.equal(row.admin_fee_presets,undefined);}
     }
     result.forEach(row=>db.set(row.id,row));return reply(result);
    }
    if(url.pathname.startsWith('/api/'))return reply({ok:true,items:[],tracks:[]});
    return route.continue();
   });
   const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());page.setDefaultTimeout(15000);
   const record=name=>records.push({width,name,status:'PASS'});
   await page.goto(base,{waitUntil:'load'});await page.evaluate(()=>window.__feesQA.setup());
   await page.locator('#transactionAdminFeeChoices').waitFor({state:'visible'});
   assert.deepEqual(await page.locator('[data-admin-fee]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.adminFee))),[0,2500,6500]);record('defaults visible and zero selected');
   await page.locator('#transactionType').selectOption('transfer');await page.locator('#transactionAmount').fill('100000');await page.locator('#fromAccount').selectOption('00000000-0000-4000-8000-000000000001');await page.locator('#toAccount').selectOption('00000000-0000-4000-8000-000000000002');
   await page.locator('[data-admin-fee="2500"]').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#transactionAdminFee').inputValue(),'2500');record('preset operable by keyboard');
   await page.locator('#transactionNotes').fill('Catatan transaksi QA');await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>window.__feesQA.rows().length===2);
   let summary=await page.evaluate(()=>window.__feesQA.summary());assert.equal(summary.outflow,2500);assert.equal(summary.metrics[0].theoretical,397500);assert.equal(summary.metrics[1].theoretical,100000);assert.equal(writes.filter(x=>x.table==='acms_transactions').length,1);record('single encrypted write and correct transfer balances');
   let parent=(await page.evaluate(()=>window.__feesQA.rows())).find(row=>!row.admin_parent_id);
   await page.evaluate(()=>window.__feesQA.reload());assert.equal((await page.evaluate(()=>window.__feesQA.rows())).find(row=>row.id===parent.id).notes,'Catatan transaksi QA');record('encrypted notes and links survive reload');
   await page.locator(`[data-action="edit-transaction"][data-id="${parent.id}"]`).click();assert.equal(await page.locator('#transactionAdminFee').inputValue(),'2500');
   assert.match(await page.locator('#transactionAdminFeePreview').textContent(),/102[.,]500/);assert.equal(await page.locator('#transactionAdminFeePreview').isVisible(),true);record('edit restores fee and visible preview');
   await page.locator('#transactionAdminFee').fill('1800');await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>window.__feesQA.summary().outflow===1800);assert.equal(tables.acms_transactions.size,2);record('custom edit replaces fee once');
   await page.locator(`[data-action="edit-transaction"][data-id="${parent.id}"]`).click();await page.locator('[data-admin-fee="0"]').click();await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>window.__feesQA.summary().outflow===0);assert.equal(await page.locator('#transactionTable tbody tr').count(),1);record('fee zero has no balance effect and no visible fee row');
   await page.locator(`[data-action="edit-transaction"][data-id="${parent.id}"]`).click();await page.locator('[data-admin-fee="6500"]').click();fail=true;await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>!document.getElementById('saveTransactionButton').disabled);assert.equal(await page.evaluate(()=>window.__feesQA.summary().outflow),0);record('failed save preserves previous balances and entered fee');
   fail=false;await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>window.__feesQA.summary().outflow===6500);
   const receipt=await page.evaluate(id=>window.__feesQA.canonicalDelete({transaction_id:id}),parent.id);assert.equal(tables.acms_transactions.size,0);assert.equal(receipt.before.admin_fee,6500);await page.evaluate(snapshot=>window.__feesQA.restore({snapshot}),receipt.before);assert.equal(tables.acms_transactions.size,2);assert.equal(await page.evaluate(()=>window.__feesQA.summary().outflow),6500);record('canonical delete and Undo preserve fee');
   await page.evaluate(id=>window.__feesQA.update({transaction_id:id,patch:{amount:120000}}),parent.id);assert.equal(await page.evaluate(()=>window.__feesQA.summary().outflow),6500);record('Companion update keeps existing fee');
   const csv=await page.evaluate(()=>window.__feesQA.csv());assert.match(csv,/Biaya admin/);assert.match(csv,/6500/);record('CSV includes separate admin expense');
   await page.evaluate(()=>window.__feesQA.tab('settings'));await page.locator('#adminFeeSettingsPanel .settings-accordion-toggle').click();await page.locator('#adminFeePreset1').fill('1500');await page.locator('#adminFeePreset2').fill('5000');await page.locator('#adminFeeSettingsForm button[type="submit"]').click();await page.waitForFunction(()=>window.__feesQA.settings().admin_fee_presets?.[1]===1500);
   await page.evaluate(()=>window.__feesQA.notes());await page.evaluate(()=>window.__feesQA.reload());assert.deepEqual(await page.evaluate(()=>window.__feesQA.settings().admin_fee_presets),[0,1500,5000]);assert.equal(await page.evaluate(()=>window.__feesQA.settings().report_note),'Catatan baru');assert.equal(await page.evaluate(()=>window.__feesQA.summary().outflow),6500);record('presets and report note persist without rewriting history');
   await page.evaluate(()=>window.__feesQA.tab('transactions'));await page.locator(`[data-action="edit-transaction"][data-id="${parent.id}"]`).click();await page.locator('#transactionType').selectOption('income');await page.locator('#transactionAmount').fill('100000');await page.locator('#toAccount').selectOption('00000000-0000-4000-8000-000000000002');await page.locator('#saveTransactionButton').click();await page.waitForFunction(()=>window.__feesQA.summary().inflow===100000);summary=await page.evaluate(()=>window.__feesQA.summary());assert.equal(summary.metrics[1].theoretical,93500);record('income deducts fee from receiving treasury');
   await page.locator(`[data-action="edit-transaction"][data-id="${parent.id}"]`).click();await page.locator('#transactionAdminFee').fill('-1');await page.locator('#saveTransactionButton').click();assert.equal(await page.locator('#transactionAdminFee').evaluate(node=>node.checkValidity()),false);assert.equal(await page.evaluate(()=>window.__feesQA.summary().outflow),6500);record('negative fee rejected');
   await page.locator('#cancelEditButton').click();assert.equal(await page.locator('#transactionAdminFee').inputValue(),'0');record('new form resets to zero');
   const fee=(await page.evaluate(()=>window.__feesQA.rows())).find(row=>row.admin_parent_id);await page.locator(`[data-action="delete-transaction"][data-id="${fee.id}"]`).click();await page.waitForFunction(()=>window.__feesQA.rows().length===0);record('delete from fee row confirms and removes linked pair');
   assert.ok(await page.locator('#transactionAdminFeeChoices').evaluate(node=>node.getBoundingClientRect().right<=innerWidth));
   for(const box of await page.locator('[data-admin-fee]').evaluateAll(nodes=>nodes.map(node=>({width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height}))))assert.ok(box.width>=44&&box.height>=44);
   record('fee controls fit viewport and meet touch size');await page.screenshot({path:path.join(out,`admin-fees-${width}.png`),fullPage:true});
   await page.evaluate(()=>window.__feesQA.changeUser());assert.deepEqual(await page.locator('[data-admin-fee]').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.adminFee))),[0,2500,6500]);record('next account does not inherit prior presets');
   assert.deepEqual(errors,[]);record('no browser runtime errors');await context.close();
  }
  fs.writeFileSync(path.join(out,'admin-fees-browser-results.json'),JSON.stringify(records,null,2));console.log(`ADMIN_FEES_019_BROWSER: ${records.length} checks PASS`);
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
