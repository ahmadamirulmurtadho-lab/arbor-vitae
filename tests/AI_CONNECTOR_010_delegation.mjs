import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, USER_A, USER_B, jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { store } from '../worker/connector/store.js';
import { hash, unseal } from '../worker/connector/security.js';
import { bindDelegatedRequest, delegatedRequestContext } from '../worker/connector/delegation.js';

test('Persistent opt-in grant survives source session expiry, rotates server credentials and enforces account status, scope reduction and revocation', async () => {
  const f = fixture(), originalFetch = globalThis.fetch;
  Object.assign(f.env, { ACMS_SUPABASE_URL: 'https://fixture.supabase.co', ACMS_SUPABASE_SECRET_KEY: 'fixture-secret-not-a-production-key', ACMS_SUPABASE_PUBLISHABLE_KEY: 'fixture-publishable' });
  let blocked = false, wrongUser = false, expires = 5, refreshRejected = false, created = 0;
  const user = () => ({ id: USER_A, email: 'owner@fixture.test', email_confirmed_at: '2026-01-01T00:00:00Z', ...(blocked ? { banned_until: '2099-01-01T00:00:00Z' } : {}) });
  globalThis.fetch = async (url, options) => {
    const target = new URL(url);
    assert.equal(target.origin, 'https://fixture.supabase.co');
    const body = options.body && JSON.parse(options.body);
    if (target.pathname === '/auth/v1/admin/users/' + USER_A) return Response.json(user());
    if (target.pathname === '/auth/v1/admin/generate_link') { created++; assert.deepEqual(body, { type: 'magiclink', email: 'owner@fixture.test' }); return Response.json({ ...user(), hashed_token: 'fixture-magiclink-token' }); }
    if (target.pathname === '/auth/v1/verify') return Response.json({ access_token: jwt(USER_A, expires), refresh_token: 'fixture-rotating-secret-' + created, user: wrongUser ? { ...user(), id: USER_B } : user() });
    if (target.pathname === '/auth/v1/token' && target.search === '?grant_type=refresh_token') {
      if (refreshRejected) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      return Response.json({ access_token: jwt(USER_A), refresh_token: 'fixture-rotated-secret', user: user() });
    }
    throw Error('Unexpected auth operation');
  };
  try {
    const client = await store(f.env, '/client/create', { redirect_uris: ['https://client.test/cb'] });
    const verifier = 'v'.repeat(50), audience = 'https://arbor.test/mcp';
    const pending = await store(f.env, '/pending/create', { client_id: client.client_id, redirect_uri: client.redirect_uris[0], resource: audience, challenge: await hash(verifier), csrf: 'fixture-csrf', scopes: ['arbor:read', 'finance:read', 'finance:write'] });
    const approve = { id: pending.id, csrf: 'fixture-csrf', user: user(), upstream: jwt(USER_A, 1), user_expires: Date.now() + 1000, delegation: { persistent: true, finance: true, admin: false } };
    const approved = await store(f.env, '/approve', approve);
    assert.equal(created,0,'Consent preserves its already-authenticated session; delegated credentials are provisioned lazily.');
    const tokens = await store(f.env, '/exchange', { code: approved.code, client_id: client.client_id, redirect_uri: client.redirect_uris[0], resource: audience, code_verifier: verifier });
    wrongUser=true;await assert.rejects(store(f.env,'/resolve',{token:tokens.access_token,resource:audience}),/delegated_identity_mismatch/);wrongUser=false;
    await store(f.env,'/resolve',{token:tokens.access_token,resource:audience});
    const resolved = await store(f.env, '/resolve', { token: tokens.access_token, resource: audience });
    assert.equal(resolved.user.id, USER_A);
    assert.equal(resolved.delegation.renewal_policy, 'until_revoked');
    assert.notEqual(resolved.token, approve.upstream);
    assert.equal(resolved.refresh_token, 'fixture-rotated-secret');
    const connections = await store(f.env, '/connections', { user_id: USER_A });
    assert.equal(connections.connections[0].expires, null);
    assert.equal((await store(f.env, '/connections', { user_id: USER_B })).connections.length, 0);
    assert.ok(!JSON.stringify([...f.db.items]).includes('fixture-rotated-secret'));
    assert.ok(!JSON.stringify(connections).includes('fixture-secret'));
    await assert.rejects(store(f.env, '/grant/reduce', { id: resolved.connection, user_id: USER_B, scopes: ['arbor:read'] }), /not_found/);
    await store(f.env, '/grant/reduce', { id: resolved.connection, user_id: USER_A, scopes: ['arbor:read'] });
    assert.deepEqual((await store(f.env, '/resolve', { token: tokens.access_token, resource: audience })).scopes, ['arbor:read']);
    await assert.rejects(store(f.env, '/grant/reduce', { id: resolved.connection, user_id: USER_A, scopes: ['finance:write'] }), /scope_expansion/);
    blocked = true;
    await assert.rejects(store(f.env, '/resolve', { token: tokens.access_token, resource: audience }), /delegated_account_unavailable/);
    blocked = false;
    // A source UI signout can invalidate Supabase refresh credentials; a live grant remains independently authorized.
    const key = 'connection:' + resolved.connection, connection = await f.db.get(key);
    const saved = await unseal(connection.encrypted, f.env, audience);
    const { seal } = await import('../worker/connector/security.js');
    await f.db.put(key, { ...connection, encrypted: await seal({ ...saved, token: jwt(USER_A, 1) }, f.env, audience) });
    refreshRejected = true; expires = 3600;
    assert.equal((await store(f.env, '/resolve', { token: tokens.access_token, resource: audience })).user.id, USER_A);
    await store(f.env, '/disconnect', { id: resolved.connection, user_id: USER_A });
    assert.equal((await f.db.get(key)).encrypted, null);
    await assert.rejects(store(f.env, '/resolve', { token: tokens.access_token, resource: audience }), /invalid_token/);
    const fake = new Request('https://arbor.test/api/admin', { headers: { 'X-Delegated-Admin': 'true' } });
    assert.equal(delegatedRequestContext(fake), null);
    assert.throws(() => bindDelegatedRequest(fake, { user: user() }, { permission: 'admin' }), /delegation_required/);
    bindDelegatedRequest(fake, { user: user(), connection: 'verified-connection', delegation: { persistent: true, admin: false }, scopes: [] }, { permission: 'admin' });
    assert.equal(delegatedRequestContext(fake).admin, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('Explicit administrator delegation uses native handlers with UI locked, is idempotent and loses access immediately after role downgrade', async () => {
  const { default: worker } = await import('../worker/index.js');
  const { grant, ADMIN } = await import('./AI_CONNECTOR_001_helpers.mjs');
  const f = fixture(), originalFetch = globalThis.fetch;
  Object.assign(f.env, { ACMS_SUPABASE_URL: 'https://fixture.supabase.co', ACMS_SUPABASE_SECRET_KEY: 'fixture-admin-secret', ACMS_SUPABASE_PUBLISHABLE_KEY: 'fixture-public-key' });
  f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE', email: 'admin@fixture.test' }));
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    const id = path.startsWith('/auth/v1/admin/users/') ? path.split('/').at(-1) : JSON.parse(Buffer.from(options.headers.Authorization.slice(7).split('.')[1], 'base64url').toString()).sub;
    return Response.json({ id, email: 'user@fixture.test', created_at: '2020-01-01T00:00:00Z', email_confirmed_at: '2020-01-01T00:00:00Z' });
  };
  try {
    const handler = request => worker.fetch(request, f.env, {}), g = await grant(handler, USER_A, 'system:write admin:read');
    const c = (await store(f.env, '/connections', { user_id: USER_A })).connections[0], saved = await f.db.get('connection:' + c.id);
    await f.db.put('connection:' + c.id, { ...saved, delegation: { persistent: true, admin: true } });
    const args = { target_user_id: USER_B, policy: { features: { fifi: 'active', fafa: 'active', dokter_ami: 'active', clinic: 'active', music: 'active' }, clinic_citation_mode: 'generic' }, request_id: 'delegated_native_policy_01' };
    const mcp = async () => { const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'arbor_admin_set_account_policy', arguments: args } }) })); return { status: response.status, data: await response.json() }; };
    const nativeLocked = await handler(new Request('https://arbor.test/api/maintainer-account-policy', { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + jwt(USER_A), 'Content-Type': 'application/json', 'X-Delegated-Admin': 'true' }, body: JSON.stringify({ target_user_id: USER_B, mode: 'apply', policy: args.policy }) }));
    assert.equal(nativeLocked.status, 403);
    const done = await mcp(); assert.equal(done.status, 200); assert.equal(done.data.result?.structuredContent?.data?.state, 'complete', JSON.stringify(done.data));
    assert.ok(f.records.has(`__system_maintainer/account-policy/${USER_B}.json`));
    assert.deepEqual(await mcp(), done);
    f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'REVOKED' }));
    assert.equal((await mcp()).data.error.code, -32602);
    assert.ok(![...f.records.keys()].some(key => key.includes('/unlock/')));
  } finally { globalThis.fetch = originalFetch; }
});
