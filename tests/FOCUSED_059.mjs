import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002';
const encode=new TextEncoder(),b64=value=>Buffer.from(value).toString('base64');
async function legacyFixture(){
 const dek=webcrypto.getRandomValues(new Uint8Array(32)),raw=webcrypto.getRandomValues(new Uint8Array(32));
 const key=await webcrypto.subtle.importKey('raw',dek,'AES-GCM',false,['encrypt','decrypt']),wrap=await webcrypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
 const encrypt=async(key,value,aad)=>{const iv=webcrypto.getRandomValues(new Uint8Array(12));return {iv:b64(iv),data:b64(await webcrypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode(aad)},key,value))};};
 const proof=await encrypt(key,encode.encode('ACMS-VAULT-OK:'+A),'ACMS|VAULT-VERIFY|v1|'+A),wrapped=await encrypt(wrap,dek,'ACMS|WRAP-RECOVERY|v1|'+A);
 return {recovery:Buffer.from(raw).toString('hex'),record:{user_id:A,verification_iv:proof.iv,verification_ciphertext:proof.data,recovery_wrap_iv:wrapped.iv,wrapped_dek_recovery:wrapped.data}};
}

test('059 local legacy Recovery Key unlock retains encrypted columns, rejects wrong keys/accounts and never persists or posts the key',async()=>{
 const fixture=await legacyFixture(),source=await readFile('public/assets/privacy-vault.js','utf8');let user=A;const requests=[];
 const storage={getItem:()=>null,setItem:()=>assert.fail('Recovery plaintext must not be persisted')};
 const window={ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:user})}};
 runInNewContext(source,{window,crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,atob,btoa,sessionStorage:storage,localStorage:storage,indexedDB:{databases:async()=>[]}});
 const api={rawRestRequest:async(path,options)=>{requests.push({path,options});return {data:[fixture.record]};}},vault=window.ACMS_PRIVACY;
 await assert.rejects(()=>vault.unlockWithRecoveryKey(api,{id:A},'0'.repeat(64)),error=>error.code==='VAULT_RECOVERY_REJECTED');
 assert.equal(vault.isUnlocked(A),false);
 await vault.unlockWithRecoveryKey(api,{id:A},fixture.recovery);assert.equal(vault.isUnlocked(A),true);
 const packed=await vault.prepareRequest('acms_focus_notes',{body:{title:'Readback note',content:'Preserved legacy secret'}});
 assert.ok(packed.body.content_cipher.startsWith('v1.'));assert.equal(packed.body.content,'••••••');
 const decoded=await vault.processResponse('acms_focus_notes',packed.body);assert.equal(decoded.content,'Preserved legacy secret');
 assert.ok(!JSON.stringify(requests).includes(fixture.recovery));assert.ok(requests.every(r=>!r.options.body&&r.options.query.user_id==='eq.'+A));
 vault.lock();user=B;
 await assert.rejects(()=>vault.unlockWithRecoveryKey(api,{id:A},fixture.recovery),error=>error.code==='VAULT_RECOVERY_REJECTED');
 await assert.rejects(()=>vault.unlockWithRecoveryKey(api,{id:B},fixture.recovery),error=>error.code==='VAULT_RECOVERY_REJECTED');
 assert.equal(vault.isUnlocked(),false);
 user=A;let resolve;const pending=vault.unlockWithRecoveryKey({rawRestRequest:()=>new Promise(done=>resolve=done)},{id:A},fixture.recovery);vault.lock();resolve({data:[fixture.record]});
 await assert.rejects(()=>pending,error=>error.code==='VAULT_RECOVERY_REJECTED');assert.equal(vault.isUnlocked(),false);
});

test('059 readonly Finance transport retries one transient failure; writes are never replayed and changed accounts send no follow-up',async()=>{
 const source=await readFile('public/assets/finance-sync.js','utf8'),start=source.indexOf('  async function call('),end=source.indexOf('  async function legacySnapshot');
 let user=A,calls=0,action='read',switchAfterFailure=false;
 const api={withSessionRetry:fn=>fn({user:{id:user},access_token:'fixture'})};
 const context={owner:A,api,window:{ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:user})}},AbortSignal,JSON,Error,Promise,setTimeout:fn=>setTimeout(fn,0),fetch:async()=>{calls++;if(action==='write')throw TypeError('fixture network failed');if(calls===1){if(switchAfterFailure)user=B;return new Response('',{status:503});}return Response.json({ok:true,data:[]});}};
 runInNewContext(source.slice(start,end)+';globalThis.callFinance=call;',context);
 assert.equal((await context.callFinance('native/query',{table:'acms_accounts'})).ok,true);assert.equal(calls,2);
 calls=0;action='write';await assert.rejects(()=>context.callFinance('push',{}),error=>error.uncertain===true);assert.equal(calls,1);
 action='read';calls=0;switchAfterFailure=true;await assert.rejects(()=>context.callFinance('native/query',{}),error=>error.status===401);assert.equal(calls,1);
});

test('059 leaving Finance releases only its own loading overlay and late read results cannot update the hidden workspace',async()=>{
 const source=await readFile('public/assets/app.js','utf8'),native=source.match(/  async function loadAllData\([^]*?\n  \}/)?.[0];assert.ok(native);
 const window=new EventTarget();let hidden=false,count=1,resolve;
 const state={user:{id:A},demoMode:false,api:{selectAllMany:()=>new Promise(done=>resolve=done)}};
 const context={window,state,financeDataOwner:'',financeLoadSerial:0,el:()=>({classList:{contains:()=>hidden}}),refreshNetworkTodayISO:async()=>{},showLoading:()=>count++,hideLoading:()=>count--};
 runInNewContext(native+';globalThis.loadFinance=loadAllData;',context);
 const pending=context.loadFinance();await new Promise(done=>setImmediate(done));assert.equal(count,2);
 hidden=true;window.dispatchEvent(new Event('arbor:surface-change'));assert.equal(count,1);
 resolve([[],[],[],[],[],[]]);await pending;assert.equal(count,1);assert.equal(state.settings,undefined);
});
