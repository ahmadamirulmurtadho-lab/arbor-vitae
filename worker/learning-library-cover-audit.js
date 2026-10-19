import { lookupEncephalonSourceRevisions } from './learning-library-ownership.js';
import { readLibrarySource } from './learning-library-source.js';
import { auditLibraryCover } from './learning-library-cover-manager.js';

const prefix = '__learning/library/cover-audits/';
const fail = (code, status) => Object.assign(new Error(code), { code, status });
export async function auditCoverPage(env, books, actorUserId, { offset = 0, limit = 5, snapshot_id = null, decodeWebp } = {}) {
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 50) throw fail('COVER_PAGINATION_INVALID', 400);
  let snapshot;
  if (snapshot_id) {
    if (!/^[0-9a-f-]{36}$/.test(snapshot_id)) throw fail('COVER_AUDIT_SNAPSHOT_INVALID', 400);
    const object = await env.ACMS_USER_ASSETS.get(prefix + snapshot_id + '.json');
    if (object) snapshot = JSON.parse(await object.text());
    if (!snapshot || snapshot.actor_user_id !== actorUserId || snapshot.expires_at <= Date.now()) throw fail('COVER_AUDIT_SNAPSHOT_EXPIRED', 409);
  } else {
    snapshot_id = crypto.randomUUID();
    snapshot = { actor_user_id: actorUserId, expires_at: Date.now() + 3600000, books: books.map(({ id, title }) => ({ id, title })) };
    await env.ACMS_USER_ASSETS.put(prefix + snapshot_id + '.json', JSON.stringify(snapshot), { httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' } });
  }
  const page = snapshot.books.slice(offset, offset + Math.min(limit, 5));
  const current = new Map(books.map(book => [book.id, book]));
  const available = page.filter(book => current.has(book.id)),items=[];let revisions;
  try{revisions=await lookupEncephalonSourceRevisions(env,available.map(book=>book.id));}catch{revisions=null;}
  const started=Date.now();
  for (const entry of page) {
    if(items.length&&Date.now()-started>1000)break;
    const book = current.get(entry.id);
    if (!book) { items.push({ book_id: entry.id, title: entry.title, status: 'COVER_UNVERIFIED', code: 'LIBRARY_BOOK_NO_LONGER_VISIBLE' }); continue; }
    if(!revisions){items.push({book_id:book.id,title:book.title,status:'COVER_UNVERIFIED',code:'LIBRARY_SOURCE_REVISION_UNAVAILABLE'});continue;}
    try {
      const source = await readLibrarySource(env, book.id, revisions.get(book.id));
      items.push(await auditLibraryCover(env, book, { source, decodeWebp }));
    } catch (error) { items.push({ book_id: book.id, title: book.title, status: 'COVER_UNVERIFIED', code: error.code || 'COVER_AUDIT_ITEM_UNAVAILABLE' }); }
  }
  return { items, total: snapshot.books.length, offset, snapshot_id, next_offset: offset + items.length < snapshot.books.length ? offset + items.length : null, browser_verified: false, page_limit: 5 };
}
