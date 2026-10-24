import {neon} from '@neondatabase/serverless';
import {resolveLibraryDbUrl} from './learning-library-direct-admin.js';
import {lookupEncephalonSourceRevision} from './learning-library-ownership.js';
import {readLibrarySource,proxyLibraryPdf} from './learning-library-source.js';
import {serveLibraryCover} from './learning-library-cover.js';

const failure=(code,status=503)=>Object.assign(Error(code),{code,status});
export async function publishedBooks(env){
 const url=await resolveLibraryDbUrl(env);
 if(!url)return {books:[],labels:[]};
 const sql=neon(url),rows=await sql`select av_internal.explore_published_catalog_v1() as catalog`;
 if(!Array.isArray(rows[0]?.catalog?.books))throw failure('LIBRARY_DATA_API_UNAVAILABLE');
 return rows[0].catalog;
}
export async function publishedBook(request,env,id,kind){
 const book=(await publishedBooks(env)).books.find(b=>b.id===id);
 if(!book)throw failure('BOOK_NOT_FOUND',404);
 if(kind==='cover')return serveLibraryCover(request,env,{...book,status:'published'});
 if(kind==='warm')return Response.json({ok:true,complete:true});
 if(kind!=='content'||!['GET','HEAD'].includes(request.method))throw failure('DEMO_ROUTE_DENIED',403);
 const source=await readLibrarySource(env,id,await lookupEncephalonSourceRevision(env,id));
 if(!source)throw failure('LIBRARY_SOURCE_UNAVAILABLE',404);
 // Omit actor identity so Drive buffering cannot retain a demo user outside its partition.
 return proxyLibraryPdf(request,source,env,{});
}
export async function publishedLessons(env){
 const object=await env.ACMS_USER_ASSETS?.get('__learning/catalog/catalog.json');
 if(!object)return {version:'arbor-vitae.learning-catalog.v1',blocks:[]};
 const catalog=await object.json();
 return {...catalog,blocks:(catalog.blocks||[]).filter(b=>b.active!==false).map(b=>({...b,subjects:(b.subjects||[]).filter(s=>s.active!==false)}))};
}
export function lessonSessionBucket(bucket,sessionBucket){
 const temporary=key=>/\/(?:consents|view-tickets)\//.test(key);
 return new Proxy(bucket,{get(target,name){
  if(name==='get'||name==='head')return (key,...args)=>(temporary(key)?sessionBucket:target)[name](key,...args);
  if(name==='put')return (key,...args)=>{if(!temporary(key))throw failure('DEMO_ROUTE_DENIED',403);return sessionBucket.put(key,...args);};
  const value=target[name];return typeof value==='function'?value.bind(target):value;
 }});
}
