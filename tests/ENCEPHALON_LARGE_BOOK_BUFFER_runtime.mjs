import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const start=source.indexOf("  function learningLibraryResponseTotalBytes(response){");
const end=source.indexOf("  async function requestLearningLibraryPdfBytes(bookId",start);
assert.ok(start>=0&&end>start,"large-book bounded helpers must remain present");
const helpers=source.slice(start,end);

const context=vm.createContext({Response,Headers,Uint8Array,Number,Object,Array,Error});
vm.runInContext(helpers,context);

const partial=new Response(new Uint8Array([37]),{
  status:206,
  headers:{"Content-Range":"bytes 0-0/1073741824","Content-Length":"1"}
});
assert.equal(context.learningLibraryResponseTotalBytes(partial),1073741824);

const small=new Response(new Uint8Array([37,80,68,70,45]),{
  status:200,
  headers:{"Content-Length":"5"}
});
const bytes=await context.readLearningLibraryPdfBytesBounded(small,8);
assert.equal(bytes.byteLength,5);
assert.equal(String.fromCharCode(...new Uint8Array(bytes)),"%PDF-");

const oversized=new Response(new Uint8Array(9),{
  status:200,
  headers:{"Content-Length":"9"}
});
await assert.rejects(
  context.readLearningLibraryPdfBytesBounded(oversized,8),
  error=>error?.code==="LIBRARY_FULL_BUFFER_FORBIDDEN"
);

const hiddenLength=new Response(new ReadableStream({
  start(controller){
    controller.enqueue(new Uint8Array(5));
    controller.enqueue(new Uint8Array(5));
    controller.close();
  }
}));
await assert.rejects(
  context.readLearningLibraryPdfBytesBounded(hiddenLength,8),
  error=>error?.code==="LIBRARY_FULL_BUFFER_FORBIDDEN"
);

console.log("PASS Encephalon bounded fallback refuses declared and streamed payloads beyond the memory safety ceiling");
