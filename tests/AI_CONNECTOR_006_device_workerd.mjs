import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { jwt } from './AI_CONNECTOR_001_helpers.mjs';

test('SQLite device operation lease survives restart and cannot be redeemed twice', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'arbor-device-'));
  const built = await build({ stdin: { contents: `export { ArborConnectorStore } from './worker/connector/store.js'; import {store} from './worker/connector/store.js'; export default {async fetch(r,e){try{return Response.json(await store(e,new URL(r.url).pathname,await r.json()))}catch(x){return Response.json({error:x.message},{status:x.status||500})}}};`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false });
  let mf;
  const start = () => new Miniflare({ ...convertV4MiniflareOptions({ modules: true, name: 'device-store-test', script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } }, bindings: { AV_CONNECTOR_SESSION_KEY: 'cd'.repeat(32) } }), resourcePersistencePath: root, isolatedResourcePersistencePath: root });
  const call = async (route, body) => {
    const r = await mf.dispatchFetch('https://store.test' + route, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  try {
    mf = start();
    const client = (await call('/client/create', { redirect_uris: ['https://client.test/cb'] })).data;
    const verifier = 'a'.repeat(50);
    const { hash } = await import('../worker/connector/security.js');
    const pending = (await call('/pending/create', { client_id: client.client_id, csrf: 'csrf', redirect_uri: 'https://client.test/cb', resource: 'https://arbor.test/mcp', challenge: await hash(verifier), scopes: ['finance:read', 'finance:write'] })).data;
    const approved = (await call('/approve', { id: pending.id, csrf: 'csrf', user: { id: 'fixture-user' }, upstream: jwt('fixture-user'), user_expires: Date.now() + 3600000 })).data;
    const tokens = (await call('/exchange', { client_id: client.client_id, code: approved.code, code_verifier: verifier, redirect_uri: 'https://client.test/cb', resource: 'https://arbor.test/mcp' })).data;
    const session = (await call('/resolve', { token: tokens.access_token, resource: 'https://arbor.test/mcp' })).data;
    const owner = { connection: session.connection, user_id: 'fixture-user' };
    const prepared = (await call('/device/prepare-pair', { ...owner, allow_write: true, request_id: 'fixture_pair_request01' })).data;
    const device = (await call('/device/pair-approve', { id: prepared.device_id, user_id: owner.user_id, read: true, write: true })).data;
    const op = (await call('/device/prepare-operation', { ...owner, device_id: device.device_id, capability: 'create_transaction', input: { amount: 25000 }, request_id: 'fixture_operation01' })).data;
    const browser = { id: op.operation_id, user_id: owner.user_id, device_token: device.device_token, browser: 'browser', snapshot: 'snapshot' };
    const review = (await call('/device/review', browser)).data;
    const outcomes = await Promise.all(Array.from({ length: 4 }, () => call('/device/begin', { ...browser, nonce: review.nonce })));
    assert.equal(outcomes.filter(x => x.status === 200).length, 1);
    const receipt = outcomes.find(x => x.status === 200).data.receipt;
    await mf.dispose(); mf = start();
    assert.equal((await call('/device/begin', { ...browser, nonce: review.nonce })).status, 409);
    assert.equal((await call('/device/finish', { ...browser, receipt, state: 'complete' })).data.state, 'complete');
    await mf.dispose(); mf = start();
    assert.equal((await call('/device/load', browser)).data.state, 'complete');
    await call('/disconnect', { id: owner.connection, user_id: owner.user_id });
    assert.equal((await call('/device/load', browser)).status, 403);
  } finally { await mf?.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); }
});
