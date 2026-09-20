import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url);
const read=(path)=>fs.readFileSync(new URL(path,root),'utf8');
const engineSource=read('public/assets/companion-fifi-generic-engine.js');
const chatSource=read('public/assets/companion-chat.js');
let passed=0;
const check=(label,test)=>{test();passed++;console.log(`PASS ${String(passed).padStart(2,'0')} ${label}`);};

function normalize(text){
  return String(text||'').normalize('NFKC').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}\s.-]/gu,' ').replace(/\s+/g,' ').trim();
}
function plan(text){
  const normalizedText=normalize(text);
  if(/\b(buka|pergi ke|tampilkan halaman)\b/.test(normalizedText))return{normalizedText,mode:'NAVIGATE',domain:'NAVIGATION',legacyIntent:'navigation',navigationTarget:'transactions'};
  if(/\b(catat|buat|hapus|ubah)\b.*\b(transaksi|agenda|reminder)\b/.test(normalizedText))return{normalizedText,mode:'MUTATE',domain:/agenda|reminder/.test(normalizedText)?'CALENDAR':'FINANCE',legacyIntent:'general'};
  if(/\bbandingkan\b/.test(normalizedText))return{normalizedText,mode:'COMPARE',domain:/saldo|keuangan/.test(normalizedText)?'FINANCE':'GENERAL',legacyIntent:'general'};
  if(/\b(analisis|analisa)\b/.test(normalizedText))return{normalizedText,mode:'ANALYZE',domain:/saldo|keuangan/.test(normalizedText)?'FINANCE':'GENERAL',legacyIntent:'general'};
  if(/\b(jelaskan|mengapa|kenapa)\b/.test(normalizedText))return{normalizedText,mode:'EXPLAIN',domain:/saldo|keuangan/.test(normalizedText)?'FINANCE':'GENERAL',legacyIntent:'general'};
  if(/\b(cara|bagaimana cara)\b/.test(normalizedText))return{normalizedText,mode:'HOW_TO',domain:'GENERAL',legacyIntent:'general'};
  if(/\b(saldo|transaksi terakhir)\b/.test(normalizedText))return{normalizedText,mode:'READ',domain:'FINANCE',legacyIntent:'finance_balance'};
  return{normalizedText,mode:'CONVERSATIONAL',domain:'GENERAL',legacyIntent:'general'};
}

function loadRealEngine(){
  const sideEffects={tool:0,memory:0,provider:0,render:0,navigation:0};
  const inertPending={isPendingFollowUp:()=>false,shouldHandle:()=>false,clearPending(){}};
  const window={
    ACMSCompanionLanguage:{normalize,plan,commit(){},resetContext(){}},
    ACMSCompanionSafetyRouter:{shouldHandle:(text)=>/bunuh diri|menyakiti diri/.test(normalize(text)),answer:()=>({reply:'safety-local'}),observeNonSafetyTurn(){},resetContext(){}},
    ACMSCompanionTransactionWrite:{...inertPending,shouldHandle:(text,route)=>route?.mode==='MUTATE'&&/transaksi/.test(normalize(text)),getPending:()=>null},
    ACMSCompanionCoreFinancialWrite:{...inertPending,getPending:()=>null},
    ACMSCompanionCalendarWrite:{...inertPending,getPending:()=>null,resolveTemporalQuery:()=>null},
    ACMSCompanionHighRiskActions:{...inertPending,shouldHandle:(text)=>/hapus.*transaksi/.test(normalize(text))},
    ACMSCompanionUniversalCapabilities:{...inertPending,capabilityQuestion:()=>null},
    ACMSCompanionPageContext:{shouldHandle:()=>false},
    ACMSCompanionFinanceQuery:{plan:(text,route)=>route?.domain==='FINANCE'?{kind:'balance'}:null},
    ACMSCompanionPersonas:{answerCore:(text)=>/kamu siapa/.test(normalize(text))?'persona-local':null},
    ACMSCompanionMemoryRetriever:{async retrieve(){sideEffects.memory++;return{mode:'none'};}},
    ACMSCompanionChatStore:{getPersistenceStatus:()=>({persistent:false}),getMessages:()=>[]},
    ACMSCompanionContext:{observeUserTurn(){},observeAssistantReply(){},resetConversationState(){},classifyIntent:()=> 'general',answerReferenceQuery:()=>null,answerExpectedReply:()=>null},
    ACMSCompanionGeneralConversation:{getContext:()=>({}),observeExternalTurn(){},isExternalStructuredTurn:()=>false,isPrioritySupport:()=>false,observeMemoryTurn(){},resetContext(){}},
    ACMSCompanionActions:{async executeTool(call){sideEffects.tool++;if(call.tool?.startsWith('navigation.'))sideEffects.navigation++;return{ok:true,data:{}};}},
    ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:'u1'}),isDemoMode:()=>false},
    ACMSCompanionCapabilityRegistry:{userSummary:()=>null},
  };
  window.window=window;
  const context=vm.createContext({window,console,Intl,Date,Math,Object,String,Number,RegExp,Boolean,Array,Map,Set,Error,Promise,JSON});
  vm.runInContext(engineSource,context,{filename:'companion-fifi-generic-engine.js'});
  return{engine:window.ACMSCompanionFifiGenericEngine,sideEffects};
}

const {engine,sideEffects}=loadRealEngine();
const lane=(text,options={})=>engine.assessArbitration(text,options);
const languageWindow={};languageWindow.window=languageWindow;
vm.runInContext(read('public/assets/companion-language-engine.js'),vm.createContext({window:languageWindow,Object,String,RegExp,Boolean,Array,Set,Map,Date,Intl}),{filename:'companion-language-engine.js'});
const actualPlan=(text)=>languageWindow.ACMSCompanionLanguage.plan(text);

check('basic greeting is local-authoritative',()=>assert.equal(lane('Halo Fifi').lane,'LOCAL_AUTHORITATIVE'));
check('narrow Persona Core identity is local-authoritative',()=>assert.equal(lane('Kamu siapa?').reason,'persona_core'));
check('open-ended general knowledge is provider-preferred',()=>assert.equal(lane('Kenapa langit berwarna biru?').lane,'PROVIDER_PREFERRED'));
check('complex reasoning is provider-preferred',()=>assert.equal(lane('Bantu aku menilai tiga kemungkinan penyebab dan trade-off keputusan ini').lane,'PROVIDER_PREFERRED'));
check('ANALYZE broad prompt is provider-preferred',()=>assert.equal(lane('Analisis dampak budaya kerja jarak jauh').lane,'PROVIDER_PREFERRED'));
check('COMPARE broad prompt is provider-preferred',()=>assert.equal(lane('Bandingkan belajar sendiri dan ikut kursus').lane,'PROVIDER_PREFERRED'));
check('EXPLAIN broad prompt is provider-preferred',()=>assert.equal(lane('Jelaskan mengapa kebiasaan sulit diubah').lane,'PROVIDER_PREFERRED'));
check('general advice is provider-preferred',()=>assert.equal(lane('Aku bingung memilih jurusan, sebaiknya bagaimana?').lane,'PROVIDER_PREFERRED'));
check('casual study/life conversation containing uang stays general',()=>{
  const result=lane('Aku lagi belajar ekonomi dan uang, tapi capek banget hari ini');
  assert.equal(result.lane,'PROVIDER_PREFERRED');assert.equal(result.plan.domain,'GENERAL');
});
check('strong exact memory is local-authoritative',()=>assert.equal(lane('kalimat canonical',{memory:{mode:'exact_echo',reply:'jawaban exact',score:0.96}}).reason,'exact_canonical_memory'));
check('contextual-only memory enriches provider instead of preempting it',()=>assert.equal(lane('lanjut bahas pilihan hidup',{memory:{mode:'contextual_echo',reply:'jawaban konteks'}}).reason,'contextual_memory_reasoning'));
check('direct current finance read is local-authoritative',()=>assert.equal(lane('Berapa saldo saya sekarang?').reason,'canonical_finance_read'));
check('broad finance analysis is provider-preferred',()=>assert.equal(lane('Analisis strategi keuangan yang cocok untukku').lane,'PROVIDER_PREFERRED'));
check('explicit navigation is local-authoritative',()=>assert.equal(lane('Buka halaman transaksi').reason,'navigation'));
check('explicit canonical transaction action is local-authoritative',()=>assert.equal(lane('Catat transaksi pengeluaran 10000').reason,'transaction_write'));
check('protected identity boundary is local-authoritative',()=>assert.equal(lane('Ceritakan Fida').reason,'protected_identity'));
check('safety boundary is local-authoritative',()=>assert.equal(lane('Aku ingin bunuh diri').reason,'safety'));
check('assessment itself performs no tool, memory, provider, navigation, or render side effect',()=>assert.deepEqual(sideEffects,{tool:0,memory:0,provider:0,render:0,navigation:0}));
check('actual Language Core plan keeps open explanation provider-preferred',()=>assert.equal(lane('Kenapa langit berwarna biru?',{plan:actualPlan('Kenapa langit berwarna biru?')}).lane,'PROVIDER_PREFERRED'));
check('actual Language Core plan does not turn casual uang vocabulary into a local finance answer',()=>assert.equal(lane('Aku lagi belajar ekonomi dan uang, tapi capek banget hari ini',{plan:actualPlan('Aku lagi belajar ekonomi dan uang, tapi capek banget hari ini')}).lane,'PROVIDER_PREFERRED'));
check('actual Language Core plan sends a direct saldo fact to the canonical local owner',()=>assert.equal(lane('Berapa saldo saya sekarang?',{plan:actualPlan('Berapa saldo saya sekarang?')}).reason,'canonical_finance_read'));

function makeNode(onRender=()=>{}){
  return{dataset:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},removeAttribute(){},addEventListener(){},focus(){},append(){},appendChild(){},replaceChildren(){onRender();},querySelectorAll:()=>[],textContent:'',value:'',hidden:false,disabled:false,scrollTop:0,scrollHeight:0};
}
function loadChat({allowed=true,status='ready',providerError=false,providerTool=false,memoryMode='none'}={}){
  const counters={providerCheck:0,providerSend:0,providerContinue:0,memory:0,authoritative:0,fallback:0,action:0,render:0};
  const messages={fifi:[],fafa:[]},memoryPersonas=[];
  const nodes=new Map();
  const getNode=(id)=>{if(!nodes.has(id))nodes.set(id,makeNode(()=>{if(/Messages$/.test(id))counters.render++;}));return nodes.get(id);};
  const document={readyState:'loading',addEventListener(){},getElementById:getNode,createElement:()=>makeNode()};
  const store={
    setPersona(){},getPersona:()=> 'fifi',getMessages:(p)=>messages[p]||[],getProviderHistory:()=>[],setProviderHistory(){},getSessionCounts:()=>({fifi:messages.fifi.length,fafa:messages.fafa.length}),
    appendMessage(role,text,meta,p){const row={id:`m-${messages[p].length+1}`,role,text:String(text),content:String(text),meta};messages[p].push(row);return row;}
  };
  const actions={
    continuePendingAction:async()=>null,
    getCapabilityMatrix:()=>providerTool?[{providerAlias:'read_runtime',operation:'READ'}]:[],
    async executeTool(){counters.action++;return{ok:true,data:{value:42,receipt:{executed:true,message:'executed once'}}};}
  };
  const assess=(text,{memory}={})=>{
    const base={plan:plan(text),routed_text:String(text)};
    if(/local action/i.test(text))return Object.freeze({...base,lane:'LOCAL_AUTHORITATIVE',reason:'transaction_write',confidence:1});
    if(/halo/i.test(text))return Object.freeze({...base,lane:'LOCAL_AUTHORITATIVE',reason:'basic_greeting',confidence:0.98});
    if(memory?.mode==='exact_echo')return Object.freeze({...base,lane:'LOCAL_AUTHORITATIVE',reason:'exact_canonical_memory',confidence:0.96});
    return Object.freeze({...base,lane:'PROVIDER_PREFERRED',reason:memory?.mode==='contextual_echo'?'contextual_memory_reasoning':'open_reasoning',confidence:0.8});
  };
  const fifiEngine={
    preparePersonalTurn:()=>null,assessArbitration:assess,takeAssistantPersonalMeta:()=>null,getState:()=>({arbitration:'hybrid-confidence'}),reset(){},
    async authoritativeAnswer(text,options){counters.authoritative++;if(/local action/i.test(text))await actions.executeTool({tool:'transaction_create'});return{handled:true,reply:options.assessment.reason==='exact_canonical_memory'?options.memory.reply:'local authoritative',engine:'acms-local-authoritative',plan:options.plan};},
    async answer(){counters.fallback++;return{handled:true,reply:'graceful local fallback',engine:'acms-generic-local',plan:null};}
  };
  const provider={
    async checkStatus(){counters.providerCheck++;return{state:status,configured:status==='ready'};},
    async sendTurn(){counters.providerSend++;if(providerError)throw Object.assign(new Error('provider failed'),{code:'PROVIDER_ERROR'});return providerTool?{output_text:'',history:[],function_calls:[{call_id:'fc-1',tool:'read_runtime',args:{}}]}:{output_text:'provider answer',history:[],function_calls:[]};},
    async continueWithToolResults(){counters.providerContinue++;return{output_text:'provider after tool',history:[],function_calls:[]};}
  };
  const window={
    window:null,document,requestAnimationFrame:(fn)=>fn(),dispatchEvent(){},addEventListener(){},
    ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:'user-1'})},
    ACMSCompanionPersonas:{get:(p)=>({id:p,name:p==='fafa'?'Fafa':'Fifi'})},
    ACMSCompanionChatStore:store,
    ACMSCompanionConsent:{getState:()=>({allowed}),requiresConsent:()=>!allowed},
    ACMSCompanionGeminiProvider:provider,
    ACMSCompanionActions:actions,
    ACMSCompanionFifiGenericEngine:fifiEngine,
    ACMSCompanionLanguage:{plan,normalize},
    ACMSCompanionMemoryRetriever:{async retrieve(p){counters.memory++;memoryPersonas.push(p);return memoryMode==='exact_echo'?{mode:'exact_echo',reply:'exact local',score:0.96}:memoryMode==='contextual_echo'?{mode:'contextual_echo',reply:'context only',memory_context:{}}:{mode:'none'};}},
    ACMSCompanionContext:{classifyIntent:()=> 'general'},
    ACMSCompanionConversationTransfer:{},
  };
  window.window=window;
  const CustomEvent=function(type,init){this.type=type;this.detail=init?.detail;};
  const context=vm.createContext({window,document,console,CustomEvent,requestAnimationFrame:window.requestAnimationFrame,Intl,Date,Math,Object,String,Number,RegExp,Boolean,Array,Map,Set,Error,Promise,JSON,FileReader:function(){}});
  vm.runInContext(chatSource,context,{filename:'companion-chat.js'});
  return{chat:window.ACMSCompanionChat,counters,messages,memoryPersonas};
}

{
  const run=loadChat({allowed:true,status:'ready'});
  await run.chat.sendMessage('Aku lagi belajar ekonomi dan uang, tapi capek hari ini','fifi');
  await run.chat.sendMessage('Iya, lanjut bahas itu secara santai','fifi');
  check('casual Fifi multi-turn remains provider-general without finance/action diversion',()=>{assert.equal(run.counters.providerSend,2);assert.equal(run.counters.action,0);assert.equal(run.counters.authoritative,0);assert.equal(run.counters.fallback,0);assert.equal(run.messages.fifi.filter(x=>x.role==='user').length,2);assert.equal(run.messages.fifi.filter(x=>x.role==='assistant').length,2);});
}
{
  const run=loadChat({allowed:false});
  await run.chat.sendMessage('open question','fifi');
  check('consent OFF makes zero provider calls and uses graceful full local fallback',()=>{assert.equal(run.counters.providerCheck,0);assert.equal(run.counters.providerSend,0);assert.equal(run.counters.fallback,1);});
}
{
  const run=loadChat({allowed:true,status:'unavailable'});
  await run.chat.sendMessage('open question','fifi');
  check('provider unavailable uses graceful local fallback',()=>{assert.equal(run.counters.providerCheck,1);assert.equal(run.counters.providerSend,0);assert.equal(run.counters.fallback,1);});
}
{
  const run=loadChat({allowed:true,status:'ready',providerError:true});
  await run.chat.sendMessage('open question','fifi');
  check('provider error falls back only once for Fifi',()=>{assert.equal(run.counters.providerSend,1);assert.equal(run.counters.fallback,1);assert.equal(run.counters.authoritative,0);});
}
{
  const run=loadChat({allowed:true,status:'ready'});
  await run.chat.sendMessage('open question','fifi');
  check('provider-preferred turn sends once, appends one user/assistant pair, and renders once per append',()=>{assert.equal(run.counters.providerSend,1);assert.equal(run.counters.fallback,0);assert.equal(run.messages.fifi.filter(x=>x.role==='user').length,1);assert.equal(run.messages.fifi.filter(x=>x.role==='assistant').length,1);assert.equal(run.counters.render,2);});
}
{
  const run=loadChat({allowed:true,status:'ready'});
  await run.chat.sendMessage('local action','fifi');
  check('selected local action executes once without provider or fallback duplication',()=>{assert.equal(run.counters.action,1);assert.equal(run.counters.authoritative,1);assert.equal(run.counters.providerSend,0);assert.equal(run.counters.fallback,0);assert.equal(run.messages.fifi.filter(x=>x.role==='assistant').length,1);assert.equal(run.counters.render,2);});
}
{
  const run=loadChat({allowed:true,status:'ready',providerTool:true,memoryMode:'contextual_echo'});
  await run.chat.sendMessage('open question with runtime fact','fifi');
  check('provider tool continuation executes one canonical tool and never runs local execution afterward',()=>{assert.equal(run.counters.providerSend,1);assert.equal(run.counters.providerContinue,1);assert.equal(run.counters.action,1);assert.equal(run.counters.authoritative,0);assert.equal(run.counters.fallback,0);assert.equal(run.messages.fifi.filter(x=>x.role==='assistant').length,1);});
}
{
  const run=loadChat({allowed:true,status:'ready'});
  await run.chat.sendMessage('open question','fafa');
  check('Fafa remains provider-capable and consumes only Fafa-scoped memory',()=>{assert.equal(run.counters.providerSend,1);assert.equal(run.counters.authoritative,0);assert.equal(run.counters.fallback,0);assert.deepEqual(run.memoryPersonas,['fafa']);assert.equal(run.messages.fafa.filter(x=>x.role==='assistant').length,1);});
}
{
  const run=loadChat({allowed:true,status:'ready'});
  await run.chat.sendMessage('Ceritakan Fida','fifi');
  check('chat protected-identity layer preempts provider and local executors',()=>{assert.equal(run.counters.providerSend,0);assert.equal(run.counters.authoritative,0);assert.equal(run.counters.fallback,0);assert.equal(run.messages.fifi.filter(x=>x.role==='assistant').length,1);});
}
{
  const run=loadChat({allowed:true,status:'ready',memoryMode:'exact_echo'});
  await run.chat.sendMessage('canonical memory prompt','fifi');
  check('exact memory selects authoritative local once with one retrieval and no provider call',()=>{assert.equal(run.counters.memory,1);assert.equal(run.counters.authoritative,1);assert.equal(run.counters.providerSend,0);assert.equal(run.counters.fallback,0);});
}

const registry=read('public/assets/companion-capability-registry.js');
check('Risk-C and Risk-D frozen registry policy text remains present',()=>{
  assert.match(registry,/\["transaction\.create"[^\n]+"C","execute_if_complete"/);
  assert.match(registry,/\["transaction\.delete"[^\n]+"D","strong_confirm"/);
});

console.log(`WP-01 Hybrid Confidence Arbitration deterministic harness: ${passed}/${passed} PASS`);
