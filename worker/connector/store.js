import { canonical, hash, json, problem, random, seal, unseal } from './security.js';
import { adminStore } from './admin-store.js';
import { deviceStore } from './device-store.js';
import { createDelegatedAuth, currentDelegatedUser, refreshDelegatedAuth } from './delegation.js';
import { upstreamExpiry } from './security.js';
import { FinanceStore } from './finance-store.js';
import { operationStore } from './operations.js';

export class ArborConnectorStore {
  constructor(state, env) { this.state = state; this.env = env; this.db = state.storage; }
  async fetch(request) {
    return this.state.blockConcurrencyWhile(async () => {
      try {
        const body = await request.json();
        const result = await this.run(new URL(request.url).pathname, body);
        if (!await this.db.getAlarm()) await this.db.setAlarm(Date.now() + 3600000);
        return json(result);
      } catch (error) { return json({ error: error.status ? error.message : 'store_unavailable' }, error.status || 503); }
    });
  }
  async put(key, value, ttl) { await this.db.put(key, { ...value, expires: Date.now() + ttl }); }
  async get(key) {
    const item = await this.db.get(key);
    if (!item || item.expires <= Date.now()) return null;
    return item;
  }
  async audit(action, subject, detail = {}) {
    const subjectHash = subject ? await hash(subject) : null;
    const key = `audit:${Date.now()}:${random()}`, record = { at: new Date().toISOString(), action, subject: subjectHash, ...detail };
    await this.put(key, record, 30 * 86400000);
    if (subjectHash) await this.put(`audit-owner:${subjectHash}:${String(Number.MAX_SAFE_INTEGER - Date.now()).padStart(16, '0')}:${random()}`, record, 30 * 86400000);
  }
  async issue(connection) {
    const access = random(), refresh = random();
    const ttl = 900000, refreshHash = await hash(refresh);
    await this.put(`access:${await hash(access)}`, { connection: connection.id, audience: connection.audience }, ttl);
    await this.db.put(`refresh:${refreshHash}`, { connection: connection.id, audience: connection.audience, used: false, expires: Number.MAX_SAFE_INTEGER });
    await this.db.put(`connection:${connection.id}`, { ...connection, current_refresh_hash: refreshHash });
    return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: Math.floor(ttl / 1000), scope: connection.scopes.join(' ') };
  }
  async connection(id) {
    const c = id && await this.db.get('connection:' + id);
    if (!c || c.revoked) return null;
    const current = { ...c, expires: Number.MAX_SAFE_INTEGER, delegation: { ...(c.delegation || {}), persistent: true, renewal_policy: 'until_revoked', version: 2 } };
    await this.db.put('connection:' + id, current);
    await this.db.put(`owner:${await hash(c.user_id)}:${id}`, { id, expires: Number.MAX_SAFE_INTEGER });
    const client = await this.db.get('client:' + c.client_id);
    if (client) await this.db.put('client:' + c.client_id, { ...client, expires: Number.MAX_SAFE_INTEGER });
    return current;
  }
  async delegatedSession(connection,resource,forceRefresh=false,verifyCurrent=false){
    let session=await unseal(connection.encrypted,this.env,resource);
    if(connection.delegation?.persistent){
      if(verifyCurrent||session.refresh_token)session.user=await currentDelegatedUser(this.env,connection.user_id);
      if(forceRefresh||upstreamExpiry(session.token)<=Date.now()+60000){
        session=session.refresh_token?await refreshDelegatedAuth(this.env,session):await createDelegatedAuth(this.env,{id:connection.user_id});
        await this.db.put(`connection:${connection.id}`,{...connection,encrypted:await seal(session,this.env,resource)});
      }
    }
    return {...session,connection:connection.id,scopes:connection.scopes,delegation:connection.delegation||null};
  }
  async run(path, b) {
    if(path==='/cover/resolve'){
      const connection=await this.connection(b.connection);
      if(!connection||connection.user_id!==b.user_id||connection.audience!==b.resource||!connection.delegation?.persistent||!connection.scopes.includes('learning:admin'))throw problem('cover_background_authorization_revoked',403);
      return this.delegatedSession(connection,b.resource,false,true);
    }
    if (path.startsWith('/idempotency/') && b.protocol === 2) return operationStore(this, path, b);
    if (path.startsWith('/finance/')) { this.finance ||= new FinanceStore(this.db); return this.finance.run(path, b); }
    if (path.startsWith('/admin/')) return adminStore(this, path, b);
    if (path.startsWith('/device/')) return deviceStore(this, path, b);
    if (path === '/rate') {
      const key = `rate:${b.key}:${Math.floor(Date.now() / 60000)}`;
      const value = await this.get(key);
      if ((value?.count || 0) >= b.limit) throw problem('rate_limited', 429);
      await this.put(key, { count: (value?.count || 0) + 1 }, 120000);
      return { ok: true };
    }
    if (path === '/client/create') {
      const id = random();
      await this.db.put(`client:${id}`, { ...b, expires: Number.MAX_SAFE_INTEGER });
      return { client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), ...b };
    }
    if (path === '/client/get') {
      const client = await this.db.get(`client:${b.id}`);
      if (!client) throw problem('invalid_client');
      return client;
    }
    if (path === '/pending/create') {
      const id = random();
      await this.put(`pending:${id}`, b, 600000);
      return { id };
    }
    if (path === '/pending/get') {
      const p = await this.get(`pending:${b.id}`);
      if (!p || p.csrf !== b.csrf) throw problem('invalid_authorization_request');
      return p;
    }
    if (path === '/approve') {
      const p = await this.run('/pending/get', b);
      const requested = b.selected_scopes || p.scopes;
      if (!Array.isArray(requested) || !requested.length || requested.some(scope => !p.scopes.includes(scope))) throw problem('invalid_scope');
      const decisionHash = await hash(canonical([requested.slice().sort(), b.delegation?.admin === true, b.delegation?.finance === true]));
      if (p.approved_user) {
        if (b.deny || b.user?.id !== p.approved_user) throw problem('authorization_already_decided', 409);
        if (decisionHash !== p.decision_hash) throw problem('authorization_decision_changed', 409);
        return unseal(p.approved_result, this.env, 'approval:' + b.id);
      }
      if (b.deny) { await this.db.delete(`pending:${b.id}`); return { redirect_uri: p.redirect_uri, state: p.state, error: 'access_denied' }; }
      if (b.user_expires <= Date.now()) throw problem('invalid_upstream_session', 401);
      const delegation = { persistent: true, admin: b.delegation?.admin === true, finance: b.delegation?.finance === true, issued_at: Date.now(), renewal_policy: 'until_revoked', version: 2 };
      // Approval already authenticated this session; provision renewable credentials only when needed.
      const auth = { token: b.upstream, user: { id: b.user.id, email: b.user.email, created_at: b.user.created_at } };
      const client = await this.db.get('client:' + p.client_id); if (!client) throw problem('invalid_client'); await this.db.put('client:' + p.client_id, { ...client, expires: Number.MAX_SAFE_INTEGER });
      const code = random();
      const expires = Number.MAX_SAFE_INTEGER;
      const encrypted = await seal(auth, this.env, p.resource);
      await this.put(`code:${await hash(code)}`, { ...p, pending_id: b.id, scopes: requested, delegation, encrypted, user_id: b.user.id, session_expires: expires }, 300000);
      const result = { redirect_uri: p.redirect_uri, state: p.state, code };
      await this.put(`pending:${b.id}`, { ...p, approved_user: b.user.id, decision_hash: decisionHash, approved_result: await seal(result, this.env, 'approval:' + b.id) }, 300000);
      await this.audit('consent_granted', b.user.id, { client: p.client_id, scopes: requested, persistent: Boolean(delegation), admin_delegation: delegation?.admin === true });
      return result;
    }
    if (path === '/exchange') {
      const key = `code:${await hash(b.code || '')}`, code = await this.get(key);
      if (!code || code.client_id !== b.client_id || code.redirect_uri !== b.redirect_uri || code.resource !== b.resource || code.challenge !== await hash(b.code_verifier || '') || code.session_expires <= Date.now()) throw problem('invalid_grant');
      await this.db.delete(key);
      if (code.pending_id) await this.db.delete('pending:' + code.pending_id);
      const id = random();
      const connection = { id, client_id: code.client_id, user_id: code.user_id, audience: code.resource, scopes: code.scopes, original_scopes: code.scopes, delegation: code.delegation || null, encrypted: code.encrypted, created: Date.now(), revoked: false };
      await this.put(`connection:${id}`, connection, code.session_expires - Date.now());
      await this.put(`owner:${await hash(code.user_id)}:${id}`, { id }, code.session_expires - Date.now());
      return this.issue(await this.get(`connection:${id}`));
    }
    if (path === '/refresh') {
      const key = `refresh:${await hash(b.refresh_token || '')}`, refresh = await this.db.get(key);
      const connection = refresh && await this.connection(refresh.connection);
      if (!connection || connection.revoked || connection.client_id !== b.client_id || connection.audience !== b.resource) throw problem('invalid_grant');
      if (refresh.used) {
        if (refresh.successor_hash === connection.current_refresh_hash && refresh.encrypted_reply) {
          let reply = await unseal(refresh.encrypted_reply, this.env, key);
          if (refresh.reply_expires <= Date.now()) {
            const access = random(); await this.put('access:' + await hash(access), { connection: connection.id, audience: connection.audience }, 900000);
            reply = { ...reply, access_token: access, expires_in: 900, scope: connection.scopes.join(' ') };
            await this.db.put(key, { ...refresh, reply_expires: Date.now() + 900000, encrypted_reply: await seal(reply, this.env, key) });
          }
          return reply;
        }
        await this.audit('obsolete_refresh_rejected', connection.user_id);
        throw problem('invalid_grant');
      }
      const reply = await this.issue(connection);
      await this.db.put(key, { ...refresh, used: true, successor_hash: await hash(reply.refresh_token), reply_expires: Date.now() + 900000, encrypted_reply: await seal(reply, this.env, key), expires: Number.MAX_SAFE_INTEGER });
      return reply;
    }
    if (path === '/resolve') {
      const token = await this.get(`access:${await hash(b.token || '')}`);
      const connection = token && await this.connection(token.connection);
      if (!connection || connection.revoked || token.audience !== b.resource || connection.audience !== b.resource) throw problem('invalid_token', 401);
      return this.delegatedSession(connection,b.resource,b.force_refresh);
    }
    if (path === '/revoke') {
      const tokenHash = await hash(b.token || '');
      const token = await this.db.get(`access:${tokenHash}`) || await this.db.get(`refresh:${tokenHash}`);
      const c = token && await this.db.get(`connection:${token.connection}`);
      if (c && c.client_id === b.client_id) {
        await this.db.put(`connection:${c.id}`, { ...c, revoked: true, encrypted: null, expires: Date.now() + 30 * 86400000 });
        await this.audit('connection_revoked', c.user_id);
      }
      return { ok: true };
    }
    if (path === '/activity') { const rows = await this.db.list({ prefix: `audit-owner:${await hash(b.user_id)}:`, limit: 50 }); return { ok: true, activity: [...rows.values()].filter(row => row.expires > Date.now()).map(({ subject, expires, ...row }) => row) }; }
    if (path === '/connections') {
      const rows = await this.db.list({ prefix: `owner:${await hash(b.user_id)}:`, limit: 1000 });
      const connections = await Promise.all([...rows.values()].map(x => this.connection(x.id)));
      return { connections: connections.filter(x => x && x.user_id === b.user_id && !x.revoked).map(x => ({ id: x.id, client_id: x.client_id, scopes: x.scopes, original_scopes: x.original_scopes || x.scopes, created: x.created, expires: x.delegation?.persistent ? null : x.expires, delegation: x.delegation || null })), truncated: rows.size === 1000 };
    }
    if (path === '/disconnect') {
      const c = await this.db.get(`connection:${b.id}`);
      if (!c || c.user_id !== b.user_id) throw problem('not_found', 404);
      await this.db.put(`connection:${c.id}`, { ...c, revoked: true, encrypted: null, expires: Date.now() + 30 * 86400000 });
      await this.audit('connection_revoked_by_user', c.user_id);
      return { ok: true };
    }
    if (path === '/idempotency/begin') {
      const key = `operation:${b.connection}:${b.id}`;
      const prior = await this.get(key);
      if (prior && prior.digest !== b.digest) throw problem('idempotency_conflict', 409);
      if (prior) return { state: prior.state, result: prior.encrypted_result ? await unseal(prior.encrypted_result, this.env, 'operation:' + b.connection + ':' + b.id) : prior.result };
      const lock = `mutation:${await hash(b.user_id + ':' + b.tool)}`;
      const held = await this.get(lock);
      if (held) {
        const heldOperation = held.operation && await this.get(held.operation);
        if (heldOperation?.state === 'complete' || !heldOperation) await this.db.delete(lock);
        else throw problem('concurrent_mutation_retry_same_request_id', 409);
      }
      await this.put(lock, { operation: key }, 86400000);
      await this.put(key, { digest: b.digest, state: 'pending', lock }, 86400000);
      return { state: 'new' };
    }
    if (path === '/idempotency/finish') {
      const key = `operation:${b.connection}:${b.id}`, prior = await this.get(key);
      if (!prior || prior.state !== 'pending') throw problem('operation_not_pending', 409);
      await this.db.put(key, { ...prior, state: 'complete', result: null, encrypted_result: await seal(b.result, this.env, 'operation:' + b.connection + ':' + b.id) });
      if (prior.lock && !b.hold_lock) await this.db.delete(prior.lock);
      return { ok: true };
    }
    if (path === '/grant/reduce') {
      const c = await this.get(`connection:${b.id}`);
      if (!c || c.revoked || c.user_id !== b.user_id) throw problem('not_found', 404);
      if (!Array.isArray(b.scopes) || !b.scopes.length || b.scopes.some(scope => !c.scopes.includes(scope))) throw problem('scope_expansion_requires_new_consent', 403);
      await this.db.put(`connection:${c.id}`, { ...c, scopes: [...new Set(b.scopes)] });
      await this.audit('grant_scopes_reduced', c.user_id, { connection: c.id, scopes: b.scopes });
      return { ok: true };
    }
    if (path === '/audit') { await this.audit(b.action, b.user_id, { connection: b.connection || null, request_id: b.request_id || null, tool: b.tool, target: b.target || null, outcome: b.outcome }); return { ok: true }; }
    throw problem('unknown_store_operation', 404);
  }
  async alarm() {
    await this.state.blockConcurrencyWhile(async () => {
      let startAfter;
      for (;;) {
        const page = await this.db.list({ limit: 256, ...(startAfter ? { startAfter } : {}) });
        if (!page.size) break;
        const expired = [];
        for (const [key, value] of page) {
          let remove = value.expires <= Date.now();
          if (key.startsWith('client:')) { await this.db.put(key, { ...value, expires: Number.MAX_SAFE_INTEGER }); remove = false; }
          if (key.startsWith('connection:') && !value.revoked) { await this.connection(value.id); remove = false; }
          if (/^(?:access:|refresh:|owner:)/.test(key)) {
            const connection = await this.connection(value.connection || value.id);
            if (!connection) remove = true;
            else if (key.startsWith('owner:') || key.startsWith('refresh:') && (!value.used || value.successor_hash === connection.current_refresh_hash)) { await this.db.put(key, { ...value, expires: Number.MAX_SAFE_INTEGER }); remove = false; }
            else if (key.startsWith('refresh:')) remove = true;
          }
          if (remove) expired.push(key);
        }
        if (expired.length) await this.db.delete(expired);
        startAfter = [...page.keys()].at(-1);
        if (page.size < 256) break;
      }
      await this.db.setAlarm(Date.now() + 3600000);
    });
  }
}
export async function store(env, path, body) {
  if (!env.AV_CONNECTOR_STORE) throw problem('connector_store_not_configured', 503);
  const response = await env.AV_CONNECTOR_STORE.get(env.AV_CONNECTOR_STORE.idFromName('oauth-v1')).fetch(new Request('https://internal' + path, { method: 'POST', body: JSON.stringify(body) }));
  const value = await response.json();
  if (!response.ok) throw problem(value.error, response.status);
  return value;
}
