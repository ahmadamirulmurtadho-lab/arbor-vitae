import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
test('Finance transport uses server; other records use legacy decoding without PIN or new vault encryption', async () => {
  const source = await fs.readFile('public/assets/app.js', 'utf8'), method = source.match(/    async restRequest\(path,options=\{\}\)\{[\s\S]*?\n    \}/)[0];
  const calls = [], window = { ACMS_FINANCE_SYNC: { rest: async path => path === 'acms_transactions' ? { data: [], sync_state: 'complete' } : null }, ACMS_PRIVACY: { unlock: () => { throw Error('No PIN flow allowed'); }, prepareRequest: async (_, options) => { calls.push('prepare'); return options; }, processResponse: async (_, data) => { calls.push('decode'); return data; } } };
  const api = vm.runInNewContext('({' + method + '})', { window, state: {} });
  api.rawRestRequest = async (_, options) => { calls.push('legacy'); assert.equal(options.body.title, 'New note'); return { data: options.body }; };
  assert.equal((await api.restRequest('acms_transactions')).sync_state, 'complete');
  assert.deepEqual(calls, []);
  assert.equal((await api.restRequest('acms_focus_notes', { method: 'POST', body: { title: 'New note' } })).data.title, 'New note');
  assert.deepEqual(calls, ['prepare', 'legacy', 'decode']);
});
