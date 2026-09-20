import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const sourcePath = new URL('../public/assets/dashboard-equity-hotfix7i.js', import.meta.url);
const code = fs.readFileSync(sourcePath, 'utf8');

function makeRuntime({ financeSnapshot, appSnapshot, networkDate='2026-08-22' }) {
  const window = {
    ACMS_DASHBOARD: { render(){ return null; } },
    ACMS_APP_BRIDGE: {
      getCompanionFinanceSnapshot: () => financeSnapshot,
      getCurrentUser: () => ({ id: 'qa-user' }),
      getSnapshot: () => appSnapshot,
      getNetworkDateISO: () => networkDate
    },
    addEventListener(){},
    dispatchEvent(){}
  };
  const document = {
    getElementById(){ return null; },
    querySelectorAll(){ return []; },
    querySelector(){ return null; },
    addEventListener(){}
  };
  const localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
  const context = {
    window, document, localStorage, console,
    CustomEvent: class { constructor(type, init={}){ this.type=type; this.detail=init.detail; } },
    requestAnimationFrame(){ return 1; }, cancelAnimationFrame(){},
    setTimeout, clearTimeout, Date, Intl, Map, Set, Object, Array, Math, Number,
    String, Boolean, RegExp, JSON, Promise, Error
  };
  vm.createContext(context);
  vm.runInContext(code, context, { filename:path.basename(sourcePath.pathname) });
  return window.ACMSDashboardHotfix7I;
}

function metric(id, opening, theoretical, actual=null, actualDate=null) {
  return {
    account:{ id, name:id, kind:'cash' }, opening,
    externalIn:0, externalOut:0, transferIn:0, transferOut:0, valuation:0,
    theoretical, actual, actualDate,
    difference:actual == null ? null : actual - theoretical
  };
}

function runCase(name, { period, metrics, transactions=[], expectedEquity, networkDate='2026-08-22' }) {
  const financeSnapshot = {
    captured_at:'2026-08-22T20:00:00+07:00',
    summary:{ period, transactions, metrics }
  };
  const appSnapshot = { periods:[period], accounts:metrics.map((m)=>m.account) };
  const api = makeRuntime({ financeSnapshot, appSnapshot, networkDate });
  const result = api.getCompanionEquitySummary({ include_series:true });
  if (result.equity !== expectedEquity) {
    throw new Error(`${name}: expected equity ${expectedEquity}, got ${result.equity}`);
  }
  console.log(`PASS ${name}: equity=${result.equity}`);
  return result;
}

const oneDay = { start:'2026-08-22', end:'2026-08-22', nextStart:'2026-08-23', is_active:true };
runCase('FIN-EQ-001 exact 18k-to-24k reconciliation', {
  period:oneDay,
  metrics:[
    metric('bca-awal', -3000, -3000, 3000, '2026-08-22'),
    metric('bca-fi', -73000, -73000, -73000, '2026-08-22'),
    metric('bri', 47000, 47000, 47000, '2026-08-22'),
    metric('bsi', 47000, 47000, 47000, '2026-08-22')
  ],
  expectedEquity:24000
});

runCase('FIN-EQ-001 no actual snapshot preserves ledger', {
  period:oneDay,
  metrics:[metric('cash', 18000, 18000, null, null)],
  expectedEquity:18000
});

const twoDay = { start:'2026-08-21', end:'2026-08-22', nextStart:'2026-08-23', is_active:true };
const rolled = runCase('FIN-EQ-001 actual snapshot rolls forward with later ledger event', {
  period:twoDay,
  metrics:[metric('cash', 18000, 14000, 24000, '2026-08-21')],
  transactions:[{ transaction_date:'2026-08-22', transaction_type:'expense', amount:4000, from_account_id:'cash' }],
  expectedEquity:20000
});
if (rolled.series?.[0]?.equity !== 24000 || rolled.series?.[1]?.equity !== 20000) {
  throw new Error(`roll-forward series mismatch: ${JSON.stringify(rolled.series)}`);
}
console.log('PASS FIN-EQ-001 roll-forward series: 24k -> 20k');

runCase('FIN-EQ-001 internal transfer preserves total equity', {
  period:oneDay,
  metrics:[metric('a',60000,50000), metric('b',40000,50000)],
  transactions:[{ transaction_date:'2026-08-22', transaction_type:'transfer', amount:10000, from_account_id:'a', to_account_id:'b' }],
  expectedEquity:100000
});


const augustPeriod = { start:'2026-08-01', end:'2026-08-31', nextStart:'2026-09-01', is_active:true };
runCase('FIN-EQ-001-R2 current stock overrides deferred period-end actual date', {
  period:augustPeriod,
  metrics:[
    metric('bca-awal', 0, -3000, 3000, '2026-08-31'),
    metric('bca-fi', 0, -73000, -73000, '2026-08-31'),
    metric('bri', 0, 47000, 47000, '2026-08-31'),
    metric('bsi', 0, 47000, 47000, '2026-08-31')
  ],
  transactions:[
    { transaction_date:'2026-08-22', transaction_type:'expense', amount:3000, from_account_id:'bca-awal' },
    { transaction_date:'2026-08-22', transaction_type:'expense', amount:73000, from_account_id:'bca-fi' },
    { transaction_date:'2026-08-22', transaction_type:'income', amount:47000, to_account_id:'bri' },
    { transaction_date:'2026-08-22', transaction_type:'income', amount:47000, to_account_id:'bsi' }
  ],
  expectedEquity:24000,
  networkDate:'2026-08-22'
});

console.log('FIN_EQ_001_HARNESS_PASS');
