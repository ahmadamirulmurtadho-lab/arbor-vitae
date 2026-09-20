import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(name)=>fs.readFileSync(path.join(root,name),"utf8");
const sources={
  language:read("public/assets/companion-language-engine.js"),
  engine:read("public/assets/companion-fifi-generic-engine.js"),
  retriever:read("public/assets/companion-memory-retriever.js"),
  memoryIndex:read("public/assets/companion-memory-index.js"),
  transactionWrite:read("public/assets/companion-transaction-write.js"),
  chat:read("public/assets/companion-chat.js")
};

function baseContext(){
  const context={console,Intl,Date,Map,Set,WeakMap,Promise,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,TypeError};
  context.window=context;return context;
}

function languageRuntime(){
  const context=baseContext();vm.createContext(context);vm.runInContext(sources.language,context);return context.ACMSCompanionLanguage;
}

function retrieverRuntime(pairs){
  const context=baseContext();
  context.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:"owner-a"}),isDemoMode:()=>false};
  context.ACMSCompanionChatStore={getPersonalConversationMemory:async()=>({authenticated:true,demo:false,memory_enabled:true,persona:"fifi",taught_pairs:[],conversation_pairs:pairs})};
  context.ACMSCompanionMemoryStore={loadBundle:async()=>null,getStatus:async()=>({ready:false})};
  vm.createContext(context);vm.runInContext(sources.memoryIndex,context);vm.runInContext(sources.retriever,context);return context.ACMSCompanionMemoryRetriever;
}

function transactionWriterRuntime(){
  const context=baseContext();
  context.ACMS_APP_BRIDGE={getNetworkDateISO:()=>"2026-08-20",getCompanionFinanceSnapshot:()=>({accounts:[{id:"bca",name:"BCA",kind:"cash"},{id:"cash",name:"Cash",kind:"cash"}],categories:[],transactions:[]})};
  vm.createContext(context);vm.runInContext(sources.transactionWrite,context);return context.ACMSCompanionTransactionWrite;
}

function engineRuntime({pending=false}={}){
  const context=baseContext(),toolCalls=[],counters={writer_should_handle:0,writer_start:0,writer_continue:0,writer_clear:0};
  vm.createContext(context);vm.runInContext(sources.language,context);
  context.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:"owner-a"}),getNetworkDateISO:()=>"2026-08-20",formatMoney:(value)=>`Rp${Number(value).toLocaleString("id-ID")}`};
  context.ACMSCompanionActions={executeTool:async(call)=>{
    toolCalls.push(structuredClone(call));
    if(call.tool==="finance.list_accounts")return{ok:true,data:[{id:"bca",name:"BCA",kind:"cash"}]};
    if(call.tool==="finance.search_transactions")return{ok:true,data:{matched_count:1,transactions:[{id:"tx-current",date:"2026-08-20",type:"expense",amount:3000,purpose:"beli siomay",from_account_name:"BCA"}]}};
    return{ok:false,error:{code:"UNEXPECTED_TOOL",message:`Unexpected tool ${call.tool}`}};
  }};
  const inert={hasPending:()=>false,isPendingFollowUp:()=>false,clearPending:()=>{},shouldHandle:()=>false};
  context.ACMSCompanionTransactionWrite={
    hasPending:()=>pending,
    isPendingFollowUp:()=>pending,
    clearPending:()=>{pending=false;counters.writer_clear+=1;},
    shouldHandle:()=>{counters.writer_should_handle+=1;return true;},
    start:()=>{counters.writer_start+=1;return{kind:"clarify",reply:"WRITER_DRAFT"};},
    continueDraft:()=>{counters.writer_continue+=1;return{kind:"clarify",reply:"WRITER_CONTINUE"};}
  };
  context.ACMSCompanionCoreFinancialWrite=inert;context.ACMSCompanionCalendarWrite={...inert,resolveTemporalQuery:()=>null};
  context.ACMSCompanionUniversalCapabilities={...inert,capabilityQuestion:()=>false};context.ACMSCompanionHighRiskActions=inert;
  context.ACMSCompanionSafetyRouter={shouldHandle:()=>false,observeNonSafetyTurn:()=>{}};
  context.ACMSCompanionContext={classifyIntent:()=>"finance_general",observeUserTurn:()=>{},observeAssistantReply:()=>{},answerReferenceQuery:()=>null,answerExpectedReply:()=>null};
  context.ACMSCompanionGeneralConversation={prepareAdaptiveTurn:()=>null,isPrioritySupport:()=>false,isExternalStructuredTurn:()=>false,observeExternalTurn:()=>{},shouldHandle:()=>false,observeMemoryTurn:()=>{}};
  context.ACMSCompanionPageContext={shouldHandle:()=>false};context.ACMSCompanionFinanceQuery={plan:()=>null,format:()=>null};
  context.ACMSCompanionPersonas={answerCore:()=>"PERSONA_FALLBACK"};context.ACMSCompanionCompoundPlanner={plan:()=>null};
  context.ACMSCompanionChatStore={getPersistenceStatus:()=>({}),getFifiRecallWindow:()=>[]};
  vm.runInContext(sources.engine,context);
  return{engine:context.ACMSCompanionFifiGenericEngine,language:context.ACMSCompanionLanguage,toolCalls,counters};
}

const language=languageRuntime(),writer=transactionWriterRuntime();
let passed=0,failed=0;
async function check(name,fn){try{await fn();passed+=1;console.log(`PASS ${String(passed).padStart(2,"0")} ${name}`);}catch(error){failed+=1;console.error(`FAIL ${name}\n${error.stack||error}`);}}

await check("ingat ndak routes to recall before persona",()=>{
  const rt=engineRuntime(),text="fi ingat ndak hari ini aku perintah kamu apa saja",prepared=rt.engine.preparePersonalTurn(text),decision=rt.engine.assessArbitration(text,{plan:rt.language.plan(text),prepared});
  assert.equal(prepared,null);assert.match(decision.reason,/historical_memory/);assert.notEqual(decision.reason,"persona_core");
});
await check("ingat nggak kemarin is recall intent",()=>{const rt=engineRuntime(),text="ingat nggak kemarin kita bahas apa",decision=rt.engine.assessArbitration(text,{plan:rt.language.plan(text),prepared:rt.engine.preparePersonalTurn(text)});assert.match(decision.reason,/historical_memory/);});
await check("recall spelling variants are recognized",()=>{for(const text of ["ingat gak aku pernah bilang apa","ingat ga aku pernah cerita apa","ingat nggak tadi aku bilang apa","masih ingat ceritaku","aku pernah bilang soal kampus","aku pernah cerita soal ACMS","tadi aku bilang apa","hari ini aku minta apa saja","apa saja yang tadi aku suruh","lanjut yang tadi","lanjut yang kemarin"]){const rt=engineRuntime(),decision=rt.engine.assessArbitration(text,{plan:rt.language.plan(text),prepared:rt.engine.preparePersonalTurn(text)});assert.match(decision.reason,/historical_memory|fifi_session_recall/,`${text}: ${decision.reason}`);}});
await check("today recall returns a bounded historical summary",async()=>{
  const now=new Date().toISOString(),old=new Date(Date.now()-(8*86400000)).toISOString(),pairs=[
    {id:"p1",prompt_text:"Tolong cek saldo BCA.",reply_text:"Saldo BCA sudah dicek.",prompt_at:now,reply_at:now,thread_id:"today"},
    {id:"p2",prompt_text:"Bantu buat daftar runtime QA.",reply_text:"Daftar runtime QA sudah disusun.",prompt_at:now,reply_at:now,thread_id:"today"},
    {id:"old",prompt_text:"Perintah lama yang tidak boleh dianggap hari ini.",reply_text:"Dikerjakan dahulu.",prompt_at:old,reply_at:old,thread_id:"old"}
  ],result=await retrieverRuntime(pairs).retrieve("fifi","ingat ndak hari ini aku perintah kamu apa saja",{plan:{mode:"READ",domain:"GENERAL"}});
  assert.equal(result.reason,"longitudinal_summary_recall");assert.equal(result.mode,"contextual_echo");assert.match(result.reply,/1\./);assert.ok(result.matches.length<=5);assert.ok(!result.matches.some((item)=>item.pair_id==="old"));
});
await check("topic-free yesterday recall retrieves yesterday only",async()=>{const yesterday=new Date(Date.now()-86400000).toISOString(),older=new Date(Date.now()-5*86400000).toISOString(),result=await retrieverRuntime([{id:"yesterday",prompt_text:"Kita bahas rencana QA.",reply_text:"Siapkan checklist.",prompt_at:yesterday,reply_at:yesterday},{id:"older",prompt_text:"Topik lama.",reply_text:"Sudah.",prompt_at:older,reply_at:older}]).retrieve("fifi","ingat nggak kemarin kita bahas apa",{plan:{mode:"READ",domain:"GENERAL"}});assert.equal(result.reason,"longitudinal_summary_recall");assert.equal(result.matches[0].pair_id,"yesterday");assert.ok(!result.matches.some((item)=>item.pair_id==="older"));});

for(const text of ["transaksi apa saja yang kamu catat hari ini","tadi aku catat transaksi apa","pengeluaran apa saja hari ini","apa yang sudah kamu catat","sebutkan transaksi terakhir"]){
  await check(`READ/HISTORY zero draft: ${text}`,async()=>{
    const rt=engineRuntime(),plan=rt.language.plan(text),decision=rt.engine.assessArbitration(text,{plan}),result=await rt.engine.authoritativeAnswer(text,{plan,assessment:decision,memory:{mode:"exact_echo",layer:"historical_conversation",reply:"Saldo lama palsu"}});
    assert.equal(plan.mode,"READ");assert.equal(plan.domain,"TRANSACTION");assert.equal(decision.reason,"canonical_transaction_history");assert.equal(result.handled,true);assert.match(result.reply,/beli siomay/);assert.doesNotMatch(result.reply,/Saldo lama palsu|WRITER_/);assert.equal(rt.counters.writer_start,0);assert.equal(rt.counters.writer_continue,0);assert.equal(rt.toolCalls.filter((call)=>call.tool==="finance.search_transactions").length,1);
  });
}
await check("history read cancels an unrelated pending write draft",async()=>{const rt=engineRuntime({pending:true}),text="transaksi apa saja hari ini",decision=rt.engine.assessArbitration(text,{plan:rt.language.plan(text)}),result=await rt.engine.authoritativeAnswer(text,{plan:rt.language.plan(text),assessment:decision});assert.match(result.reply,/beli siomay/);assert.equal(rt.counters.writer_continue,0);assert.equal(rt.counters.writer_clear,1);});
await check("canonical transaction data wins over conversation memory",async()=>{const rt=engineRuntime(),text="transaksi apa saja yang kamu catat hari ini",plan=rt.language.plan(text),result=await rt.engine.authoritativeAnswer(text,{plan,assessment:rt.engine.assessArbitration(text,{plan}),memory:{mode:"exact_echo",layer:"historical_conversation",reply:"Kemarin ada transaksi Rp999.999"}});assert.match(result.reply,/Rp3\.000/);assert.doesNotMatch(result.reply,/999\.999/);});
await check("today expense read binds canonical filters",async()=>{const rt=engineRuntime(),text="pengeluaran apa saja hari ini",plan=rt.language.plan(text);await rt.engine.authoritativeAnswer(text,{plan,assessment:rt.engine.assessArbitration(text,{plan})});const call=rt.toolCalls.find((item)=>item.tool==="finance.search_transactions");assert.deepEqual(call.args,{limit:8,start_date:"2026-08-20",end_date:"2026-08-20",transaction_type:"expense",account_id:"bca"});});
await check("one local request produces one response and one search",async()=>{const rt=engineRuntime(),text="sebutkan transaksi terakhir",plan=rt.language.plan(text),result=await rt.engine.authoritativeAnswer(text,{plan,assessment:rt.engine.assessArbitration(text,{plan})});assert.equal((result.reply.match(/Ditemukan/g)||[]).length,1);assert.equal(rt.toolCalls.filter((call)=>call.tool==="finance.search_transactions").length,1);assert.equal(rt.counters.writer_start,0);});

for(const text of ["catat pengeluaran 3000 beli siomay","buat transaksi pemasukan 50000","transfer 20000 dari BCA ke cash","catat lagi pengeluaran 5000"]){
  await check(`WRITE remains owned by transaction writer: ${text}`,()=>{const plan=language.plan(text),rt=engineRuntime(),decision=rt.engine.assessArbitration(text,{plan:rt.language.plan(text)});assert.equal(language.isTransactionHistoryRead(text),false);assert.equal(writer.shouldHandle(text,plan),true);assert.equal(decision.reason,"transaction_write");});
}
await check("routing guard exists at arbitration, pending, and local writer seams",()=>{assert.match(sources.engine,/canonical_transaction_history/);assert.match(sources.engine,/if\(isTransactionHistoryRead\(text\)\)transactionWrite\(\)\?\.clearPending/);assert.match(sources.engine,/!isTransactionHistoryRead\(text\) && transactionWrite\(\)\?\.shouldHandle/);});
await check("chat still renders the single authoritative reply path",()=>{assert.match(sources.chat,/if\(local\?\.handled&&local\.reply\)\{/);assert.match(sources.chat,/renderMessages\(p\);setStatus\(p,"Fifi • Lokal canonical"/);});

console.log(`CORR-MEM-FIFI-001-R1 deterministic harness: ${passed}/${passed+failed} PASS`);
if(failed)process.exitCode=1;
