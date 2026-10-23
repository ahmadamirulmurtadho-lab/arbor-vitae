const object=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const text=maxLength=>({type:'string',maxLength});
const id={type:'string',minLength:1,maxLength:120};
const page={offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:20}};
const date={type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$'};
const recurrence={anyOf:[{type:'null'},object({frequency:{enum:['daily','weekly','monthly']},interval:{type:'integer',minimum:1,maximum:365},until:date,weekdays:{type:'array',minItems:1,maxItems:7,uniqueItems:true,items:{type:'integer',minimum:0,maximum:6}}},['frequency'])]};
const event={title:text(160),note:text(4000),date,location:text(500),related_note_id:id,recurrence,time_zone:text(80),start_time:{type:'string',pattern:'^\\d{2}:\\d{2}$'},end_time:{type:'string',pattern:'^\\d{2}:\\d{2}$'},alarm_enabled:{type:'boolean'},alarm_lead_minutes:{type:'integer',minimum:0,maximum:10080},schedule_type:{enum:['event','reminder','alarm']}};
const note={title:text(100),content:text(1000),color:{enum:['blue','cyan','green','amber','rose','violet']},is_pinned:{type:'boolean'},sort_order:{type:'integer',minimum:0,maximum:1000000}};
const cap=(id,owner,method,write,inputSchema=object(),description='')=>({id,owner,method,write,inputSchema,description});
export const productivityCapabilities=Object.freeze([
 cap('neuroscribe_list','ArborNeuroScribe','readNotes',false,object({query:text(200),...page}),'List your own NeuroScribe notes without opening the editor. Device pairing and explicit result sharing remain required; encrypted server backup is never decrypted by the plugin.'),
 cap('neuroscribe_read','ArborNeuroScribe','readNotes',false,object({note_id:id},['note_id']),'Read one owned NeuroScribe note for explanation, review or question generation through the paired device.'),
 cap('consultations_read','ArborConsultations','read',false,object({persona:{enum:['fifi','fafa','ami']},...page},['persona']),'Read your own available Companion consultation messages, including health and finance discussions. Fafa is session-only. Device review and separate result sharing remain mandatory. Follow next_offset; unavailable history is never invented.'),
 cap('calendar_list','ACMSFocusCalendar','getEventsInRange',false,object({start:date,end:date,...page},['start','end']),'Read a bounded date range, search conflicts before scheduling. Dates use the account time zone, default Asia/Jakarta.'),
 cap('calendar_read','ACMSFocusCalendar','getEventById',false,object({event_id:id},['event_id']),'Read one owned calendar item.'),
 cap('calendar_create','ACMSFocusCalendar','createEventCanonical',true,object(event,['title','date']),'Create one native encrypted calendar item or daily/weekly/monthly series, including location and related note. Default time zone Asia/Jakarta. Recurring triggers cover the next seven days when the authorized browser syncs; delivery is best effort, not a precise OS alarm.'),
 cap('calendar_update','ACMSFocusCalendar','updateEventCanonical',true,object({event_id:id,...event},['event_id']),'Update one existing calendar item.'),
 cap('calendar_delete','ACMSFocusCalendar','deleteEventCanonical',true,object({event_id:id,confirm_delete:{const:true}},['event_id','confirm_delete']),'Delete exactly one item after explicit device review.'),
 cap('alarm_state','ACMSReminder','getState',false,object(),'Inspect notification permission, background push, last delivery error and current alarm. Web push is best effort, not a precise OS alarm.'),
 cap('alarm_list','ACMSFocusCalendar','getReminders',false,object(page),'Read native reminders and recurring occurrences in the next seven days. Follow next_offset.'),
 cap('alarm_history','ACMSFocusCalendar','getAlarmHistory',false,object(page),'Read recorded fired/stopped delivery state, with pagination. A fired flag does not prove that a notification was seen.'),
 cap('alarm_snooze','ACMSFocusCalendar','snoozeAlarm',true,object({event_id:id,minutes:{type:'integer',minimum:1,maximum:1440}},['event_id','minutes']),'Snooze an owned alarm or one recurring occurrence. Requires native device review; background delivery remains best effort.'),
 cap('alarm_set_sound','ACMSReminder','saveTone',true,object({tone_id:{enum:['standard','strong']}},['tone_id']),'Set this account device alarm tone using the native preference store.'),
 cap('alarm_create','ACMSFocusCalendar','createEventCanonical',true,object({...event,schedule_type:{const:'alarm'},alarm_enabled:{const:true}},['title','date','start_time','schedule_type','alarm_enabled']),'Create one native alarm. Push subscription remains a separate browser permission.'),
 cap('alarm_update','ACMSFocusCalendar','updateEventCanonical',true,object({event_id:id,...event},['event_id']),'Edit an owned alarm title/time or enable/disable it. Sound preferences remain device settings.'),
 cap('alarm_delete','ACMSFocusCalendar','deleteEventCanonical',true,object({event_id:id,confirm_delete:{const:true}},['event_id','confirm_delete']),'Delete one owned alarm after explicit device review.'),
 cap('alarm_complete','ACMSFocusCalendar','markAlarmStopped',true,object({event_id:id},['event_id']),'Mark one owned alarm stopped through the native calendar.'),
 cap('notes_list','ACMSFocusBoard','listNotes',false,object({query:text(200),...page}),'Search native notes by title/body. Default one record per response; follow next_offset. Legacy encrypted notes require the existing local key, which is never sent to GPT.'),
 cap('notes_read','ACMSFocusBoard','listNotes',false,object({note_id:id},['note_id']),'Read one owned note after explicit local review and separate result sharing.'),
 cap('notes_create','ACMSFocusBoard','createNoteCanonical',true,object(note,['content']),'Create one native note and verify persistence by readback.'),
 cap('notes_update','ACMSFocusBoard','updateNoteCanonical',true,object({note_id:id,...note},['note_id']),'Update or pin one owned native note with readback.'),
 cap('notes_append','ACMSFocusBoard','updateNoteCanonical',true,object({note_id:id,content:text(1000)},['note_id','content']),'Append text to one owned note. The native 1000-character limit applies to the final body.'),
 cap('notes_delete','ACMSFocusBoard','deleteNoteCanonical',true,object({note_id:id,confirm_delete:{const:true}},['note_id','confirm_delete']),'Delete one owned note after explicit device review.'),
 cap('focus_state','ACMSFocusPomodoro','getState',false,object(),'Read the native local focus timer. No fabricated history or cross-device timer synchronization.'),
 cap('focus_settings','ACMSFocusPomodoro','getSettings',false,object(),'Read actual focus and break durations.'),
 cap('focus_history','ACMSFocusPomodoro','getHistory',false,object(),'Read up to 200 actual locally completed focus/break phases for this account. Historical unowned timer storage is retained separately and never assigned to another user.'),
 cap('focus_configure','ACMSFocusPomodoro','configure',true,object({focusMinutes:{type:'integer',minimum:5,maximum:120},shortMinutes:{type:'integer',minimum:1,maximum:30},longMinutes:{type:'integer',minimum:5,maximum:60},sessionsBeforeLong:{type:'integer',minimum:1,maximum:8}}),'Configure native focus/break durations. Pauses the current timer and starts the selected phase duration again.'),
 cap('focus_start','ACMSFocusPomodoro','start',true,object(),'Start or resume the native timer on this paired device.'),
 cap('focus_pause','ACMSFocusPomodoro','pause',true,object(),'Pause the native local timer.'),
 cap('focus_stop','ACMSFocusPomodoro','reset',true,object({confirm_reset:{const:true}},['confirm_reset']),'Stop and reset the current native timer after device review. Does not delete notes.')
]);

export async function executeProductivityOperation(id,input={},runtime=globalThis){
 const capability=productivityCapabilities.find(item=>item.id===id),bridge=runtime.ACMS_APP_BRIDGE,owner=bridge?.getCurrentUser?.()?.id;
 if(!capability||!owner||bridge.isDemoMode?.())throw Error('Masuk dengan akun Arbor Vitae yang terhubung.');
 const target=runtime[capability.owner];
 if(typeof target?.[capability.method]!=='function')throw Error('Fungsi native belum tersedia di perangkat ini.');
 let result;
 if(id.startsWith('notes_')){
  if(['notes_list','notes_read','notes_append'].includes(id)){
   const notes=await runtime.ACMSFocusBoard.listNotes();
   if(id==='notes_append'){
    const note=notes.find(row=>row.id===input.note_id);if(!note)throw Error('Catatan tidak ditemukan.');
    result=await target[capability.method]({...input,content:note.content+'\n'+input.content});
   }else if(id==='notes_read'){const note=notes.find(row=>row.id===input.note_id);if(!note)throw Error('Catatan tidak ditemukan.');result={note};}
   else{const query=String(input.query||'').toLocaleLowerCase('id-ID'),rows=notes.filter(row=>!query||[row.title,row.content].some(value=>String(value).toLocaleLowerCase('id-ID').includes(query))),offset=input.offset||0,limit=input.limit||1;result={records:rows.slice(offset,offset+limit),next_offset:offset+limit<rows.length?offset+limit:null};}
  }else result=await target[capability.method](input);
 }else if(id==='calendar_read'||id==='alarm_complete'){result=await target[capability.method](input.event_id);if(!result)throw Error('Agenda/alarm tidak ditemukan untuk akun aktif.');}
 else if(id==='alarm_state'){const state=target.getState();result={permission:state.permission,enabled:state.enabled,active:!!state.activeAlert,selected_tone:state.selectedTone,background:{available:state.background?.available,subscribed:state.background?.subscribed,triggerCount:state.background?.triggerCount,lastSyncAt:state.background?.lastSyncAt,hasError:!!state.background?.lastError},precision:'best_effort_web_push'};}
 else if(id==='calendar_list'){const offset=input.offset||0,limit=input.limit||5,rows=await target[capability.method]({start:input.start,end:input.end,limit:limit+1,offset});result={records:rows.slice(0,limit),next_offset:rows.length>limit?offset+limit:null};}
 else if(id==='alarm_list'||id==='alarm_history'){const offset=input.offset||0,limit=input.limit||5,rows=await target[capability.method]({offset,limit:limit+1});result={records:rows.slice(0,limit),next_offset:rows.length>limit?offset+limit:null};}
 else if(id==='alarm_set_sound'){await target.saveTone(input.tone_id);result={selected_tone:target.getState().selectedTone};}
 else if(id==='calendar_create'||id==='alarm_create')result=await target[capability.method]({time_zone:'Asia/Jakarta',...input});
 else result=await target[capability.method](input);
 const safeEvent=row=>Object.fromEntries(['id','seriesId','date','title','note','location','relatedNoteId','startTime','endTime','alarmEnabled','alarmLeadMinutes','alarmAt','alarmFiredAt','alarmStoppedAt','recurrence','timeZone','decryption_failed','status'].filter(key=>row&&Object.hasOwn(row,key)).map(key=>[key,row[key]]));
 if(id==='calendar_read')result=safeEvent(result);
 if(id==='calendar_list')result.records=result.records.map(safeEvent);
 if(id==='alarm_list')result.records=result.records.map(safeEvent);
 if(owner!==bridge.getCurrentUser()?.id)throw Error('Akun berubah. Hasil tidak dibagikan.');
 return result??{state:runtime.ACMSFocusPomodoro?.getState?.()};
}
