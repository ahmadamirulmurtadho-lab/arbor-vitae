(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-cal-001";
  const DB_NAME = "ACMS_COMPANION_CALENDAR_V1";
  const DB_VERSION = 1;
  const KEY_STORE = "keys";
  const EVENT_STORE = "events";
  const KEY_CONTEXT = "acms-calendar-local-v1";
  const el = (id) => document.getElementById(id);
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  let dbPromise = null;
  let selectedDate = "";
  let visibleMonth = "";
  let editingId = null;
  let cachedMonthEvents = [];
  const mutationReceipts = new Map();
  const MAX_MUTATION_RECEIPTS = 80;

  function currentUser() { return window.ACMS_APP_BRIDGE?.getCurrentUser?.() || null; }
  function pad(value) { return String(value).padStart(2, "0"); }
  function localDateISO(date = new Date()) { return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`; }
  function monthISO(date = new Date()) { return `${date.getFullYear()}-${pad(date.getMonth()+1)}`; }
  function parseDateISO(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2])-1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  function monthStart(value) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(value || ""));
    if (!match) return new Date();
    return new Date(Number(match[1]), Number(match[2])-1, 1);
  }
  function formatDateLong(value) {
    const date = parseDateISO(value);
    if (!date) return value || "—";
    return new Intl.DateTimeFormat("id-ID", { weekday:"long", day:"numeric", month:"long", year:"numeric" }).format(date);
  }
  function formatMonth(value) {
    const date = monthStart(value);
    return new Intl.DateTimeFormat("id-ID", { month:"long", year:"numeric" }).format(date);
  }
  function uid() {
    try { return crypto.randomUUID(); }
    catch (_) { return `cal-${Date.now()}-${Math.random().toString(36).slice(2,10)}`; }
  }
  function calendarError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }
  function validDate(value) {
    const date = parseDateISO(value);
    return Boolean(date && localDateISO(date) === String(value || ""));
  }
  function validTime(value, { optional=true } = {}) {
    if (optional && !value) return true;
    const match = /^(\d{2}):(\d{2})$/.exec(String(value || ""));
    return Boolean(match && Number(match[1]) <= 23 && Number(match[2]) <= 59);
  }
  function normalizeScheduleKind(value, alarmEnabled=false) {
    const kind = String(value || "").toLowerCase();
    if (["event","reminder","alarm"].includes(kind)) return kind;
    return alarmEnabled ? "reminder" : "event";
  }
  function receiptKey(userId, mutationId) { return `${String(userId || "")}|${String(mutationId || "")}`; }
  function getMutationReceipt(userId, mutationId) {
    if (!mutationId) return null;
    const result = mutationReceipts.get(receiptKey(userId, mutationId));
    return result ? { ...result, duplicate:true } : null;
  }
  function rememberMutationReceipt(userId, mutationId, result) {
    if (!mutationId) return result;
    mutationReceipts.set(receiptKey(userId, mutationId), { ...result });
    while (mutationReceipts.size > MAX_MUTATION_RECEIPTS) mutationReceipts.delete(mutationReceipts.keys().next().value);
    return result;
  }
  function bytesToBase64(bytes) {
    let binary = ""; bytes.forEach((b) => { binary += String.fromCharCode(b); }); return btoa(binary);
  }
  function base64ToBytes(value) {
    const binary = atob(value); const out = new Uint8Array(binary.length); for (let i=0;i<binary.length;i++) out[i]=binary.charCodeAt(i); return out;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(KEY_STORE)) db.createObjectStore(KEY_STORE, { keyPath:"userId" });
        if (!db.objectStoreNames.contains(EVENT_STORE)) {
          const store = db.createObjectStore(EVENT_STORE, { keyPath:"id" });
          store.createIndex("userId", "userId", { unique:false });
          store.createIndex("userDate", ["userId","date"], { unique:false });
          store.createIndex("userAlarmAt", ["userId","alarmAt"], { unique:false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB Kalender gagal dibuka."));
    });
    return dbPromise;
  }
  async function tx(storeName, mode, work) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      let result;
      try { result = work(store, transaction); }
      catch (error) { reject(error); return; }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error("Operasi Kalender gagal."));
      transaction.onabort = () => reject(transaction.error || new Error("Operasi Kalender dibatalkan."));
    });
  }
  async function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Permintaan IndexedDB gagal."));
    });
  }
  async function getLocalKey(userId) {
    if (!userId) throw new Error("Login diperlukan untuk membuka Kalender.");
    const existing = await tx(KEY_STORE, "readonly", (store) => requestResult(store.get(userId)));
    const record = await existing;
    if (record?.key) return record.key;
    const key = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
    await tx(KEY_STORE, "readwrite", (store) => store.put({ userId, key, version:1, createdAt:Date.now() }));
    return key;
  }
  async function encryptPayload(userId, id, payload) {
    const key = await getLocalKey(userId);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aad = enc.encode(`${KEY_CONTEXT}|${userId}|${id}`);
    const ciphertext = await crypto.subtle.encrypt({ name:"AES-GCM", iv, additionalData:aad, tagLength:128 }, key, enc.encode(JSON.stringify(payload)));
    return { iv:bytesToBase64(iv), ciphertext:bytesToBase64(new Uint8Array(ciphertext)) };
  }
  async function decryptPayload(record) {
    const key = await getLocalKey(record.userId);
    const aad = enc.encode(`${KEY_CONTEXT}|${record.userId}|${record.id}`);
    const plain = await crypto.subtle.decrypt({ name:"AES-GCM", iv:base64ToBytes(record.iv), additionalData:aad, tagLength:128 }, key, base64ToBytes(record.ciphertext));
    return JSON.parse(dec.decode(plain));
  }
  function alarmAtFor(event) {
    if (!event.alarmEnabled || !event.startTime) return null;
    const date = parseDateISO(event.date); if (!date) return null;
    const [hour, minute] = event.startTime.split(":").map(Number);
    date.setHours(hour || 0, minute || 0, 0, 0);
    return date.getTime() - Math.max(0, Number(event.alarmLeadMinutes) || 0) * 60000;
  }
  async function saveEvent(input) {
    const user = currentUser(); if (!user?.id) throw new Error("Login diperlukan untuk menyimpan agenda.");
    const title = String(input.title || "").trim();
    const date = String(input.date || "");
    const startTime = String(input.startTime || "");
    const endTime = String(input.endTime || "");
    if (!title) throw calendarError("INVALID_ARGUMENT", "Judul agenda/reminder wajib diisi.");
    if (!validDate(date)) throw calendarError("INVALID_ARGUMENT", "Tanggal agenda/reminder tidak valid.");
    if (!validTime(startTime) || !validTime(endTime)) throw calendarError("INVALID_ARGUMENT", "Jam agenda/reminder tidak valid.");
    if (startTime && endTime && endTime <= startTime) throw calendarError("INVALID_ARGUMENT", "Jam selesai harus setelah jam mulai.");
    if (input.alarmEnabled && !startTime) throw calendarError("INVALID_ARGUMENT", "Reminder/alarm memerlukan jam mulai.");
    if (input.scheduleKind && !["event","reminder","alarm"].includes(String(input.scheduleKind).toLowerCase())) throw calendarError("INVALID_ARGUMENT", "Jenis jadwal tidak didukung.");
    const mutationId = String(input.mutationId || "").trim().slice(0,160);
    if (!input.id && mutationId) {
      const prior = (await allRawForUser(user.id)).find((event) => event.createMutationId === mutationId);
      if (prior) {
        const hydrated = (await hydrate([prior]))[0];
        return { ...hydrated, duplicate:true };
      }
    }
    const id = input.id || uid();
    const existing = input.id ? await getRawEvent(input.id) : null;
    if (existing && existing.userId !== user.id) throw calendarError("NOT_FOUND", "Agenda/reminder tidak ditemukan untuk akun aktif.");
    const scheduleKind = normalizeScheduleKind(input.scheduleKind, Boolean(input.alarmEnabled));
    const normalizedInput = { ...input, date, startTime, endTime, scheduleKind };
    const alarmAt = alarmAtFor(normalizedInput);
    if (!input.id && Boolean(input.alarmEnabled) && Number.isFinite(alarmAt) && alarmAt <= Date.now()) throw calendarError("INVALID_ARGUMENT", "Waktu alarm/reminder sudah lewat. Pilih waktu mendatang.");
    const payload = await encryptPayload(user.id, id, { title, note:String(input.note || "").trim(), scheduleKind });
    const now = Date.now();
    const record = {
      id, userId:user.id, date, startTime, endTime,
      alarmEnabled:Boolean(input.alarmEnabled), alarmLeadMinutes:Math.max(0, Number(input.alarmLeadMinutes)||0), alarmAt,
      alarmFiredAt: existing?.alarmAt === alarmAt ? (existing.alarmFiredAt || null) : null,
      alarmStoppedAt: existing?.alarmAt === alarmAt ? (existing.alarmStoppedAt || null) : null,
      iv:payload.iv, ciphertext:payload.ciphertext, createdAt:existing?.createdAt || now, updatedAt:now, version:1,
      createMutationId:existing?.createMutationId || mutationId || null, lastMutationId:mutationId || existing?.lastMutationId || null
    };
    await tx(EVENT_STORE, "readwrite", (store) => store.put(record));
    window.dispatchEvent(new CustomEvent("acms:calendar-change", { detail:{ userId:user.id, date:record.date } }));
    return (await hydrate([record]))[0] || record;
  }
  async function getRawEvent(id) {
    if (!id) return null;
    const result = await tx(EVENT_STORE, "readonly", (store) => requestResult(store.get(id)));
    return await result;
  }
  async function deleteEvent(id) {
    const user=currentUser();
    if(!user?.id)throw calendarError("AUTH_REQUIRED","Login diperlukan untuk menghapus agenda/reminder.");
    if (!id) return null;
    const existing=await getRawEvent(id);
    if(!existing||existing.userId!==user.id)throw calendarError("NOT_FOUND","Agenda/reminder tidak ditemukan untuk akun aktif.");
    await tx(EVENT_STORE, "readwrite", (store) => store.delete(id));
    window.dispatchEvent(new CustomEvent("acms:calendar-change", { detail:{ userId:user.id, date:selectedDate } }));
    return existing;
  }
  async function allRawForUser(userId) {
    if (!userId) return [];
    const db=await openDb();
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction(EVENT_STORE,"readonly"); const index=transaction.objectStore(EVENT_STORE).index("userId"); const req=index.getAll(userId);
      req.onsuccess=()=>resolve(Array.isArray(req.result)?req.result:[]); req.onerror=()=>reject(req.error||new Error("Agenda gagal dibaca."));
    });
  }
  async function hydrate(records) {
    const out=[];
    for (const record of records) {
      try { const payload=await decryptPayload(record); out.push({ ...record, title:payload.title || "", note:payload.note || "", scheduleKind:normalizeScheduleKind(payload.scheduleKind,record.alarmEnabled) }); }
      catch (_) { out.push({ ...record, title:"Agenda terenkripsi", note:"", scheduleKind:normalizeScheduleKind("",record.alarmEnabled) }); }
    }
    return out;
  }
  async function eventsForDate(date) {
    const user=currentUser(); if(!user?.id)return [];
    const all=await allRawForUser(user.id); return hydrate(all.filter((event)=>event.date===date));
  }
  async function eventsForMonth(month) {
    const user=currentUser(); if(!user?.id)return [];
    const all=await allRawForUser(user.id); return hydrate(all.filter((event)=>String(event.date||"").startsWith(`${month}-`)));
  }
  async function pendingReminders() {
    const user=currentUser(); if(!user?.id)return [];
    const all=await allRawForUser(user.id);
    const rows=all.filter((event)=>event.alarmEnabled && Number.isFinite(event.alarmAt) && !event.alarmStoppedAt && (!event.alarmFiredAt || event.alarmFiredAt < event.alarmAt));
    return (await hydrate(rows)).map((event)=>({ id:event.id, source:"calendar", dueAt:event.alarmAt, date:event.date, title:event.title||"Alarm", message:event.note||"", scheduleKind:normalizeScheduleKind(event.scheduleKind,true) }));
  }
  async function markAlarmFired(id, firedAt=Date.now()) {
    const record=await getRawEvent(id); if(!record)return;
    record.alarmFiredAt=firedAt; record.updatedAt=Date.now();
    await tx(EVENT_STORE,"readwrite",(store)=>store.put(record));
  }
  async function markAlarmStopped(id, stoppedAt=Date.now()) {
    const record=await getRawEvent(id);if(!record)return false;
    const user=currentUser();if(!user?.id||record.userId!==user.id)return false;
    record.alarmFiredAt=record.alarmFiredAt||stoppedAt;record.alarmStoppedAt=stoppedAt;record.updatedAt=Date.now();
    await tx(EVENT_STORE,"readwrite",(store)=>store.put(record));return true;
  }
  async function resetAll() {
    const user=currentUser(); if(!user?.id)throw new Error("Login diperlukan untuk mereset Kalender Companion.");
    const db=await openDb();
    await new Promise((resolve,reject)=>{
      const transaction=db.transaction([EVENT_STORE,KEY_STORE],"readwrite");
      const events=transaction.objectStore(EVENT_STORE); const index=events.index("userId");
      const request=index.openCursor(IDBKeyRange.only(user.id));
      request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;cursor.delete();cursor.continue();};
      request.onerror=()=>{try{transaction.abort();}catch(_){} reject(request.error||new Error("Agenda Kalender gagal dihapus."));};
      transaction.objectStore(KEY_STORE).delete(user.id);
      transaction.oncomplete=()=>resolve();
      transaction.onerror=()=>reject(transaction.error||new Error("Reset Kalender gagal."));
      transaction.onabort=()=>reject(transaction.error||new Error("Reset Kalender dibatalkan."));
    });
    editingId=null; visibleMonth=monthISO(); selectedDate=localDateISO(); cachedMonthEvents=[]; clearForm();
    await Promise.all([renderMonth(),renderDay()]); updateHomeStatus();
    window.dispatchEvent(new CustomEvent("acms:calendar-change",{detail:{userId:user.id,date:selectedDate,reset:true}}));
    return true;
  }

  function eventSort(a,b) { return String(a.startTime||"99:99").localeCompare(String(b.startTime||"99:99")) || Number(a.createdAt||0)-Number(b.createdAt||0); }
  function clearForm() {
    editingId=null;
    const form=el("companionCalendarForm"); form?.reset();
    if(el("calendarEventDate")) el("calendarEventDate").value=selectedDate || localDateISO();
    if(el("calendarAlarmLead")) el("calendarAlarmLead").value="0";
    el("calendarDeleteEventButton")?.classList.add("hidden");
    syncAlarmFields();
  }
  function syncAlarmFields() {
    const enabled=Boolean(el("calendarAlarmEnabled")?.checked);
    const hasTime=Boolean(el("calendarStartTime")?.value);
    const lead=el("calendarAlarmLead"); if(lead)lead.disabled=false;
    const hint=el("calendarAlarmHint");
    if(hint) hint.textContent = !enabled
      ? "Pilih waktu pada Ingatkan atau aktifkan Jadikan alarm."
      : !hasTime
        ? "Pengingat dipilih. Isi jam mulai agar alarm dapat dijadwalkan."
        : "Alarm lokal akan berbunyi selama ACMS masih berjalan.";
  }
  function activateAlarmFromReminderChoice() {
    const alarm=el("calendarAlarmEnabled");
    if(alarm) alarm.checked=true;
    syncAlarmFields();
  }
  async function renderDay() {
    const label=el("calendarSelectedDateLabel"); if(label)label.textContent=formatDateLong(selectedDate);
    const list=el("calendarDayAgendaList"); if(!list)return;
    const events=(await eventsForDate(selectedDate)).sort(eventSort);
    list.replaceChildren();
    if(!events.length){const empty=document.createElement("p");empty.className="companion-calendar-empty";empty.textContent="Belum ada kegiatan. Tambahkan rencana untuk hari ini.";list.appendChild(empty);}
    for(const event of events){
      const item=document.createElement("button"); item.type="button"; item.className="companion-calendar-agenda-item"; item.dataset.eventId=event.id;
      const time=document.createElement("span");time.className="companion-calendar-agenda-time";time.textContent=event.startTime || "Sepanjang hari";
      const copy=document.createElement("span");copy.className="companion-calendar-agenda-copy";
      const strong=document.createElement("strong");strong.textContent=event.title || "Tanpa judul";
      const small=document.createElement("small");small.textContent=[event.endTime?`sampai ${event.endTime}`:"",event.alarmEnabled?"Alarm":""].filter(Boolean).join(" • ") || "Rencana";
      copy.append(strong,small); const bell=document.createElement("span");bell.className="companion-calendar-agenda-bell";bell.textContent=event.alarmEnabled?"🔔":"";
      item.append(time,copy,bell); list.appendChild(item);
    }
    const count=events.length; const homeStatus=el("companionCalendarAppStatus"); if(homeStatus) homeStatus.textContent=count?`${count} agenda dipilih`:"Atur rencana";
  }
  async function renderMonth() {
    const label=el("calendarMonthLabel"); if(label)label.textContent=formatMonth(visibleMonth);
    const grid=el("calendarMonthGrid"); if(!grid)return;
    cachedMonthEvents=await eventsForMonth(visibleMonth);
    const first=monthStart(visibleMonth); const year=first.getFullYear(); const month=first.getMonth();
    const days=new Date(year,month+1,0).getDate(); const start=(first.getDay()+6)%7;
    grid.replaceChildren();
    for(const wd of ["S","S","R","K","J","S","M"]){const h=document.createElement("span");h.className="companion-calendar-weekday";h.textContent=wd;grid.appendChild(h);}
    for(let i=0;i<start;i++){const blank=document.createElement("span");blank.className="companion-calendar-day is-blank";grid.appendChild(blank);}
    for(let day=1;day<=days;day++){
      const date=`${year}-${pad(month+1)}-${pad(day)}`; const events=cachedMonthEvents.filter((event)=>event.date===date); const button=document.createElement("button");button.type="button";button.className="companion-calendar-day";button.dataset.date=date;
      if(date===selectedDate)button.classList.add("is-selected"); if(date===localDateISO())button.classList.add("is-today");
      const n=document.createElement("span");n.textContent=day; const marks=document.createElement("i");marks.className="companion-calendar-day-marks";
      if(events.length)marks.textContent=events.some((event)=>event.alarmEnabled)?"● 🔔":"●";
      button.append(n,marks);grid.appendChild(button);
    }
  }
  async function selectDate(date) { selectedDate=date; clearForm(); await Promise.all([renderMonth(),renderDay()]); }
  async function changeMonth(delta) {
    const date=monthStart(visibleMonth); date.setMonth(date.getMonth()+delta); visibleMonth=monthISO(date);
    const candidate=`${visibleMonth}-${pad(Math.min(parseDateISO(selectedDate)?.getDate()||1,new Date(date.getFullYear(),date.getMonth()+1,0).getDate()))}`;
    selectedDate=candidate; clearForm(); await Promise.all([renderMonth(),renderDay()]);
  }
  async function loadEventIntoForm(id) {
    const event=(await eventsForDate(selectedDate)).find((item)=>item.id===id); if(!event)return;
    editingId=id; el("calendarEventDate").value=event.date; el("calendarEventTitle").value=event.title; el("calendarEventNote").value=event.note;
    el("calendarStartTime").value=event.startTime||""; el("calendarEndTime").value=event.endTime||""; el("calendarAlarmEnabled").checked=Boolean(event.alarmEnabled); el("calendarAlarmLead").value=String(event.alarmLeadMinutes||0);
    el("calendarDeleteEventButton")?.classList.remove("hidden"); syncAlarmFields(); el("calendarEventTitle")?.focus({preventScroll:true});
  }
  async function submitForm(event) {
    event.preventDefault();
    const title=el("calendarEventTitle")?.value.trim(); if(!title){el("calendarFormStatus").textContent="Judul kegiatan wajib diisi.";return;}
    const date=el("calendarEventDate")?.value || selectedDate; const startTime=el("calendarStartTime")?.value || ""; const alarmEnabled=Boolean(el("calendarAlarmEnabled")?.checked);
    if(alarmEnabled && !startTime){el("calendarFormStatus").textContent="Isi jam mulai sebelum mengaktifkan alarm.";return;}
    await saveEvent({ id:editingId, date, title, note:el("calendarEventNote")?.value||"", startTime, endTime:el("calendarEndTime")?.value||"", alarmEnabled, alarmLeadMinutes:Number(el("calendarAlarmLead")?.value)||0 });
    selectedDate=date; visibleMonth=date.slice(0,7); clearForm(); await Promise.all([renderMonth(),renderDay()]); el("calendarFormStatus").textContent="Agenda disimpan secara lokal dan terenkripsi.";
  }
  async function deleteEditing() {
    if(!editingId)return; const id=editingId; await deleteEvent(id); clearForm(); await Promise.all([renderMonth(),renderDay()]); el("calendarFormStatus").textContent="Agenda dihapus.";
  }
  async function getEventsForDate(date) {
    const normalized=/^\d{4}-\d{2}-\d{2}$/.test(String(date||""))?String(date):"";
    if(!normalized)throw new Error("Tanggal agenda tidak valid.");
    return (await eventsForDate(normalized)).sort(eventSort);
  }
  async function getUpcoming({from=localDateISO(),limit=8}={}) {
    const user=currentUser(); if(!user?.id)return [];
    const start=/^\d{4}-\d{2}-\d{2}$/.test(String(from||""))?String(from):localDateISO();
    const safeLimit=Math.max(1,Math.min(20,Math.trunc(Number(limit)||8)));
    const hydrated=await hydrate(await allRawForUser(user.id));
    return hydrated.filter(event=>String(event.date||"")>=start).sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))||eventSort(a,b)).slice(0,safeLimit);
  }
  async function getEventsInRange({start,end=start,limit=100}={}) {
    const user=currentUser(); if(!user?.id)return [];
    if(!validDate(start)||!validDate(end)||String(start)>String(end))throw calendarError("INVALID_ARGUMENT","Rentang tanggal agenda tidak valid.");
    const safeLimit=Math.max(1,Math.min(200,Math.trunc(Number(limit)||100)));
    const hydrated=await hydrate(await allRawForUser(user.id));
    return hydrated.filter(event=>event.date>=start&&event.date<=end).sort((a,b)=>String(a.date).localeCompare(String(b.date))||eventSort(a,b)).slice(0,safeLimit);
  }
  async function getReminders({limit=20}={}) {
    const user=currentUser(); if(!user?.id)return [];
    const safeLimit=Math.max(1,Math.min(100,Math.trunc(Number(limit)||20)));
    const now=Date.now();
    const hydrated=await hydrate(await allRawForUser(user.id));
    return hydrated.filter(event=>event.alarmEnabled).sort((a,b)=>Number(a.alarmAt||Infinity)-Number(b.alarmAt||Infinity)).slice(0,safeLimit).map(event=>({
      ...event, source:"calendar", dueAt:Number.isFinite(event.alarmAt)?event.alarmAt:null, firedAt:event.alarmFiredAt||null,
      status:event.alarmStoppedAt?"stopped":Number.isFinite(event.alarmAt)&&event.alarmAt>now&&!event.alarmFiredAt?"scheduled":event.alarmFiredAt?"ringing_or_fired":"completed"
    }));
  }
  async function getEventById(id) {
    const user=currentUser(); if(!user?.id||!id)return null;
    const raw=await getRawEvent(id);
    if(!raw||raw.userId!==user.id)return null;
    return (await hydrate([raw]))[0]||null;
  }
  function canonicalSnapshot(event) {
    if(!event)return null;
    return Object.freeze({
      id:event.id,date:event.date,title:String(event.title||""),note:String(event.note||""),
      start_time:event.startTime||"",end_time:event.endTime||"",alarm_enabled:Boolean(event.alarmEnabled),
      alarm_lead_minutes:Math.max(0,Number(event.alarmLeadMinutes)||0),schedule_type:normalizeScheduleKind(event.scheduleKind,event.alarmEnabled),
      alarm_at:Number.isFinite(event.alarmAt)?event.alarmAt:null,fired_at:event.alarmFiredAt||null,stopped_at:event.alarmStoppedAt||null,status:event.alarmStoppedAt?"stopped":event.alarmFiredAt?"ringing_or_fired":"scheduled",created_at:event.createdAt||null,updated_at:event.updatedAt||null
    });
  }
  function inputFromCanonical(args, existing=null) {
    const has=(key)=>Object.prototype.hasOwnProperty.call(args||{},key);
    return {
      id:existing?.id||args.event_id||args.id||null,
      title:has("title")?args.title:existing?.title,
      note:has("note")?args.note:existing?.note,
      date:has("date")?args.date:existing?.date,
      startTime:has("start_time")?args.start_time:existing?.startTime,
      endTime:has("end_time")?args.end_time:existing?.endTime,
      alarmEnabled:has("alarm_enabled")?Boolean(args.alarm_enabled):Boolean(existing?.alarmEnabled),
      alarmLeadMinutes:has("alarm_lead_minutes")?Number(args.alarm_lead_minutes):Number(existing?.alarmLeadMinutes||0),
      scheduleKind:has("schedule_type")?args.schedule_type:existing?.scheduleKind,
      mutationId:args.mutation_id
    };
  }
  async function createEventCanonical(args={}) {
    const user=currentUser();if(!user?.id)throw calendarError("AUTH_REQUIRED","Login diperlukan untuk membuat agenda/reminder.");
    const duplicate=getMutationReceipt(user.id,args.mutation_id);if(duplicate)return duplicate;
    const input=inputFromCanonical(args,null);input.id=null;
    const saved=await saveEvent(input);const snapshot=canonicalSnapshot(saved);
    const result=Object.freeze({...snapshot,calendar_event:snapshot,duplicate:Boolean(saved?.duplicate)});
    return rememberMutationReceipt(user.id,args.mutation_id,result);
  }
  async function updateEventCanonical(args={}) {
    const user=currentUser();if(!user?.id)throw calendarError("AUTH_REQUIRED","Login diperlukan untuk mengubah agenda/reminder.");
    const duplicate=getMutationReceipt(user.id,args.mutation_id);if(duplicate)return duplicate;
    const id=String(args.event_id||args.id||"");if(!id)throw calendarError("INVALID_ARGUMENT","ID agenda/reminder wajib diisi.");
    const existing=await getEventById(id);if(!existing)throw calendarError("NOT_FOUND","Agenda/reminder tidak ditemukan untuk akun aktif.");
    const before=canonicalSnapshot(existing),saved=await saveEvent(inputFromCanonical(args,existing)),after=canonicalSnapshot(saved);
    const result=Object.freeze({...after,calendar_event:after,before,after,duplicate:false});
    return rememberMutationReceipt(user.id,args.mutation_id,result);
  }
  async function deleteEventCanonical(args={}) {
    const user=currentUser();if(!user?.id)throw calendarError("AUTH_REQUIRED","Login diperlukan untuk menghapus agenda/reminder.");
    const duplicate=getMutationReceipt(user.id,args.mutation_id);if(duplicate)return duplicate;
    const id=String(args.event_id||args.id||"");if(!id)throw calendarError("INVALID_ARGUMENT","ID agenda/reminder wajib diisi.");
    const existing=await getEventById(id);if(!existing)throw calendarError("NOT_FOUND","Agenda/reminder tidak ditemukan untuk akun aktif.");
    const before=canonicalSnapshot(existing);await deleteEvent(id);
    const result=Object.freeze({id,deleted:true,before,duplicate:false});
    return rememberMutationReceipt(user.id,args.mutation_id,result);
  }
  async function restoreEventCanonical({snapshot}={}) {
    const user=currentUser();if(!user?.id)throw calendarError("AUTH_REQUIRED","Login diperlukan untuk memulihkan agenda/reminder.");
    if(!snapshot?.id)throw calendarError("INVALID_ARGUMENT","Snapshot agenda/reminder tidak valid.");
    const existing=await getEventById(snapshot.id);if(existing)return Object.freeze({...canonicalSnapshot(existing),calendar_event:canonicalSnapshot(existing),duplicate:true});
    const saved=await saveEvent(inputFromCanonical({...snapshot,event_id:snapshot.id,mutation_id:`restore-${snapshot.id}-${Date.now()}`},null));
    const restored=canonicalSnapshot(saved);return Object.freeze({...restored,calendar_event:restored,restored:true,duplicate:false});
  }

  async function onOpen() {
    if(!visibleMonth)visibleMonth=monthISO(); if(!selectedDate)selectedDate=localDateISO(); clearForm(); await Promise.all([renderMonth(),renderDay()]);
  }
  async function updateHomeStatus() {
    const today=localDateISO(); const events=await eventsForDate(today); const node=el("companionCalendarAppStatus"); if(node) node.textContent=events.length?`${events.length} hari ini`:"Atur rencana";
  }
  function bind() {
    el("calendarPrevMonthButton")?.addEventListener("click",()=>changeMonth(-1)); el("calendarNextMonthButton")?.addEventListener("click",()=>changeMonth(1)); el("calendarTodayButton")?.addEventListener("click",()=>{visibleMonth=monthISO();selectDate(localDateISO());});
    el("calendarMonthGrid")?.addEventListener("click",(event)=>{const button=event.target.closest("[data-date]");if(button)selectDate(button.dataset.date);});
    el("calendarDayAgendaList")?.addEventListener("click",(event)=>{const button=event.target.closest("[data-event-id]");if(button)loadEventIntoForm(button.dataset.eventId);});
    el("companionCalendarForm")?.addEventListener("submit",submitForm); el("calendarDeleteEventButton")?.addEventListener("click",deleteEditing); el("calendarCancelEditButton")?.addEventListener("click",()=>{clearForm();el("calendarFormStatus").textContent="";});
    el("calendarAlarmEnabled")?.addEventListener("change",syncAlarmFields); el("calendarStartTime")?.addEventListener("input",syncAlarmFields); el("calendarAlarmLead")?.addEventListener("change",activateAlarmFromReminderChoice);
    window.addEventListener("acms:session-change",()=>{visibleMonth=monthISO();selectedDate=localDateISO();updateHomeStatus();});
    window.addEventListener("acms:calendar-change",()=>{updateHomeStatus(); if(document.getElementById("companionAppCalendar")?.classList.contains("is-active")) onOpen();});
    updateHomeStatus();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();

  window.ACMSFocusCalendar=Object.freeze({
    version:VERSION,onOpen,pendingReminders,markAlarmFired,markAlarmStopped,updateHomeStatus,resetAll,getEventsForDate,getEventsInRange,getUpcoming,getReminders,getEventById,
    createEventCanonical,updateEventCanonical,deleteEventCanonical,restoreEventCanonical
  });
})();
