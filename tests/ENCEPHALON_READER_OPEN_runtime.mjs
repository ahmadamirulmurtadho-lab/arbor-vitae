import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("../public/assets/arbor-document-reader.js",import.meta.url),"utf8");
const start=source.indexOf("async function openLibraryBook(bookId){");
const end=source.indexOf("async function extract(){",start);
assert.ok(start>=0&&end>start);
const openLibraryBook=source.slice(start,end);
const id="11111111-1111-4111-8111-111111111111";

async function run({urlFails=false,bytesFail=false,moduleHangsFirst=false}={}){
  const statuses=[],calls=[];
  let moduleLoads=0;
  const document={numPages:12,destroy:async()=>{}};
  const module={getDocument:options=>{
    calls.push(options.url?"range":"bytes");
    return {promise:options.url?(urlFails?Promise.reject(Error("RANGE_FAILED")):Promise.resolve(document)):Promise.resolve(document),destroy:async()=>{calls.push("destroy-task");}};
  }};
  const context=vm.createContext({
    location:{origin:"https://arbor.test"},URL,Uint8Array,Promise,
    setTimeout:moduleHangsFirst?(callback=>setTimeout(callback,0)):setTimeout,clearTimeout,
    renderSerial:0,libraryLoadTask:null,pdfDoc:null,sourceMode:"none",
    open:()=>calls.push("open"),reset:()=>{context.renderSerial++;calls.push("reset");},
    status:(message,kind)=>statuses.push({message,kind}),
    el:()=>({disabled:true}),
    pdfjs:async()=>{moduleLoads++;if(moduleHangsFirst&&moduleLoads===1)return new Promise(()=>{});return module;},
    prepareDocumentNavigation:async()=>calls.push("navigation"),
    render:async page=>{assert.equal(page,1);context.renderSerial++;calls.push("render");},
    window:{ACMS_APP_BRIDGE:{
      requestLearningLibraryDocument:async(_id,load)=>load({url:`/api/learning/library/books/${id}/content`,httpHeaders:{Authorization:"Bearer fixture-token"}}),
      requestLearningLibraryPdfBytes:async()=>{calls.push("protected-fetch");if(bytesFail)throw Object.assign(Error("SOURCE_FAILED"),{code:"LIBRARY_SOURCE_NOT_PUBLIC",status:409});return new Uint8Array([37,80,68,70,45]).buffer;}
    }}
  });
  vm.runInContext(openLibraryBook,context);
  const success=await context.openLibraryBook(id);
  return {success,calls,statuses,context};
}

const ranged=await run();
assert.equal(ranged.success,true);
assert.deepEqual(ranged.calls,["open","reset","range","navigation","render"]);
assert.equal(ranged.context.sourceMode,"library-pdfjs");
assert.equal(ranged.context.pdfDoc.numPages,12);

const fallback=await run({urlFails:true});
assert.equal(fallback.success,true);
assert.deepEqual(fallback.calls,["open","reset","range","destroy-task","protected-fetch","bytes","navigation","render"]);
assert.equal(fallback.context.sourceMode,"library-pdfjs");

const moduleRetry=await run({moduleHangsFirst:true});
assert.equal(moduleRetry.success,true);
assert.deepEqual(moduleRetry.calls,["open","reset","protected-fetch","bytes","navigation","render"]);
assert.equal(moduleRetry.context.sourceMode,"library-pdfjs");

const failed=await run({urlFails:true,bytesFail:true});
assert.equal(failed.success,false);
assert.equal(failed.context.pdfDoc,null);
assert.match(failed.statuses.at(-1).message,/Google Drive/);
assert.equal(failed.statuses.at(-1).kind,"error");
console.log("PASS Encephalon opens canonical Reader through protected range URL, retries protected bytes, and reports failures");
