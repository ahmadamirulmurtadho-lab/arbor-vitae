(()=>{
 'use strict';
 const failure=()=>Object.assign(Error('Jadwal berulang atau zona waktu tidak valid.'),{code:'INVALID_ARGUMENT'});
 const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
 function recurrence(value){
  if(value==null)return null;
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['frequency','interval','until','weekdays'].includes(key))||!['daily','weekly','monthly'].includes(value.frequency)||!Number.isInteger(value.interval??1)||(value.interval??1)<1||(value.interval??1)>365||value.until&&!validDate(value.until))throw failure();
  if(value.weekdays&&(!Array.isArray(value.weekdays)||value.weekdays.length<1||value.weekdays.length>7||value.weekdays.some(day=>!Number.isInteger(day)||day<0||day>6)||new Set(value.weekdays).size!==value.weekdays.length))throw failure();
  return {frequency:value.frequency,interval:value.interval??1,...(value.until?{until:value.until}:{}),...(value.weekdays?{weekdays:[...value.weekdays]}:{})};
 }
 function zonedInstant(date,time,zone){
  if(!validDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))throw failure();
  let formatter;try{formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}catch{throw failure();}
  const desired=Date.parse(date+'T'+time+':00Z');let instant=desired;
  const asUTC=at=>{const parts=Object.fromEntries(formatter.formatToParts(new Date(at)).map(part=>[part.type,part.value]));return Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute,+parts.second);};
  for(let attempt=0;attempt<3;attempt++)instant+=desired-asUTC(instant);
  if(asUTC(instant)!==desired)throw failure();
  return instant;
 }
 function expand(events,start,end){
  if(!validDate(start)||!validDate(end)||end<start||Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z')>366*86400000)throw failure();
  const out=[];
  for(const event of events){
   const repeat=recurrence(event.recurrence);
   if(!repeat){if(event.date>=start&&event.date<=end)out.push(event);continue;}
   const origin=Date.parse(event.date+'T00:00:00Z'),first=Math.max(origin,Date.parse(start+'T00:00:00Z')),last=Math.min(Date.parse(end+'T00:00:00Z'),repeat.until?Date.parse(repeat.until+'T00:00:00Z'):Infinity),originDate=new Date(origin);
   for(let at=first;at<=last;at+=86400000){
    const current=new Date(at),days=Math.round((at-origin)/86400000),months=(current.getUTCFullYear()-originDate.getUTCFullYear())*12+current.getUTCMonth()-originDate.getUTCMonth();
    const occurs=repeat.frequency==='daily'?days%repeat.interval===0:repeat.frequency==='weekly'?Math.floor(days/7)%repeat.interval===0&&(repeat.weekdays||[originDate.getUTCDay()]).includes(current.getUTCDay()):months%repeat.interval===0&&current.getUTCDate()===originDate.getUTCDate();
    if(!occurs)continue;
    const date=current.toISOString().slice(0,10),delivery=event.occurrences?.[date]||{};
    const alarmAt=delivery.snoozedUntil||(event.alarmEnabled&&event.startTime?zonedInstant(date,event.startTime,event.timeZone||'Asia/Jakarta')-(event.alarmLeadMinutes||0)*60000:null);
    out.push({...event,id:event.id+'@'+date,seriesId:event.id,date,alarmAt,alarmFiredAt:delivery.firedAt||null,alarmStoppedAt:delivery.stoppedAt||null});
    if(out.length>10000)throw Object.assign(Error('Batasi rentang kalender agar jadwal dapat dimuat.'),{code:'CALENDAR_RANGE_LIMIT'});
   }
  }
  return out;
 }
 window.ArborCalendarSchedule=Object.freeze({recurrence,zonedInstant,expand});
})();
