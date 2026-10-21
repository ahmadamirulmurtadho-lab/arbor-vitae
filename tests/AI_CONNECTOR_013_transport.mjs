import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

test('Native transport routes Finance and Notes without PIN; legacy Calendar keeps its original encryption adapter', async () => {
  const source = await fs.readFile('public/assets/app.js', 'utf8'), method = source.match(/    async restRequest\(path,options=\{\}\)\{[\s\S]*?\n    \}/)[0];
  let unlocked = false, unlockCount = 0, legacyCalls = 0;
  const calls = [], window = {
    ACMS_FINANCE_SYNC: { isEnabled: () => true, rest: async path => path === 'acms_transactions' ? { data: [{ amount: 35000 }], sync_state: 'complete' } : null },
    ACMS_PRIVACY: { isUnlocked: () => unlocked, requiresVault: path => path === 'acms_focus_calendar_events', unlock: async (_, user) => { assert.equal(user.id, 'fixture-account'); unlockCount++; calls.push('unlock'); unlocked = true; }, prepareRequest: async (path, options) => { assert.equal(path, 'acms_focus_calendar_events'); assert.equal(unlocked, true); calls.push('encrypt'); return { ...options, body: { title_cipher: 'fixture ciphertext' } }; }, processResponse: async () => ({ title: 'Private decoded fixture' }) }
  };
  const api = vm.runInNewContext('({' + method + '})', { window, state: { user: { id: 'fixture-account' } } });
  api.rawRestRequest = async (path, options) => { legacyCalls++; calls.push('legacy'); assert.equal(path, 'acms_focus_calendar_events'); assert.equal(options.body.title, undefined); assert.equal(options.body.title_cipher, 'fixture ciphertext'); return { data: { title_cipher: 'fixture ciphertext' } }; };
  api.focusNotesRequest=async()=>{calls.push('server-notes');return{data:[]};};
  assert.equal((await api.restRequest('acms_transactions', { method: 'POST', body: { amount: 35000 } })).sync_state, 'complete');
  assert.equal(unlockCount, 0); assert.equal(legacyCalls, 0);
  await api.restRequest('acms_focus_notes',{method:'POST',body:{content:'Private fixture'}});assert.deepEqual(calls,['server-notes']);assert.equal(unlockCount,0);calls.length=0;
  const first = await api.restRequest('acms_focus_calendar_events', { method: 'POST', body: { title: 'Private fixture' } });
  assert.equal(first.data.title, 'Private decoded fixture'); assert.deepEqual(calls, ['unlock', 'encrypt', 'legacy']);
  await api.restRequest('acms_focus_calendar_events', { method: 'POST', body: { title: 'Second private fixture' } });
  assert.equal(unlockCount, 1); assert.equal(legacyCalls, 2);
});
