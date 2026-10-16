import { hash, json, problem, random, seal, unseal } from './security.js';
import { adminStore } from './admin-store.js';
import { deviceStore } from './device-store.js';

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
    await this.put(`audit:${Date.now()}:${random()}`, { action, subject: subject ? await hash(subject) : null, ...detail }, 30 * 86400000);
  }
  async issue(connection) {
    const access = random(), refresh = random();
    const ttl = Math.min(900000, connection.expires - Date.now());
    if (ttl < 1000) throw problem('invalid_grant');
    await this.put(`access:${await hash(access)}`, { connection: connection.id, audience: connection.audience }, ttl);
    await this.put(`refresh:${await hash(refresh)}`, { connection: connection.id, audience: connection.audience, used: false }, connection.expires - Date.now());
    return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: Math.floor(ttl / 1000), scope: connection.scopes.join(' ') };
  }
  async run(path, b) {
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
      await this.put(`client:${id}`, b, 90 * 86400000);
      return { client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), ...b };
    }
    if (path === '/client/get') {
      const client = await this.get(`client:${b.id}`);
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
      await this.db.delete(`pending:${b.id}`);
      if (b.deny) return { redirect_uri: p.redirect_uri, state: p.state, error: 'access_denied' };
      if (b.user_expires <= Date.now()) throw problem('invalid_upstream_session', 401);
      const code = random();
      const expires = Math.min(b.user_expires, Date.now() + 8 * 3600000);
      const encrypted = await seal({ token: b.upstream, user: { id: b.user.id } }, this.env, p.resource);
      await this.put(`code:${await hash(code)}`, { ...p, encrypted, user_id: b.user.id, session_expires: expires }, 60000);
      await this.audit('consent_granted', b.user.id, { client: p.client_id, scopes: p.scopes });
      return { redirect_uri: p.redirect_uri, state: p.state, code };
    }
    if (path === '/exchange') {
      const key = `code:${await hash(b.code || '')}`, code = await this.get(key);
      if (!code || code.client_id !== b.client_id || code.redirect_uri !== b.redirect_uri || code.resource !== b.resource || code.challenge !== await hash(b.code_verifier || '') || code.session_expires <= Date.now()) throw problem('invalid_grant');
      await this.db.delete(key);
      const id = random();
      const connection = { id, client_id: code.client_id, user_id: code.user_id, audience: code.resource, scopes: code.scopes, encrypted: code.encrypted, created: Date.now(), revoked: false };
      await this.put(`connection:${id}`, connection, code.session_expires - Date.now());
      await this.put(`owner:${await hash(code.user_id)}:${id}`, { id }, code.session_expires - Date.now());
      return this.issue(await this.get(`connection:${id}`));
    }
    if (path === '/refresh') {
      const key = `refresh:${await hash(b.refresh_token || '')}`, refresh = await this.get(key);
      const connection = refresh && await this.get(`connection:${refresh.connection}`);
      if (!connection || connection.revoked || connection.client_id !== b.client_id || connection.audience !== b.resource) throw problem('invalid_grant');
      if (refresh.used) {
        await this.db.put(`connection:${connection.id}`, { ...connection, revoked: true });
        await this.audit('refresh_replay_revoked', connection.user_id);
        throw problem('invalid_grant');
      }
      await this.db.put(key, { ...refresh, used: true });
      return this.issue(connection);
    }
    if (path === '/resolve') {
      const token = await this.get(`access:${await hash(b.token || '')}`);
      const connection = token && await this.get(`connection:${token.connection}`);
      if (!connection || connection.revoked || token.audience !== b.resource || connection.audience !== b.resource) throw problem('invalid_token', 401);
      const session = await unseal(connection.encrypted, this.env, b.resource);
      return { ...session, connection: connection.id, scopes: connection.scopes };
    }
    if (path === '/revoke') {
      const tokenHash = await hash(b.token || '');
      const token = await this.get(`access:${tokenHash}`) || await this.get(`refresh:${tokenHash}`);
      const c = token && await this.get(`connection:${token.connection}`);
      if (c && c.client_id === b.client_id) {
        await this.db.put(`connection:${c.id}`, { ...c, revoked: true });
        await this.audit('connection_revoked', c.user_id);
      }
      return { ok: true };
    }
    if (path === '/connections') {
      const rows = await this.db.list({ prefix: `owner:${await hash(b.user_id)}:`, limit: 1000 });
      const connections = await Promise.all([...rows.values()].map(x => this.get(`connection:${x.id}`)));
      return { connections: connections.filter(x => x && x.user_id === b.user_id && !x.revoked).map(x => ({ id: x.id, client_id: x.client_id, scopes: x.scopes, created: x.created, expires: x.expires })), truncated: rows.size === 1000 };
    }
    if (path === '/disconnect') {
      const c = await this.get(`connection:${b.id}`);
      if (!c || c.user_id !== b.user_id) throw problem('not_found', 404);
      await this.db.put(`connection:${c.id}`, { ...c, revoked: true });
      await this.audit('connection_revoked_by_user', c.user_id);
      return { ok: true };
    }
    if (path === '/idempotency/begin') {
      const key = `operation:${b.connection}:${b.id}`;
      const prior = await this.get(key);
      if (prior && prior.digest !== b.digest) throw problem('idempotency_conflict', 409);
      if (prior) return { state: prior.state, result: prior.result };
      const lock = `mutation:${await hash(b.user_id + ':' + b.tool)}`;
      if (await this.get(lock)) throw problem('concurrent_mutation_retry_same_request_id', 409);
      await this.put(lock, { operation: key }, 86400000);
      await this.put(key, { digest: b.digest, state: 'pending', lock }, 86400000);
      return { state: 'new' };
    }
    if (path === '/idempotency/finish') {
      const key = `operation:${b.connection}:${b.id}`, prior = await this.get(key);
      if (!prior || prior.state !== 'pending') throw problem('operation_not_pending', 409);
      await this.db.put(key, { ...prior, state: 'complete', result: b.result });
      if (prior.lock) await this.db.delete(prior.lock);
      return { ok: true };
    }
    if (path === '/audit') { await this.audit(b.action, b.user_id, { tool: b.tool, outcome: b.outcome }); return { ok: true }; }
    throw problem('unknown_store_operation', 404);
  }
  async alarm() {
    await this.state.blockConcurrencyWhile(async () => {
      let startAfter;
      for (;;) {
        const page = await this.db.list({ limit: 256, ...(startAfter ? { startAfter } : {}) });
        if (!page.size) break;
        const expired = [...page].filter(([, v]) => v.expires <= Date.now()).map(([k]) => k);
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
