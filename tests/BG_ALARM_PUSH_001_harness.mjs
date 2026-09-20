import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import { ACMSBackgroundReminderScheduler, __test } from "../worker/background-reminder.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
let pass=0;
function test(name,fn){return Promise.resolve().then(fn).then(()=>{pass++;console.log(`PASS ${String(pass).padStart(2,"0")} ${name}`);});}
function vapidFixture(){
  const {privateKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const jwk=privateKey.export({format:"jwk"});
  return {publicKey:Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,"base64url"),Buffer.from(jwk.y,"base64url")]).toString("base64url"),privateKey:jwk.d,subject:"https://acms-companion-neon-preview.acmsreports.workers.dev",jwk};
}
class FakeStorage{
  constructor(){this.map=new Map();this.alarmAt=null;}
  async put(k,v){this.map.set(k,structuredClone(v));}
  async get(k){return this.map.has(k)?structuredClone(this.map.get(k)):undefined;}
  async delete(k){this.map.delete(k);}
  async list({prefix=""}={}){return new Map([...this.map].filter(([k])=>String(k).startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)]));}
  async setAlarm(v){this.alarmAt=Number(v);}
  async deleteAlarm(){this.alarmAt=null;}
}
const source=(rel)=>fs.readFileSync(path.join(root,rel),"utf8");
const sha=async text=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))).toString("hex");

await test("recognized browser push endpoints allowed",()=>{
  assert.equal(__test.pushEndpointAllowed("https://fcm.googleapis.com/fcm/send/abc"),true);
  assert.equal(__test.pushEndpointAllowed("https://updates.push.services.mozilla.com/wpush/v2/abc"),true);
  assert.equal(__test.pushEndpointAllowed("https://web.push.apple.com/QP123"),true);
});
await test("arbitrary or local push endpoint rejected",()=>{
  assert.equal(__test.pushEndpointAllowed("https://example.com/push"),false);
  assert.equal(__test.pushEndpointAllowed("http://fcm.googleapis.com/test"),false);
  assert.equal(__test.pushEndpointAllowed("https://localhost/push"),false);
});
await test("device id and trigger contract validation",()=>{
  assert.equal(__test.safeDeviceId("123e4567-e89b-12d3-a456-426614174000"),"123e4567-e89b-12d3-a456-426614174000");
  assert.equal(__test.safeDeviceId("bad"),"");
  assert.deepEqual(__test.cleanTrigger({trigger_key:"a".repeat(64),due_at:123456}),{trigger_key:"a".repeat(64),due_at:123456});
  assert.equal(__test.cleanTrigger({trigger_key:"bad",due_at:1}),null);
});
await test("VAPID JWT has correct audience and verifies",async()=>{
  const f=vapidFixture();const env={ACMS_VAPID_PUBLIC_KEY:f.publicKey,ACMS_VAPID_PRIVATE_KEY:f.privateKey,ACMS_VAPID_SUBJECT:f.subject};
  const result=await __test.vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc",env,1_800_000_000_000);
  assert.match(result.authorization,/^vapid t=/);const token=result.authorization.match(/^vapid t=([^,]+), k=/)?.[1];assert.ok(token);
  const [h,p,s]=token.split(".");const payload=JSON.parse(Buffer.from(p,"base64url").toString());assert.equal(payload.aud,"https://fcm.googleapis.com");assert.equal(payload.sub,f.subject);assert.ok(payload.exp>1_800_000_000);
  const publicJwk={kty:"EC",crv:"P-256",x:f.jwk.x,y:f.jwk.y,ext:true,key_ops:["verify"]};
  const key=await crypto.subtle.importKey("jwk",publicJwk,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
  assert.equal(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,Buffer.from(s,"base64url"),new TextEncoder().encode(`${h}.${p}`)),true);
});
await test("subscribe stores endpoint only and no private reminder content",async()=>{
  const storage=new FakeStorage(),doObj=new ACMSBackgroundReminderScheduler({storage},{});
  const response=await doObj.subscribe({device_id:"123e4567-e89b-12d3-a456-426614174000",subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test",expirationTime:null,keys:{p256dh:"secret",auth:"secret"}}});
  assert.equal(response.status,200);const row=await storage.get("device:123e4567-e89b-12d3-a456-426614174000");assert.equal(row.endpoint,"https://fcm.googleapis.com/fcm/send/test");assert.equal("keys" in row,false);
});
await test("sync replaces device triggers with opaque key plus timestamp only",async()=>{
  const storage=new FakeStorage(),doObj=new ACMSBackgroundReminderScheduler({storage},{}),device="123e4567-e89b-12d3-a456-426614174000";
  await doObj.subscribe({device_id:device,subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test"}});
  const due=Date.now()+60_000;const response=await doObj.sync({device_id:device,triggers:[{trigger_key:"b".repeat(64),due_at:due,title:"PRIVATE",note:"PRIVATE"}]});assert.equal(response.status,200);
  const row=await storage.get(`trigger:${device}:${"b".repeat(64)}`);assert.equal(row.due_at,due);assert.equal("title" in row,false);assert.equal("note" in row,false);assert.ok(storage.alarmAt>=due);
});
await test("due trigger sends empty Web Push and is removed on success",async()=>{
  const storage=new FakeStorage(),f=vapidFixture(),env={ACMS_VAPID_PUBLIC_KEY:f.publicKey,ACMS_VAPID_PRIVATE_KEY:f.privateKey,ACMS_VAPID_SUBJECT:f.subject},doObj=new ACMSBackgroundReminderScheduler({storage},env),device="123e4567-e89b-12d3-a456-426614174000",key="c".repeat(64);
  await doObj.subscribe({device_id:device,subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test"}});await doObj.sync({device_id:device,triggers:[{trigger_key:key,due_at:Date.now()-10}]});
  const originalFetch=globalThis.fetch;let captured=null;globalThis.fetch=async(url,init)=>{captured={url:String(url),init};return new Response("",{status:201});};
  try{await doObj.alarm();}finally{globalThis.fetch=originalFetch;}
  assert.equal(captured.url,"https://fcm.googleapis.com/fcm/send/test");assert.equal(captured.init.method,"POST");assert.match(captured.init.headers.Authorization,/^vapid /);assert.equal(captured.init.body,undefined);assert.equal(await storage.get(`trigger:${device}:${key}`),undefined);
});
await test("transient push failure is bounded and rescheduled",async()=>{
  const storage=new FakeStorage(),f=vapidFixture(),env={ACMS_VAPID_PUBLIC_KEY:f.publicKey,ACMS_VAPID_PRIVATE_KEY:f.privateKey,ACMS_VAPID_SUBJECT:f.subject},doObj=new ACMSBackgroundReminderScheduler({storage},env),device="123e4567-e89b-12d3-a456-426614174000",key="d".repeat(64);
  await doObj.subscribe({device_id:device,subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test"}});await doObj.sync({device_id:device,triggers:[{trigger_key:key,due_at:Date.now()-10}]});
  const originalFetch=globalThis.fetch;globalThis.fetch=async()=>new Response("",{status:503});try{await doObj.alarm();}finally{globalThis.fetch=originalFetch;}
  const row=await storage.get(`trigger:${device}:${key}`);assert.equal(row.attempts,1);assert.ok(row.due_at>Date.now());
});
await test("dead subscription removes device and its triggers",async()=>{
  const storage=new FakeStorage(),f=vapidFixture(),env={ACMS_VAPID_PUBLIC_KEY:f.publicKey,ACMS_VAPID_PRIVATE_KEY:f.privateKey,ACMS_VAPID_SUBJECT:f.subject},doObj=new ACMSBackgroundReminderScheduler({storage},env),device="123e4567-e89b-12d3-a456-426614174000",key="e".repeat(64);
  await doObj.subscribe({device_id:device,subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test"}});await doObj.sync({device_id:device,triggers:[{trigger_key:key,due_at:Date.now()-10}]});
  const originalFetch=globalThis.fetch;globalThis.fetch=async()=>new Response("",{status:410});try{await doObj.alarm();}finally{globalThis.fetch=originalFetch;}
  assert.equal(await storage.get(`device:${device}`),undefined);assert.equal((await storage.list({prefix:`trigger:${device}:`})).size,0);
});
await test("disable removes device scheduler state",async()=>{
  const storage=new FakeStorage(),doObj=new ACMSBackgroundReminderScheduler({storage},{}),device="123e4567-e89b-12d3-a456-426614174000";await doObj.subscribe({device_id:device,subscription:{endpoint:"https://fcm.googleapis.com/fcm/send/test"}});await doObj.sync({device_id:device,triggers:[{trigger_key:"f".repeat(64),due_at:Date.now()+1000}]});await doObj.disable({device_id:device});assert.equal(await storage.get(`device:${device}`),undefined);assert.equal((await storage.list({prefix:`trigger:${device}:`})).size,0);assert.equal(storage.alarmAt,null);
});
await test("client sync sends no reminder title note or message",()=>{
  const text=source("public/assets/acms-reminder.js");const segment=text.slice(text.indexOf("async function syncBackgroundSchedule"),text.indexOf("async function disableBackgroundPush"));assert.ok(segment.includes("trigger_key"));assert.ok(segment.includes("due_at"));assert.equal(/title\s*:|note\s*:|message\s*:/.test(segment),false);
});
await test("service worker background notification is generic and payload-independent",()=>{
  const text=source("public/service-worker.js");assert.ok(text.includes('addEventListener("push"'));assert.ok(text.includes("Jadwal ACMS telah tiba"));assert.equal(text.includes("event.data"),false);assert.ok(text.includes("silent:true"));
});
await test("app bridge performs authenticated worker call without exposing access token API",()=>{
  const text=source("public/assets/app.js");assert.ok(text.includes("requestBackgroundReminder"));assert.equal(/getAccessToken\s*:/.test(text),false);
});
await test("logout attempts server-side device disable before local session clear",()=>{
  const text=source("public/assets/app.js");const start=text.indexOf("async function performTrueLogout");const block=text.slice(start,start+1000);assert.ok(block.indexOf("disableBackgroundPush")<block.indexOf("signOut(token)"));assert.ok(block.indexOf("signOut(token)")<block.indexOf("clearSession()"));
});
await test("wrangler declares isolated Durable Object scheduler",()=>{
  const cfg=source("wrangler.jsonc");assert.ok(cfg.includes('"ACMS_BG_REMINDER"'));assert.ok(cfg.includes('"ACMSBackgroundReminderScheduler"'));assert.ok(cfg.includes('"new_sqlite_classes"'));
});
await test("VAPID setup script never prints generated key values",()=>{
  const text=source("scripts/setup-bg-push-vapid.mjs");assert.ok(text.includes('secret", "put"'));assert.equal(/console\.log\([^\n]*(publicRaw|privateRaw|jwk\.d)/.test(text),false);
});
await test("invitation owner remains canonical expected hash",async()=>{
  assert.equal(await sha(source("public/assets/invite-password.js")),"9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5");
});

console.log(`BG-ALARM-PUSH-001 ${pass}/${pass} PASS`);
