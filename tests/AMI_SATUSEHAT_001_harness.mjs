import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {AMI_SATUSEHAT_STATUS,AMI_SATUSEHAT_CONFIG,satusehatAdapterStatus} from "../worker/ami-satusehat.js";
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const moduleSource=fs.readFileSync(path.join(root,"worker/ami-satusehat.js"),"utf8"),routerSource=fs.readFileSync(path.join(root,"worker/ami-medical-tool-router.js"),"utf8"),workerSource=fs.readFileSync(path.join(root,"worker/index.js"),"utf8"),clientSource=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8"),configSource=fs.readFileSync(path.join(root,"public/config.js"),"utf8");
let pass=0,fail=0;async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}

await check("STATUS-001 exact waiting status",()=>assert.equal(AMI_SATUSEHAT_STATUS,"WAITING_FOR_OFFICIAL_CREDENTIAL"));
await check("STATUS-002 adaptor is disabled and unauthorized",()=>{const status=satusehatAdapterStatus();assert.equal(status.enabled,false);assert.equal(status.authorized_for_use,false);});
await check("STATUS-003 token request and live probe are absent",()=>{assert.equal(AMI_SATUSEHAT_CONFIG.token_request_implemented,false);assert.equal(AMI_SATUSEHAT_CONFIG.live_probe_enabled,false);assert.doesNotMatch(moduleSource,/\bfetch\s*\(/);});
await check("AUTH-001 official auth model is documented",()=>{assert.equal(AMI_SATUSEHAT_CONFIG.authentication,"oauth2_client_credentials");assert.equal(AMI_SATUSEHAT_CONFIG.grant_type,"client_credentials");});
await check("AUTH-002 official sandbox and production endpoints are separated",()=>{assert.match(AMI_SATUSEHAT_CONFIG.sandbox_token_endpoint,/satusehat-stg/);assert.equal(AMI_SATUSEHAT_CONFIG.production_token_endpoint,"https://api-satusehat.kemkes.go.id/oauth2/v1/accesstoken");});
await check("AUTH-003 only server environment names are declared",()=>assert.deepEqual(AMI_SATUSEHAT_CONFIG.server_environment,["SATUSEHAT_CLIENT_ID","SATUSEHAT_CLIENT_SECRET","SATUSEHAT_ENV"]));
await check("ROUTE-001 explicit SATUSEHAT query maps deterministically",()=>{const route=classifyAmiMedicalToolIntent("Ambil data dari SATUSEHAT");assert.equal(route.intent,"indonesia_health_api");assert.equal(route.tool,"satusehat");});
await check("ROUTE-002 casual query does not map",()=>assert.equal(classifyAmiMedicalToolIntent("Halo Ami").tool,null));
await check("ROUTE-003 disabled route performs zero fetch calls",async()=>{let calls=0;const result=await executeAmiMedicalToolRoute({query:"Cari data SATUSEHAT",fetchFn:async()=>{calls++;throw new Error("must not run");}});assert.equal(calls,0);assert.equal(result.called,false);assert.equal(result.error.code,"SATUSEHAT_WAITING_FOR_OFFICIAL_CREDENTIAL");});
await check("PRIV-001 no credential values in public source",()=>{for(const source of [clientSource,configSource])assert.doesNotMatch(source,/SATUSEHAT_CLIENT_SECRET|accesstoken|client_credentials/);});
await check("PRIV-002 no frontend token storage",()=>{assert.equal(AMI_SATUSEHAT_CONFIG.frontend_token_storage,false);assert.doesNotMatch(routerSource,/localStorage|sessionStorage/);});
await check("WIRE-001 SATUSEHAT is not an AI provider",()=>{assert.doesNotMatch(workerSource,/AI_PROVIDER_IDS[^;]*satusehat/);assert.match(workerSource,/SATUSEHAT DISABLED/);});

console.log(`AMI-SATUSEHAT-001: ${pass}/${pass+fail} PASS (disabled skeleton)`);if(fail)process.exitCode=1;
