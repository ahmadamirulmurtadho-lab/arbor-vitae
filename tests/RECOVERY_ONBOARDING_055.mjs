import test from 'node:test';
import assert from 'node:assert/strict';
import {readRecoveryKey,recoveryStatus,issueRecoveryKey,acknowledgeRecoveryKey,claimRecoveryKey,completeRecoveryKey,recoveryEligible,releaseRejectedRecoveryKey} from '../worker/recovery-key.js';
const user={id:'10000000-0000-4000-8000-000000000001',app_metadata:{recovery_key_onboarding:'055'}};
function store(){const data=new Map();let counter=0;return {data,ACMS_USER_ASSETS:{async get(key){const v=data.get(key);return v?{etag:v.etag,json:async()=>JSON.parse(v.text)}:null;},async put(key,text,options){const v=data.get(key),condition=options.onlyIf;if(condition.etagMatches&&v?.etag!==condition.etagMatches||condition.etagDoesNotMatch==='*'&&v)return null;const result={text,etag:'etag-'+(++counter)};data.set(key,result);return result;}}};}
test('new pending-payment account gets 256-bit key once; stored record contains verifier only; ACK is revision bound',async()=>{
 const env=store(),key=await issueRecoveryKey(env,user);assert.match(key.recovery_key,/^(?:[a-f0-9]{8}-){7}[a-f0-9]{8}$/);assert.equal(key.acknowledged,false);
 const persisted=JSON.stringify([...env.data.values()]);assert.ok(!persisted.includes(key.recovery_key.replaceAll('-','')));assert.ok(!persisted.includes(key.recovery_key));
 assert.equal(recoveryStatus(user,(await readRecoveryKey(env,user.id)).record).required,true);
 await assert.rejects(issueRecoveryKey(env,user),e=>e.code==='RECOVERY_ALREADY_ISSUED');
 await assert.rejects(acknowledgeRecoveryKey(env,user,'another-revision'),e=>e.code==='RECOVERY_REVISION_CHANGED');
 assert.equal((await acknowledgeRecoveryKey(env,user,key.revision)).acknowledged,true);
});
test('simultaneous issuance and proof claims each have only one winner',async()=>{
 const env=store(),results=await Promise.allSettled(Array.from({length:10},()=>issueRecoveryKey(env,user)));assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const key=results.find(x=>x.status==='fulfilled').value,claims=await Promise.allSettled(Array.from({length:10},()=>claimRecoveryKey(env,user.id,key.recovery_key)));assert.equal(claims.filter(x=>x.status==='fulfilled').length,1);
 const claim=claims.find(x=>x.status==='fulfilled').value;await completeRecoveryKey(env,user.id,claim);await assert.rejects(claimRecoveryKey(env,user.id,key.recovery_key),e=>e.code==='RECOVERY_NOT_VERIFIED');
});
test('regeneration requires authenticated owner proof and revision; old keys and cross-account copies fail',async()=>{
 const env=store(),first=await issueRecoveryKey(env,user);
 await assert.rejects(issueRecoveryKey(env,user,{regenerate:true,expectedRevision:first.revision}),e=>e.code==='RECOVERY_REAUTH_REQUIRED');
 const next=await issueRecoveryKey(env,user,{regenerate:true,expectedRevision:first.revision,reauthenticated:true});
 await assert.rejects(claimRecoveryKey(env,user.id,first.recovery_key));
 const other={...user,id:'20000000-0000-4000-8000-000000000002'};await issueRecoveryKey(env,other);await assert.rejects(claimRecoveryKey(env,other.id,next.recovery_key));
 assert.ok(await claimRecoveryKey(env,user.id,next.recovery_key));
 await assert.rejects(issueRecoveryKey(env,user,{regenerate:true,expectedRevision:next.revision,reauthenticated:true}),e=>e.code==='RECOVERY_OPERATION_UNCERTAIN');
});
test('user_metadata cannot enable recovery onboarding; legacy vaults are not silently replaced',async()=>{
 const legacy={id:user.id,user_metadata:{recovery_key_onboarding:'055'}};assert.equal(recoveryEligible(legacy),false);assert.equal(recoveryStatus(legacy,null).required,false);await assert.rejects(issueRecoveryKey(store(),legacy),e=>e.code==='RECOVERY_LEGACY_PRESERVED');
});

test('definitively rejected Auth mutation releases only its own fence; ambiguous work remains fenced',async()=>{
 const env=store(),issued=await issueRecoveryKey(env,user),claim=await claimRecoveryKey(env,user.id,issued.recovery_key);
 await releaseRejectedRecoveryKey(env,user.id,claim);const second=await claimRecoveryKey(env,user.id,issued.recovery_key);
 await assert.rejects(releaseRejectedRecoveryKey(env,user.id,claim),e=>e.code==='RECOVERY_REVISION_CHANGED');await completeRecoveryKey(env,user.id,second);
});
test('historical encrypted Vault Recovery Keys still verify without conversion or data writes',async()=>{
 const {verifyRecoveryKeyProof}=await import('../worker/recovery-auth.js'),raw=crypto.getRandomValues(new Uint8Array(32)),dek=crypto.getRandomValues(new Uint8Array(32)),iv=()=>crypto.getRandomValues(new Uint8Array(12)),wrap=iv(),verify=iv(),key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']),dataKey=await crypto.subtle.importKey('raw',dek,'AES-GCM',false,['encrypt']);
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv:wrap,additionalData:new TextEncoder().encode(`ACMS|WRAP-RECOVERY|v1|${user.id}`)},key,dek),proof=await crypto.subtle.encrypt({name:'AES-GCM',iv:verify,additionalData:new TextEncoder().encode(`ACMS|VAULT-VERIFY|v1|${user.id}`)},dataKey,new TextEncoder().encode(`ACMS-VAULT-OK:${user.id}`));
 const text=Buffer.from(raw).toString('hex'),record={recovery_wrap_iv:Buffer.from(wrap).toString('base64'),wrapped_dek_recovery:Buffer.from(encrypted).toString('base64'),verification_iv:Buffer.from(verify).toString('base64'),verification_ciphertext:Buffer.from(proof).toString('base64')};assert.equal(await verifyRecoveryKeyProof(text,record,user.id),true);assert.equal(await verifyRecoveryKeyProof(text,record,'20000000-0000-4000-8000-000000000002'),false);
});

test('session-only recovery status uses the existing publishable-key auth contract, without requiring an admin credential for legacy login',async t=>{
 const {handleRecoveryKeyRequest}=await import('../worker/recovery-auth.js'),native=globalThis.fetch;t.after(()=>{globalThis.fetch=native;});let calls=0;
 globalThis.fetch=async(url,options)=>{assert.equal(new URL(url).pathname,'/auth/v1/user');assert.equal(options.headers.apikey,'fixture-public');calls++;return Response.json({id:user.id,app_metadata:{}});};
 const env={...store(),ACMS_SUPABASE_URL:'https://fixture.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'fixture-public'};
 const request=new Request('https://fixture.test/api/auth/recovery-key',{headers:{Authorization:'Bearer fixture-session'}}),response=await handleRecoveryKeyRequest(request,env,async()=>true);
 assert.equal(response.status,200);assert.equal((await response.json()).required,false);assert.equal(calls,1);
 assert.equal((await handleRecoveryKeyRequest(request,{...env,ACMS_SUPABASE_PUBLISHABLE_KEY:''},async()=>true)).status,503);
});
