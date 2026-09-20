import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const root=new URL("../",import.meta.url);
const read=(path)=>fs.readFileSync(new URL(path,root),"utf8");
const results=[];
async function check(name,fn){try{await fn();results.push({name,status:"PASS"});}catch(error){results.push({name,status:"FAIL",error:error?.message||String(error)});}}

function requestWith(value){
  const request={result:undefined,error:null};
  queueMicrotask(()=>{request.result=value;request.onsuccess?.();});
  return request;
}
function fakeIndexedDB(){
  const stores=new Map();
  class Store{
    constructor(name,keyPath){this.name=name;this.keyPath=keyPath;this.rows=stores.get(name)?.rows||new Map();stores.set(name,this);}
    createIndex(){return this;}
    get(key){return requestWith(this.rows.get(key));}
    put(value){this.rows.set(value[this.keyPath],value);return requestWith(value[this.keyPath]);}
    delete(key){this.rows.delete(key);return requestWith(undefined);}
    index(){
      return{
        getAll:(userId)=>requestWith([...this.rows.values()].filter((row)=>row.userId===userId)),
        openCursor:()=>requestWith(null)
      };
    }
  }
  class Database{
    constructor(){this.objectStoreNames={contains:(name)=>stores.has(name)};}
    createObjectStore(name,{keyPath}){return new Store(name,keyPath);}
    transaction(names){
      const transaction={error:null,objectStore:(name)=>stores.get(name)};
      setTimeout(()=>transaction.oncomplete?.(),0);
      return transaction;
    }
  }
  const db=new Database();
  return{
    open(){
      const request={result:db,error:null};
      queueMicrotask(()=>{request.onupgradeneeded?.();queueMicrotask(()=>request.onsuccess?.());});
      return request;
    },
    stores
  };
}

let activeUser={id:"user-a"};
const dispatched=[];
const indexed=fakeIndexedDB();
class CustomEventMock{constructor(type,options={}){this.type=type;this.detail=options.detail||null;}}
const documentMock={readyState:"loading",addEventListener(){},getElementById(){return null;},body:{setAttribute(){},removeAttribute(){}}};
const calendarWindow={
  ACMS_APP_BRIDGE:{getCurrentUser:()=>activeUser,getNetworkDateISO:()=>"2026-08-21"},
  addEventListener(){},dispatchEvent:(event)=>{dispatched.push(event);return true;}
};
const calendarContext=vm.createContext({
  window:calendarWindow,document:documentMock,indexedDB:indexed,IDBKeyRange:{only:(value)=>value},CustomEvent:CustomEventMock,
  crypto:globalThis.crypto,TextEncoder,TextDecoder,btoa,atob,Intl,Date,Math,Object,Array,String,Number,Boolean,JSON,RegExp,Error,Map,Set,
  Promise,queueMicrotask,setTimeout,clearTimeout,console
});
vm.runInContext(read("public/assets/focus-calendar.js"),calendarContext,{filename:"focus-calendar.js"});
vm.runInContext(read("public/assets/companion-calendar-write.js"),calendarContext,{filename:"companion-calendar-write.js"});

const calendar=calendarWindow.ACMSFocusCalendar;
const parser=calendarWindow.ACMSCompanionCalendarWrite;

await check("relative 30 minutes uses deterministic local clock",()=>{
  const now=new Date(2026,7,21,10,0,0,0).getTime();
  const value=parser.parseRelativeDateTime("30 menit lagi",now);
  assert.equal(value.date,"2026-08-21");assert.equal(value.time,"10:30");assert.equal(value.offset_minutes,30);
});
await check("relative duration crosses local midnight",()=>{
  const now=new Date(2026,7,21,23,45,0,0).getTime();
  const value=parser.parseRelativeDateTime("30 menit lagi",now);
  assert.equal(value.date,"2026-08-22");assert.equal(value.time,"00:15");
});
await check("alarm is distinct from reminder and event",()=>{
  const now=new Date(2026,7,21,10,0,0,0).getTime();
  const alarm=parser.parseCommand("pasang alarm 30 menit lagi",{now_ms:now});
  const reminder=parser.parseCommand("ingatkan aku besok jam 7 malam untuk kuliah",{now_ms:now});
  const event=parser.parseCommand("buat jadwal Jumat jam 9 malam tutorial",{now_ms:now});
  assert.equal(alarm.draft.schedule_type,"alarm");assert.equal(alarm.draft.title,"Alarm");
  assert.equal(reminder.draft.schedule_type,"reminder");assert.equal(reminder.draft.title,"kuliah");
  assert.equal(event.draft.schedule_type,"event");assert.equal(event.draft.title,"tutorial");
});
await check("ambiguous clock requires clarification",()=>{
  const command=parser.parseCommand("ingatkan aku besok jam 7 untuk kuliah");
  assert.equal(command.timeAmbiguity?.ambiguous,true);assert.equal(command.needs.includes("time"),true);
});
await check("absolute Indonesian date is deterministic",()=>assert.equal(parser.parseDate("tanggal 25 Agustus 2026")?.date,"2026-08-25"));
await check("calendar read does not enter mutation writer",()=>assert.equal(parser.shouldHandle("apa jadwalku besok?",{mode:"READ"}),false));
await check("transaction command remains outside calendar writer",()=>assert.equal(parser.shouldHandle("catat pengeluaran 3000 beli siomay",{mode:"MUTATE"}),false));

let createdEvent;
await check("canonical owner creates account-scoped event",async()=>{
  createdEvent=await calendar.createEventCanonical({mutation_id:"m-event-1",schedule_type:"event",title:"Tutorial",date:"2026-08-22",start_time:"09:00",end_time:"10:00"});
  assert.equal(createdEvent.title,"Tutorial");assert.equal(createdEvent.schedule_type,"event");assert.equal(createdEvent.duplicate,false);
});
await check("same mutation id is deduplicated",async()=>{
  const duplicate=await calendar.createEventCanonical({mutation_id:"m-event-1",schedule_type:"event",title:"Tutorial",date:"2026-08-22",start_time:"09:00",end_time:"10:00"});
  const rows=await calendar.getEventsForDate("2026-08-22");
  assert.equal(duplicate.duplicate,true);assert.equal(rows.length,1);
});
let reminder,alarm;
await check("canonical owner stores reminder and alarm distinction",async()=>{
  reminder=await calendar.createEventCanonical({mutation_id:"m-rem-1",schedule_type:"reminder",title:"Kuliah",date:"2026-08-22",start_time:"19:00",alarm_enabled:true,alarm_lead_minutes:10});
  alarm=await calendar.createEventCanonical({mutation_id:"m-alarm-1",schedule_type:"alarm",title:"Alarm",date:"2026-08-22",start_time:"20:00",alarm_enabled:true,alarm_lead_minutes:0});
  assert.equal(reminder.schedule_type,"reminder");assert.equal(alarm.schedule_type,"alarm");
  const reminders=await calendar.getReminders({limit:10});
  assert.equal(JSON.stringify(reminders.map((item)=>item.scheduleKind).sort()),JSON.stringify(["alarm","reminder"]));
});
await check("range read is ordered and bounded",async()=>{
  const rows=await calendar.getEventsInRange({start:"2026-08-21",end:"2026-08-23",limit:10});
  assert.equal(rows.length,3);assert.equal(rows.every((row)=>row.userId==="user-a"),true);
});
await check("canonical update preserves owner and returns before/after",async()=>{
  const result=await calendar.updateEventCanonical({mutation_id:"m-update-1",event_id:alarm.id,start_time:"06:30"});
  assert.equal(result.before.start_time,"20:00");assert.equal(result.after.start_time,"06:30");assert.equal(result.schedule_type,"alarm");
});
await check("cross-account reads are owner blind",async()=>{
  activeUser={id:"user-b"};
  assert.equal(await calendar.getEventById(createdEvent.id),null);
  assert.equal((await calendar.getEventsForDate("2026-08-22")).length,0);
});
await check("cross-account update and delete are denied",async()=>{
  await assert.rejects(()=>calendar.updateEventCanonical({mutation_id:"cross-up",event_id:createdEvent.id,title:"Tidak boleh"}),(error)=>error.code==="NOT_FOUND");
  await assert.rejects(()=>calendar.deleteEventCanonical({mutation_id:"cross-del",event_id:createdEvent.id}),(error)=>error.code==="NOT_FOUND");
});
let deletion;
await check("delete and restore are canonical and truthful",async()=>{
  activeUser={id:"user-a"};
  deletion=await calendar.deleteEventCanonical({mutation_id:"m-delete-1",event_id:createdEvent.id});
  assert.equal(deletion.deleted,true);assert.equal(await calendar.getEventById(createdEvent.id),null);
  const restored=await calendar.restoreEventCanonical({snapshot:deletion.before});
  assert.equal(restored.restored,true);assert.equal((await calendar.getEventById(createdEvent.id)).title,"Tutorial");
});
await check("duplicate delete receipt does not refire",async()=>{
  const duplicate=await calendar.deleteEventCanonical({mutation_id:"m-delete-1",event_id:createdEvent.id});
  assert.equal(duplicate.duplicate,true);assert.equal((await calendar.getEventById(createdEvent.id)).title,"Tutorial");
});
await check("invalid date and unsupported schedule type are rejected",async()=>{
  await assert.rejects(()=>calendar.createEventCanonical({mutation_id:"bad-date",title:"Bad",date:"2026-02-31",schedule_type:"event"}),(error)=>error.code==="INVALID_ARGUMENT");
  await assert.rejects(()=>calendar.createEventCanonical({mutation_id:"bad-type",title:"Bad",date:"2026-08-23",schedule_type:"unknown"}),(error)=>error.code==="INVALID_ARGUMENT");
});
await check("calendar changes emit runtime refresh events",()=>assert.equal(dispatched.some((event)=>event.type==="acms:calendar-change"),true));

const actionCalls=[];
const actionEvents=[{id:"ev-1",date:"2026-08-22",title:"Mock",startTime:"09:00",endTime:"",alarmEnabled:false,scheduleKind:"event"}];
const actionWindow={
  ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:"user-a"}),isDemoMode:()=>false,getNetworkDateISO:()=>"2026-08-21"},
  ACMSCompanionContext:{getRuntimeStatus:()=>({authenticated:true})},
  ACMSFocusCalendar:{
    createEventCanonical:async(args)=>{actionCalls.push(["create",args]);return{id:"created",title:args.title,date:args.date,start_time:args.start_time,schedule_type:args.schedule_type};},
    updateEventCanonical:async(args)=>{actionCalls.push(["update",args]);return{id:args.event_id,before:{start_time:"09:00"},after:{start_time:args.start_time},schedule_type:args.schedule_type||"event"};},
    deleteEventCanonical:async(args)=>{actionCalls.push(["delete",args]);return{id:args.event_id,deleted:true,before:{id:args.event_id}};},
    getEventsInRange:async(args)=>{actionCalls.push(["range",args]);return actionEvents;},
    getEventsForDate:async()=>actionEvents,getUpcoming:async()=>actionEvents,getEventById:async()=>actionEvents[0],getReminders:async()=>[]
  }
};
const actionContext=vm.createContext({window:actionWindow,console,crypto:globalThis.crypto,Intl,Date,Math,Object,Set,Map,Array,String,Number,Boolean,JSON,RegExp,Error});
vm.runInContext(read("public/assets/companion-capability-registry.js"),actionContext,{filename:"companion-capability-registry.js"});
vm.runInContext(read("public/assets/companion-compound-planner.js"),actionContext,{filename:"companion-compound-planner.js"});
vm.runInContext(read("public/assets/companion-chat-actions.js"),actionContext,{filename:"companion-chat-actions.js"});
const actions=actionWindow.ACMSCompanionActions;
await check("Fafa alarm wording is normalized before canonical execution",()=>{
  const plan=actionWindow.ACMSCompanionCompoundPlanner.providerPlan([{call_id:"wake-alarm",tool:"reminder_create",args:{title:"Bangun",date:"2026-08-22",start_time:"06:00"}}],{source_text:"pasang alarm besok jam 6 pagi"});
  assert.equal(plan.steps[0].slots.schedule_type,"alarm");
});
await check("Fifi/Fafa create path uses executeTool once",async()=>{
  const result=await actions.executeTool({call_id:"fifi-cal",tool:"reminder_create",args:{mutation_id:"router-1",title:"Belajar",date:"2026-08-22",start_time:"19:00",schedule_type:"alarm"},persona_id:"fifi"});
  assert.equal(result.ok,true);assert.equal(actionCalls.filter(([name])=>name==="create").length,1);assert.equal(actionCalls.find(([name])=>name==="create")[1].schedule_type,"alarm");
});
await check("Fafa from/to range aliases reach canonical owner",async()=>{
  const result=await actions.executeTool({call_id:"fafa-range",tool:"calendar_get_events_in_range",args:{from:"2026-08-21",to:"2026-08-23"},persona_id:"fafa"});
  assert.equal(result.ok,true);assert.equal(JSON.stringify(actionCalls.find(([name])=>name==="range")[1]),JSON.stringify({start:"2026-08-21",end:"2026-08-23",limit:50}));
});
await check("Risk-C calendar update remains execute_if_complete",async()=>{
  const result=await actions.executeTool({call_id:"cal-update",tool:"calendar_update",args:{event_id:"ev-1",start_time:"10:00"},persona_id:"fifi"});
  assert.equal(result.ok,true);assert.equal(actionCalls.filter(([name])=>name==="update").length,1);
});
await check("Risk-D calendar delete remains strong-confirmed",async()=>{
  const prepared=await actions.executeTool({call_id:"cal-delete",tool:"calendar_delete",args:{event_id:"ev-1"},persona_id:"fifi"});
  assert.equal(prepared.ok,false);assert.equal(prepared.error.code,"STRONG_CONFIRMATION_REQUIRED");assert.equal(actionCalls.filter(([name])=>name==="delete").length,0);
  const first=await actions.continuePendingAction("fifi","iya");assert.equal(first.pending,true);
  const confirmed=await actions.continuePendingAction("fifi","KONFIRMASI");assert.equal(confirmed.ok,true);assert.equal(actionCalls.filter(([name])=>name==="delete").length,1);
});

const focusSource=read("public/assets/focus-calendar.js");
const reminderSource=read("public/assets/acms-reminder.js");
const workerSource=read("worker/index.js");
const indexSource=read("public/index.html");
await check("canonical owner exposes complete CAL contract",()=>{
  for(const name of ["createEventCanonical","updateEventCanonical","deleteEventCanonical","restoreEventCanonical","getEventsInRange","getReminders"])assert.match(focusSource,new RegExp(name));
});
await check("calendar title/note remain encrypted and account-bound",()=>{
  assert.match(focusSource,/AES-GCM/);assert.match(focusSource,/KEY_CONTEXT\}\|\$\{userId\}\|\$\{id\}/);assert.doesNotMatch(focusSource,/localStorage\.setItem\([^\n]*(?:title|note)/);
});
await check("notification permission is never requested by schedule creation",()=>{
  assert.doesNotMatch(focusSource,/Notification\.requestPermission/);assert.match(reminderSource,/notificationPermissionButton[^\n]*addEventListener/);
});
await check("Worker Fafa schema keeps canonical calendar/reminder tools",()=>{
  assert.match(workerSource,/name:"calendar_create_event"/);assert.match(workerSource,/name:"reminder_create"/);assert.match(workerSource,/calendar_get_events_in_range[^\n]*from[^\n]*to/);
});
await check("CAL cache tags are current",()=>{
  assert.match(indexSource,/focus-calendar\.js\?v=cal-001/);assert.match(indexSource,/companion-calendar-write\.js\?v=cal-001/);assert.match(indexSource,/companion-compound-planner\.js\?v=comp-multi-001-r1&amp;cal=001/);
});
await check("no second notification or scheduling engine was added",()=>{
  assert.equal(fs.existsSync(new URL("public/assets/companion-alarm.js",root)),false);assert.equal(fs.existsSync(new URL("public/assets/companion-reminder-engine.js",root)),false);
});

const failed=results.filter((item)=>item.status==="FAIL");
console.log(JSON.stringify({ok:failed.length===0,total:results.length,passed:results.length-failed.length,failed:failed.length,results},null,2));
if(failed.length)process.exitCode=1;
