import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const root=new URL("../",import.meta.url);
const read=(path)=>fs.readFileSync(new URL(path,root),"utf8");
const languageSource=read("public/assets/companion-language-engine.js");
const calendarWriteSource=read("public/assets/companion-calendar-write.js");
const registrySource=read("public/assets/companion-capability-registry.js");
const actionsSource=read("public/assets/companion-chat-actions.js");
const fifiSource=read("public/assets/companion-fifi-generic-engine.js");
const indexSource=read("public/index.html");
const results=[];

async function check(name,fn){
  try{await fn();results.push({name,status:"PASS"});}
  catch(error){results.push({name,status:"FAIL",error:error?.stack||error?.message||String(error)});}
}

function copy(value){
  return value===undefined?undefined:JSON.parse(JSON.stringify(value));
}

function fixedDate(clock){
  return class DeterministicDate extends Date{
    constructor(...args){super(...(args.length?args:[clock.now]));}
    static now(){return clock.now;}
  };
}

function inertPendingOwner(){
  return{
    hasPending:()=>false,
    isPendingFollowUp:()=>false,
    shouldHandle:()=>false,
    clearPending(){}
  };
}

function createRuntime(options={}){
  const clock={now:options.now??new Date(2026,7,21,10,0,0,0).getTime()};
  const DateMock=fixedDate(clock);
  let activeUser={id:options.accountId||"account-a"};
  let calendarSequence=0;
  const toolCalls=[];
  const transactionStarts=[];
  const externalTurns=[];
  const observed={users:0,assistants:[]};
  const failures=options.failures||{};

  const transactionOwner={
    ...inertPendingOwner(),
    shouldHandle(text){
      return /\b(catat|buat|bikin|tambah)\b/i.test(String(text||""))
        && /\b(transaksi|pengeluaran|pemasukan|transfer)\b/i.test(String(text||""));
    },
    start(text){
      transactionStarts.push(String(text||""));
      return{kind:"clarify",reply:"TX_WRITER_HANDLED"};
    },
    committedReply:()=>"TX_WRITER_COMMITTED"
  };

  const windowObject={
    addEventListener(){},
    dispatchEvent(){return true;},
    ACMS_APP_BRIDGE:{
      getCurrentUser:()=>activeUser,
      getNetworkDateISO:()=>"2026-08-21",
      isDemoMode:()=>false,
      formatMoney:(value)=>"Rp"+Number(value||0).toLocaleString("id-ID")
    },
    ACMSCompanionActions:{
      async executeTool(call){
        const recorded=copy(call);
        toolCalls.push(recorded);
        const failure=failures[call.tool];
        if(failure)return{ok:false,error:{code:failure.code||"WRITE_FAILED",message:failure.message||"simulated persistence failure"}};
        if(call.tool==="reminder.create"||call.tool==="calendar.create_event"){
          calendarSequence+=1;
          return{ok:true,data:{result:{
            id:"cal-"+calendarSequence,
            ...copy(call.args),
            duplicate:false
          }}};
        }
        if(call.tool==="reminder.get_state")return{ok:true,data:{enabled:true,permission:"granted"}};
        if(call.tool==="calendar.get_events_for_date")return{ok:true,data:{events:[]}};
        if(call.tool==="calendar.get_events_in_range")return{ok:true,data:{events:[]}};
        if(call.tool==="calendar.get_upcoming")return{ok:true,data:{events:[]}};
        if(call.tool==="reminder.get_for_date")return{ok:true,data:{reminders:[]}};
        if(call.tool==="reminder.get_in_range")return{ok:true,data:{reminders:[]}};
        if(call.tool==="reminder.get_pending")return{ok:true,data:{reminders:[]}};
        if(call.tool==="reminder.get_created")return{ok:true,data:{reminders:[]}};
        if(call.tool==="finance.list_accounts")return{ok:true,data:[{id:"bca-1",name:"BCA",kind:"cash"}]};
        if(call.tool==="finance.get_account_balance")return{ok:true,data:{
          account_id:call.args.account_id,
          account_name:"BCA",
          balance:125000,
          balance_basis:"actual_recorded"
        }};
        if(call.tool==="finance.query")return{ok:true,data:{formatted:"FINANCE_QUERY_HANDLED"}};
        return{ok:false,error:{code:"UNEXPECTED_TOOL",message:"Unexpected tool: "+call.tool}};
      }
    },
    ACMSCompanionTransactionWrite:transactionOwner,
    ACMSCompanionCoreFinancialWrite:inertPendingOwner(),
    ACMSCompanionUniversalCapabilities:{...inertPendingOwner(),capabilityQuestion:()=>false},
    ACMSCompanionHighRiskActions:inertPendingOwner(),
    ACMSCompanionSafetyRouter:{
      shouldHandle:()=>false,
      observeNonSafetyTurn(){},
      resetContext(){}
    },
    ACMSCompanionContext:{
      getRuntimeStatus:()=>({authenticated:true}),
      classifyIntent:()=>"general",
      observeUserTurn(){observed.users+=1;},
      observeAssistantReply(reply){observed.assistants.push(String(reply));},
      answerReferenceQuery:()=>null,
      answerExpectedReply:()=>null,
      resetConversationState(){}
    },
    ACMSCompanionGeneralConversation:{
      prepareAdaptiveTurn:()=>null,
      isPrioritySupport:()=>false,
      isExternalStructuredTurn:()=>false,
      observeExternalTurn(text,route){externalTurns.push({text:String(text||""),route:copy(route)});},
      shouldHandle:()=>false,
      answer:()=>null,
      observeMemoryTurn(){},
      getContext:()=>({}),
      resetContext(){}
    },
    ACMSCompanionPageContext:{shouldHandle:()=>false},
    ACMSCompanionFinanceQuery:{plan:()=>null,format:(data)=>data?.formatted||null},
    ACMSCompanionPersonas:{answerCore:()=>null},
    ACMSCompanionCompoundPlanner:{plan:()=>null},
    ACMSCompanionChatStore:{
      getPersistenceStatus:()=>({persistent:false}),
      getMessages:()=>[],
      getFifiRecallWindow:()=>[]
    },
    ACMSCompanionMemoryRetriever:{retrieve:async()=>({mode:"none"})},
    ACMSCompanionCapabilityRegistry:{userSummary:()=>null},
    ACMSCompanionUndoJournal:{clear(){}}
  };

  const context=vm.createContext({
    window:windowObject,
    console,
    Intl,
    Date:DateMock,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    JSON,
    RegExp,
    Error,
    Map,
    Set,
    Promise,
    setTimeout,
    clearTimeout
  });
  vm.runInContext(languageSource,context,{filename:"companion-language-engine.js"});
  vm.runInContext(calendarWriteSource,context,{filename:"companion-calendar-write.js"});
  vm.runInContext(fifiSource,context,{filename:"companion-fifi-generic-engine.js"});

  return{
    context,
    window:windowObject,
    clock,
    toolCalls,
    transactionStarts,
    externalTurns,
    observed,
    language:windowObject.ACMSCompanionLanguage,
    writer:windowObject.ACMSCompanionCalendarWrite,
    engine:windowObject.ACMSCompanionFifiGenericEngine,
    setUser(id){activeUser={id:String(id)};}
  };
}

async function fifiTurn(runtime,text){
  const plan=runtime.language.plan(text);
  const assessment=runtime.engine.assessArbitration(text,{plan});
  const result=await runtime.engine.authoritativeAnswer(text,{plan,assessment});
  return{plan,assessment,result};
}

function mutationCalls(runtime){
  return runtime.toolCalls.filter((call)=>call.tool==="reminder.create"||call.tool==="calendar.create_event");
}

function requireLocalCalendar(turn,reason="calendar_write"){
  assert.equal(turn.assessment.lane,"LOCAL_AUTHORITATIVE");
  assert.equal(turn.assessment.reason,reason);
  assert.equal(turn.result.handled,true);
}

await check("relative 10-minute Fifi route creates directly through the Actions envelope",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"ingatkan aku 10 menit lagi untuk minum obat");
  requireLocalCalendar(turn);
  assert.doesNotMatch(turn.result.reply,/kapan|jam berapa|tanggal berapa|simpan\?/i);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  const call=calls[0];
  assert.match(call.call_id,/^local-\d+-[0-9a-f]+$/);
  assert.equal(call.tool,"reminder.create");
  assert.equal(call.args.confirmed,true);
  assert.match(call.args.mutation_id,/^fifi-reminder-/);
  assert.equal(call.args.kind,"reminder");
  assert.equal(call.args.schedule_type,"reminder");
  assert.equal(call.args.title,"minum obat");
  assert.equal(call.args.date,"2026-08-21");
  assert.equal(call.args.start_time,"10:10");
  assert.equal(call.args.relative_offset_minutes,10);
  assert.equal(runtime.writer.getPending(),null);
});

await check("relative Fifi turn reaches the actual registry, Actions router, and canonical Calendar owner",async()=>{
  const runtime=createRuntime(),canonicalCalls=[];
  runtime.window.ACMSFocusCalendar={
    async createEventCanonical(args){
      canonicalCalls.push(copy(args));
      return{id:"canonical-1",...copy(args),duplicate:false};
    }
  };
  runtime.window.ACMSReminder={getState:()=>({enabled:true,permission:"granted"})};
  runtime.window.ACMSCompanionUndoJournal={record:()=>null,clear(){}};
  vm.runInContext(registrySource,runtime.context,{filename:"companion-capability-registry.js"});
  vm.runInContext(actionsSource,runtime.context,{filename:"companion-chat-actions.js"});
  const turn=await fifiTurn(runtime,"ingatkan aku 10 menit lagi untuk minum obat");
  requireLocalCalendar(turn);
  assert.equal(canonicalCalls.length,1,JSON.stringify({assessment:turn.assessment,result:turn.result}));
  assert.equal(canonicalCalls[0].title,"minum obat");
  assert.equal(canonicalCalls[0].date,"2026-08-21");
  assert.equal(canonicalCalls[0].start_time,"10:10");
  assert.equal(canonicalCalls[0].schedule_type,"reminder");
  assert.match(turn.result.reply,/berhasil disimpan/i);
  assert.match(turn.result.reply,/10 menit lagi/i);
  assert.doesNotMatch(turn.result.reply,/Fitur yang diminta belum tersedia/i);
});

await check("titleless relative reminder receives a neutral title and does not clarify",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"ingatkan aku 30 menit lagi");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.match(calls[0].args.title,/^(?:Reminder|Pengingat)$/i);
  assert.equal(calls[0].args.relative_offset_minutes,30);
  assert.doesNotMatch(turn.result.reply,/mau diberi label|kapan|jam berapa|simpan\?/i);
});

await check("incomplete reminder then short jam 1 remains CAL-owned and creates once",async()=>{
  const runtime=createRuntime();
  const first=await fifiTurn(runtime,"ingatkan aku untuk minum obat");
  requireLocalCalendar(first);
  assert.match(first.result.reply,/kapan dijadwalkan/i);
  assert.equal(mutationCalls(runtime).length,0);
  const second=await fifiTurn(runtime,"jam 1");
  requireLocalCalendar(second,"pending_local_action");
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.start_time,"01:00");
  assert.equal(calls[0].args.date,"2026-08-22");
  assert.equal(runtime.writer.getPending(),null);
});

await check("bare 25 after an incomplete draft remains CAL-owned",async()=>{
  const runtime=createRuntime();
  const first=await fifiTurn(runtime,"ingatkan aku jam 19.00 untuk bayar listrik");
  requireLocalCalendar(first);
  assert.match(first.result.reply,/tanggal berapa/i);
  const second=await fifiTurn(runtime,"25");
  requireLocalCalendar(second,"pending_local_action");
  const calls=mutationCalls(runtime);
  assert.ok(calls.length===0||calls.length===1);
  if(calls.length){
    assert.match(calls[0].args.date,/-25$/);
    assert.equal(runtime.writer.getPending(),null);
  }else{
    assert.ok(runtime.writer.hasPending());
    assert.match(second.result.reply,/tanggal|bulan|kapan|jadwal/i);
  }
});

await check("short explicit date follow-up is consumed by the pending CAL draft",async()=>{
  const runtime=createRuntime();
  await fifiTurn(runtime,"ingatkan aku jam 19.00 untuk bayar listrik");
  const second=await fifiTurn(runtime,"tanggal 25");
  requireLocalCalendar(second,"pending_local_action");
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.date,"2026-08-25");
  assert.equal(calls[0].args.start_time,"19:00");
});

await check("besok jam 7 is a deterministic direct create without daypart clarification",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"ingatkan aku besok jam 7 untuk kuliah");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.date,"2026-08-22");
  assert.equal(calls[0].args.start_time,"07:00");
  assert.equal(calls[0].args.title,"kuliah");
  assert.doesNotMatch(turn.result.reply,/pagi atau malam/i);
});

await check("alarm 30 minutes later stays alarm and creates once",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"pasang alarm 30 menit lagi");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].tool,"reminder.create");
  assert.equal(calls[0].args.schedule_type,"alarm");
  assert.equal(calls[0].args.title,"Alarm");
  assert.equal(calls[0].args.date,"2026-08-21");
  assert.equal(calls[0].args.start_time,"10:30");
});

await check("agenda uses calendar.create_event through the same canonical envelope",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"buat agenda besok jam 14.00 rapat tim");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].tool,"calendar.create_event");
  assert.equal(calls[0].args.schedule_type,"event");
  assert.equal(calls[0].args.title,"rapat tim");
  assert.equal(calls[0].args.date,"2026-08-22");
  assert.equal(calls[0].args.start_time,"14:00");
  assert.equal(calls[0].args.confirmed,true);
});

await check("jam 7.30 malam resolves to 19:30 through the Fifi route",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"ingatkan aku besok jam 7.30 malam untuk kuliah");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.start_time,"19:30");
});

await check("setengah 1 malam resolves to 00:30",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"ingatkan aku besok setengah 1 malam untuk tidur");
  requireLocalCalendar(turn);
  const calls=mutationCalls(runtime);
  assert.equal(calls.length,1);
  assert.equal(calls[0].args.start_time,"00:30");
});

await check("WRITE_FAILED produces a scheduling-specific truthful failure",async()=>{
  const runtime=createRuntime({failures:{"reminder.create":{code:"WRITE_FAILED",message:"persistence refused"}}});
  const turn=await fifiTurn(runtime,"ingatkan aku 10 menit lagi untuk minum obat");
  requireLocalCalendar(turn);
  assert.match(turn.result.reply,/Reminder belum berhasil disimpan melalui canonical Calendar owner/i);
  assert.match(turn.result.reply,/tidak mengklaim keberhasilan/i);
  assert.doesNotMatch(turn.result.reply,/Sudahh|berhasil disimpan untuk|Ketik .undo./i);
  assert.doesNotMatch(turn.result.reply,/Data itu belum tersedia|Permintaan lokal Fifi belum dapat diselesaikan/i);
  assert.equal(mutationCalls(runtime).length,1);
});

await check("UNAVAILABLE remains scheduling-specific rather than generic unavailable",async()=>{
  const runtime=createRuntime({failures:{"calendar.create_event":{code:"UNAVAILABLE",message:"owner missing"}}});
  const turn=await fifiTurn(runtime,"buat agenda besok jam 14.00 rapat tim");
  requireLocalCalendar(turn);
  assert.match(turn.result.reply,/Agenda belum dapat dijalankan karena canonical Calendar owner tidak tersedia/i);
  assert.match(turn.result.reply,/Draft tidak diklaim berhasil/i);
  assert.doesNotMatch(turn.result.reply,/Data itu belum tersedia|Permintaan lokal Fifi belum dapat diselesaikan|Modul Calendar\/Reminder write Fifi belum tersedia/i);
});

await check("transaction mutation remains owned by TransactionWrite",async()=>{
  const runtime=createRuntime();
  const turn=await fifiTurn(runtime,"catat pengeluaran 3000 beli siomay");
  assert.equal(turn.assessment.lane,"LOCAL_AUTHORITATIVE");
  assert.equal(turn.assessment.reason,"transaction_write");
  assert.equal(turn.result.handled,true);
  assert.equal(turn.result.reply,"TX_WRITER_HANDLED");
  assert.equal(runtime.transactionStarts.length,1);
  assert.equal(mutationCalls(runtime).length,0);
});

await check("finance question escapes a title-missing CAL draft",async()=>{
  const runtime=createRuntime();
  const first=await fifiTurn(runtime,"buat agenda besok jam 19.00");
  requireLocalCalendar(first);
  assert.match(first.result.reply,/judul agenda/i);
  assert.ok(runtime.writer.hasPending());
  assert.equal(mutationCalls(runtime).length,0);
  const second=await fifiTurn(runtime,"berapa saldo BCA?");
  assert.equal(second.assessment.lane,"LOCAL_AUTHORITATIVE");
  assert.equal(second.assessment.reason,"canonical_finance_read");
  assert.equal(second.result.handled,true);
  assert.match(second.result.reply,/Saldo BCA/i);
  assert.equal(mutationCalls(runtime).length,0);
  assert.equal(runtime.writer.getPending(),null);
  assert.equal(runtime.toolCalls.filter((call)=>call.tool==="finance.get_account_balance").length,1);
});

await check("account A pending draft cannot continue in account B",async()=>{
  const runtime=createRuntime({accountId:"account-a"});
  const first=await fifiTurn(runtime,"ingatkan aku untuk minum obat");
  requireLocalCalendar(first);
  const pendingA=runtime.writer.getPending();
  assert.equal(pendingA.account_id,"account-a");
  assert.match(pendingA.source_text,/ingatkan aku untuk minum obat/i);
  runtime.setUser("account-b");
  assert.equal(runtime.writer.hasPending(),false);
  assert.equal(runtime.writer.isPendingFollowUp("jam 1"),false);
  const second=await fifiTurn(runtime,"jam 1");
  assert.notEqual(second.assessment.reason,"pending_local_action");
  assert.equal(second.result.handled,false);
  assert.equal(mutationCalls(runtime).length,0);
});

await check("completed pending follow-up cannot create twice",async()=>{
  const runtime=createRuntime();
  await fifiTurn(runtime,"ingatkan aku untuk minum obat");
  const firstFollowUp=await fifiTurn(runtime,"jam 1");
  requireLocalCalendar(firstFollowUp,"pending_local_action");
  assert.equal(mutationCalls(runtime).length,1);
  const duplicateFollowUp=await fifiTurn(runtime,"jam 1");
  assert.notEqual(duplicateFollowUp.assessment.reason,"pending_local_action");
  assert.equal(mutationCalls(runtime).length,1);
});

await check("actual module load order exposes only the existing public APIs",()=>{
  const runtime=createRuntime();
  assert.equal(typeof runtime.language.plan,"function");
  assert.equal(typeof runtime.writer.start,"function");
  assert.equal(typeof runtime.writer.continueDraft,"function");
  assert.equal(typeof runtime.writer.isPendingFollowUp,"function");
  assert.equal(typeof runtime.engine.assessArbitration,"function");
  assert.equal(typeof runtime.engine.authoritativeAnswer,"function");
});

await check("Fifi canonical mutation helper delegates to ACMSCompanionActions.executeTool",()=>{
  assert.match(fifiSource,/actions\(\)\?\.executeTool\?\.\(call\)/);
  assert.doesNotMatch(fifiSource,/createEventCanonical\s*\(/);
  assert.doesNotMatch(calendarWriteSource,/createEventCanonical\s*\(/);
});

await check("pending CAL state is account-bound and preserves bounded source context",()=>{
  assert.match(calendarWriteSource,/account_id\s*:\s*accountId\(\)/);
  assert.match(calendarWriteSource,/source_text\s*:\s*String\(text\|\|""\)\.slice\(0,2000\)/);
  assert.match(calendarWriteSource,/action_session_id\s*:/);
  assert.match(calendarWriteSource,/original_context\s*:/);
  assert.match(calendarWriteSource,/pendingOwned\(\)/);
});

await check("index uses corrective cache tags and dependency-safe order",()=>{
  const focus=indexSource.indexOf("focus-calendar.js?v=cal-001-corr-r1");
  const writer=indexSource.indexOf("companion-calendar-write.js?v=cal-001-corr-r1");
  const actions=indexSource.indexOf("companion-chat-actions.js?");
  const language=indexSource.indexOf("companion-language-engine.js?");
  const engine=indexSource.indexOf("companion-fifi-generic-engine.js?");
  const chat=indexSource.indexOf("companion-chat.js?");
  for(const position of [focus,writer,actions,language,engine,chat])assert.ok(position>=0);
  assert.ok(focus<writer);
  assert.ok(writer<actions);
  assert.ok(actions<engine);
  assert.ok(language<engine);
  assert.ok(engine<chat);
  const engineTag=indexSource.match(/companion-fifi-generic-engine\.js\?[^"]+/)?.[0]||"";
  assert.match(engineTag,/corr-cal=001-r1/);
});

const failed=results.filter((item)=>item.status==="FAIL");
console.log(JSON.stringify({
  harness:"CORR-CAL-001-R1 actual Fifi runtime routing",
  ok:failed.length===0,
  total:results.length,
  passed:results.length-failed.length,
  failed:failed.length,
  results
},null,2));
if(failed.length)process.exitCode=1;
