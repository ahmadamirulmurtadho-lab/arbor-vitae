import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

const calls=[];
const listeners={};
const window={
  addEventListener:(name,fn)=>{listeners[name]=fn;},
  ACMS_APP_BRIDGE:{
    getCurrentUser:()=>({id:'admin-1'}),
    isDemoMode:()=>false,
    createTransactionCanonical:async(args)=>{calls.push(['transaction.create',args]);return {transaction:{id:'tx-1',amount:Number(args.amount||0)}};},
    deleteTransactionCanonical:async(args)=>{calls.push(['transaction.delete',args]);return {transaction_id:args.transaction_id,before:{id:args.transaction_id}};},
    exportTransactionsXlsxCanonical:async(args)=>{calls.push(['report.export_xlsx',args]);return {prepared:true};},
  },
  ACMSCompanionContext:{getRuntimeStatus:()=>({authenticated:true})},
  ACMSCompanionChatStore:{getPersona:()=> 'fifi'},
  ACMSCompanionConsent:{getState:()=>({allowed:true})},
};
const context=vm.createContext({window, console, crypto:globalThis.crypto, Intl, Date, Math, Object, Set, Map, Array, String, Number, Boolean, JSON, RegExp, Error});
vm.runInContext(read('public/assets/companion-capability-registry.js'),context,{filename:'companion-capability-registry.js'});
vm.runInContext(read('public/assets/companion-undo-journal.js'),context,{filename:'companion-undo-journal.js'});
vm.runInContext(read('public/assets/companion-chat-actions.js'),context,{filename:'companion-chat-actions.js'});

const reg=window.ACMSCompanionCapabilityRegistry;
assert.equal(reg.integrity().ok,true,'registry integrity');
assert.equal(reg.get('transaction.create').confirmationPolicy,'execute_if_complete');
assert.equal(reg.get('calendar.create').confirmationPolicy,'execute_if_complete');
assert.equal(reg.get('transaction.delete').confirmationPolicy,'strong_confirm');
assert.equal(reg.executionPolicy('transaction.create',{demo:false}).allowed,true,'Risk-C complete write must not require preview confirmation');
assert.equal(reg.executionPolicy('transaction.delete',{demo:false}).allowed,false,'Risk-D still gated');

const direct=await window.ACMSCompanionActions.executeTool({call_id:'c1',tool:'transaction_create',args:{transaction_type:'expense',amount:10000,transaction_date:'2026-08-20',from_account_id:'a1',purpose:'tes'},persona_id:'fifi'});
assert.equal(direct.ok,true);
assert.equal(direct.data.receipt.executed,true);
assert.equal(direct.data.receipt.undo_available,true);
assert.match(direct.data.receipt.message,/Ketik “undo”/);
assert.equal(calls.filter(x=>x[0]==='transaction.create').length,1);

const blocked=await window.ACMSCompanionActions.executeTool({call_id:'c2',tool:'transaction_delete',args:{transaction_id:'tx-1'},persona_id:'fifi'});
assert.equal(blocked.ok,false);
assert.equal(blocked.error.code,'STRONG_CONFIRMATION_REQUIRED');
assert.equal(calls.filter(x=>x[0]==='transaction.delete').length,0,'delete must not execute before strong confirmation');

const undo=await window.ACMSCompanionActions.executeTool({call_id:'c3',tool:'undo_last',args:{},persona_id:'fifi'});
assert.equal(undo.ok,true);
assert.equal(calls.filter(x=>x[0]==='transaction.delete').length,1,'undo must reverse created transaction');

const report=await window.ACMSCompanionActions.executeTool({call_id:'c4',tool:'report_export_xlsx',args:{kind:'report'},persona_id:'fifi'});
assert.equal(report.ok,true);
assert.equal(report.data.prepared,true);

// Static checks for authorization/latency path.
const worker=read('worker/index.js');
assert.match(worker,/calendar:\["calendar_get_events_for_date"/);
assert.match(worker,/report:\["report_export_xlsx"/);
assert.match(worker,/chart:\["chart_get_current_context"/);
assert.match(worker,/FAST EXECUTION:/);
assert.match(worker,/max_output_tokens:900/);
const chat=read('public/assets/companion-chat.js');
assert.match(chat,/Promise\.all\(calls\.map/);
assert.match(chat,/allMutationSucceeded/);
const ctx=read('public/assets/companion-chat-context.js');
assert.match(ctx,/return "report"/);
assert.match(ctx,/return "chart"/);

console.log(JSON.stringify({
  ok:true,
  direct_execute_if_complete:true,
  risk_d_strong_gate:true,
  undo_created_transaction:true,
  calendar_report_chart_authorized:true,
  parallel_read_batch:true,
  deterministic_mutation_receipt:true
},null,2));
