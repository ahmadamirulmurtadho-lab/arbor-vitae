import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {cleanLibraryBookId} from "../worker/learning-library-source.js";

const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const handler=worker.slice(worker.indexOf("async function handleLearningLibraryBooks("),worker.indexOf("async function handleLearningLibraryCover("));
const id="11111111-1111-4111-8111-111111111111";
let signedIn=false,allowed=true,requested=0,paging=false;
const context=vm.createContext({
  URL,cleanLibraryBookId,bearerToken:()=>"fixture-user-jwt",
  authenticatedRequestUser:async()=>signedIn?{user:{id:"fixture-user"}}:{error:Response.json({code:"UNAUTHORIZED"},{status:401})},
  resolveAuthenticatedAccess:async()=>({allowed}),
  fetch:async(url,options)=>{
    requested++;
    const parsed=new URL(url);
    assert.equal(parsed.pathname.endsWith("/av_library_books"),true);
    assert.equal(parsed.searchParams.get("status"),"eq.published");
    assert.equal(parsed.searchParams.get("limit"),"100");
    assert.equal(options.headers.Authorization,"Bearer fixture-user-jwt");
    const row={id,title:"Test book",author_text:"Test author",edition:"2026",description:"Test",status:"published",cover_version:1,published_at:"2026-10-02T00:00:00Z",drive_locator:"private-drive-id",r2_key:"private-r2-key"};
    return Response.json(paging?Array.from({length:parsed.searchParams.get("offset")==="0"?100:1},()=>row):[row]);
  },
  json:(value,status,headers)=>Response.json(value,{status,headers}),
  fail:(code,_message,status)=>Response.json({code},{status})
});
vm.runInContext(handler,context);
const request=new Request("https://fixture.invalid/api/learning/library/books");
const env={ACMS_NEON_DATA_API_URL:"https://fixture.neon.tech/neondb/rest/v1"};
assert.equal((await context.handleLearningLibraryBooks(request,env)).status,401);
assert.equal(requested,0);
signedIn=true;allowed=false;
assert.equal((await context.handleLearningLibraryBooks(request,env)).status,403);
assert.equal(requested,0);
allowed=true;
const response=await context.handleLearningLibraryBooks(request,env);
assert.equal(response.status,200);
const data=await response.json();
assert.equal(data.books.length,1);
assert.equal(data.books[0].id,id);
assert.equal(data.books[0].cover_version,1);
assert.doesNotMatch(JSON.stringify(data),/private-drive-id|private-r2-key|locator|r2_key/);
assert.equal(requested,1);
paging=true;
assert.equal((await (await context.handleLearningLibraryBooks(request,env)).json()).books.length,101);
assert.equal(requested,3,"catalog must continue beyond the first hundred published books");
assert.match(app,/if\(next==="encephalon"\)void loadEncephalonBooks\(\)/);
assert.match(app,/ArborLibraryCatalog\?\.render/);
assert.match(readFileSync(new URL("../public/assets/arbor-library-catalog.js",import.meta.url),"utf8"),/primary\.addEventListener\('click',\(\)=>openBook\(book,primary\)\)/);
console.log("PASS authenticated published-book catalog returns safe metadata and has a canonical Reader link");
