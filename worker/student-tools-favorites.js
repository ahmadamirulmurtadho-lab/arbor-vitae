import {readStudentCatalog} from './student-tools-catalog.js';

const issue = (code, status, message) => Object.assign(Error(message), {code, status});
const storageKey = (env, owner) => '__student_tools/' + (String(env.AV_CONNECTOR_ORIGIN || '').includes('mahasiswa-explore-preview.') ? 'preview' : 'production') + '/favorites/' + owner + '.json';

export async function studentFavorites(env, auth, body) {
  if (auth?.temporary === true) throw issue('DEMO_LOCAL_ONLY', 403, 'Favorit demo hanya disimpan sementara di sesi browser.');
  if (!/^[0-9a-f-]{36}$/i.test(auth?.user?.id || '')) throw issue('AUTH_REQUIRED', 401, 'Sesi login diperlukan.');
  if (!env.ACMS_USER_ASSETS) throw issue('FAVORITES_UNAVAILABLE', 503, 'Favorit belum dapat disimpan. Coba lagi.');
  const key = storageKey(env, auth.user.id), stored = await env.ACMS_USER_ASSETS.get(key);
  const previous = stored ? await stored.json() : {revision: 'initial', ids: []};
  if (typeof previous.revision !== 'string' || !Array.isArray(previous.ids)) throw issue('FAVORITES_UNAVAILABLE', 503, 'Favorit belum dapat dibaca. Coba lagi.');
  if (body === undefined) return {ok: true, revision: previous.revision, ids: previous.ids};
  if (!body || Array.isArray(body) || Object.keys(body).some(k => !['id','favorite','expected_revision'].includes(k)) || typeof body.id !== 'string' || typeof body.favorite !== 'boolean') throw issue('INVALID_INPUT', 400, 'Perubahan favorit tidak valid.');
  if (body.expected_revision !== previous.revision) throw issue('FAVORITES_CONFLICT', 409, 'Favorit berubah di perangkat lain. Muat ulang favorit.');
  const catalog = await readStudentCatalog(env);
  if (body.favorite && !catalog.items.some(item => item.id === body.id && item.enabled && !item.archived)) throw issue('SERVICE_NOT_FOUND', 404, 'Layanan tidak tersedia.');
  const ids = [...new Set(previous.ids.filter(id => id !== body.id))];
  if (body.favorite) ids.push(body.id);
  if (ids.length > 50) throw issue('INVALID_INPUT', 400, 'Maksimal 50 layanan favorit.');
  const record = {revision: crypto.randomUUID(), ids};
  const saved = await env.ACMS_USER_ASSETS.put(key, JSON.stringify(record), {onlyIf: stored ? {etagMatches: stored.etag} : {etagDoesNotMatch: '*'}, httpMetadata: {contentType: 'application/json', cacheControl: 'private, no-store'}});
  if (!saved) throw issue('FAVORITES_CONFLICT', 409, 'Favorit berubah di perangkat lain. Muat ulang favorit.');
  return {ok: true, ...record};
}
