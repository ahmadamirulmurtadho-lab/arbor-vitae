import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handleNeuroScribe,validEnvelope} from '../worker/neuroscribe.js';
vm.runInThisContext(fs.readFileSync('public/assets/neuroscribe-core.js','utf8'));
const C=globalThis.ArborNeuroScribeCore,A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',ADMIN='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const vault=notes=>({schema:C.SCHEMA,notes});
test('backup integrity, encryption, and owner binding',async()=>{
  const data=vault([C.create({title:'Migrain',body:'Pengetahuan pribadi',sources:[{url:'javascript:alert(1)',title:'Unsafe'}]})]);
  const backup=await C.backup(data);assert.deepEqual(await C.restore(backup),data);assert.equal(data.notes[0].sources[0].url,'');
  backup.payload.notes[0].body='changed';await assert.rejects(()=>C.restore(backup),/Checksum/);
  const encrypted=await C.encrypt(data,'frasa rahasia uji panjang',A);assert.ok(validEnvelope(encrypted));assert.ok(!JSON.stringify(encrypted).includes('Pengetahuan'));
  assert.deepEqual(await C.decrypt(encrypted,'frasa rahasia uji panjang',A),data);
  await assert.rejects(()=>C.decrypt(encrypted,'wrong password',A));await assert.rejects(()=>C.decrypt(encrypted,'frasa rahasia uji panjang',B));
});
test('sequential edits merge, concurrent edits survive, deletion does not erase concurrent edit',()=>{
  const original=C.create({body:'base'}),first=C.edit(original,{body:'one'}),second=C.edit(first,{body:'two'});
  assert.equal(C.merge(vault([second]),vault([original])).data.notes.length,1);
  assert.equal(C.merge(vault([original]),vault([second])).data.notes[0].body,'two');
  const competing=C.edit(original,{body:'other'}),a=C.merge(vault([first]),vault([competing])),b=C.merge(vault([competing]),vault([first]));
  assert.equal(a.conflicts,1);assert.deepEqual(a.data.notes.map(n=>n.body).sort(),['one','other']);assert.deepEqual(a.data,b.data);
  assert.equal(C.merge(a.data,b.data).data.notes.length,2);
  const deleted=C.edit(original,{deleted:true}),merged=C.merge(vault([deleted]),vault([competing]));
  assert.equal(merged.data.notes.filter(n=>!n.deleted).length,1);assert.equal(merged.data.notes.find(n=>n.id===original.id).deleted,true);
});
class Bucket {
  records=new Map();counter=0;
  async get(key) {const r=this.records.get(key);return r?{etag:r.etag,json:async()=>JSON.parse(r.body),text:async()=>r.body}:null;}
  async put(key,body,options={}) {const r=this.records.get(key),condition=options.onlyIf;
    if(condition?.etagDoesNotMatch==='*'&&r)return null;
    if(condition?.etagMatches&&r?.etag!==condition.etagMatches)return null;
    const next={etag:`rev-${++this.counter}`,body};this.records.set(key,next);return next;
  }
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const fail=(code,message,status)=>json({ok:false,error:{code,message}},status);
function fixture() {
  const env={ACMS_USER_ASSETS:new Bucket()};
  const deps={json,fail,sameOrigin:r=>!r.headers.get('origin')||r.headers.get('origin')==='https://arbor.test',authenticate:async r=>r.headers.get('authorization')?{user:{id:r.headers.get('authorization')}}:{error:fail('AUTH_REQUIRED','auth',401)},resolveAdministrator:async(e,u)=>({authorized:u.id===ADMIN}),authorizeMaintainer:async r=>r.headers.get('authorization')===ADMIN?{user:{id:ADMIN}}:{error:fail('FORBIDDEN','admin',403)},validateUnlock:async r=>r.headers.get('x-acms-maintainer-unlock')==='valid'?{ok:true}:{ok:false,error:fail('MAINTAINER_UNLOCK_REQUIRED','locked',403)}};
  const request=async(path,user,body,method=body?'PUT':'GET',extra={})=>handleNeuroScribe(new Request('https://arbor.test'+path,{method,headers:{...(user?{authorization:user}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})}),env,deps);
  return {env,request};
}
test('API fails closed and enforces administrator/default/personal access server-side',async()=>{
  const {request}=fixture();assert.equal((await request('/api/neuroscribe/vault',null)).status,401);
  assert.equal((await request('/api/neuroscribe/vault',A)).status,403);
  assert.equal((await (await request('/api/neuroscribe/status',A)).json()).allowed,false);
  assert.equal((await (await request('/api/neuroscribe/status',ADMIN)).json()).allowed,true);
  assert.equal((await request('/api/maintainer-neuroscribe',A)).status,403);
  const change={revision:null,action:'user',user_id:A,enabled:true};
  assert.equal((await request('/api/maintainer-neuroscribe',ADMIN,change,'POST')).status,403);
  assert.equal((await request('/api/maintainer-neuroscribe',ADMIN,change,'POST',{'x-acms-maintainer-unlock':'valid'})).status,200);
  assert.equal((await (await request('/api/neuroscribe/status',A)).json()).allowed,true);
  assert.equal((await request('/api/neuroscribe/vault',B)).status,403);
  assert.equal((await request('/api/neuroscribe/status',ADMIN,null,'GET',{origin:'https://evil.test'})).status,403);
  assert.equal((await request('/api/maintainer-neuroscribe',ADMIN,change,'POST',{'x-acms-maintainer-unlock':'valid'})).status,409);
});
test('vault writes are compare-and-swap and account scoped; plaintext and oversize rejected',async()=>{
  const {request}=fixture(),envelope=await C.encrypt(vault([C.create({body:'private'})]),'passphrase testing 123',ADMIN);
  const first=await request('/api/neuroscribe/vault',ADMIN,{revision:null,envelope});assert.equal(first.status,200);const rev=(await first.json()).revision;
  assert.equal((await request('/api/neuroscribe/vault',ADMIN,{revision:null,envelope})).status,409);
  assert.equal((await request('/api/neuroscribe/vault',ADMIN,{revision:'bad-revision',envelope})).status,409);
  assert.equal((await request('/api/neuroscribe/vault',ADMIN,{revision:rev,envelope:{notes:['plaintext']}})).status,400);
  assert.equal((await request('/api/neuroscribe/vault',ADMIN,{envelope},'PUT',{'content-length':String(4*1024*1024)})).status,413);
  const returned=await (await request('/api/neuroscribe/vault',ADMIN)).json();assert.deepEqual(returned.envelope,envelope);
});
