import fs from "node:fs";
import assert from "node:assert/strict";

const registry=fs.readFileSync(new URL("../public/assets/companion-capability-registry.js",import.meta.url),"utf8");
const worker=fs.readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const chat=fs.readFileSync(new URL("../public/assets/companion-chat.js",import.meta.url),"utf8");
const maintainer=fs.readFileSync(new URL("../public/assets/ai-maintainer-companion-map.js",import.meta.url),"utf8");
const index=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");

const defs=[];
for(const line of registry.split(/\r?\n/)){
  const s=line.trim().replace(/,$/,"");
  if(!s.startsWith('["'))continue;
  try{const row=JSON.parse(s);if(row.length===10)defs.push(row);}catch{}
}
assert.equal(defs.length,69,"R12 registry record count changed; review AM1 mapping assumptions.");
const active=defs.filter(x=>x[8]==="active");
assert.equal(active.length,62);
const aliases=new Set(active.map(x=>x[4]).filter(Boolean));
const serverBlock=worker.split("const INTENT_TOOLSETS")[0];
const serverTools=new Set([...serverBlock.matchAll(/\{ type:"function", name:"([a-z0-9_]+)"/g)].map(m=>m[1]));
assert.deepEqual([...aliases].sort(),[...serverTools].sort(),"Browser/server Gemini tool contract drift detected.");
assert.match(chat,/if\(p==="fafa"\)throw providerError;/,"Fafa provider dependency routing changed.");
assert.match(chat,/Local Fifi remains the resilient fallback/,"Fifi local fallback routing changed.");
assert.match(maintainer,/mutation_execution_forbidden_in_maintainer_v1:true/);
assert.match(worker,/System Maintainer v1, auditor teknis READ-ONLY/);
assert.doesNotMatch(worker.slice(worker.indexOf("async function handleMaintainerAudit"),worker.indexOf("async function handleCompanionChat")),/tools\s*:\s*TOOLS/,"Maintainer must not receive Companion mutation tools.");
assert.match(worker,/ACMS_FOUNDER_USER_ID/);
assert.match(index,/>System Maintainer</);
assert.match(index,/ONLY FOR ADMINISTRATOR\./);
assert.match(index,/id="systemMaintainerContent" hidden/);
assert.doesNotMatch(index,/AI Maintainer/);
assert.doesNotMatch(maintainer,/AI Maintainer/);
assert.doesNotMatch(maintainer,/Gemini runtime/);
assert.match(worker,/ONLY FOR ADMINISTRATOR\./);
console.log(JSON.stringify({ok:true,registry_records:defs.length,active_capabilities:active.length,provider_aliases:aliases.size,server_tools:serverTools.size,contract_aligned:true,fifi_local_fallback:true,fafa_provider_dependent:true,maintainer_read_only:true},null,2));
