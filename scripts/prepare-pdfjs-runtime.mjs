import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
import {PDFJS_RUNTIME_HASHES} from './verify-pdfjs-runtime.mjs';

const VERSION="5.6.205";
const BASE="https://cdn.jsdelivr.net/npm/pdfjs-dist@"+VERSION;
const TARGET=path.resolve("public/assets/vendor/pdfjs");
const files=[
  ["build/pdf.min.mjs","pdf.min.mjs",100000,PDFJS_RUNTIME_HASHES['pdf.min.mjs']],
  ["build/pdf.worker.min.mjs","pdf.worker.min.mjs",500000,PDFJS_RUNTIME_HASHES['pdf.worker.min.mjs']],
  ["LICENSE","LICENSE",1000],
  ["wasm/openjpeg_nowasm_fallback.js","wasm/openjpeg_nowasm_fallback.js",400000,PDFJS_RUNTIME_HASHES['wasm/openjpeg_nowasm_fallback.js']],
  ["wasm/openjpeg.wasm","wasm/openjpeg.wasm",200000,PDFJS_RUNTIME_HASHES['wasm/openjpeg.wasm']],
  ["wasm/LICENSE_OPENJPEG","wasm/LICENSE_OPENJPEG",2000],
  ["wasm/LICENSE_PDFJS_OPENJPEG","wasm/LICENSE_PDFJS_OPENJPEG",1000]
];

async function fetchWithRetry(url,attempts=4){
  let lastError=null;
  for(let i=1;i<=attempts;i++){
    try{
      const response=await fetch(url,{redirect:"follow",headers:{"User-Agent":"Arbor-Vitae-Build/026"},signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error("HTTP "+response.status+" "+response.statusText);
      return new Uint8Array(await response.arrayBuffer());
    }catch(error){
      lastError=error;
      if(i<attempts)await new Promise(resolve=>setTimeout(resolve,i*1500));
    }
  }
  throw lastError||new Error("FETCH_FAILED");
}

await fs.mkdir(TARGET,{recursive:true});
for(const [remote,local,minBytes,sha256] of files){
  const bytes=await fetchWithRetry(BASE+"/"+remote);
  if(bytes.byteLength<minBytes)throw new Error(local+" terlalu kecil ("+bytes.byteLength+" bytes)");
  if(sha256&&createHash("sha256").update(bytes).digest("base64")!==sha256)throw new Error(local+" checksum mismatch");
  await fs.mkdir(path.dirname(path.join(TARGET,local)),{recursive:true});
  await fs.writeFile(path.join(TARGET,local),bytes);
  console.log("Prepared",local,bytes.byteLength,"bytes");
}
await fs.writeFile(path.join(TARGET,"version.json"),JSON.stringify({
  package:"pdfjs-dist",
  version:VERSION,
  source:BASE,
  generated_at:new Date().toISOString()
},null,2)+"\n");
console.log("PDF.js same-origin runtime prepared:",VERSION);
