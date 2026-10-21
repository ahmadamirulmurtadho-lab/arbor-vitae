import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Native readiness distinguishes empty loaded Finance from failed/incomplete loading, another account and an unloaded period', async () => {
  const source = fs.readFileSync('public/assets/app.js', 'utf8');
  const ownerAndLoad = source.slice(source.indexOf('  let financeDataOwner='), source.indexOf('  const accountById='));
  const transactionLoad = source.slice(source.indexOf('  async function loadTransactionsForCurrentPeriod('), source.indexOf('  function transactionEffect('));
  let fail = false, period = { start: '2026-10-01', end: '2026-10-31', nextStart: '2026-11-01' }, hold;
  const state = { user: { id: 'fixture-user' }, demoMode: false, reportDeleteStatus: new Map(), reportDeleteLoading: new Map(), transactionCache: new Map(), api: { selectAll: async table => {
    if (table === 'acms_transactions') { if (hold) await hold; if (fail) throw Error('Fixture data unavailable'); }
    return table === 'acms_settings' ? [{ starter_categories_seeded: true }] : table === 'acms_periods' ? [period] : [];
  } } };
  const noop = () => {};
  const context = { state, window: { ACMS_V13: { initialize: async () => {} } }, showLoading: noop, hideLoading: noop, refreshNetworkTodayISO: async () => {}, ensureDefaults: async () => {}, currentNetworkDateISO: () => '2026-10-16', refreshLogoAssetUrls: async () => {}, sortedPeriods: () => [period], loadPeriodOverrideStart: () => null, periodByStart: () => period, clearPeriodOverride: noop, compareISO: (a, b) => a.localeCompare(b), calendarPeriodForDate: () => period, applySidebarState: noop, loadSidebarCollapsed: () => false, selectedPeriod: () => period, transactionRangeForPeriod: () => period, renderAll: noop, toast: noop, safeErrorText: () => 'Fixture failure', isExplicitSessionRejection: () => false };
  Object.assign(context.window,{addEventListener:noop,removeEventListener:noop});context.el=()=>({hidden:false,classList:{contains:()=>false}});context.reportError=noop;context.renderBranding=noop;
  vm.createContext(context); vm.runInContext(ownerAndLoad + '\n' + transactionLoad + '\nglobalThis.probe={isFinanceDataReady,loadAllData};', context);
  assert.equal(context.probe.isFinanceDataReady(), false);
  await context.probe.loadAllData(); assert.equal(context.probe.isFinanceDataReady(), true); assert.equal(state.transactions.length, 0);
  fail = true; await context.probe.loadAllData(); assert.equal(context.probe.isFinanceDataReady(), false);
  fail = false; await context.probe.loadAllData(); state.user = { id: 'other-account' }; assert.equal(context.probe.isFinanceDataReady(), false);
  state.user = { id: 'fixture-user' }; period = { start: '2026-11-01', end: '2026-11-30' }; assert.equal(context.probe.isFinanceDataReady(), false);
  let release; hold = new Promise(resolve => release = resolve);
  const loading = context.probe.loadAllData();
  await new Promise(resolve => setTimeout(resolve, 0)); state.user = { id: 'switched-during-load' }; release(); await loading;
  assert.equal(context.probe.isFinanceDataReady(), false);
});
