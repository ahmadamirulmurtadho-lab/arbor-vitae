// PGlite is a transient QA dependency supplied by CI, never an application dependency.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const root=fileURLToPath(new URL('../',import.meta.url));
const db=new PGlite();
try{
 await db.exec(`create role authenticated; create role anonymous; create role acms_recovery_bridge_login;
 create schema auth; grant usage on schema auth to authenticated;
 create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create function auth.user_id() returns text language sql as $$select '00000000-0000-0000-0000-000000000001'::text$$;`);
 for(const file of ['ACMS_ENCEPHALON_LIBRARY_2A_CORE.sql','ACMS_ENCEPHALON_LIBRARY_2D_A1_DIRECT_ADMIN_ADD_BOOK.sql','ACMS_ENCEPHALON_LIBRARY_2D_A1_COVER.sql','ACMS_ENCEPHALON_DESKTOP_LIBRARY_001.sql','ACMS_ENCEPHALON_OWNERSHIP_022_AUTO_COVER_023.sql']){
  await db.exec(await readFile(path.join(root,'database',file),'utf8'));
 }
 await db.exec(await readFile(path.join(root,'tests/ENCEPHALON_OWNERSHIP_022_database.sql'),'utf8'));
 console.log('PASS 30/30 synthetic SQL ownership/source-pointer assertions; authenticated shared catalog read');
 const fixtures=await db.query('select (select count(*) from public.av_library_books)+(select count(*) from public.av_library_labels)+(select count(*) from public.av_library_book_labels) as remaining');
 assert.equal(Number(fixtures.rows[0].remaining),0);
 console.log('PASS synthetic fixture rollback leaves zero rows');
 const rollbackSql=await readFile(path.join(root,'database/ACMS_ENCEPHALON_OWNERSHIP_022_AUTO_COVER_023_ROLLBACK.sql'),'utf8');
 await db.exec(`insert into public.av_library_books(id,created_by_user_id,updated_by_user_id,source_revision)
 values('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003')`);
 await assert.rejects(()=>db.exec(rollbackSql),error=>error.code==='P0001'&&error.message.includes('Restore legacy R2 sources'));
 await db.exec('rollback');
 await db.exec(`delete from public.av_library_books where id='10000000-0000-4000-8000-000000000001'`);
 console.log('PASS migration rollback refuses to discard active immutable source pointers');
 await db.exec(rollbackSql);
 const rollback=await db.query(`select to_regprocedure('av_internal.library_mutate_book_v3(uuid,uuid,boolean,text,jsonb,integer,timestamptz,integer,uuid,boolean)') is null as removed, has_column_privilege('authenticated','public.av_library_books','created_by_user_id','SELECT') as restored, to_regprocedure('av_internal.library_mutate_book_v2(uuid,uuid,text,jsonb,integer,timestamptz)') is not null as v2_preserved`);
 assert.ok(Object.values(rollback.rows[0]).every(Boolean));
 const columns=await db.query("select count(*) as remaining from information_schema.columns where table_schema='public' and table_name='av_library_books' and column_name in ('source_revision','cover_needs_generation')");
 assert.equal(Number(columns.rows[0].remaining),0);
 console.log('PASS migration rollback removes v3, restores grants, preserves v2');
}finally{await db.close();}
