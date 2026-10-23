export const NEUROSCRIBE_VERSION = "neuroscribe-001";
const POLICY_KEY = "__system_maintainer/neuroscribe/access.json";
const MAX_BYTES = 3 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const metadata = {contentType:"application/json",cacheControl:"private, no-store, max-age=0"};

function cleanPolicy(value) {
  if (!value) return {public_enabled:false, users:{}};
  if (typeof value.public_enabled !== "boolean" || !value.users || typeof value.users !== "object" || Array.isArray(value.users)) throw Error("INVALID_POLICY");
  const users = {};
  for (const [id, enabled] of Object.entries(value.users)) {
    if (!UUID.test(id) || typeof enabled !== "boolean") throw Error("INVALID_POLICY");
    users[id] = enabled;
  }
  return {public_enabled:value.public_enabled, users};
}
async function policyRecord(bucket) {
  const object = await bucket.get(POLICY_KEY);
  return {policy:cleanPolicy(object ? await object.json() : null), revision:object?.etag || null};
}
export function syncAllowed(policy, administrator, userId) {
  if (administrator) return true;
  if (Object.hasOwn(policy.users, userId)) return policy.users[userId] === true;
  return policy.public_enabled === true;
}
export function validEnvelope(value) {
  return value && Object.keys(value).sort().join(",") === "algorithm,ciphertext,iterations,iv,salt,version" && value.version === 1 && value.algorithm === "AES-GCM-PBKDF2-SHA256"
    && value.iterations === 310000 && typeof value.salt === "string" && /^[A-Za-z0-9+/]{22}==$/.test(value.salt)
    && typeof value.iv === "string" && /^[A-Za-z0-9+/]{16}$/.test(value.iv)
    && typeof value.ciphertext === "string" && value.ciphertext.length >= 24 && value.ciphertext.length <= 2800000
    && value.ciphertext.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value.ciphertext);
}
async function boundedJson(request, limit) {
  if (Number(request.headers.get("content-length") || 0) > limit) throw Error("TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw Error("INVALID_JSON");
  const chunks = []; let bytes = 0;
  for (;;) {
    const {value, done} = await reader.read(); if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) { await reader.cancel(); throw Error("TOO_LARGE"); }
    chunks.push(value);
  }
  const raw = new Uint8Array(bytes); let offset = 0;
  for (const chunk of chunks) {raw.set(chunk,offset);offset += chunk.length;}
  return JSON.parse(new TextDecoder().decode(raw));
}
export async function handleNeuroScribe(request, env, deps) {
  const {authenticate, resolveAdministrator, authorizeMaintainer, validateUnlock, sameOrigin, json, fail} = deps;
  const path = new URL(request.url).pathname;
  if (!sameOrigin(request)) return fail("FORBIDDEN","Origin tidak diizinkan.",403);
  const auth = await authenticate(request,env); if (auth.error) return auth.error;
  const userId = String(auth.user?.id || "");
  if (!UUID.test(userId)) return fail("AUTH_REQUIRED","Sesi tidak valid.",401);
  const bucket = env.ACMS_USER_ASSETS;
  if (!bucket) return fail("SERVER_CONFIG_MISSING","Sinkronisasi belum tersedia.",503);
  try {
    const current = await policyRecord(bucket);
    if (path === "/api/maintainer-neuroscribe") {
      const maintainer = await authorizeMaintainer(request,env,{permission:"account.manage"});
      if (maintainer.error) return maintainer.error;
      if (request.method === "GET") return json({ok:true,...current,version:NEUROSCRIBE_VERSION});
      if (request.method !== "POST") return fail("METHOD_NOT_ALLOWED","Gunakan GET atau POST.",405);
      const unlock = await validateUnlock(request,env,maintainer); if (!unlock.ok) return unlock.error;
      const body = await boundedJson(request,16000);
      if (body.revision !== current.revision) return fail("SYNC_CONFLICT","Kebijakan berubah. Muat ulang sebelum menyimpan.",409);
      const next = cleanPolicy(current.policy);
      if (body.action === "global" && typeof body.enabled === "boolean") next.public_enabled = body.enabled;
      else if (body.action === "user" && UUID.test(String(body.user_id)) && [true,false,null].includes(body.enabled)) {
        if (body.enabled === null) delete next.users[body.user_id]; else next.users[body.user_id] = body.enabled;
      } else return fail("INVALID_ARGUMENT","Pilihan akses tidak valid.",400);
      if (Object.keys(next.users).length > 1000) return fail("POLICY_LIMIT","Batas izin personal tercapai.",400);
      const auditId = crypto.randomUUID(), changedAt = new Date().toISOString();
      const auditKey = `__system_maintainer/audit/neuroscribe/${auditId}.json`;
      const audit = {actor_user_id:userId,changed_at:changedAt,before:current.policy,after:next,status:"PREPARED"};
      await bucket.put(auditKey,JSON.stringify(audit),{httpMetadata:metadata});
      const result = await bucket.put(POLICY_KEY,JSON.stringify(next),{httpMetadata:metadata,onlyIf:current.revision ? {etagMatches:current.revision} : {etagDoesNotMatch:"*"}});
      if (!result) return fail("SYNC_CONFLICT","Kebijakan berubah. Muat ulang sebelum menyimpan.",409);
      let auditLogged = false;
      try {await bucket.put(auditKey,JSON.stringify({...audit,status:"APPLIED"}),{httpMetadata:metadata});auditLogged=true;} catch {}
      return json({ok:true,policy:next,revision:result.etag,audit_logged:auditLogged});
    }
    const administrator = await resolveAdministrator(env,auth.user);
    const allowed = syncAllowed(current.policy,administrator?.authorized === true,userId);
    if (path === "/api/neuroscribe/status") {
      if (request.method !== "GET") return fail("METHOD_NOT_ALLOWED","Gunakan GET.",405);
      return json({ok:true,allowed,administrator:administrator?.authorized === true,version:NEUROSCRIBE_VERSION,max_bytes:MAX_BYTES});
    }
    if (!allowed) return fail("NEUROSCRIBE_SYNC_LOCKED","Sinkronisasi belum dibuka untuk akun ini. Catatan lokal tetap tersedia.",403);
    const key = `__neuroscribe/v1/${userId}/vault.json`;
    if (request.method === "GET") {
      const object = await bucket.get(key);
      return json({ok:true,envelope:object ? await object.json() : null,revision:object?.etag || null});
    }
    if (request.method !== "PUT") return fail("METHOD_NOT_ALLOWED","Gunakan GET atau PUT.",405);
    const body = await boundedJson(request,MAX_BYTES);
    if (!validEnvelope(body.envelope) || !(body.revision === null || typeof body.revision === "string" && /^[a-zA-Z0-9-]{1,128}$/.test(body.revision))) return fail("INVALID_ARGUMENT","Data sinkronisasi tidak valid.",400);
    const result = await bucket.put(key,JSON.stringify(body.envelope),{httpMetadata:metadata,onlyIf:body.revision === null ? {etagDoesNotMatch:"*"} : {etagMatches:body.revision}});
    if (!result) return fail("SYNC_CONFLICT","Catatan di perangkat lain berubah. Ulangi sinkronisasi untuk menggabungkan.",409);
    return json({ok:true,revision:result.etag,synced_at:new Date().toISOString()});
  } catch (error) {
    if (error?.message === "TOO_LARGE") return fail("REQUEST_TOO_LARGE","Catatan melebihi batas sinkronisasi. Ekspor backup tetap tersedia.",413);
    if (error instanceof SyntaxError || error?.message === "INVALID_JSON") return fail("INVALID_ARGUMENT","Data tidak valid.",400);
    return fail("NEUROSCRIBE_UNAVAILABLE","Sinkronisasi belum dapat diproses. Catatan lokal tetap tersedia.",503);
  }
}
