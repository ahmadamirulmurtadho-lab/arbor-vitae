import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url);
const read=(p)=>fs.readFileSync(new URL(p,root),'utf8');
const app=read('public/assets/app.js');
const invitePath=new URL('public/assets/invite-password.js',root);
const index=read('public/index.html');

// Static contract: session lifecycle.
assert.match(app,/this\.refreshPromise=null/,'client needs a single-flight refresh slot');
assert.match(app,/if\(this\.refreshPromise\)return this\.refreshPromise/,'concurrent refreshes must collapse to one request');
assert.match(app,/ensureFreshSession\(\{force=false\}=\{\}\)/,'force refresh path must exist');
assert.match(app,/Number\(state\.session\.expires_at\|\|0\)-Math\.floor\(Date\.now\(\)\/1000\)>300/,'refresh proactively before expiry');
assert.match(app,/status===401\|\|\(status===403&&\(\/bad_jwt\|jwt\.\*expired\|token\.\*expired\|expired\.\*token\//,'403 bad_jwt expiry must be refreshable');
assert.match(app,/async withSessionRetry\(operation\)/,'protected requests must retry once with a refreshed session');
assert.match(app,/setInterval\(maintainAuthSession,4\*60\*1000\)/,'active session should be maintained while app stays open');
assert.match(app,/window\.addEventListener\("focus",maintainAuthSession\)/,'returning to a sleeping tab should refresh when needed');
assert.match(app,/visibilitychange/,'visible tab should maintain session');
assert.match(app,/ACMS_SESSION_TEMPORARY/,'transient restore failure must preserve the stored session');
assert.match(app,/if\(isExplicitSessionRejection\(error\)\)\{clearSession\(\);return false;\}/,'restore may clear only an explicit auth rejection');
assert.match(app,/Sesi login masih valid, tetapi brankas privasi belum dapat dibuka\. Simpan Login tidak dihapus\./,'trusted vault failure must preserve authentication');

// Static contract: authentication success is no longer conflated with vault/data startup.
const loginStart=app.indexOf('el("loginForm").addEventListener("submit"');
assert.ok(loginStart>0,'login handler must be present');
const loginBlock=app.slice(loginStart,loginStart+5000);
assert.match(loginBlock,/let authenticated=false/);
assert.match(loginBlock,/authenticated=true/);
assert.match(loginBlock,/if\(!authenticated\)clearSession\(\)/,'post-auth startup failures must not erase a valid auth session');
assert.match(loginBlock,/Login berhasil, tetapi brankas privasi belum dapat dibuka/);
assert.match(loginBlock,/Email atau kata sandi tidak cocok\. Periksa kembali tanpa membuat ulang akun\./);
assert.match(loginBlock,/Email akun belum dikonfirmasi/);

// AUTH-CLEANUP-002: invitation flow is intentionally removed.
assert.equal(fs.existsSync(invitePath),false,'invite-password.js must be removed by Founder decision');
assert.doesNotMatch(index,/invite-password\.js|passwordSetupView|inviteExperience/,'invitation UI/script must no longer be shipped');
assert.match(index,/id="registrationView"/,'self-registration remains available');
assert.match(index,/id="registrationEmail"/);
assert.match(index,/id="registrationPassword"/);
assert.match(index,/id="registrationPasswordConfirm"/);
assert.doesNotMatch(app,/ACMS_INVITE_FLOW|acms_pending_invite_session/,'app runtime must not retain invite flow state');

// No privileged Supabase secret may leak into browser assets.
assert.doesNotMatch(app,/service_role|ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY/i);

// Runtime contract for the session client: extract only the class, with controlled fetch mocks.
const classStart=app.indexOf('  class AcmsHybridDataClient {');
const classEnd=app.indexOf('\n\n  let memorySession=null;',classStart);
assert.ok(classStart>0&&classEnd>classStart,'auth client class extractable');
const classSource=app.slice(classStart,classEnd);

function makeContext(fetchImpl,initialSession){
  const saved=[];
  const state={session:{...initialSession},user:initialSession.user||null};
  const window={dispatchEvent:()=>{}};
  class CustomEvent { constructor(type,init){this.type=type;this.detail=init?.detail;} }
  const context=vm.createContext({
    state,window,CustomEvent,
    saveSession:(session)=>saved.push(structuredClone(session)),
    reportError:()=>{},REQUEST_TIMEOUT_MS:2000,fetch:fetchImpl,
    AbortController,setTimeout,clearTimeout,Math,Date,Number,String,JSON,Object,Error,URL,console
  });
  vm.runInContext(`${classSource}\nglobalThis.TestClient=AcmsHybridDataClient;`,context);
  return {Client:context.TestClient,state,saved};
}

const now=Math.floor(Date.now()/1000);
let refreshCalls=0;
const refreshFetch=async(url)=>{
  if(String(url).includes('grant_type=refresh_token')){
    refreshCalls++;
    await new Promise(r=>setTimeout(r,20));
    return {ok:true,status:200,text:async()=>JSON.stringify({access_token:'new-access',refresh_token:'new-refresh',expires_in:3600,user:{id:'u1',email:'u@example.com'}})};
  }
  throw new Error(`unexpected ${url}`);
};
{
  const {Client,state,saved}=makeContext(refreshFetch,{access_token:'old-access',refresh_token:'old-refresh',expires_at:now-1,user:{id:'u1',email:'u@example.com'}});
  const client=new Client('https://project.supabase.co','publishable','https://data.example.com');
  const [a,b,c]=await Promise.all([client.ensureFreshSession(),client.ensureFreshSession(),client.ensureFreshSession()]);
  assert.equal(refreshCalls,1,'concurrent expiry checks must perform one refresh exchange');
  assert.equal(a.access_token,'new-access');
  assert.equal(b.refresh_token,'new-refresh');
  assert.equal(c.access_token,'new-access');
  assert.equal(state.session.refresh_token,'new-refresh','rotated refresh token must replace stored token');
  assert.equal(saved.at(-1).refresh_token,'new-refresh','rotated refresh token must be persisted');
}

let userCalls=0,forcedRefresh=0;
const expiredFetch=async(url,options={})=>{
  const u=String(url);
  if(u.includes('/auth/v1/user')){
    userCalls++;
    if(userCalls===1)return {ok:false,status:403,text:async()=>JSON.stringify({error_code:'bad_jwt',message:'token has invalid claims: token is expired'})};
    assert.match(String(options?.headers?.Authorization||''),/new-access/);
    return {ok:true,status:200,text:async()=>JSON.stringify({id:'u1',email:'u@example.com'})};
  }
  if(u.includes('grant_type=refresh_token')){
    forcedRefresh++;
    return {ok:true,status:200,text:async()=>JSON.stringify({access_token:'new-access',refresh_token:'rotated-refresh',expires_in:3600,user:{id:'u1',email:'u@example.com'}})};
  }
  throw new Error(`unexpected ${url}`);
};
{
  const {Client,state}=makeContext(expiredFetch,{access_token:'apparently-valid-but-expired',refresh_token:'old-refresh',expires_at:now+1800,user:{id:'u1',email:'u@example.com'}});
  const client=new Client('https://project.supabase.co','publishable','https://data.example.com');
  const user=await client.getUser(state.session.access_token);
  assert.equal(user.id,'u1');
  assert.equal(forcedRefresh,1,'server bad_jwt must force exactly one refresh');
  assert.equal(userCalls,2,'getUser must retry once with refreshed access token');
  assert.equal(state.session.refresh_token,'rotated-refresh');
}

console.log(JSON.stringify({
  ok:true,
  single_flight_refresh:true,
  rotated_refresh_persisted:true,
  expired_bad_jwt_retry:true,
  proactive_session_maintenance:true,
  auth_vs_vault_failure_separated:true,
  transient_restore_preserves_session:true,
  trusted_vault_failure_preserves_session:true,
  invitation_flow_removed:true,
  privileged_secret_not_in_browser:true
},null,2));
