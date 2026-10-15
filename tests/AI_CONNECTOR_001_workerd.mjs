import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { hash } from '../worker/connector/security.js';

test('Real workerd Durable Object serializes redemption, survives restart, restores backup and preserves revocation', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'arbor-connector-'));
  const persist = path.join(root, 'state'), backup = path.join(root, 'backup');
  const built = await build({ stdin: { contents: `export { ArborConnectorStore } from './worker/connector/store.js'; import {store} from './worker/connector/store.js'; export default {async fetch(r,e){try{return Response.json(await store(e,new URL(r.url).pathname,await r.json()))}catch(x){return Response.json({error:x.message},{status:x.status||500})}}};`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false });
  let mf;
  let sessionKey = 'cd'.repeat(32);
  const start = () => new Miniflare({ ...convertV4MiniflareOptions({ modules: true, name: 'connector-store-test', script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } }, bindings: { AV_CONNECTOR_SESSION_KEY: sessionKey } }), resourcePersistencePath: persist, isolatedResourcePersistencePath: persist });
  const call = async (route, b) => {
    const r = await mf.dispatchFetch('https://store.test' + route, { method: 'POST', body: JSON.stringify(b) });
    return { status: r.status, data: await r.json() };
  };
  try {
    mf = start();
    const verifier = 'a'.repeat(50), client = (await call('/client/create', { redirect_uris: ['https://client.test/cb'] })).data;
    const pending = (await call('/pending/create', { client_id: client.client_id, csrf: 'csrf', redirect_uri: 'https://client.test/cb', resource: 'https://arbor.test/mcp', challenge: await hash(verifier), scopes: ['arbor:read'] })).data;
    const approved = (await call('/approve', { id: pending.id, csrf: 'csrf', user: { id: 'user-a' }, upstream: 'fixture-token', user_expires: Date.now() + 3600000 })).data;
    const args = { client_id: client.client_id, code: approved.code, code_verifier: verifier, redirect_uri: 'https://client.test/cb', resource: 'https://arbor.test/mcp' };
    const exchanges = await Promise.all(Array.from({ length: 8 }, () => call('/exchange', args)));
    assert.equal(exchanges.filter(x => x.status === 200).length, 1);
    const tokens = exchanges.find(x => x.status === 200).data;
    assert.equal((await call('/resolve', { token: tokens.access_token, resource: args.resource })).data.user.id, 'user-a');
    await mf.dispose();
    await cp(persist, backup, { recursive: true });
    mf = start();
    assert.equal((await call('/resolve', { token: tokens.access_token, resource: args.resource })).status, 200);
    await call('/revoke', { token: tokens.access_token, client_id: client.client_id });
    await mf.dispose(); mf = start();
    assert.equal((await call('/resolve', { token: tokens.access_token, resource: args.resource })).status, 401);
    await mf.dispose();
    await rm(persist, { recursive: true }); await cp(backup, persist, { recursive: true });
    sessionKey = 'ef'.repeat(32);
    mf = start();
    assert.equal((await call('/resolve', { token: tokens.access_token, resource: args.resource })).status, 503);
  } finally { await mf?.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); }
});
