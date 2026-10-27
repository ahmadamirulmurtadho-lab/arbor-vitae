import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

const entry=`import {handleExplore,ArborExploreSession as BaseExplore} from './worker/explore.js';
import {handleMaintainerExploreSettings,readExploreSettings} from './worker/explore-settings.js';
export class ArborExploreSession extends BaseExplore{async fetch(r){const p=new URL(r.url).pathname;if(p==='/__test/state')return Response.json({session:await this.db.get('session'),alarm:await this.db.getAlarm()});if(p==='/__test/expire'){const s=await this.db.get('session');s.expires=Date.now()-1;await this.db.put('session',s);return Response.json({ok:true});}return super.fetch(r);}}
export default {async fetch(r,env,ctx){env.ASSETS={fetch:async()=>new Response('<head></head><body></body>')};const demo=await handleExplore(r,env,ctx);if(demo)return demo;const p=new URL(r.url).pathname;
if(p==='/__test/preview')return Response.json(await readExploreSettings({...env,AV_CONNECTOR_ORIGIN:'https://mahasiswa-explore-preview.arborvitae.workers.dev'}));
if(p==='/api/maintainer-explore')return handleMaintainerExploreSettings(r,env,{sameOrigin:r=>r.headers.get('Origin')==='https://demo.test',authorize:async r=>r.headers.get('Authorization')==='Bearer owner'?{user:{id:'owner'},maintainer:{is_founder:true}}:r.headers.get('Authorization')==='Bearer admin'?{user:{id:'admin'},maintainer:{is_founder:false}}:{error:Response.json({ok:false},{status:401})},unlock:async r=>r.headers.get('X-ACMS-Maintainer-Unlock')==='valid'?{ok:true}:{ok:false,error:Response.json({ok:false},{status:403})}});return new Response('not found',{status:404});}};`;

test('global demo duration is founder-controlled, CAS-protected, server-issued and keeps expiry cleanup isolated',async()=>{
  const built=await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',durableObjects:{AV_EXPLORE:{className:'ArborExploreSession',useSQLite:true}},r2Buckets:['ACMS_USER_ASSETS']}));
  const call=(path,{auth,unlock=false,method='GET',body,cookie,origin='https://demo.test',headers={}}={})=>mf.dispatchFetch('https://demo.test'+path,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(cookie?{Cookie:cookie}:{}),...(unlock?{'X-ACMS-Maintainer-Unlock':'valid'}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
  const save=(minutes,revision)=>call('/api/maintainer-explore',{auth:'owner',unlock:true,method:'POST',body:{duration_minutes:minutes,expected_revision:revision}});
  const configKey='__system_maintainer/explore/production/settings.v1.json';
  try{
    assert.equal((await(await call('/api/explore/config')).json()).duration_minutes,5);
    assert.equal((await call('/api/explore/config',{method:'POST',body:{duration_minutes:120}})).status,405);
    assert.equal((await call('/api/maintainer-explore')).status,401);
    assert.equal((await call('/api/maintainer-explore',{auth:'admin'})).status,403);
    assert.equal((await call('/api/maintainer-explore',{auth:'owner',origin:'https://evil.test'})).status,403);
    const firstResponse=await call('/api/explore/start',{method:'POST',body:{duration_minutes:1440}}),first=await firstResponse.json();
    assert.equal(first.duration_seconds,300);const cookie=firstResponse.headers.get('Set-Cookie').split(';')[0];
    const initial=await(await call('/api/maintainer-explore',{auth:'owner'})).json();assert.equal(initial.settings.revision,'initial');
    assert.equal((await call('/api/maintainer-explore',{auth:'owner',method:'POST',body:{duration_minutes:120,expected_revision:'initial'}})).status,403);
    let result=await save(120,'initial');assert.equal(result.status,200);let settings=(await result.json()).settings;
    assert.equal(settings.duration_seconds,7200);
    assert.equal((await(await call('/api/explore/config')).json()).duration_minutes,120);
    assert.equal((await(await call('/__test/preview')).json()).duration_minutes,5);
    const resumed=await(await call('/api/explore/start',{method:'POST',cookie,body:{duration_minutes:120}})).json();assert.equal(resumed.id,first.id);assert.equal(resumed.expires_at,first.expires_at);assert.equal(resumed.duration_seconds,300);
    const second=await(await call('/api/explore/start',{method:'POST',body:{duration_minutes:1}})).json();
    const third=await(await call('/api/explore/start',{method:'POST',body:{}})).json();
    for(const session of [second,third]){assert.equal(session.duration_seconds,7200);assert.ok(session.remaining_ms>7190000);}
    assert.notEqual(second.id,third.id);
    assert.equal((await call('/api/maintainer-explore',{auth:second.access_token})).status,403);
    assert.equal((await save(30,'initial')).status,409);
    for(const value of [0,-1,.5,1441,'60',null])assert.equal((await save(value,settings.revision)).status,400);
    assert.equal((await call('/api/maintainer-explore',{auth:'owner',unlock:true,method:'POST',body:{duration_minutes:60,expected_revision:settings.revision,scope:'user'}})).status,400);
    assert.equal((await call('/api/maintainer-explore',{auth:'owner',unlock:true,method:'POST',body:'x'.repeat(2100)})).status,413);
    const race=await Promise.all([save(60,settings.revision),save(90,settings.revision)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    settings=(await(await call('/api/maintainer-explore',{auth:'owner'})).json()).settings;
    result=await save(1440,settings.revision);assert.equal(result.status,200);settings=(await result.json()).settings;
    const fullDayResponse=await call('/api/explore/start',{method:'POST',body:{}}),fullDay=await fullDayResponse.json();assert.equal(fullDay.duration_seconds,86400);assert.match(fullDayResponse.headers.get('Set-Cookie'),/Max-Age=86400/);
    const ns=await mf.getDurableObjectNamespace('AV_EXPLORE'),fullDayStub=ns.get(ns.idFromName('session:'+fullDay.id));
    const fullDayState=await(await fullDayStub.fetch('https://internal/__test/state')).json();assert.equal(fullDayState.alarm,fullDay.expires_at);assert.equal(fullDayState.session.expires-fullDayState.session.created,86400000);
    result=await save(1,settings.revision);assert.equal(result.status,200);
    const short=await(await call('/api/explore/start',{method:'POST',body:{}})).json();assert.equal(short.duration_seconds,60);assert.ok(short.remaining_ms>59000);
    const bucket=await mf.getR2Bucket('ACMS_USER_ASSETS');const index=await(await bucket.get('__explore/v1/index/'+short.id+'.json')).json();assert.equal(index.expires,short.expires_at);
    const shortStub=ns.get(ns.idFromName('session:'+short.id));await shortStub.fetch('https://internal/__test/expire');
    assert.equal((await call('/api/explore/status',{auth:short.access_token})).status,410);
    await shortStub.fetch('https://internal/cleanup',{method:'POST'});
    assert.equal((await bucket.list({prefix:'__explore/v1/sessions/'+short.id+'/'})).objects.length,0);
    assert.ok(await bucket.get(configKey));assert.equal((await call('/api/explore/status',{auth:second.access_token})).status,200);
    const stored=await(await bucket.get(configKey)).json();assert.equal(stored.audit.length,4);assert.equal(stored.audit.at(-1).after_minutes,1);assert.equal(stored.audit.at(-1).actor_user_id,'owner');
    const original=JSON.stringify(stored);await bucket.put(configKey,'invalid json');assert.equal((await call('/api/explore/config')).status,503);assert.equal((await call('/api/explore/start',{method:'POST',body:{}})).status,503);await bucket.put(configKey,original);
    const ended=await(await call('/explore-ended')).text();assert.doesNotMatch(ended,/selama 5 menit/);assert.match(ended,/Daftar Arbor Vitae/);
  }finally{await mf.dispose();}
});
