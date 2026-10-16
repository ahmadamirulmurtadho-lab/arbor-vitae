import { ArborConnectorStore } from '../worker/connector/store.js';
import { hash } from '../worker/connector/security.js';
export class MemoryStorage {
  constructor() { this.items = new Map(); this.alarm = null; }
  async get(k) { return structuredClone(this.items.get(k)); }
  async put(k, v) { this.items.set(k, structuredClone(v)); }
  async delete(k) { if (Array.isArray(k)) k.forEach(x => this.items.delete(x)); else this.items.delete(k); }
  async list({ prefix = '', limit = Infinity, startAfter = '' } = {}) { return new Map([...this.items].filter(([k]) => k.startsWith(prefix) && k > startAfter).sort(([a], [b]) => a.localeCompare(b)).slice(0, limit).map(([k, v]) => [k, structuredClone(v)])); }
  async getAlarm() { return this.alarm; }
  async setAlarm(v) { this.alarm = v; }
}
export const USER_A = '20000000-0000-4000-8000-000000000002';
export const USER_B = '30000000-0000-4000-8000-000000000003';
export const ADMIN = '10000000-0000-4000-8000-000000000001';
export function jwt(user, seconds = 3600) { return `fixture.${Buffer.from(JSON.stringify({ sub: user, exp: Math.floor(Date.now() / 1000) + seconds })).toString('base64url')}.fixture`; }
export function fixture() {
  const db = new MemoryStorage();
  let queue = Promise.resolve();
  const state = { storage: db, blockConcurrencyWhile(fn) { const run = queue.then(fn); queue = run.catch(() => {}); return run; } };
  const records = new Map();
  const env = {
    AV_CONNECTOR_ENABLED: 'true', AV_CONNECTOR_ORIGIN: 'https://arbor.test', AV_CONNECTOR_SESSION_KEY: 'ab'.repeat(32),
    ACMS_FOUNDER_USER_ID: ADMIN,
    ACMS_USER_ASSETS: {
      async get(k) { return records.has(k) ? { text: async () => records.get(k) } : null; },
      async put(k, v) { records.set(k, String(v)); return {}; },
      async delete(k) { for (const key of Array.isArray(k) ? k : [k]) records.delete(key); },
      async list({ prefix = '' } = {}) { return { objects: [...records.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })), truncated: false }; }
    }
  };
  const object = new ArborConnectorStore(state, env);
  env.AV_CONNECTOR_STORE = { idFromName: name => name, get: () => ({ fetch: r => object.fetch(r) }) };
  const authenticate = async request => {
    const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    try {
      const { sub, exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      if (![USER_A, USER_B, ADMIN].includes(sub) || exp <= Date.now() / 1000) throw Error();
      return { user: { id: sub, email: `${sub.slice(0, 2)}@fixture.test` } };
    } catch { return { error: new Response('{}', { status: 401 }) }; }
  };
  return { env, db, object, authenticate, records };
}
export async function grant(handler, user = USER_A, scope = 'arbor:read learning:read learning:write system:read') {
  const request = async (path, body, headers = {}) => handler(new Request('https://arbor.test' + path, { method: 'POST', headers: { Origin: 'https://arbor.test', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  const reg = await request('/oauth/register', { client_name: 'Fixture MCP', redirect_uris: ['https://client.test/callback'] });
  const client = await reg.json();
  const verifier = 'a'.repeat(50), challenge = await hash(verifier);
  const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: client.redirect_uris[0], response_type: 'code', resource: 'https://arbor.test/mcp', scope, state: 'state-fixture-1234567890', code_challenge: challenge, code_challenge_method: 'S256' });
  const auth = await handler(new Request('https://arbor.test/oauth/authorize?' + query));
  const cookie = auth.headers.get('set-cookie')?.split(';')[0];
  const id = new URL(auth.headers.get('location'), 'https://arbor.test').searchParams.get('pending');
  const consent = await request('/oauth/approve', { id, approved: true }, { Cookie: cookie, Authorization: 'Bearer ' + jwt(user) });
  const result = await consent.json();
  const code = new URL(result.redirect).searchParams.get('code');
  const form = { grant_type: 'authorization_code', code, client_id: client.client_id, redirect_uri: client.redirect_uris[0], code_verifier: verifier, resource: 'https://arbor.test/mcp' };
  const exchange = data => handler(new Request('https://arbor.test/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }));
  const response = await exchange(form);
  const tokens = await response.json();
  return { client, verifier, form, tokens, exchange, id, cookie, query };
}
