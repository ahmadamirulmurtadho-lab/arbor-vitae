import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,grant,jwt,USER_A,USER_B} from './AI_CONNECTOR_001_helpers.mjs';
import {handleConnector} from '../worker/connector/index.js';
import {store} from '../worker/connector/store.js';
import {hash} from '../worker/connector/security.js';

test('Consent retries, source logout, century-long grant, lost refresh replies and uninstall revocation',async t=>{
  const f=fixture(),revokedNativeTokens=new Set(),upstreams=[];
  Object.assign(f.env,{ACMS_SUPABASE_URL:'https://fixture.supabase.co',ACMS_SUPABASE_SECRET_KEY:'fixture-secret',ACMS_SUPABASE_PUBLISHABLE_KEY:'fixture-public'});
  const user={id:USER_A,email:'fixture@example.test',created_at:'2020-01-01T00:00:00Z',email_confirmed_at:'2020-01-01T00:00:00Z'};
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const path=new URL(url).pathname;upstreams.push(path);
    if(path==='/auth/v1/admin/users/'+USER_A)return Response.json(user);
    if(path==='/auth/v1/admin/generate_link')return Response.json({user,properties:{hashed_token:'fixture-proof'}});
    if(path==='/auth/v1/verify'||path==='/auth/v1/token')return Response.json({access_token:jwt(USER_A,7200),refresh_token:'native-fixture-refresh',user});
    throw Error('Unexpected upstream');
  });
  const authenticate=async request=>revokedNativeTokens.has(request.headers.get('Authorization')?.slice(7))?{error:Response.json({error:'session_not_found'},{status:403})}:f.authenticate(request);
  const handler=request=>handleConnector(request,f.env,{authenticate,dispatch:async()=>Response.json({ok:true})});
  const g=await grant(handler,USER_A,'arbor:read');
  assert.equal(upstreams.length,0,'saving approval does not provision a second login');
  assert.equal((await store(f.env,'/connections',{user_id:USER_A})).connections[0].expires,null);
  const nativeToken=(await store(f.env,'/resolve',{token:g.tokens.access_token,resource:g.form.resource})).token;revokedNativeTokens.add(nativeToken);
  const ping=async token=>{
    const response=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'ping'})}));
    assert.equal(response.status,200,JSON.stringify(await response.clone().json()));
  };
  await ping(g.tokens.access_token);assert.ok(upstreams.includes('/auth/v1/verify'),'revoked native session repairs automatically while grant remains');
  const refresh=token=>store(f.env,'/refresh',{refresh_token:token,client_id:g.client.client_id,resource:g.form.resource});
  const replies=await Promise.all(Array.from({length:4},()=>refresh(g.tokens.refresh_token)));
  for(const reply of replies)assert.deepEqual(reply,replies[0]);
  const realNow=Date.now();t.mock.method(Date,'now',()=>realNow+100*365*86400000);
  await f.object.alarm();
  const recovered=await refresh(g.tokens.refresh_token);
  assert.equal(recovered.refresh_token,replies[0].refresh_token);assert.notEqual(recovered.access_token,replies[0].access_token);
  await ping(recovered.access_token);
  const next=await refresh(recovered.refresh_token);
  await assert.rejects(refresh(g.tokens.refresh_token),/invalid_grant/);
  await ping(next.access_token);
  assert.equal((await store(f.env,'/connections',{user_id:USER_A})).connections[0].expires,null);
  await store(f.env,'/revoke',{token:next.refresh_token,client_id:g.client.client_id});
  await assert.rejects(refresh(next.refresh_token),/invalid_grant/);
  await assert.rejects(store(f.env,'/resolve',{token:next.access_token,resource:g.form.resource}),/invalid_token/);
});

test('Approval is recoverable only for the same cookie, verified owner and unchanged permissions; legacy grants upgrade without scope expansion',async t=>{
  const f=fixture(),client=await store(f.env,'/client/create',{redirect_uris:['https://client.test/cb']}),audience='https://arbor.test/mcp',verifier='v'.repeat(50);
  const pending=await store(f.env,'/pending/create',{client_id:client.client_id,redirect_uri:client.redirect_uris[0],resource:audience,challenge:await hash(verifier),csrf:'csrf-proof',scopes:['arbor:read','finance:read']});
  const args={id:pending.id,csrf:'csrf-proof',user:{id:USER_A},upstream:jwt(USER_A),user_expires:Date.now()+3600000,selected_scopes:['arbor:read']};
  const approved=await store(f.env,'/approve',args);
  assert.deepEqual(await store(f.env,'/approve',args),approved);
  await assert.rejects(store(f.env,'/approve',{...args,user:{id:USER_B}}),/authorization_already_decided/);
  await assert.rejects(store(f.env,'/approve',{...args,csrf:'other'}),/invalid_authorization_request/);
  await assert.rejects(store(f.env,'/approve',{...args,selected_scopes:['finance:read']}),/authorization_decision_changed/);
  const now=Date.now();t.mock.method(Date,'now',()=>now+120000);
  const tokens=await store(f.env,'/exchange',{code:approved.code,client_id:client.client_id,redirect_uri:client.redirect_uris[0],code_verifier:verifier,resource:audience});
  const session=await store(f.env,'/resolve',{token:tokens.access_token,resource:audience});
  const key='connection:'+session.connection,before=await f.db.get(key);
  await f.db.put(key,{...before,delegation:null,expires:Date.now()-1});
  const upgraded=await store(f.env,'/resolve',{token:tokens.access_token,resource:audience});
  assert.deepEqual(upgraded.scopes,['arbor:read']);assert.equal(upgraded.delegation.persistent,true);assert.notEqual(upgraded.delegation.admin,true);
  assert.equal((await f.db.get(key)).expires,Number.MAX_SAFE_INTEGER);
});
