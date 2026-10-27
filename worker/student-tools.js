import {readStudentCatalog,publicStudentCatalog,changeStudentCatalog,studentBrowserResponse} from './student-tools-catalog.js';
import {resolveStudentToolsEnvironment,handleStudentCredentials} from './student-tools-config.js';
import {studentFavorites} from './student-tools-favorites.js';
const PROVIDERS = ['deepl', 'languagetool'];
const TARGETS = ['ID', 'EN-US', 'EN-GB', 'DE', 'FR', 'ES', 'JA'];
const LANGUAGES = ['en-US', 'en-GB', 'de-DE', 'fr', 'es'];
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}});
const problem = (code, status, message) => Object.assign(new Error(message), {code, status});

export function studentToolsStatus(env) {
  return {ok: true, max_characters: 5000, providers: {
    deepl: {configured: Boolean(env.DEEPL_API_KEY), target_languages: TARGETS},
    languagetool: {configured: Boolean(env.LANGUAGETOOL_USERNAME && env.LANGUAGETOOL_API_KEY), languages: LANGUAGES}
  }};
}

async function boundedJSON(request, max) {
  const reader = request.body?.getReader();
  if (!reader) throw problem('INVALID_INPUT', 400, 'Teks belum diisi.');
  const chunks = []; let length = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read(); if (done) break;
      length += value.length;
      if (length > max) throw problem('INPUT_TOO_LARGE', 413, 'Teks terlalu panjang.');
      chunks.push(value);
    }
  } finally {await reader.cancel().catch(() => {});}
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) {bytes.set(chunk, offset); offset += chunk.length;}
  try {return JSON.parse(new TextDecoder().decode(bytes));}
  catch {throw problem('INVALID_INPUT', 400, 'Permintaan tidak valid.');}
}

export async function reserveStudentTools(env, owner, now = Date.now()) {
  if (!/^[0-9a-f-]{36}$/i.test(owner || '') || !env.ACMS_USER_ASSETS) throw problem('LIMIT_STORE_UNAVAILABLE', 503, 'Batas penggunaan belum tersedia.');
  const key = '__student_tools/limits/' + owner + '.json';
  const object = await env.ACMS_USER_ASSETS.get(key);
  const previous = object ? await object.json() : {};
  const hour = Math.floor(now / 3600000), count = previous.hour === hour ? previous.count : 0;
  if (count >= 20 || now - (previous.last || 0) < 5000) throw problem('RATE_LIMIT', 429, 'Beri jeda antarpermintaan. Batasnya 20 proses per jam.');
  const saved = await env.ACMS_USER_ASSETS.put(key, JSON.stringify({hour, count: count + 1, last: now}), {
    onlyIf: object ? {etagMatches: object.etag} : {etagDoesNotMatch: '*'},
    httpMetadata: {contentType: 'application/json', cacheControl: 'no-store'}
  });
  if (!saved) throw problem('RATE_LIMIT', 429, 'Permintaan lain sedang diproses. Coba beberapa saat lagi.');
}

export async function handleStudentTools(request, env, {authorize, reserve, authorizeCredentials, unlockCredentials, fetcher = fetch}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/student-tools/')) return null;
  try {
    if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') throw problem('ORIGIN_DENIED', 403, 'Origin tidak diizinkan.');
    if (/^\/api\/student-tools\/browser\//.test(url.pathname)) return await studentBrowserResponse(request, env);
    const auth = await authorize(); if (auth?.error) return auth.error;
    if (!/^[0-9a-f-]{36}$/i.test(auth?.user?.id || '')) throw problem('AUTH_REQUIRED', 401, 'Sesi login diperlukan.');
    if (url.search) throw problem('INVALID_INPUT', 400, 'Parameter URL tidak didukung.');
    if (url.pathname === '/api/student-tools/favorites') {
      if (request.method === 'GET') return reply(await studentFavorites(env, auth));
      if (request.method !== 'POST') throw problem('METHOD_NOT_ALLOWED', 405, 'Gunakan GET atau POST.');
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) throw problem('INVALID_INPUT', 415, 'Gunakan JSON.');
      return reply(await studentFavorites(env, auth, await boundedJSON(request, 2000)));
    }
    if (url.pathname === '/api/student-tools/catalog') {
      if (request.method === 'GET') return reply(publicStudentCatalog(await readStudentCatalog(env), auth));
      if (request.method !== 'POST') throw problem('METHOD_NOT_ALLOWED', 405, 'Gunakan GET atau POST.');
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) throw problem('INVALID_INPUT', 415, 'Gunakan JSON.');
      return reply(await changeStudentCatalog(env, auth, await boundedJSON(request, 12000)));
    }
    if (url.pathname === '/api/student-tools/admin/credentials') return await handleStudentCredentials(request, env, {authorizeCredentials, unlockCredentials, readJSON: boundedJSON, json: reply, fetcher});
    if (url.pathname === '/api/student-tools/status' && request.method === 'GET') return reply(studentToolsStatus(await resolveStudentToolsEnvironment(env)));
    if (url.pathname !== '/api/student-tools/process') throw problem('NOT_FOUND', 404, 'Layanan tidak ditemukan.');
    if (request.method !== 'POST') throw problem('METHOD_NOT_ALLOWED', 405, 'Gunakan POST.');
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) throw problem('INVALID_INPUT', 415, 'Gunakan JSON.');
    const body = await boundedJSON(request, 40000);
    if (!body || Array.isArray(body) || Object.keys(body).some(k => !['provider', 'text', 'language', 'target_language', 'consent'].includes(k)) || !PROVIDERS.includes(body.provider) || typeof body.text !== 'string' || !body.text.trim() || body.text.length > 5000) throw problem('INVALID_INPUT', 400, 'Isi teks maksimal 5.000 karakter dan pilih layanan yang tersedia.');
    if (body.consent !== true) throw problem('CONSENT_REQUIRED', 403, 'Setujui pengiriman teks ke penyedia sebelum memproses.');
    const provider = body.provider;
    env = await resolveStudentToolsEnvironment(env);
    if (!studentToolsStatus(env).providers[provider].configured) throw problem('PROVIDER_NOT_CONFIGURED', 503, 'API layanan ini belum dikonfigurasi oleh administrator.');
    let endpoint, headers, payload;
    if (provider === 'deepl') {
      if (!TARGETS.includes(body.target_language) || body.language !== undefined) throw problem('INVALID_LANGUAGE', 400, 'Pilih bahasa tujuan yang tersedia.');
      endpoint = (env.AV_DEEPL_PLAN === 'pro' ? 'https://api.deepl.com' : 'https://api-free.deepl.com') + '/v2/translate';
      headers = {'Content-Type': 'application/json', Authorization: 'DeepL-Auth-Key ' + env.DEEPL_API_KEY};
      payload = JSON.stringify({text: [body.text], target_lang: body.target_language});
    } else {
      if (!LANGUAGES.includes(body.language) || body.target_language !== undefined) throw problem('INVALID_LANGUAGE', 400, 'Pilih bahasa pemeriksaan yang tersedia.');
      endpoint = 'https://api.languagetoolplus.com/v2/check';
      headers = {'Content-Type': 'application/x-www-form-urlencoded'};
      payload = new URLSearchParams({text: body.text, language: body.language, username: env.LANGUAGETOOL_USERNAME, apiKey: env.LANGUAGETOOL_API_KEY}).toString();
    }
    await reserve(auth?.user?.id);
    let upstream;
    try {upstream = await fetcher(endpoint, {method: 'POST', headers, body: payload, redirect: 'error', signal: AbortSignal.timeout(20000)});}
    catch {throw problem('PROVIDER_UNAVAILABLE', 502, 'Penyedia belum merespons. Permintaan tidak diulang otomatis.');}
    if (!upstream.ok) {
      const status = upstream.status;
      await upstream.body?.cancel();
      if ([429, 456].includes(status)) throw problem('PROVIDER_QUOTA', 429, 'Kuota penyedia habis atau sedang dibatasi.');
      if ([401, 403].includes(status)) throw problem('PROVIDER_CREDENTIAL_INVALID', 503, 'Kunci atau akses API perlu diperiksa oleh administrator.');
      throw problem('PROVIDER_UNAVAILABLE', 502, 'Penyedia belum dapat memproses teks.');
    }
    let result;
    try {result = await boundedJSON(upstream, 1000000);}
    catch {throw problem('PROVIDER_INVALID_RESPONSE', 502, 'Jawaban penyedia tidak dapat dibaca.');}
    if (provider === 'deepl') {
      const item = result?.translations?.[0];
      if (result?.translations?.length !== 1 || typeof item?.text !== 'string' || item.text.length > 100000) throw problem('PROVIDER_INVALID_RESPONSE', 502, 'Terjemahan tidak dapat dibaca.');
      return reply({ok: true, provider, text: item.text, source_language: String(item.detected_source_language || '').slice(0, 12)});
    }
    if (!Array.isArray(result?.matches) || result.matches.length > 1000) throw problem('PROVIDER_INVALID_RESPONSE', 502, 'Hasil pemeriksaan tidak dapat dibaca.');
    const matches = result.matches.filter(m => Number.isInteger(m.offset) && m.offset >= 0 && Number.isInteger(m.length) && m.length >= 0 && m.offset + m.length <= body.text.length).map(m => ({
      offset: m.offset, length: m.length, message: String(m.message || '').slice(0, 1000),
      replacements: Array.isArray(m.replacements) ? m.replacements.slice(0, 5).map(r => String(r.value || '').slice(0, 500)) : []
    }));
    return reply({ok: true, provider, matches});
  } catch (error) {return reply({ok: false, error: {code: error.code || 'TOOLS_UNAVAILABLE', message: error.code ? error.message : 'Layanan belum tersedia.'}}, error.status || 503);}
}
