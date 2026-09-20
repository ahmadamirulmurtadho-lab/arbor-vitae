import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {createHash,webcrypto} from "node:crypto";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(name)=>fs.readFileSync(path.join(root,name),"utf8");
const sha=(name)=>createHash("sha256").update(fs.readFileSync(path.join(root,name))).digest("hex");
const sources={
  engine:read("public/assets/companion-ami-wellness-engine.js"),
  profile:read("public/assets/companion-ami-profile.js"),
  ui:read("public/assets/companion-ami-ui.js"),
  css:read("public/assets/companion-ami.css"),
  phone:read("public/assets/focus-companion-phone.js"),
  html:read("public/index.html")
};
const results=[];
async function check(name,fn){try{await fn();results.push({name,status:"PASS"});}catch(error){results.push({name,status:"FAIL",error:error?.stack||String(error)});}}

function fakeIndexedDB(){
  const databases=new Map();
  function open(name,version){
    const request={result:null,error:null};
    queueMicrotask(()=>{
      let state=databases.get(name),upgrade=false;
      if(!state){state={version,stores:new Map()};databases.set(name,state);upgrade=true;}
      const db={
        objectStoreNames:{contains:(storeName)=>state.stores.has(storeName)},
        createObjectStore(storeName,{keyPath}={}){if(!state.stores.has(storeName))state.stores.set(storeName,{keyPath:keyPath||"id",records:new Map()});return{};},
        transaction(storeName){
          const tx={oncomplete:null,onerror:null,onabort:null};
          tx.objectStore=()=>{
            const store=state.stores.get(storeName);if(!store)throw new Error(`Missing store ${storeName}`);
            return{
              get(id){const child={result:null,error:null};queueMicrotask(()=>{child.result=store.records.get(id)||undefined;child.onsuccess?.();});return child;},
              put(record){queueMicrotask(()=>{store.records.set(record[store.keyPath],record);tx.oncomplete?.();});return{};},
              delete(id){queueMicrotask(()=>{store.records.delete(id);tx.oncomplete?.();});return{};}
            };
          };
          return tx;
        },
        close(){}
      };
      request.result=db;
      if(upgrade)request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  }
  return{api:{open},databases};
}

function runtime(){
  let activeUser={id:"account-a"};
  const idb=fakeIndexedDB();
  const windowObject={
    indexedDB:idb.api,
    ACMS_APP_BRIDGE:{getCurrentUser:()=>activeUser,isDemoMode:()=>false},
    addEventListener(){},dispatchEvent(){return true;}
  };
  const context=vm.createContext({
    window:windowObject,indexedDB:idb.api,crypto:webcrypto,console,Date,Intl,Math,Object,Array,String,Number,Boolean,JSON,RegExp,Error,Map,Set,Promise,
    TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,structuredClone,queueMicrotask,
    CustomEvent:class CustomEvent{constructor(type,options={}){this.type=type;this.detail=options.detail;}}
  });
  vm.runInContext(sources.engine,context,{filename:"companion-ami-wellness-engine.js"});
  vm.runInContext(sources.profile,context,{filename:"companion-ami-profile.js"});
  return{
    engine:windowObject.ACMSCompanionAmiWellnessEngine,
    profile:windowObject.ACMSCompanionAmiProfile,
    setUser:(id)=>{activeUser=id?{id}:null;},
    databases:idb.databases
  };
}

const base={age:30,sex:"male",weight_kg:70,height_cm:175,activity_level:"moderate"};
const female={age:28,sex:"female",weight_kg:58,height_cm:162,activity_level:"light"};
const rt=runtime(),engine=rt.engine;

await check("male Revised Harris-Benedict BMR is exact",()=>assert.equal(engine.calculate(base).bmr_kcal,88.362+13.397*70+4.799*175-5.677*30));
await check("female Revised Harris-Benedict BMR is exact",()=>assert.equal(engine.calculate(female).bmr_kcal,447.593+9.247*58+3.098*162-4.330*28));
await check("BMI formula is exact",()=>assert.equal(engine.calculate(base).bmi,70/(1.75**2)));
for(const [level,factor] of [["sedentary",1.20],["light",1.375],["moderate",1.55],["high",1.725],["very_high",1.90]]){
  await check(`activity ${level} uses ${factor}`,()=>assert.equal(engine.activityFactor(level),factor));
}
await check("TDEE is BMR times controlled activity",()=>{const out=engine.calculate(base);assert.equal(out.tdee_kcal,out.bmr_kcal*1.55);});
await check("carbohydrate is 60 percent TDEE divided by four",()=>{const out=engine.calculate(base);assert.equal(out.carbohydrate_g,out.tdee_kcal*.60/4);});
await check("protein is 15 percent TDEE divided by four",()=>{const out=engine.calculate(base);assert.equal(out.protein_g,out.tdee_kcal*.15/4);});
await check("fat is 25 percent TDEE divided by nine",()=>{const out=engine.calculate(base);assert.equal(out.fat_g,out.tdee_kcal*.25/9);});
await check("free sugar maximum is 5 percent TDEE divided by four",()=>{const out=engine.calculate(base);assert.equal(out.free_sugar_max_g,out.tdee_kcal*.05/4);});
await check("macro units remain grams and energy remains kcal",()=>{const out=engine.calculate(base);assert.ok(out.tdee_kcal>out.carbohydrate_g);assert.equal(Object.hasOwn(out,"water_ml"),true);});
await check("same inputs produce byte-identical deterministic output",()=>assert.equal(JSON.stringify(engine.calculate(base)),JSON.stringify(engine.calculate({...base}))));

const clinical={systolic_bp:150,diastolic_bp:95,total_cholesterol:260,ldl:170,hdl:45,triglycerides:220,examination_date:"2026-08-20"};
await check("optional blood pressure cannot alter engine output",()=>assert.deepEqual(engine.calculate({...base,systolic_bp:150,diastolic_bp:95}),engine.calculate(base)));
await check("optional total cholesterol cannot alter engine output",()=>assert.deepEqual(engine.calculate({...base,total_cholesterol:260}),engine.calculate(base)));
await check("optional LDL HDL and triglycerides cannot alter engine output",()=>assert.deepEqual(engine.calculate({...base,ldl:170,hdl:45,triglycerides:220}),engine.calculate(base)));
await check("optional examination date cannot alter engine output",()=>assert.deepEqual(engine.calculate({...base,examination_date:"2026-08-20"}),engine.calculate(base)));
await check("all optional records together cannot alter seven outputs",()=>{const a=engine.calculate(base),b=engine.calculate({...base,...clinical});for(const key of ["tdee_kcal","carbohydrate_g","protein_g","fat_g","free_sugar_max_g","fibre_g","water_ml"])assert.equal(b[key],a[key]);});

await check("invalid age is rejected",()=>assert.throws(()=>engine.calculate({...base,age:0}),/age/));
await check("invalid weight is rejected",()=>assert.throws(()=>engine.calculate({...base,weight_kg:-1}),/weight_kg/));
await check("invalid height is rejected",()=>assert.throws(()=>engine.calculate({...base,height_cm:0}),/height_cm/));
await check("invalid activity is rejected",()=>assert.throws(()=>engine.calculate({...base,activity_level:"extreme"}),/Aktivitas/));
await check("missing required input is rejected",()=>{const value={...base};delete value.weight_kg;assert.throws(()=>engine.calculate(value),/wajib/);});
await check("NaN and Infinity are rejected",()=>{assert.throws(()=>engine.calculate({...base,weight_kg:NaN}),/finite/);assert.throws(()=>engine.calculate({...base,height_cm:Infinity}),/finite/);});
await check("male 19-29 verified AKG row is 37 g and 2500 mL",()=>assert.deepEqual(JSON.parse(JSON.stringify(engine.lookupAkg(25,"male"))),{status:"verified",ruleset_id:"akg-id-2019-founder-verified-subset-v1",fibre_g:37,water_ml:2500}));
await check("female 19-29 verified AKG row is 32 g and 2350 mL",()=>assert.deepEqual(JSON.parse(JSON.stringify(engine.lookupAkg(25,"female"))),{status:"verified",ruleset_id:"akg-id-2019-founder-verified-subset-v1",fibre_g:32,water_ml:2350}));
await check("unsupported AKG group never fabricates fibre or water",()=>assert.deepEqual(JSON.parse(JSON.stringify(engine.lookupAkg(30,"male"))),{status:"needs-ruleset",ruleset_id:"akg-id-2019-founder-verified-subset-v1",fibre_g:null,water_ml:null}));

await check("profile persistence is encrypted and account scoped",async()=>{
  const normalized=rt.profile.normalizeProfile({...base,...clinical});
  const saved=await rt.profile.save(normalized);assert.equal(saved.encrypted,true);assert.equal(saved.owner_id,"account-a");
  const loaded=await rt.profile.load();assert.equal(loaded.age,30);assert.equal(loaded.records.systolic_bp,150);
  rt.setUser("account-b");assert.equal(await rt.profile.load(),null);
  await rt.profile.save({...female,systolic_bp:110});assert.equal((await rt.profile.load()).sex,"female");
  rt.setUser("account-a");assert.equal((await rt.profile.load()).sex,"male");
  const db=rt.databases.get("ACMS_AMI_PRIVATE_HEALTH_PROFILE_V1"),rows=[...db.stores.get("profiles").records.values()];
  assert.equal(rows.length,2);for(const row of rows){assert.ok(row.ciphertext instanceof ArrayBuffer);assert.ok(row.iv instanceof Uint8Array);assert.equal(Object.hasOwn(row,"age"),false);assert.equal(Object.hasOwn(row,"weight_kg"),false);}
});
await check("profile source contains no plaintext localStorage or server path",()=>{assert.doesNotMatch(sources.profile,/localStorage|sessionStorage|fetch\s*\(|supabase|neon|service_role/i);assert.match(sources.profile,/AES-GCM/);assert.match(sources.profile,/additionalData:aad\(ownerId,id\)/);});
await check("local engine contains no AI provider or mutation path",()=>assert.doesNotMatch(sources.engine,/gemini|provider|fetch\s*\(|executeTool|ACMSCompanionActions|XMLHttpRequest/i));

await check("Klinik dr. Ami entry and screen exist",()=>{assert.match(sources.html,/id="openCompanionAmiApp"/);assert.match(sources.html,/data-companion-screen="ami"/);assert.match(sources.phone,/showView\("ami"\)/);});
await check("seven compact primary result outputs exist",()=>{for(const id of ["amiResultTdee","amiResultCarbohydrate","amiResultProtein","amiResultFat","amiResultSugar","amiResultFibre","amiResultWater"])assert.match(sources.html,new RegExp(`id="${id}"`));assert.match(sources.css,/\.ami-results-list/);});
await check("Chat Dokter Ami integration remains additive to AMI-LOCAL",()=>{assert.match(sources.html,/Chat Dokter Ami/);assert.match(sources.ui,/ACMSCompanionAmiChat\?\.open/);assert.doesNotMatch(sources.ui,/sendMessage|executeTool|Gemini|fetch\s*\(/);});
await check("Ami scripts load in deterministic dependency order",()=>{const engineAt=sources.html.indexOf("companion-ami-wellness-engine.js"),profileAt=sources.html.indexOf("companion-ami-profile.js"),uiAt=sources.html.indexOf("companion-ami-ui.js"),phoneAt=sources.html.indexOf("focus-companion-phone.js");assert.ok(engineAt>=0&&engineAt<profileAt&&profileAt<uiAt&&uiAt<phoneAt);});
await check("Ami CSS remains scoped and does not add global responsive breakpoints",()=>{assert.doesNotMatch(sources.css,/@media|\bbody\b|:root|\.dashboard|#focusBoard/);assert.match(sources.css,/\.companion-ami-app/);});
await check("no rejected UX-FINAL voice package is present",()=>{assert.equal(fs.existsSync(path.join(root,"public/assets/companion-voice.js")),false);assert.equal(fs.existsSync(path.join(root,"tests/VOICE_WAKE_001_harness.mjs")),false);});

const frozen=Object.freeze({
  "public/assets/companion-fifi-generic-engine.js":"ab31fdba23598eb3e0eb2032bed19e1905642bd096177022f7525dbff1adb727",
  "public/assets/companion-chat-actions.js":"eb5b2b08d09aaa3d4fb51384e9bf02baa305ca161e324af79f5f81c784bf6c01",
  "public/assets/companion-capability-registry.js":"66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5",
  "public/assets/companion-chat-provider-gemini.js":"777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb",
  "public/assets/app.js":"8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470",
  "worker/index.js":"c2d3b3f7a2e4d2df997ddf9233a924ab12034923b99f9ad8e32cc439ff5be3e8",
  "worker/recovery-auth.js":"3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713",
  "public/assets/invite-password.js":"9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5",
  "public/assets/auth-early-startup.js":"db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd",
  "public/assets/companion-memory-store.js":"167ebd304d832dbd211b880aa8915fc7b77368b64f59f12fe54a3de6d47a1f3a",
  "public/assets/companion-chat-store.js":"e7e6ff44905fbba062d6b1938f0fac73a4134e59ccaf31a19c335cec073575d6",
  "public/assets/privacy-vault.js":"0ab1cc5ddebe2664b5c559f0b36f38f82c803bd8d05d93e03e92949587a368b6",
  "public/config.js":"5444e67e0cd0aee77a4c641b4789c46e20ef3c18cdb4a4d72bcebf7b4848ced0",
  "wrangler.jsonc":"0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572",
  "database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql":"0ec2d746a25f4df35862f524d8d452b136a0358ad094a4992fecfe05f784a741",
  "database/ACMS_M4A_RECOVERY_BRIDGE_POST_APPLY_VERIFY.sql":"8278eb13a6d546459086fe3943ff88b24d97ef7b8b7eb9590a85160231942496",
  "database/ACMS_M4A_RECOVERY_BRIDGE_ROLLBACK_OPTIONAL.sql":"532c9e51f3a49fd171ce5803420ccf0ce8f11a12c7596ffc7acc25009d1b4068",
  "database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql":"03c0c0a9e844cccf5c861d61d8cd89934864700aa17ff7b5fdca83cd47076327"
});
await check("no-touch and DB/RLS hashes remain unchanged",()=>{for(const [file,expected] of Object.entries(frozen))assert.equal(sha(file),expected,file);});

const failed=results.filter((item)=>item.status==="FAIL");
console.log(JSON.stringify({harness:"AMI-LOCAL-001/R1 deterministic wellness and privacy",ok:failed.length===0,total:results.length,passed:results.length-failed.length,failed:failed.length,results},null,2));
if(failed.length)process.exitCode=1;
