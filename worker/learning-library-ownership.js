import {neon} from '@neondatabase/serverless';
import {resolveLibraryDbUrl,validateCatalogMetadata} from './learning-library-direct-admin.js';

const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const failure=(code,status)=>Object.assign(new Error(code),{code,status});
const cleanId=value=>ID.test(String(value||''))?String(value).toLowerCase():'';
const publicFields=['id','title','subtitle','author_text','edition','publisher','publication_year','description','status','cover_version','published_at','created_at','updated_at','labels','deleted'];

export function resolveEncephalonCapabilities({user,hasLearningAccess,isAdministrator=false}={}){
  const actorUserId=cleanId(user?.id);
  if(!actorUserId)throw failure('AUTH_REQUIRED',401);
  if(hasLearningAccess!==true&&isAdministrator!==true)throw failure('ACCESS_REQUIRED',403);
  return Object.freeze({actorUserId,isAdmin:isAdministrator===true,canAddDriveBook:true,canUploadPdf:isAdministrator===true});
}

export function sanitizeEncephalonPermissions(rows,bookIds){
  const allowed=new Set(bookIds.map(cleanId).filter(Boolean));
  return (Array.isArray(rows)?rows:[]).filter(row=>allowed.has(cleanId(row?.id))).map(row=>Object.freeze({
    id:cleanId(row.id),can_edit:row.can_edit===true,can_delete:row.can_delete===true,can_change_source:row.can_change_source===true
  }));
}

export function requireEncephalonBookPermission(permissions,action){
  const field={edit:'can_edit',delete:'can_delete',source:'can_change_source',cover:'can_edit'}[action];
  if(!field||permissions?.[field]!==true)throw failure('LIBRARY_FORBIDDEN',403);
}

function checkedActor(actorUserId,isAdmin){
  const actor=cleanId(actorUserId);
  if(!actor||typeof isAdmin!=='boolean')throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  return actor;
}

export function mapEncephalonDbError(error){
  if(error?.code==='42501')return failure('LIBRARY_FORBIDDEN',403);
  if(error?.code==='40001'||error?.code==='23505')return failure('LIBRARY_BOOK_CONFLICT',409);
  if(error?.code==='P0002')return failure('LIBRARY_BOOK_NOT_FOUND',404);
  if(['22023','23514','22P02'].includes(error?.code))return failure('LIBRARY_BOOK_METADATA_INVALID',400);
  if(error?.status&&String(error.code||'').startsWith('LIBRARY_'))return error;
  return failure('LIBRARY_DB_WRITE_FAILED',503);
}

async function bridge(env){
  const url=await resolveLibraryDbUrl(env);
  if(!url)throw failure('LIBRARY_DB_BRIDGE_UNAVAILABLE',503);
  return neon(url);
}

export async function lookupEncephalonBookPermissions(env,{bookIds,actorUserId,isAdmin=false}={}){
  const actor=checkedActor(actorUserId,isAdmin);
  if(!Array.isArray(bookIds)||bookIds.length>10000||bookIds.some(id=>!cleanId(id)))throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  if(!bookIds.length)return [];
  const ids=[...new Set(bookIds.map(cleanId))];
  try{
    const sql=await bridge(env);
    const rows=[];
    for(let offset=0;offset<ids.length;offset+=1000)rows.push(...await sql`select * from av_internal.library_book_permissions_v3(${ids.slice(offset,offset+1000)}::uuid[],${actor}::uuid,${isAdmin}::boolean)`);
    return sanitizeEncephalonPermissions(rows,ids);
  }catch(error){throw mapEncephalonDbError(error);}
}

export async function lookupEncephalonSourceRevision(env,bookId){
  const id=cleanId(bookId);if(!id)throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  try{const sql=await bridge(env);const rows=await sql`select av_internal.library_source_revision_v3(${id}::uuid) as source_revision`;const revision=rows?.[0]?.source_revision;if(revision==null)return null;if(!cleanId(revision))throw failure('LIBRARY_DB_WRITE_FAILED',503);return cleanId(revision);}catch(error){throw mapEncephalonDbError(error);}
}
export async function lookupEncephalonSourceRevisions(env,bookIds){
  if(!Array.isArray(bookIds)||bookIds.length>10000||bookIds.some(id=>!cleanId(id)))throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  if(!bookIds.length)return new Map();
  try{
    const sql=await bridge(env),rows=await sql`select b.id, av_internal.library_source_revision_v3(b.id) as source_revision from unnest(${bookIds}::uuid[]) as b(id)`;
    if(rows.length!==bookIds.length||rows.some(row=>!cleanId(row.id)||row.source_revision!==null&&!cleanId(row.source_revision)))throw failure('LIBRARY_DB_WRITE_FAILED',503);
    return new Map(rows.map(row=>[cleanId(row.id),row.source_revision?cleanId(row.source_revision):null]));
  }catch(error){throw mapEncephalonDbError(error);}
}

export async function mutateEncephalonBook(env,{bookId,actorUserId,isAdmin=false,action,metadata={},coverVersion=null,expectedUpdatedAt=null,expectedCoverVersion=null,sourceRevision=null,coverNeedsGeneration=null}={}){
  const actor=checkedActor(actorUserId,isAdmin),id=cleanId(bookId);
  if(!id||!['create','edit','delete','cover'].includes(action))throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  if(sourceRevision!==null&&!cleanId(sourceRevision)||coverNeedsGeneration!==null&&typeof coverNeedsGeneration!=='boolean')throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  for(const version of [coverVersion,expectedCoverVersion])if(version!==null&&(!Number.isSafeInteger(version)||version<0||version>2147483647))throw failure('LIBRARY_BOOK_METADATA_INVALID',400);
  if(action!=='create'&&(!expectedUpdatedAt||!Number.isFinite(Date.parse(expectedUpdatedAt))))throw failure('LIBRARY_BOOK_CONFLICT',409);
  if(action==='cover'&&(coverVersion===null||expectedCoverVersion===null))throw failure('LIBRARY_BOOK_ARGUMENT_INVALID',400);
  const safe=['create','edit'].includes(action)?validateCatalogMetadata(metadata):null;
  try{
    const sql=await bridge(env);
    const rows=await sql`select av_internal.library_mutate_book_v3(${id}::uuid,${actor}::uuid,${isAdmin}::boolean,${action}::text,${safe===null?null:JSON.stringify(safe)}::jsonb,${coverVersion}::integer,${expectedUpdatedAt}::timestamptz,${expectedCoverVersion}::integer,${sourceRevision}::uuid,${coverNeedsGeneration}::boolean) as book`;
    const book=rows?.[0]?.book;
    if(cleanId(book?.id)!==id)throw failure('LIBRARY_DB_WRITE_FAILED',503);
    return Object.freeze(Object.fromEntries(publicFields.filter(key=>Object.hasOwn(book,key)).map(key=>[key,book[key]])));
  }catch(error){throw mapEncephalonDbError(error);}
}
