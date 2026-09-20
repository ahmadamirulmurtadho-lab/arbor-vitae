(() => {
  "use strict";

  const VERSION="cal-001-corr-r1";
  const TTL_MS=2*60*1000;
  const CONFIRM_RE=/^(iya|ya|yap|yup|yes|betul|benar|oke|ok|okay|sip|gas|lanjut|buat|buatkan|simpan|catat|iya simpan|ya simpan|oke simpan|ok simpan)$/i;
  const CANCEL_RE=/^(batal|cancel|jangan|jangan jadi|nggak jadi|ga jadi|gak jadi|tidak jadi|salah)$/i;
  const MONTHS=Object.freeze({januari:1,februari:2,maret:3,april:4,mei:5,juni:6,juli:7,agustus:8,september:9,oktober:10,november:11,desember:12,jan:1,feb:2,mar:3,apr:4,jun:6,jul:7,agu:8,ags:8,sep:9,okt:10,nov:11,des:12});
  const DAYS=Object.freeze({minggu:0,ahad:0,senin:1,selasa:2,rabu:3,kamis:4,jumat:5,sabtu:6});
  const DURATION_NUMBERS=Object.freeze({seperempat:.25,setengah:.5,satu:1,sejam:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,lima_belas:15,tiga_puluh:30});
  // UX-102 / ARCH-103: natural scheduling verbs are first-class mutation cues, but read/how-to language stays outside this writer.
  const SCHEDULING_ACTION_RE=/\b(buat|bikin|tambah|tambahkan|catat|simpan|atur|jadwalkan|agendakan|pasang|set|setel|masukkan|masukin|adakan|schedule)\b/;
  const REMINDER_OBJECT_RE=/\b(ingatkan|reminder|pengingat|alarm)\b/;
  const AGENDA_OBJECT_RE=/\b(agenda|jadwal|kegiatan|kalender|calendar|rapat|meeting|kuliah|kelas|kontrol dokter|kontrol|janji|acara|ujian|presentasi|konsultasi|deadline)\b/;
  const NON_MUTATION_SCHEDULING_RE=/\b(apakah|cara|bagaimana|gimana|sebaiknya|mending|menurutmu|menurut fifi)\b/;
  let pending=null;

  function bridge(){return window.ACMS_APP_BRIDGE;}
  function accountId(){return String(bridge()?.getCurrentUser?.()?.id||"");}
  function normalize(value){return String(value||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[–—]/g,"-").replace(/[^\p{L}\p{N}\s.,:/_-]/gu," ").replace(/\s+/g," ").trim();}
  function pad(v){return String(v).padStart(2,"0");}
  function fromISO(iso){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||""));if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12));return Number.isNaN(d.getTime())?null:d;}
  function toISO(d){return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;}
  function addDays(iso,n){const d=fromISO(iso);if(!d)return"";d.setUTCDate(d.getUTCDate()+Number(n||0));return toISO(d);}
  function today(){const value=String(bridge()?.getNetworkDateISO?.()||"");return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:localISO(new Date());}
  function localISO(date){return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;}
  function timezone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||"local-browser";}catch{return"local-browser";}}
  function validDate(y,m,d){const date=new Date(Date.UTC(y,m-1,d,12));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;}
  function dateLabel(iso){try{return new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(fromISO(iso));}catch{return iso;}}
  function mutationId(kind){return`fifi-${kind}-${Date.now()}-${Math.random().toString(16).slice(2)}`;}
  function isConfirm(text){return CONFIRM_RE.test(normalize(text));}
  function isCancel(text){return CANCEL_RE.test(normalize(text));}
  function clearPending(){pending=null;}
  function pendingOwned(){return Boolean(pending&&pending.account_id&&pending.account_id===accountId());}
  function hasPending(){return pendingOwned();}
  function isStale(){return Boolean(pending&&Date.now()-pending.lastTouched>TTL_MS);}

  function monthRange(iso,offset=0){const d=fromISO(iso);d.setUTCMonth(d.getUTCMonth()+offset,1);const start=toISO(d);const endD=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0,12));return{start,end:toISO(endD),label:offset===0?"bulan ini":"bulan depan"};}
  function weekRange(iso,offsetWeeks=0){const d=fromISO(iso);const day=d.getUTCDay();const delta=day===0?-6:1-day;d.setUTCDate(d.getUTCDate()+delta+offsetWeeks*7);const start=toISO(d);return{start,end:addDays(start,6),label:offsetWeeks===0?"minggu ini":"minggu depan"};}

  function parseRange(text){
    const n=normalize(text),base=today();
    if(/\bminggu depan\b/.test(n))return weekRange(base,1);
    if(/\bminggu ini\b/.test(n))return weekRange(base,0);
    if(/\bbulan depan\b/.test(n))return monthRange(base,1);
    if(/\bbulan ini\b/.test(n))return monthRange(base,0);
    return null;
  }

  function parseDate(text){
    const n=normalize(text),base=today(),baseD=fromISO(base);
    if(/\b(lusa)\b/.test(n))return{date:addDays(base,2),source:"relative"};
    if(/\b(besok|tomorrow)\b/.test(n))return{date:addDays(base,1),source:"relative"};
    if(/\b(hari ini|today|sekarang)\b/.test(n))return{date:base,source:"relative"};
    if(/\b(kemarin|yesterday)\b/.test(n))return{date:addDays(base,-1),source:"relative"};
    let m=n.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
    if(m&&validDate(+m[1],+m[2],+m[3]))return{date:`${m[1]}-${pad(m[2])}-${pad(m[3])}`,source:"explicit"};
    m=n.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
    if(m&&validDate(+m[3],+m[2],+m[1]))return{date:`${m[3]}-${pad(m[2])}-${pad(m[1])}`,source:"explicit"};
    m=n.match(/\b(?:tanggal\s+)?(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|ags|sep|okt|nov|des)(?:\s+(20\d{2}))?\b/);
    if(m){let y=m[3]?+m[3]:baseD.getUTCFullYear();const mo=MONTHS[m[2]],day=+m[1];if(!m[3]&&validDate(y,mo,day)){const candidate=`${y}-${pad(mo)}-${pad(day)}`;if(candidate<base)y+=1;}if(validDate(y,mo,day))return{date:`${y}-${pad(mo)}-${pad(day)}`,source:"named"};}
    m=n.match(/\b(?:tanggal|tgl)\s+(\d{1,2})(?!\d)\b/);
    if(m){let y=baseD.getUTCFullYear(),mo=baseD.getUTCMonth()+1,day=+m[1];if(validDate(y,mo,day)){let candidate=`${y}-${pad(mo)}-${pad(day)}`;if(candidate<base){mo+=1;if(mo>12){mo=1;y+=1;}candidate=`${y}-${pad(mo)}-${pad(day)}`;}if(validDate(y,mo,day))return{date:candidate,source:"day-of-month"};}}
    m=n.match(/\b(\d{1,2})[/-](\d{1,2})(?![/-]\d)/);
    if(m){let y=baseD.getUTCFullYear(),mo=+m[2],day=+m[1];if(validDate(y,mo,day)){let candidate=`${y}-${pad(mo)}-${pad(day)}`;if(candidate<base){y+=1;candidate=`${y}-${pad(mo)}-${pad(day)}`;}if(validDate(y,mo,day))return{date:candidate,source:"short"};}}
    for(const [name,target] of Object.entries(DAYS)){
      const re=new RegExp(`\\b${name}(?:\\s+(depan))?\\b`);const hit=n.match(re);if(!hit)continue;
      const current=baseD.getUTCDay();let delta=(target-current+7)%7;if(hit[1]&&delta===0)delta=7;return{date:addDays(base,delta),source:hit[1]?"weekday-next":"weekday"};
    }
    return null;
  }

  function daypartHour(hour,part){
    let h=Number(hour);if(!Number.isFinite(h)||h<0||h>23)return null;
    if(!part)return h;
    if(part==="pagi")return h===12?0:(h<=11?h:null);
    if(part==="siang")return h===12?12:(h>=1&&h<=4?h+12:null);
    if(part==="sore")return h>=1&&h<=6?h+12:(h>=15&&h<=18?h:null);
    if(part==="malam")return h===12?0:(h>=1&&h<=4?h:(h>=5&&h<=11?h+12:(h>=18&&h<=23?h:null)));
    return null;
  }
  function parseTime(text){
    const n=normalize(text);
    let m=n.match(/\bsetengah\s+(\d{1,2})(?:\s+(pagi|siang|sore|malam))?\b/);
    if(m){let target=+m[1],part=m[2]||"";if(target<1||target>12)return null;let full=daypartHour(target,part);if(part&&full==null)return null;if(!part)return{ambiguous:true,hour:target,minute:30,half:true,source:"half"};full=(full+23)%24;return{time:`${pad(full)}:30`,ambiguous:false,source:"half"};}
    m=n.match(/\b(?:jam|pukul)\s*(\d{1,2})(?:\s*(?::|\.)\s*(\d{1,2}))?(?:\s+(pagi|siang|sore|malam))?\b|\b(\d{1,2})\s+(pagi|siang|sore|malam)\b/);
    if(m){const hour=+(m[1]||m[4]),minute=+(m[2]||0),part=m[3]||m[5]||"";if(minute>59)return null;if(!part&&m[2]!==undefined&&/^0\d$/.test(m[1]||""))return{time:`${pad(hour)}:${pad(minute)}`,ambiguous:false,source:"24h"};if(!part&&hour>=1&&hour<=12)return{ambiguous:true,hour,minute,source:"clock"};const full=daypartHour(hour,part);if(full==null||full>23)return null;return{time:`${pad(full)}:${pad(minute)}`,ambiguous:false,source:"clock"};}
    m=n.match(/\b(\d{1,2})[:.](\d{2})\b/);
    if(m){const h=+m[1],min=+m[2];if(h<=23&&min<=59)return{time:`${pad(h)}:${pad(min)}`,ambiguous:false,source:"24h"};}
    return null;
  }
  function durationValue(token){const clean=normalize(token).replace(/\s+/g,"_");if(/^\d+(?:[.,]\d+)?$/.test(clean))return Number(clean.replace(",","."));return Number(DURATION_NUMBERS[clean]||0);}
  function parseRelativeDateTime(text,nowMs=Date.now()){
    const n=normalize(text);
    const match=n.match(/\b(setengah|seperempat|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|lima\s+belas|tiga\s+puluh|\d{1,4}(?:[.,]\d+)?)\s*(menit|jam|hari)\s+lagi\b/);
    if(!match)return null;
    const quantity=durationValue(match[1]);if(!(quantity>0))return null;
    const multiplier=match[2]==="hari"?1440:match[2]==="jam"?60:1;
    const offsetMinutes=quantity*multiplier;if(!Number.isFinite(offsetMinutes)||offsetMinutes<1||offsetMinutes>525600)return null;
    const rawTarget=Number(nowMs)+offsetMinutes*60000;if(!Number.isFinite(rawTarget))return null;
    const target=new Date(rawTarget);if(Number.isNaN(target.getTime()))return null;
    if(target.getSeconds()||target.getMilliseconds()){target.setSeconds(0,0);target.setMinutes(target.getMinutes()+1);}
    return{date:localISO(target),time:`${pad(target.getHours())}:${pad(target.getMinutes())}`,source:"relative-offset",offset_minutes:offsetMinutes,timezone:timezone()};
  }
  function resolveAmbiguousTime(info,text){
    if(!info?.ambiguous)return info;const n=normalize(text);const p=n.match(/\b(pagi|siang|sore|malam)\b/)?.[1];if(!p)return info;
    let h=daypartHour(info.hour,p);if(h==null)return info;if(info.half)h=(h+23)%24;return{time:`${pad(h)}:${pad(info.minute||0)}`,ambiguous:false,source:"clarified"};
  }
  function directClock(info){
    if(!info?.ambiguous)return info?.time?info:null;
    const hour=Number(info.hour),minute=Number(info.minute||0);
    if(!Number.isInteger(hour)||hour<1||hour>12||!Number.isInteger(minute)||minute<0||minute>59)return null;
    return{time:`${pad(hour)}:${pad(minute)}`,ambiguous:false,source:"direct-24h-slot"};
  }
  function parsePendingClock(text){
    const parsed=parseTime(text);if(parsed)return parsed;
    const match=normalize(text).match(/^(\d{1,2})(?:[:.]([0-5]?\d))?$/);if(!match)return null;
    const hour=Number(match[1]),minute=Number(match[2]||0);if(hour<0||hour>23)return null;
    return hour>=1&&hour<=12?{ambiguous:true,hour,minute,source:"short-clock"}:{time:`${pad(hour)}:${pad(minute)}`,ambiguous:false,source:"short-clock"};
  }
  function parsePendingDate(text){
    const parsed=parseDate(text)||parseRelativeDateTime(text);if(parsed)return parsed;
    const match=normalize(text).match(/^(\d{1,2})$/);if(!match)return null;
    const day=Number(match[1]);return day>=24&&day<=31?parseDate(`tanggal ${day}`):null;
  }
  function ambiguousShortSlot(text,needs){
    const match=normalize(text).match(/^(\d{1,2})$/);if(!match)return false;
    const value=Number(match[1]);return value>=1&&value<=23&&needs.includes("date")&&(needs.includes("time")||needs.includes("time_choice"));
  }
  function nextOccurrenceDate(time,nowMs=Date.now()){
    const match=/^(\d{2}):(\d{2})$/.exec(String(time||""));if(!match)return today();
    const now=new Date(Number(nowMs));if(Number.isNaN(now.getTime()))return today();
    const target=new Date(now.getTime());target.setHours(Number(match[1]),Number(match[2]),0,0);
    if(target.getTime()<=now.getTime())target.setDate(target.getDate()+1);
    return localISO(target);
  }
  function parseLead(text){const n=normalize(text);if(/\b(tepat waktu|pas waktunya|saat mulai)\b/.test(n))return 0;if(/\b(sehari|1\s*hari|satu hari)\s+(?:sebelum|sebelumnya)\b/.test(n))return 1440;if(/\b(setengah jam|30\s*menit)\s+(?:sebelum|sebelumnya)\b/.test(n))return 30;let m=n.match(/\b(\d{1,3})\s*menit\s+(?:sebelum|sebelumnya)\b/);if(m)return Math.min(10080,+m[1]);m=n.match(/\b(\d{1,2})\s*jam\s+(?:sebelum|sebelumnya)\b/);if(m)return Math.min(10080,+m[1]*60);return null;}
  function parseNote(text){const m=String(text||"").match(/\b(?:keterangan|catatan|note)\s*[:=-]?\s*(.+)$/i);return m?.[1]?.trim().slice(0,1200)||"";}
  function stripTitle(text){
    let s=String(text||"").normalize("NFKC");
    s=s.replace(/\b(?:fifi\s+)?(?:tolong\s+)?(?:buat|bikin|tambah|tambahkan|catat|simpan|atur|jadwalkan|agendakan|pasang|set|setel|masukkan|masukin|adakan|schedule)\s+(?:sebuah\s+)?(?:agenda|jadwal|kegiatan|kalender|calendar|reminder|pengingat|alarm)\b/gi," ");
    s=s.replace(/^\s*(?:fifi\s+)?(?:tolong\s+)?(?:atur|jadwalkan|agendakan|pasang|set|setel|masukkan|masukin|adakan|schedule|buat|bikin|tambah|tambahkan|catat|simpan)\s+/i," ");
    s=s.replace(/\s+ke\s+(?:kalender|calendar)\b/gi," ");
    s=s.replace(/\b(?:fifi\s+)?(?:tolong\s+)?ingatkan(?:\s+(?:aku|saya|gue|gw|kami))?(?:\s+untuk)?\b/gi," ");
    s=s.replace(/\b(?:reminder|pengingat|alarm)\b/gi," ");
    s=s.replace(/\b(?:hari ini|besok|lusa|kemarin|minggu ini|minggu depan|bulan ini|bulan depan)\b/gi," ");
    s=s.replace(/\b(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu|ahad)(?:\s+depan)?\b/gi," ");
    s=s.replace(/\b(?:tanggal|tgl)\s+\d{1,2}\b/gi," ");
    s=s.replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]20\d{2})?\b/g," ");
    s=s.replace(/\b\d{1,2}\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+20\d{2})?\b/gi," ");
    s=s.replace(/\b(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{1,2})?(?:\s+(?:pagi|siang|sore|malam))?\b/gi," ");
    s=s.replace(/\bsetengah\s+\d{1,2}(?:\s+(?:pagi|siang|sore|malam))?\b/gi," ");
    s=s.replace(/\b\d{1,2}[:.]\d{2}\b/g," ");
    s=s.replace(/\b\d{1,2}\s+(?:pagi|siang|sore|malam)\b/gi," ");
    s=s.replace(/\b(?:tepat waktu|pas waktunya|\d+\s*(?:menit|jam|hari)\s+sebelumnya?|setengah jam\s+sebelumnya?)\b/gi," ");
    s=s.replace(/\b(?:setengah|seperempat|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|lima\s+belas|tiga\s+puluh|\d{1,4}(?:[.,]\d+)?)\s*(?:menit|jam|hari)\s+lagi\b/gi," ");
    s=s.replace(/\b(?:sepanjang hari|all day|cukup tanggal(?:nya)?(?: aja| saja)?)\b/gi," ");
    s=s.replace(/\b(?:keterangan|catatan|note)\s*[:=-]?\s*.+$/gi," ");
    return s.replace(/^\s*(?:untuk|buat)\s+/i,"").replace(/^[\s,:;-]+|[\s,:;-]+$/g,"").replace(/\s+/g," ").trim().slice(0,160);
  }

  function classifyWrite(text){
    const n=normalize(text);
    if(NON_MUTATION_SCHEDULING_RE.test(n)&&!(/\btolong\b/.test(n)&&SCHEDULING_ACTION_RE.test(n)))return"";
    if(/\balarm\b/.test(n)&&SCHEDULING_ACTION_RE.test(n))return"alarm";
    if(/\bingatkan\b/.test(n))return"reminder";
    if(REMINDER_OBJECT_RE.test(n)&&SCHEDULING_ACTION_RE.test(n))return"reminder";
    if(AGENDA_OBJECT_RE.test(n)&&SCHEDULING_ACTION_RE.test(n))return"agenda";
    return"";
  }
  function shouldHandle(text,plan=null){if(plan?.mode==="HOW_TO"||plan?.mode==="READ")return false;return Boolean(classifyWrite(text));}
  function allDayCue(text){return /\b(sepanjang hari|all day|cukup tanggal(?:nya)?(?: aja| saja)?|tanpa jam)\b/.test(normalize(text));}
  function draftNeeds(d){const needs=[];if(!d.title)needs.push("title");if(!d.date)needs.push("date");if(["reminder","alarm"].includes(d.kind)&&!d.start_time)needs.push("time");if(d.kind==="agenda"&&!d.start_time&&!d.all_day_explicit)needs.push("time_choice");return needs;}
  function kindLabel(kind){return kind==="alarm"?"Alarm":kind==="reminder"?"Reminder":"Agenda";}
  function preview(d){const lines=["Okii, Fifi tangkap begini yaa:",`${kindLabel(d.kind)}: ${d.title}`,`Tanggal: ${dateLabel(d.date)}`];if(d.start_time)lines.push(`Jam: ${d.start_time}`);else lines.push("Waktu: Sepanjang hari");if(["reminder","alarm"].includes(d.kind))lines.push(`Ingatkan: ${d.alarm_lead_minutes===0?"tepat pada waktunya":d.alarm_lead_minutes===1440?"1 hari sebelumnya":d.alarm_lead_minutes%60===0?`${d.alarm_lead_minutes/60} jam sebelumnya`:`${d.alarm_lead_minutes} menit sebelumnya`}`);if(d.note)lines.push(`Keterangan: ${d.note}`);lines.push("Simpan?");return lines.join("\n");}
  function refreshPendingMeta(){if(pending)pending.missing_slots=draftNeeds(pending.draft);return pending;}
  function questionFor(){if(!pending)return"Data agenda belum lengkap.";if(pending.timeAmbiguity)return`Jam ${pending.timeAmbiguity.hour}${pending.timeAmbiguity.minute?`:${pad(pending.timeAmbiguity.minute)}`:""} itu pagi atau malam?`;const needs=draftNeeds(pending.draft);if(needs.includes("title"))return ["reminder","alarm"].includes(pending.draft.kind)?"Mau diberi label apa?":"Judul agendanya apa?";if(needs.includes("date")&&(needs.includes("time")||needs.includes("time_choice")))return"Kapan dijadwalkan? Contoh: hari ini jam 13.00, besok jam 7, atau 10 menit lagi.";if(needs.includes("date"))return"Tanggal berapaa?";if(needs.includes("time"))return"Jam berapaa?";if(needs.includes("time_choice"))return"Jam tertentu atau cukup sebagai agenda sepanjang hari?";return preview(pending.draft);}

  function parseCommand(text,{now_ms=Date.now()}={}){
    const kind=classifyWrite(text);if(!kind)return null;
    const relative=parseRelativeDateTime(text,now_ms),dateInfo=relative||parseDate(text),timeInfo=relative?{time:relative.time,ambiguous:false,source:relative.source}:parseTime(text),lead=parseLead(text);
    const parsedTitle=stripTitle(text),title=parsedTitle||(kind==="alarm"?"Alarm":""),note=parseNote(text);
    const draft={kind,schedule_type:kind==="agenda"?"event":kind,title,note,date:dateInfo?.date||"",start_time:timeInfo?.time||"",end_time:"",alarm_enabled:kind!=="agenda",alarm_lead_minutes:lead==null?0:lead,all_day_explicit:kind==="agenda"&&allDayCue(text),timezone:relative?.timezone||timezone(),relative_offset_minutes:relative?.offset_minutes||null};
    return{kind,draft,timeAmbiguity:timeInfo?.ambiguous?timeInfo:null,needs:draftNeeds(draft)};
  }

  function start(text,options={}){
    const nowMs=Number(options?.now_ms)||Date.now(),command=parseCommand(text,{now_ms:nowMs});if(!command)return null;const {kind}=command,draft={...command.draft,mutation_id:mutationId(kind)};
    if(!draft.title&&kind==="reminder"&&draft.relative_offset_minutes)draft.title="Pengingat";
    let timeAmbiguity=command.timeAmbiguity;
    if(timeAmbiguity&&draft.date){const resolved=directClock(timeAmbiguity);if(resolved?.time){draft.start_time=resolved.time;timeAmbiguity=null;}}
    const at=Date.now();pending={draft,timeAmbiguity,createdAt:at,lastTouched:at,status:"clarify",account_id:accountId(),action_session_id:`cal-${at}-${Math.random().toString(16).slice(2)}`,source_text:String(text||"").slice(0,2000),original_context:{kind,schedule_type:draft.schedule_type,timezone:draft.timezone}};refreshPendingMeta();
    if(!pending.timeAmbiguity&&!draftNeeds(draft).length){pending.status="confirm";return{kind:"preview",reply:preview(draft),draft:{...draft}};}return{kind:"clarify",reply:questionFor()};
  }

  function continueDraft(text){
    if(!pending)return null;if(!pendingOwned()){clearPending();return{kind:"expired",reply:"Draft agenda/reminder tidak dilanjutkan karena sesi akun sudah berubah."};}if(isStale()){clearPending();return{kind:"expired",reply:"Draft agenda/reminder tadi sudah kedaluwarsa. Coba tulis ulang yaa."};}pending.lastTouched=Date.now();
    if(isCancel(text)){clearPending();return{kind:"cancelled",reply:"Okii, dibatalkan dan tidak ada agenda/reminder yang disimpan."};}
    if(pending.status==="confirm"&&isConfirm(text)){const d={...pending.draft};clearPending();return{kind:"confirm",tool:d.kind==="agenda"?"calendar.create_event":"reminder.create",draft:d};}
    if(pending.timeAmbiguity){const resolved=resolveAmbiguousTime(pending.timeAmbiguity,text);if(resolved?.time){pending.draft.start_time=resolved.time;pending.timeAmbiguity=null;}else return{kind:"clarify",reply:questionFor()};}
    let needs=draftNeeds(pending.draft);
    if(ambiguousShortSlot(text,needs))return{kind:"clarify",reply:`Angka ${normalize(text)} itu tanggal atau jam? Tulis “tanggal ${normalize(text)}” atau “jam ${normalize(text)}” yaa.`};
    const relative=parseRelativeDateTime(text),dateInfo=relative||parsePendingDate(text),timeInfo=relative?{time:relative.time,ambiguous:false,source:relative.source}:parsePendingClock(text);
    if(needs.includes("title")){const candidate=stripTitle(text)||String(text||"").trim();if(candidate&&!dateInfo&&!timeInfo)pending.draft.title=candidate.slice(0,160);}
    if(dateInfo?.date)pending.draft.date=dateInfo.date;
    needs=draftNeeds(pending.draft);
    if(needs.includes("time")||needs.includes("time_choice")){
      if(pending.draft.kind==="agenda"&&allDayCue(text))pending.draft.all_day_explicit=true;
      else if(timeInfo?.ambiguous){const resolved=directClock(timeInfo);if(resolved?.time)pending.draft.start_time=resolved.time;else{pending.timeAmbiguity=timeInfo;return{kind:"clarify",reply:questionFor()};}}
      else if(timeInfo?.time)pending.draft.start_time=timeInfo.time;
    }
    if(!pending.draft.date&&pending.draft.start_time)pending.draft.date=nextOccurrenceDate(pending.draft.start_time);
    const lead=parseLead(text);if(lead!=null)pending.draft.alarm_lead_minutes=lead;const note=parseNote(text);if(note)pending.draft.note=note;
    needs=draftNeeds(pending.draft);refreshPendingMeta();if(needs.length)return{kind:"clarify",reply:questionFor()};pending.status="confirm";return{kind:"preview",reply:preview(pending.draft),draft:{...pending.draft}};
  }

  function isPendingFollowUp(text){if(!pendingOwned())return false;if(isConfirm(text)||isCancel(text))return true;const n=normalize(text);if(pending.timeAmbiguity)return /\b(pagi|siang|sore|malam)\b/.test(n);const needs=draftNeeds(pending.draft),date=parsePendingDate(text),time=parsePendingClock(text)||parseRelativeDateTime(text),shortNumber=/^\d{1,2}$/.test(n)&&Number(n)>=1&&Number(n)<=31;if((needs.includes("date")||needs.includes("time")||needs.includes("time_choice"))&&(date||time||shortNumber||allDayCue(text)))return true;if(needs.includes("title"))return n.length>0&&n.length<=120;return pending.status==="confirm";}
  function resolveTemporalQuery(text){const range=parseRange(text);if(range)return{...range,kind:"range"};const date=parseDate(text);if(date?.date)return{start:date.date,end:date.date,label:dateLabel(date.date),kind:"date"};return null;}

  window.addEventListener?.("acms:session-change",clearPending);
  window.ACMSCompanionCalendarWrite=Object.freeze({version:VERSION,normalize,parseDate,parseTime,parseRelativeDateTime,parseCommand,parseLead,parseRange,resolveTemporalQuery,shouldHandle,start,continueDraft,hasPending,isPendingFollowUp,clearPending,getPending:()=>pending?JSON.parse(JSON.stringify(pending)):null});
})();
