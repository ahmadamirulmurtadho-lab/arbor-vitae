const encoder = new TextEncoder(), decoder = new TextDecoder();
const providers = ['deepl', 'languagetool'];
const issue = (code, status, message) => Object.assign(Error(message), {code, status});
const keyPath = provider => '__system_maintainer/student-tools/credentials/' + provider + '.json';
const b64 = bytes => btoa(String.fromCharCode(...bytes));
const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
export const studentVaultReady = env => Boolean(env.ACMS_SYSTEM_VAULT && String(env.ACMS_PROVIDER_VAULT_KEY || '').length >= 32);
async function vaultKey(env) {
  if (!studentVaultReady(env)) throw issue('VAULT_NOT_READY', 503, 'Vault API belum siap. Periksa konfigurasi server dengan administrator utama.');
  const base = await crypto.subtle.importKey('raw', encoder.encode(env.ACMS_PROVIDER_VAULT_KEY), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('arbor.student-tools.v1'), info: encoder.encode('server-credentials')}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt','decrypt']);
}
export async function readStudentCredential(env, provider) {
  if (!providers.includes(provider)) throw issue('INVALID_PROVIDER', 400, 'Layanan API tidak dikenal.');
  const object = await env.ACMS_SYSTEM_VAULT?.get(keyPath(provider));
  if (!object) return {record: null, revision: 'initial'};
  try {
    const envelope = await object.json();
    if (envelope.v !== 1 || envelope.provider !== provider) throw Error('Invalid record');
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: encoder.encode(provider)}, await vaultKey(env), bytes(envelope.ciphertext));
    const record = JSON.parse(decoder.decode(plain));
    if (record.provider !== provider || typeof record.enabled !== 'boolean') throw Error('Invalid record');
    return {record, revision: object.etag, updated_at: envelope.updated_at};
  } catch {throw issue('VAULT_UNAVAILABLE', 503, 'Kredensial API belum dapat dibaca. Tidak ada key cadangan yang digunakan.');}
}
function environmentCredential(env, provider) {
  return provider === 'deepl' ? {provider, enabled: Boolean(env.DEEPL_API_KEY), api_key: env.DEEPL_API_KEY || '', plan: env.AV_DEEPL_PLAN === 'pro' ? 'pro' : 'free'} : {provider, enabled: Boolean(env.LANGUAGETOOL_USERNAME && env.LANGUAGETOOL_API_KEY), api_key: env.LANGUAGETOOL_API_KEY || '', username: env.LANGUAGETOOL_USERNAME || ''};
}
export async function resolveStudentToolsEnvironment(env) {
  const effective = {...env};
  for (const provider of providers) {
    const saved = await readStudentCredential(env, provider), record = saved.record || environmentCredential(env, provider);
    if (provider === 'deepl') {effective.DEEPL_API_KEY = record.enabled ? record.api_key : ''; effective.AV_DEEPL_PLAN = record.plan;}
    else {effective.LANGUAGETOOL_API_KEY = record.enabled ? record.api_key : ''; effective.LANGUAGETOOL_USERNAME = record.enabled ? record.username : '';}
  }
  return effective;
}
export async function studentCredentialStatus(env) {
  const statuses = {};
  for (const provider of providers) {
    const saved = await readStudentCredential(env, provider), record = saved.record || environmentCredential(env, provider);
    statuses[provider] = {configured: Boolean(record.enabled && record.api_key && (provider !== 'languagetool' || record.username)), revision: saved.revision, source: saved.record ? record.enabled ? 'vault' : 'disabled' : record.enabled ? 'environment' : 'not_configured', updated_at: saved.updated_at || null, ...(provider === 'deepl' ? {plan: record.plan || 'free'} : {})};
  }
  return {ok: true, vault_ready: studentVaultReady(env), plaintext_readback: false, providers: statuses};
}
async function checkedCredential(env, provider, body) {
  const previous = await readStudentCredential(env, provider), current = previous.record || environmentCredential(env, provider);
  if (body.expected_revision !== previous.revision) throw issue('CREDENTIAL_CONFLICT', 409, 'Konfigurasi berubah. Muat ulang sebelum mencoba lagi.');
  const api_key = body.api_key === undefined || body.api_key === '' ? current.api_key : body.api_key;
  if (typeof api_key !== 'string' || api_key.trim().length < 8 || api_key.length > 12000 || /[\r\n]/.test(api_key)) throw issue('INVALID_KEY', 400, 'Isi API key yang valid.');
  const result = {provider, enabled: true, api_key: api_key.trim()};
  if (provider === 'deepl') {result.plan = body.plan || current.plan || 'free'; if (!['free','pro'].includes(result.plan)) throw issue('INVALID_PLAN', 400, 'Pilih paket API Free atau API Pro.');}
  else {result.username = body.username || current.username; if (typeof result.username !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.username) || result.username.length > 320) throw issue('INVALID_USERNAME', 400, 'Isi email akun API LanguageTool.');}
  return {record: result, previous};
}
export async function probeStudentCredential(record, fetcher = fetch) {
  const deepl = record.provider === 'deepl';
  const endpoint = deepl ? (record.plan === 'pro' ? 'https://api.deepl.com' : 'https://api-free.deepl.com') + '/v2/usage' : 'https://api.languagetoolplus.com/v2/check';
  let response;
  try {response = await fetcher(endpoint, {method: deepl ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), headers: deepl ? {Authorization: 'DeepL-Auth-Key ' + record.api_key} : {'Content-Type': 'application/x-www-form-urlencoded'}, ...(deepl ? {} : {body: new URLSearchParams({text: 'This is a test.', language: 'en-US', username: record.username, apiKey: record.api_key}).toString()})});}
  catch {throw issue('PROVIDER_UNAVAILABLE', 502, 'Penyedia belum merespons. Key belum disimpan.');}
  const status = response.status;
  if (!response.ok) {await response.body?.cancel(); throw issue([429,456].includes(status) ? 'PROVIDER_QUOTA' : 'PROVIDER_TEST_FAILED', [429,456].includes(status) ? 429 : 400, [429,456].includes(status) ? 'Kuota penyedia sedang dibatasi. Key belum disimpan.' : 'Uji koneksi gagal. Periksa API key, paket, dan izin akun penyedia.');}
  let data;
  try {
    const reader = response.body?.getReader(); if (!reader) throw Error('Empty response');
    const chunks = []; let length = 0;
    try {for (;;) {const {done, value} = await reader.read(); if (done) break; length += value.length; if (length > 100000) throw Error('Oversize'); chunks.push(value);}}
    finally {await reader.cancel().catch(() => {});}
    const raw = new Uint8Array(length); let position = 0; for (const chunk of chunks) {raw.set(chunk, position); position += chunk.length;}
    data = JSON.parse(decoder.decode(raw));
  } catch {throw issue('PROVIDER_INVALID_RESPONSE', 502, 'Jawaban uji koneksi tidak valid.');}
  if (!data || typeof data !== 'object' || Array.isArray(data) || (deepl ? !Number.isFinite(data.character_count) || data.character_count < 0 || !Number.isFinite(data.character_limit) || data.character_limit < 0 : !Array.isArray(data.matches))) throw issue('PROVIDER_INVALID_RESPONSE', 502, 'Jawaban uji koneksi tidak sesuai kontrak API.');
}
async function writeCredential(env, provider, record, previous, actor) {
  const encryption = await vaultKey(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: encoder.encode(provider)}, encryption, encoder.encode(JSON.stringify(record)));
  const envelope = {v: 1, provider, iv: b64(iv), ciphertext: b64(new Uint8Array(ciphertext)), updated_at: new Date().toISOString(), updated_by: actor};
  const saved = await env.ACMS_SYSTEM_VAULT.put(keyPath(provider), JSON.stringify(envelope), {onlyIf: previous.revision === 'initial' ? {etagDoesNotMatch: '*'} : {etagMatches: previous.revision}, httpMetadata: {contentType: 'application/json', cacheControl: 'private, no-store'}});
  if (!saved) throw issue('CREDENTIAL_CONFLICT', 409, 'Administrator lain memperbarui key. Muat ulang sebelum mencoba lagi.');
}
export async function handleStudentCredentials(request, env, {authorizeCredentials, unlockCredentials, readJSON, json, fetcher = fetch}) {
  if (!authorizeCredentials || !unlockCredentials) throw issue('ADMIN_REQUIRED', 403, 'Konfigurasi API hanya untuk administrator utama.');
  const auth = await authorizeCredentials(); if (auth?.error) return auth.error;
  if (!auth?.user?.id) throw issue('ADMIN_REQUIRED', 403, 'Sesi administrator utama diperlukan.');
  if (request.method === 'GET') return json(await studentCredentialStatus(env));
  if (request.method !== 'POST') throw issue('METHOD_NOT_ALLOWED', 405, 'Gunakan GET atau POST.');
  const unlock = await unlockCredentials(auth); if (!unlock.ok) return unlock.error;
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) throw issue('INVALID_INPUT', 415, 'Gunakan JSON.');
  const body = await readJSON(request, 24000);
  if (!body || Array.isArray(body) || Object.keys(body).some(k => !['action','provider','api_key','username','plan','expected_revision'].includes(k)) || !providers.includes(body.provider) || !['test','save','disable'].includes(body.action)) throw issue('INVALID_INPUT', 400, 'Pengaturan API tidak valid.');
  if (!studentVaultReady(env)) throw issue('VAULT_NOT_READY', 503, 'Vault API server belum siap.');
  if (body.action === 'disable') {
    const previous = await readStudentCredential(env, body.provider);
    if (body.expected_revision !== previous.revision) throw issue('CREDENTIAL_CONFLICT', 409, 'Konfigurasi berubah. Muat ulang sebelum mencoba lagi.');
    await writeCredential(env, body.provider, {provider: body.provider, enabled: false}, previous, auth.user.id);
  } else {
    const {record, previous} = await checkedCredential(env, body.provider, body);
    await probeStudentCredential(record, fetcher);
    if (body.action === 'save') await writeCredential(env, body.provider, record, previous, auth.user.id);
  }
  return json({...await studentCredentialStatus(env), tested: body.action !== 'disable', action: body.action});
}

