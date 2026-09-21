import fs from "node:fs";
import assert from "node:assert/strict";
import { handleCredentialChangeRequest } from "../worker/recovery-auth.js";

const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
const worker=read("worker/index.js");
const recovery=read("worker/recovery-auth.js");
const css=read("public/assets/auth-access-launcher-014.css");

let pass=0;
const check=(name,fn)=>{fn();pass++;console.log(`PASS ${pass}: ${name}`);};

check("anonymous login no longer exposes public Learning entry",()=>{
  assert.doesNotMatch(html,/id="openPublicLearningButton"/);
  assert.doesNotMatch(html,/Encephalon dan Area 17 dapat dibuka tanpa login/i);
  assert.doesNotMatch(app,/openPublicLearningButton/);
});

check("login exposes Ganti sandi rather than direct Lupa sandi",()=>{
  assert.match(html,/id="forgotPasswordButton"[^>]*>Ganti sandi<\/button>/);
  assert.doesNotMatch(html,/id="forgotPasswordButton"[^>]*>Lupa sandi\?/);
});

check("credential center requires old email and old password",()=>{
  assert.match(html,/id="credentialChangeOldEmail"[^>]*required/);
  assert.match(html,/id="credentialChangeOldPassword"[^>]*required/);
  assert.match(html,/id="credentialChangeNewEmail"/);
  assert.match(html,/id="credentialChangeNewPassword"[^>]*required/);
  assert.match(html,/id="credentialChangeConfirm"[^>]*required/);
});

check("Recovery Key is a hidden last-layer fallback",()=>{
  assert.match(html,/id="openRecoveryKeyLayerButton"[^>]*>Pulihkan dengan Recovery Key<\/button>/);
  assert.match(html,/class="forgot-password-recovery hidden" id="recoveryPasswordLayer"/);
  assert.match(html,/Recovery Key · Layer Terakhir/);
  assert.match(app,/function setRecoveryKeyLayer\(open=false\)/);
});

check("credential change uses same-origin server bridge and clears local session after success",()=>{
  assert.match(app,/secureRecoveryBridgeRequest\("\/api\/auth\/change-credentials"/);
  const start=app.indexOf("async function submitCredentialChange");
  const end=app.indexOf("async function submitRecoveryPassword",start);
  const block=app.slice(start,end);
  assert.match(block,/current_password:currentPassword/);
  assert.match(block,/new_email:newEmail/);
  assert.match(block,/new_password:next/);
  assert.match(block,/clearSession\(\)/);
  assert.match(block,/showLogin\(\)/);
});

check("worker routes credential-change endpoint before self registration",()=>{
  assert.match(recovery,/CREDENTIAL_CHANGE_PATH = "\/api\/auth\/change-credentials"/);
  assert.match(recovery,/async function handleCredentialChangeRequest/);
  assert.match(worker,/handleCredentialChangeRequest/);
});

check("server verifies current password before admin credential update",()=>{
  const start=recovery.indexOf("async function handleCredentialChange");
  const end=recovery.indexOf("async function getUserWithAccessToken",start);
  const block=recovery.slice(start,end);
  assert.match(block,/signInWithPassword\(config, email, currentPassword\)/);
  assert.match(block,/verifiedEmail !== email/);
  assert.match(block,/updateCredentialsAsAdmin/);
  assert.match(block,/CREDENTIAL_CHANGE_LIMIT/);
});

check("successful login is gated before launcher when access is inactive",()=>{
  const start=app.indexOf("async function enterAuthenticatedLauncher");
  const end=app.indexOf("async function openAcmsWorkspace",start);
  const block=app.slice(start,end);
  assert.match(block,/if\(access\?\.allowed!==true\)/);
  assert.match(block,/showPaymentGate\(access\)/);
  assert.ok(block.indexOf("showPaymentGate(access)")<block.indexOf("showLauncher(access)"));
});

check("Learning is authenticated and activation-gated",()=>{
  const start=app.indexOf("async function openLearningWorkspace");
  const end=app.indexOf("async function openRuangSinaps",start);
  const block=app.slice(start,end);
  assert.match(block,/if\(!state\.user\|\|!state\.session\)/);
  assert.match(block,/const gate=await enforceAccessGate\(\)/);
  assert.match(block,/if\(!gate\.allowed\)return false/);
  assert.ok(block.indexOf("enforceAccessGate()")<block.indexOf("showLearningWorkspace"));
});

check("payment gate cannot return an inactive user to launcher",()=>{
  assert.match(app,/paymentGateLogoutButton"\)\?\.addEventListener\("click",\(\)=>\{void performTrueLogout\(\);\}\)/);
  assert.doesNotMatch(app,/paymentGateLogoutButton"\)\?\.addEventListener\("click",\(\)=>showLauncher/);
});

check("registration returns to login and explains activation-before-services",()=>{
  assert.match(app,/Akun Arbor Vitae berhasil dibuat\. Silakan masuk; status aktivasi akan diperiksa sebelum Learning atau Finance dapat dibuka\./);
  assert.match(app,/destination:"LOGIN"/);
});

check("payment surface is branded for Arbor Vitae ecosystem",()=>{
  assert.match(html,/Aktivasi Arbor Vitae/);
  assert.match(html,/akses Arbor Vitae Learning dan Arbor Vitae Finance belum aktif/i);
  assert.doesNotMatch(html.match(/id="paymentGateView"[\s\S]*?id="launcherView"/)?.[0]||"",/Aktivasi ACMS/);
});

check("launcher redesign preserves canonical service IDs and compact cards",()=>{
  assert.match(html,/id="openLearningWorkspaceButton"/);
  assert.match(html,/id="openAcmsWorkspaceButton"/);
  assert.match(html,/Arbor Vitae Finance/);
  assert.match(css,/grid-template-columns:96px minmax\(0,1fr\)/);
  assert.match(css,/width:96px/);
  assert.match(css,/@media \(max-width:760px\)/);
});

check("release cache marker is present",()=>{
  assert.match(html,/AUTH-ACCESS-LAUNCHER-014-20260921/);
  assert.match(html,/authaccess=014/);
  assert.match(html,/auth-access-launcher-014\.css\?v=auth-access-launcher-014/);
});

function json(payload,status=200){
  return new Response(JSON.stringify(payload),{status,headers:{"Content-Type":"application/json"}});
}
function makeRequest(body,ip){
  return new Request("https://arbor.example/api/auth/change-credentials",{
    method:"POST",
    headers:{Origin:"https://arbor.example","Content-Type":"application/json","CF-Connecting-IP":ip},
    body:JSON.stringify(body)
  });
}
function env(){
  return {
    ACMS_SUPABASE_URL:"https://auth-014.supabase.co",
    ACMS_SUPABASE_SECRET_KEY:"qa-admin-credential-014",
    ACMS_SUPABASE_PUBLISHABLE_KEY:"qa-browser-credential-014"
  };
}

{
  const originalFetch=globalThis.fetch;
  const calls=[];
  let adminBody=null;
  globalThis.fetch=async(url,options={})=>{
    const u=new URL(String(url));
    const body=options.body?JSON.parse(options.body):{};
    calls.push({path:u.pathname,method:options.method||"GET",body});
    if(u.pathname==="/auth/v1/token"){
      const email=String(body.email||"");
      return json({
        access_token:"access-014",
        refresh_token:"refresh-014",
        expires_in:3600,
        user:{id:"00000000-0000-4000-8000-000000000014",email}
      });
    }
    if(u.pathname==="/auth/v1/admin/users/00000000-0000-4000-8000-000000000014"&&options.method==="PUT"){
      adminBody=body;
      return json({id:"00000000-0000-4000-8000-000000000014",email:body.email||"old014@example.test"});
    }
    if(u.pathname==="/auth/v1/logout"&&options.method==="POST")return new Response(null,{status:204});
    throw new Error("Unexpected request "+u.pathname);
  };
  try{
    const response=await handleCredentialChangeRequest(makeRequest({
      email:"old014@example.test",
      current_password:"Old-Password-014!",
      new_email:"new014@example.test",
      new_password:"New-Password-014!",
      confirmation:"New-Password-014!"
    },"198.51.100.14"),env());
    const payload=await response.json();
    check("credential bridge changes email+password only after old credentials verify",()=>{
      assert.equal(response.status,200);
      assert.equal(payload.credentials_changed,true);
      assert.equal(payload.email_changed,true);
      assert.equal(payload.email,"new014@example.test");
      assert.deepEqual(adminBody,{password:"New-Password-014!",email:"new014@example.test",email_confirm:true});
      assert.equal(calls.filter(c=>c.path==="/auth/v1/token").length,2);
      assert.ok(calls.some(c=>c.path==="/auth/v1/logout"));
    });
  }finally{globalThis.fetch=originalFetch;}
}

{
  const originalFetch=globalThis.fetch;
  let adminBody=null;
  globalThis.fetch=async(url,options={})=>{
    const u=new URL(String(url));
    const body=options.body?JSON.parse(options.body):{};
    if(u.pathname==="/auth/v1/token")return json({
      access_token:"access-015",refresh_token:"refresh-015",expires_in:3600,
      user:{id:"00000000-0000-4000-8000-000000000015",email:body.email}
    });
    if(u.pathname==="/auth/v1/admin/users/00000000-0000-4000-8000-000000000015"&&options.method==="PUT"){
      adminBody=body;return json({id:"00000000-0000-4000-8000-000000000015",email:"same015@example.test"});
    }
    if(u.pathname==="/auth/v1/logout"&&options.method==="POST")return new Response(null,{status:204});
    throw new Error("Unexpected request "+u.pathname);
  };
  try{
    const response=await handleCredentialChangeRequest(makeRequest({
      email:"same015@example.test",
      current_password:"Old-Password-015!",
      new_email:"",
      new_password:"New-Password-015!",
      confirmation:"New-Password-015!"
    },"198.51.100.15"),env());
    const payload=await response.json();
    check("credential bridge supports password-only change without rewriting email",()=>{
      assert.equal(response.status,200);
      assert.equal(payload.email_changed,false);
      assert.deepEqual(adminBody,{password:"New-Password-015!"});
    });
  }finally{globalThis.fetch=originalFetch;}
}

{
  const originalFetch=globalThis.fetch;
  let adminCalled=false;
  globalThis.fetch=async(url)=>{
    const u=new URL(String(url));
    if(u.pathname==="/auth/v1/token")return json({code:"invalid_credentials",message:"bad"},400);
    if(u.pathname.startsWith("/auth/v1/admin/users/")){adminCalled=true;return json({},200);}
    throw new Error("Unexpected request "+u.pathname);
  };
  try{
    const response=await handleCredentialChangeRequest(makeRequest({
      email:"bad016@example.test",
      current_password:"wrong",
      new_password:"New-Password-016!",
      confirmation:"New-Password-016!"
    },"198.51.100.16"),env());
    const payload=await response.json();
    check("invalid old password fails before any admin mutation",()=>{
      assert.equal(response.status,400);
      assert.equal(payload.code,"CURRENT_CREDENTIALS_NOT_VERIFIED");
      assert.equal(adminCalled,false);
      assert.doesNotMatch(JSON.stringify(payload),/stack|authorization/i);
    });
  }finally{globalThis.fetch=originalFetch;}
}

console.log(`\nAUTH_ACCESS_LAUNCHER_014_PASS ${pass}/${pass}`);
