import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  validateLibrarySourceInput,
  proxyLibraryPdf,
  LEARNING_LIBRARY_MAX_BOOK_BYTES,
  LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES
} from "../worker/learning-library-source.js";

const GIB=1024*1024*1024;
const bookId="11111111-1111-4111-8111-111111111111";
const driveId="1AbCdEfGhIjKlMnOpQrStUvWxYz";
const driveUrl=`https://drive.google.com/file/d/${driveId}/view`;
const originalFetch=globalThis.fetch;

assert.equal(LEARNING_LIBRARY_MAX_BOOK_BYTES,GIB);
assert.equal(LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES,GIB);

async function withFetch(mock,fn){
  globalThis.fetch=mock;
  try{return await fn();}finally{globalThis.fetch=originalFetch;}
}

const pdfBytes=new TextEncoder().encode("%PDF-1.7\nfixture");

await withFetch(async(_url,options={})=>{
  assert.equal(options?.headers?.Range,"bytes=0-4095");
  return new Response(pdfBytes,{status:206,headers:{
    "Content-Type":"application/pdf",
    "Content-Range":`bytes 0-${pdfBytes.length-1}/${GIB}`,
    "Accept-Ranges":"bytes"
  }});
},async()=>{
  const result=await validateLibrarySourceInput(driveUrl);
  assert.equal(result.provider,"google_drive");
  assert.equal(result.total_bytes,GIB);
});
console.log("PASS exact 1 GiB Encephalon source is accepted by validation");

await withFetch(async(_url,options={})=>{
  assert.equal(options?.headers?.Range,"bytes=0-4095");
  return new Response(pdfBytes,{status:206,headers:{
    "Content-Type":"application/pdf",
    "Content-Range":`bytes 0-${pdfBytes.length-1}/${GIB+1}`,
    "Accept-Ranges":"bytes"
  }});
},async()=>{
  await assert.rejects(
    validateLibrarySourceInput(driveUrl),
    error=>error?.code==="LIBRARY_SOURCE_TOO_LARGE"&&error?.status===413
  );
});
console.log("PASS Encephalon source larger than 1 GiB is rejected");

await withFetch(async(_url,options={})=>{
  assert.equal(options?.headers?.Range,"bytes=1048576-1114111");
  return new Response(new Uint8Array(65536),{status:206,headers:{
    "Content-Type":"application/pdf",
    "Content-Range":`bytes 1048576-1114111/${GIB}`,
    "Content-Length":"65536",
    "Accept-Ranges":"bytes",
    "ETag":"fixture-large-book"
  }});
},async()=>{
  const response=await proxyLibraryPdf(
    new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=1048576-1114111"}}),
    {provider:"google_drive",locator:driveId,total_bytes:GIB}
  );
  assert.equal(response.status,206);
  assert.equal(response.headers.get("Content-Range"),`bytes 1048576-1114111/${GIB}`);
  assert.equal(response.headers.get("Accept-Ranges"),"bytes");
  assert.equal(response.headers.get("Content-Length"),"65536");
});
console.log("PASS protected proxy preserves Range/206 at the 1 GiB ceiling");

await withFetch(async(_url,options={})=>{
  assert.equal(options?.headers?.Range,"bytes=0-65535");
  return new Response(new Uint8Array(65536),{status:206,headers:{
    "Content-Type":"application/pdf",
    "Content-Range":`bytes 0-65535/${GIB+1}`,
    "Content-Length":"65536",
    "Accept-Ranges":"bytes"
  }});
},async()=>{
  await assert.rejects(
    proxyLibraryPdf(
      new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=0-65535"}}),
      {provider:"google_drive",locator:driveId,total_bytes:GIB+1}
    ),
    error=>error?.code==="LIBRARY_SOURCE_TOO_LARGE"&&error?.status===413
  );
});
console.log("PASS protected proxy rejects a source larger than 1 GiB");

const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
assert.match(app,/const LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES=100\*1024\*1024;/);
const fallback=app.slice(app.indexOf("async function requestLearningLibraryPdfBytes"),app.indexOf("window.ACMS_APP_BRIDGE"));
assert.match(fallback,/LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES/);
assert.doesNotMatch(fallback,/1024\*1024\*1024/);
console.log("PASS browser full-file recovery remains capped at 100 MiB");
