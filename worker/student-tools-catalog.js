import defaults from '../public/assets/student-tools/catalog.json' with {type: 'json'};

const issue = (code, status, message) => Object.assign(Error(message), {code, status});
const key = env => '__student_tools/' + (String(env.AV_CONNECTOR_ORIGIN || '').includes('mahasiswa-explore-preview.') ? 'preview' : 'production') + '/catalog.json';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function studentWebsite(value) {
  let url; try {url = new URL(value);} catch {throw issue('INVALID_URL', 400, 'Alamat situs tidak valid.');}
  if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443' || !/^[a-z0-9.-]+$/i.test(url.hostname) || !url.hostname.includes('.') || url.hostname.endsWith('.') || /^[\d.]+$/.test(url.hostname) || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(url.hostname) || /[\u0000-\u001f]/.test(value)) throw issue('INVALID_URL', 400, 'Gunakan alamat HTTPS situs publik, tanpa sandi atau alamat jaringan lokal.');
  return url.href;
}
export async function readStudentCatalog(env) {
  const object = await env.ACMS_USER_ASSETS?.get(key(env));
  if (!object) return {revision: 'initial', items: defaults.map(item => ({...item}))};
  const data = await object.json();
  if (!Array.isArray(data.items) || typeof data.revision !== 'string') throw issue('CATALOG_UNAVAILABLE', 503, 'Katalog belum dapat dibaca.');
  const additions = data.catalog_version === 2 ? [] : defaults.filter(item => Number(item.id.slice(8)) > 9 && !data.items.some(old => old.id === item.id));
  return {...data, items: [...data.items, ...additions.map(item => ({...item}))], etag: object.etag};
}
export function publicStudentCatalog(record, auth) {
  return {ok: true, revision: record.revision, items: record.items.filter(item => item.archived !== true), can_manage: auth?.can_manage === true, can_configure_api: auth?.can_configure_api === true,
    ...(auth?.can_manage === true ? {archived_items: record.items.filter(item => item.archived === true), available_defaults: defaults.filter(d => !record.items.some(item => item.id === d.id))} : {})};
}
export async function changeStudentCatalog(env, auth, body) {
  if (auth?.can_manage !== true) throw issue('ADMIN_REQUIRED', 403, 'Hanya administrator yang dapat mengubah layanan.');
  if (!env.ACMS_USER_ASSETS) throw issue('CATALOG_UNAVAILABLE', 503, 'Penyimpanan katalog belum tersedia.');
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['action','expected_revision','id','service','ids'].includes(k))) throw issue('INVALID_INPUT', 400, 'Perubahan katalog tidak valid.');
  const previous = await readStudentCatalog(env);
  if (body.expected_revision !== previous.revision) throw issue('CATALOG_CONFLICT', 409, 'Katalog berubah. Muat ulang sebelum mencoba lagi.');
  let items = previous.items.map(item => ({...item}));
  if (body.action === 'reorder') {
    if (!Array.isArray(body.ids) || body.ids.length !== items.length || new Set(body.ids).size !== items.length || body.ids.some(id => !items.some(item => item.id === id))) throw issue('INVALID_INPUT', 400, 'Urutan harus memuat setiap layanan tepat sekali.');
    items = body.ids.map((id, index) => ({...items.find(item => item.id === id), sortOrder: index + 1}));
  } else if (body.action === 'archive' || body.action === 'unarchive') {
    const item = items.find(item => item.id === body.id);
    if (!item) throw issue('SERVICE_NOT_FOUND', 404, 'Layanan tidak ditemukan.');
    item.archived = body.action === 'archive';
  } else if (body.action === 'delete') {
    if (!items.some(item => item.id === body.id)) throw issue('SERVICE_NOT_FOUND', 404, 'Layanan tidak ditemukan.');
    items = items.filter(item => item.id !== body.id);
  } else if (body.action === 'restore') {
    if (items.length >= 50) throw issue('CATALOG_FULL', 400, 'Maksimal 50 layanan.');
    const item = defaults.find(item => item.id === body.id);
    if (!item || items.some(i => i.id === body.id)) throw issue('INVALID_INPUT', 400, 'Layanan tersebut sudah tersedia atau tidak dikenal.');
    items.push({...item});
  } else if (body.action === 'add') {
    const item = body.service;
    if (items.length >= 50) throw issue('CATALOG_FULL', 400, 'Maksimal 50 layanan.');
    if (!item || Array.isArray(item) || Object.keys(item).some(k => !['name','officialUrl','description','category'].includes(k)) || typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 60 || typeof item.officialUrl !== 'string' || item.officialUrl.length > 2000 || typeof item.description !== 'string' || item.description.length > 200 || typeof item.category !== 'string' || !item.category.trim() || item.category.length > 60) throw issue('INVALID_INPUT', 400, 'Isi nama, alamat, kategori dan deskripsi sesuai batas kolom.');
    const officialUrl = studentWebsite(item.officialUrl);
    if (items.some(i => i.officialUrl === officialUrl)) throw issue('SERVICE_EXISTS', 409, 'Alamat situs ini sudah ada.');
    items.push({id: 'custom-' + crypto.randomUUID(), name: item.name.trim(), officialUrl, description: item.description.trim(), category: item.category.trim(), sortOrder: Math.max(0, ...items.map(i => Number(i.sortOrder) || 0)) + 1, enabled: true, integration: 'website', integrationLabel: 'Browser internal', compatibilityStatus: 'UNVERIFIED', logo: ''});
  } else throw issue('INVALID_INPUT', 400, 'Tindakan katalog tidak dikenal.');
  const record = {catalog_version: 2, revision: crypto.randomUUID(), items, updated_at: new Date().toISOString(), updated_by: auth.user.id};
  const saved = await env.ACMS_USER_ASSETS.put(key(env), JSON.stringify(record), {onlyIf: previous.etag ? {etagMatches: previous.etag} : {etagDoesNotMatch: '*'}, httpMetadata: {contentType: 'application/json', cacheControl: 'private, no-store'}});
  if (!saved) throw issue('CATALOG_CONFLICT', 409, 'Administrator lain mengubah katalog. Muat ulang sebelum mencoba lagi.');
  return publicStudentCatalog(record, auth);
}
export async function studentBrowserResponse(request, env) {
  if (request.method !== 'GET') throw issue('METHOD_NOT_ALLOWED', 405, 'Gunakan GET.');
  const id = new URL(request.url).pathname.split('/').at(-1);
  if (!/^(?:student-[1-9][0-9]?|custom-[0-9a-f-]{36})$/.test(id)) throw issue('SERVICE_NOT_FOUND', 404, 'Layanan tidak ditemukan.');
  const item = (await readStudentCatalog(env)).items.find(i => i.id === id && i.enabled && i.archived !== true);
  if (!item) throw issue('SERVICE_NOT_FOUND', 404, 'Layanan tidak ditemukan.');
  const target = studentWebsite(item.officialUrl), origin = new URL(target).origin;
  const html = '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escape(item.name) + '</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}body{overflow:hidden;background:#fff}</style><iframe title="' + escape(item.name) + '" src="' + escape(target) + '" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals"></iframe></html>';
  return new Response(html, {headers: {'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; frame-src " + origin + "; frame-ancestors 'self'; base-uri 'none'; object-src 'none'"}});
}

