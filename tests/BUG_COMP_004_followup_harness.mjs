import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const calls=[];
const accounts=[
  {id:'a-stockbit',name:'stockbit'},
  {id:'a-sec',name:'SEC DELETE PROBE'}
];

function normalize(text){
  return String(text||'').normalize('NFKC').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}\s.-]/gu,' ').replace(/\s+/g,' ').trim();
}
function plan(text){
  const n=normalize(text);
  if(/\bsaldo\b/.test(n)) return {normalizedText:n,legacyIntent:'finance_balance',mode:'READ',domain:'FINANCE'};
  return {normalizedText:n,legacyIntent:'general',mode:'CONVERSATIONAL',domain:'GENERAL'};
}

const window={
  ACMSCompanionActions:{
    async executeTool(call){
      calls.push(call);
      if(call.tool==='finance.list_accounts') return {ok:true,data:accounts};
      if(call.tool==='finance.get_account_balance'){
        const a=accounts.find(x=>x.id===call.args?.account_id);
        if(!a) return {ok:false,error:{code:'NOT_FOUND',message:'not found'}};
        return {ok:true,data:{account_name:a.name,balance:a.id==='a-stockbit'?123456:999,balance_basis:'actual_recorded'}};
      }
      return {ok:false,error:{code:'UNAVAILABLE',message:`unexpected tool ${call.tool}`}};
    }
  },
  ACMS_APP_BRIDGE:{formatMoney(v){return `Rp${Number(v).toLocaleString('id-ID')}`;},isDemoMode(){return false;}},
  ACMSCompanionLanguage:{normalize,plan,commit(){},resetContext(){}},
  ACMSCompanionContext:{observeUserTurn(){},observeAssistantReply(){},resetConversationState(){},classifyIntent(){return 'general';}},
  ACMSCompanionFinanceQuery:{plan(){return null;}},
  ACMSCompanionChatStore:{getPersistenceStatus(){return {persistent:false};}},
  ACMSCompanionMemoryRetriever:{async retrieve(){return {mode:'none'};}},
  ACMSCompanionPersonas:{answerCore(){return null;}},
  ACMSCompanionCapabilityRegistry:{userSummary(){return null;}},
};
window.window=window;
const context=vm.createContext({window,console,Intl,Date,Math,Object,String,Number,RegExp,Boolean,Array,Map,Set,Error,Promise});
const src=fs.readFileSync('./public/assets/companion-fifi-generic-engine.js','utf8');
vm.runInContext(src,context,{filename:'companion-fifi-generic-engine.js'});
const engine=window.ACMSCompanionFifiGenericEngine;
assert(engine,'engine exported');

async function ask(text){return engine.answer(text);}

// 1) Founder-observed reproduction: generic balance question asks for Treasury choices.
let r=await ask('Berapa saldo saya saat ini? Sebutkan sumber informasinya dari ACMS.');
assert.equal(r.handled,true);
assert.match(r.reply,/Sebutkan nama Treasury/i);
assert.match(r.reply,/stockbit/i);
assert.match(r.reply,/SEC DELETE PROBE/i);

// 2) Bare entity answer must resume pending finance balance instead of unknown triage.
r=await ask('stockbit');
assert.match(r.reply,/Saldo stockbit/i);
assert.match(r.reply,/Rp123\.456/i);
assert.match(r.reply,/Sumber: data Treasury pada runtime ACMS yang sedang termuat\./i);
assert.doesNotMatch(r.reply,/belum nangkep/i);
assert.equal(calls.at(-1).tool,'finance.get_account_balance');
assert.equal(calls.at(-1).args.account_id,'a-stockbit');

// 3) Pending state is one-shot; another bare entity no longer reuses previous balance context.
r=await ask('stockbit');
assert.match(r.reply,/Fifi belum nangkep/i);

// 4) Numbered choice supported and still sourced.
engine.reset();
r=await ask('berapa saldo saya');
assert.match(r.reply,/Yang tersedia/i);
r=await ask('1');
assert.match(r.reply,/Saldo stockbit/i);
assert.match(r.reply,/Sumber: data Treasury/i);

// 5) Cancel clears pending state.
engine.reset();
await ask('berapa saldo saya');
r=await ask('batal');
assert.match(r.reply,/dibatalkan/i);
r=await ask('stockbit');
assert.match(r.reply,/Fifi belum nangkep/i);

// 6) Invalid short choice fails safely and clears pending state.
engine.reset();
await ask('berapa saldo saya');
r=await ask('rekening rahasia');
assert.match(r.reply,/belum menemukan Treasury/i);
assert.match(r.reply,/stockbit/i);
r=await ask('stockbit');
assert.match(r.reply,/Fifi belum nangkep/i);

// 7) Direct explicit account balance still works and carries runtime source.
engine.reset();
r=await ask('berapa saldo stockbit');
assert.match(r.reply,/Saldo stockbit/i);
assert.match(r.reply,/Sumber: data Treasury pada runtime ACMS yang sedang termuat\./i);

console.log('BUG-COMP-004 deterministic harness: 7/7 PASS');
