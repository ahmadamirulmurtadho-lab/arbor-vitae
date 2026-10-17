import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {FILES,VERSION,sha256} from "./pdfjs-runtime-config.mjs";

const origin=process.env.ARBOR_PRODUCTION_URL||"https://mahasiswa.arborvitae.workers.dev";
const report={origin,checkedAt:new Date().toISOString(),status:"PENDING",checks:[]};
async function checkAsset(route,expectedHash,mime){
  const response=await fetch(origin+route+(route.includes("?")?"&":"?")+"reader_release=018",{headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(20000)});
  const bytes=new Uint8Array(await response.arrayBuffer());
  const actualHash=sha256(bytes);
  const contentType=response.headers.get("Content-Type")||"";
  const pass=response.status===200&&actualHash===expectedHash&&mime.test(contentType);
  report.checks.push({route,status:response.status,bytes:bytes.length,contentType,sha256:actualHash,pass});
  if(!pass)throw Error("PRODUCTION_ASSET_MISMATCH: "+route);
  return {response,bytes};
}
try{
  const readerBytes=await fs.readFile("public/assets/arbor-document-reader.js");
  const offlineBytes=await fs.readFile("public/assets/arbor-library-offline.js");
  const indexBytes=await fs.readFile("public/index.html");
  const [index,reader]=await Promise.all([
    checkAsset("/",sha256(indexBytes),/text\/html/i),
    checkAsset("/assets/arbor-document-reader.js",sha256(readerBytes),/(?:java|ecma)script/i)
  ]);
  assert.match(new TextDecoder().decode(index.bytes),/arbor-document-reader\.js\?v=[^"]*reliability=018/);
  assert.match(new TextDecoder().decode(reader.bytes),/const VERSION="arbor-document-reader-034";/);
  const csp=index.response.headers.get("Content-Security-Policy")||"";
  assert.match(csp,/script-src 'self'/);
  assert.match(csp,/worker-src 'self' blob:/);
  assert.doesNotMatch(csp,/unsafe-eval|wasm-unsafe-eval/);
  report.checks.push({route:"CSP",pass:true,scriptSrc:"self",workerSrc:"self blob"});
  await checkAsset("/assets/arbor-library-offline.js",sha256(offlineBytes),/(?:java|ecma)script/i);
  const manifestResponse=await fetch(origin+"/assets/vendor/pdfjs/version.json?reader_release=018",{signal:AbortSignal.timeout(20000)});
  assert.equal(manifestResponse.status,200);
  const manifest=await manifestResponse.json();
  assert.equal(manifest.version,VERSION);
  for(const [,local,hash] of FILES)assert.equal(manifest.files?.[local],hash);
  report.checks.push({route:"/assets/vendor/pdfjs/version.json",status:200,version:manifest.version,files:FILES.length,pass:true});
  await Promise.all(FILES.map(([,local,hash])=>{
    const path="/assets/vendor/pdfjs/"+local;
    const route=local==="pdf.min.mjs"||local==="pdf.worker.min.mjs"
      ?path+"?v="+VERSION+"&runtime=library-004"
      :path;
    return checkAsset(route,hash,/\.m?js$/.test(local)?/(?:java|ecma)script/i:/.*/);
  }));
  report.status="PASS";
}catch(error){
  report.status="FAIL";
  report.failure=String(error?.message||error);
}
await fs.mkdir("qa-local",{recursive:true});
await fs.writeFile("qa-local/PDF_RUNTIME_018_production.json",JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report));
if(report.status!=="PASS")process.exitCode=1;
