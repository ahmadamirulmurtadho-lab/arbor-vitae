import {test} from "node:test";
import assert from "node:assert/strict";
import {proxyLibraryPdf} from "../worker/learning-library-source.js";

const source={provider:"google_drive",locator:"1AbCdEfGhIjKlMnOpQrStUvWxYz",total_bytes:100};
const request=new Request("https://example.test/api/learning/library/books/11111111-1111-4111-8111-111111111111/content",{headers:{Range:"bytes=0-9"}});
test("Drive gateway keeps HEAD/provider and exact 206; rejects ignored/malformed ranges and upstream failures",async()=>{
 const head=await proxyLibraryPdf(new Request(request.url,{method:"HEAD"}),source,{});
 assert.equal(head.status,200);assert.equal(head.headers.get("Content-Length"),"100");
 assert.equal(head.headers.get("X-Arbor-PDF-Provider"),"google_drive");
 assert.equal(head.headers.get("Vary"),"Authorization");
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async(_url,options)=>{
   assert.equal(options.headers.Range,"bytes=0-9");
   return new Response(new Uint8Array(10),{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes 0-9/100","Content-Length":"10","Accept-Ranges":"bytes"}});
  };
  const result=await proxyLibraryPdf(request,source,{});
  assert.equal(result.status,206);assert.equal(result.headers.get("Content-Range"),"bytes 0-9/100");
  assert.equal((await result.arrayBuffer()).byteLength,10);
  assert.equal(result.headers.get("Cross-Origin-Resource-Policy"),"same-origin");
  for(const [response,code,status] of [
   [new Response(new Uint8Array(100),{status:200,headers:{"Content-Type":"application/pdf","Content-Length":"100"}}),"LIBRARY_RANGE_UNAVAILABLE",502],
   [new Response(null,{status:416}),"LIBRARY_RANGE_INVALID",416],
   [new Response(new Uint8Array(10),{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes 1-10/100","Content-Length":"10"}}),"LIBRARY_RANGE_INVALID",502],
   [new Response("<html>login</html>",{headers:{"Content-Type":"text/html"}}),"LIBRARY_SOURCE_NOT_PUBLIC",409]
  ]){
   globalThis.fetch=async()=>response;
   await assert.rejects(proxyLibraryPdf(request,source,{}),error=>error.code===code&&error.status===status);
  }
  globalThis.fetch=async()=>{throw new TypeError("network disconnected");};
  await assert.rejects(proxyLibraryPdf(request,source,{}),error=>error.code==="LIBRARY_SOURCE_UPSTREAM_FAILED"&&error.status===502);
 }finally{globalThis.fetch=original;}
});
