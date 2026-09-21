(() => {
  "use strict";

  const VERSION = "rc35l-r3c6-fast-exec-c2-comp-music-001-capability-unblock-arch-cleanup-001";
  const VALID_RISKS = new Set(["A","B","C","D"]);
  const VALID_CONFIRM = new Set(["none","explicit_command","execute_if_complete","preview_confirm","strong_confirm","high_risk_handoff"]);
  const VALID_DEMO = new Set(["READ_DEMO_RUNTIME","SANDBOX_WRITE","ALLOW_LOCAL","UI_ONLY","BLOCK"]);
  const VALID_STATUS = new Set(["active","ui_handoff","registered_high_risk","deferred"]);

  const defs = [
    // Runtime/read owners already active before R3C5.
    ["system.runtime_status","SYSTEM","READ","system.get_runtime_status","system_get_runtime_status","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionContext.getRuntimeStatus"],
    ["finance.active_period","FINANCE","READ","finance.get_active_period","finance_get_active_period","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionContext.getFinanceContext"],
    ["treasury.list","TREASURY","READ","finance.list_accounts","finance_list_accounts","A","none","READ_DEMO_RUNTIME","active","ACMS runtime state.accounts"],
    ["treasury.balance.read","TREASURY","READ","finance.get_account_balance","finance_get_account_balance","A","none","READ_DEMO_RUNTIME","active","ACMS runtime period metrics"],
    ["finance.summary","FINANCE","READ","finance.get_summary","finance_get_summary","A","none","READ_DEMO_RUNTIME","active","ACMS runtime finance snapshot"],
    ["transaction.search","TRANSACTION","READ","finance.search_transactions","finance_search_transactions","A","none","READ_DEMO_RUNTIME","active","ACMS runtime transactions"],
    ["transaction.type_summary","TRANSACTION","READ","finance.get_transaction_type_summary","finance_get_transaction_type_summary","A","none","READ_DEMO_RUNTIME","active","ACMS runtime transactions"],
    ["finance.largest_expenses","FINANCE","READ","finance.get_largest_expenses","finance_get_largest_expenses","A","none","READ_DEMO_RUNTIME","active","ACMS runtime transactions"],
    ["cashflow.read","CASHFLOW","READ","finance.get_cashflow_summary","finance_get_cashflow_summary","A","none","READ_DEMO_RUNTIME","active","ACMSDashboardHotfix7H"],
    ["equity.read","EQUITY","READ","finance.get_equity_summary","finance_get_equity_summary","A","none","READ_DEMO_RUNTIME","active","ACMSDashboardHotfix7I"],
    ["finance.query","FINANCE","READ","finance.query","finance_query","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionFinanceQuery"],
    ["finance.planning.read","FINANCE","READ","finance.get_planning","finance_get_planning","A","none","READ_DEMO_RUNTIME","active","ACMS_FINANCE_PLANNING.getPlanningSnapshot"],
    ["page.context","NAVIGATION","READ","page.get_context","page_get_context","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionPageContext"],
    ["chart.current_context","CHART","READ","chart.get_current_context","chart_get_current_context","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionPageContext"],
    ["chart.analyze_current","CHART","ANALYZE","chart.analyze_current","chart_analyze_current","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionPageContext"],
    ["chart.model","CHART","READ","chart.get_model","chart_get_model","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionPageContext"],
    ["chart.analyze","CHART","ANALYZE","chart.analyze","chart_analyze","A","none","READ_DEMO_RUNTIME","active","ACMSCompanionPageContext"],
    ["calendar.read_date","CALENDAR","READ","calendar.get_events_for_date","calendar_get_events_for_date","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["calendar.read_range","CALENDAR","READ","calendar.get_events_in_range","calendar_get_events_in_range","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["calendar.upcoming","CALENDAR","READ","calendar.get_upcoming","calendar_get_upcoming","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["calendar.event.read","CALENDAR","READ","calendar.get_event_by_id","calendar_get_event_by_id","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["reminder.state","REMINDER","READ","reminder.get_state","reminder_get_state","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["reminder.pending","REMINDER","READ","reminder.get_pending","reminder_get_pending","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["reminder.created","REMINDER","READ","reminder.get_created","reminder_get_created","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["reminder.read_date","REMINDER","READ","reminder.get_for_date","reminder_get_for_date","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["reminder.read_range","REMINDER","READ","reminder.get_in_range","reminder_get_in_range","A","none","READ_DEMO_RUNTIME","active","ACMSFocusCalendar"],
    ["pomodoro.state","POMODORO","READ","pomodoro.get_state","pomodoro_get_state","A","none","ALLOW_LOCAL","active","ACMSFocusPomodoro"],
    ["pomodoro.settings","POMODORO","READ","pomodoro.get_settings","pomodoro_get_settings","A","none","ALLOW_LOCAL","active","ACMSFocusPomodoro"],
    ["navigation.companion","NAVIGATION","ACTION","navigation.open_companion_app","navigation_open_companion_app","B","explicit_command","ALLOW_LOCAL","active","ACMS Companion Phone"],
    ["navigation.acms_tab","NAVIGATION","ACTION","navigation.open_acms_tab","navigation_open_acms_tab","B","explicit_command","ALLOW_LOCAL","active","ACMS_APP_BRIDGE.setTab"],
    ["music.state","MUSIC","READ","music.get_state","music_get_state","A","none","ALLOW_LOCAL","active","ACMS_MUSIC.getState"],
    ["music.enabled.set","MUSIC","ACTION","music.set_enabled","music_set_enabled","B","explicit_command","ALLOW_LOCAL","active","ACMS_MUSIC.setEnabled"],

    // Existing write capabilities, now governed centrally.
    ["transaction.create","TRANSACTION","CREATE","transaction.create","transaction_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.createTransactionCanonical"],
    ["treasury.create","TREASURY","CREATE","treasury.create","treasury_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.createTreasuryCanonical"],
    ["balance.opening.set","BALANCE","UPDATE","balance.set_opening","balance_set_opening","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.setOpeningBalanceCanonical"],
    ["balance.actual.set","BALANCE","UPDATE","balance.set_actual","balance_set_actual","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.setActualBalanceCanonical"],
    ["finance.planning.set","FINANCE","UPDATE","finance.planning.set","finance_planning_set","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_FINANCE_PLANNING.savePlan"],
    ["calendar.create","CALENDAR","CREATE","calendar.create_event","calendar_create_event","C","execute_if_complete","SANDBOX_WRITE","active","ACMSFocusCalendar.createEventCanonical"],
    ["reminder.create","REMINDER","CREATE","reminder.create","reminder_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMSFocusCalendar.createEventCanonical"],

    // R3C5 executable adapters.
    ["category.list","CATEGORY","READ","category.list","category_list","A","none","READ_DEMO_RUNTIME","active","ACMS_APP_BRIDGE.getCategorySnapshot"],
    ["category.create","CATEGORY","CREATE","category.create","category_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.createCategoryCanonical"],
    ["recurring.list","RECURRING","READ","recurring.list","recurring_list","A","none","READ_DEMO_RUNTIME","active","ACMS_APP_BRIDGE.getRecurringSnapshot"],
    ["recurring.create","RECURRING","CREATE","recurring.create","recurring_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.createRecurringCanonical"],
    ["investment.valuation.create","INVESTMENT","CREATE","investment.valuation.create","investment_valuation_create","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_V13.createInvestmentValuationCanonical"],
    ["pomodoro.start","POMODORO","ACTION","pomodoro.start","pomodoro_start","B","explicit_command","ALLOW_LOCAL","active","ACMSFocusPomodoro.start"],
    ["pomodoro.pause","POMODORO","ACTION","pomodoro.pause","pomodoro_pause","B","explicit_command","ALLOW_LOCAL","active","ACMSFocusPomodoro.pause"],
    ["pomodoro.reset","POMODORO","ACTION","pomodoro.reset","pomodoro_reset","C","execute_if_complete","ALLOW_LOCAL","active","ACMSFocusPomodoro.reset"],
    ["focus.note.list","FOCUS","READ","focus.note.list","focus_note_list","A","none","BLOCK","active","ACMSFocusBoard.listNotes"],
    ["focus.note.create","FOCUS","CREATE","focus.note.create","focus_note_create","C","execute_if_complete","BLOCK","active","ACMSFocusBoard.createNoteCanonical"],
    ["report.export_xlsx","REPORT","EXPORT","report.export_xlsx","report_export_xlsx","B","explicit_command","READ_DEMO_RUNTIME","active","ACMS_APP_BRIDGE.exportTransactionsXlsxCanonical"],

    // Smart UI handoff: understood, but no hidden DOM mutation.
    ["personalization.theme","PERSONALIZATION","UPDATE",null,null,"C","high_risk_handoff","UI_ONLY","ui_handoff","Pengaturan > Personalisasi Treasury"],
    ["personalization.anime","PERSONALIZATION","UPDATE",null,null,"C","high_risk_handoff","UI_ONLY","ui_handoff","Pengaturan > Anime Experience"],
    ["personalization.background","PERSONALIZATION","UPDATE",null,null,"C","high_risk_handoff","UI_ONLY","ui_handoff","Pengaturan > Latar/Background"],
    ["personalization.identity","PERSONALIZATION","UPDATE",null,null,"C","high_risk_handoff","UI_ONLY","ui_handoff","Pengaturan > Identitas & Tampilan"],
    // R3C6 reversible / controlled mutations. Risk-D uses a strong second confirmation enforced centrally.
    ["transaction.update","TRANSACTION","UPDATE","transaction.update","transaction_update","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.updateTransactionCanonical"],
    ["transaction.delete","TRANSACTION","DELETE","transaction.delete","transaction_delete","D","strong_confirm","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.deleteTransactionCanonical"],
    ["treasury.update","TREASURY","UPDATE","treasury.update","treasury_update","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.updateTreasuryCanonical"],
    ["treasury.set_active","TREASURY","UPDATE","treasury.set_active","treasury_set_active","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.setTreasuryActiveCanonical"],
    ["category.update","CATEGORY","UPDATE","category.update","category_update","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.updateCategoryCanonical"],
    ["category.set_active","CATEGORY","UPDATE","category.set_active","category_set_active","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.setCategoryActiveCanonical"],
    ["category.delete","CATEGORY","DELETE","category.delete","category_delete","D","strong_confirm","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.deleteCategoryCanonical"],
    ["recurring.update","RECURRING","UPDATE","recurring.update","recurring_update","C","execute_if_complete","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.updateRecurringCanonical"],
    ["recurring.delete","RECURRING","DELETE","recurring.delete","recurring_delete","D","strong_confirm","SANDBOX_WRITE","active","ACMS_APP_BRIDGE.deleteRecurringCanonical"],
    ["calendar.update","CALENDAR","UPDATE","calendar.update","calendar_update","C","execute_if_complete","SANDBOX_WRITE","active","ACMSFocusCalendar.updateEventCanonical"],
    ["calendar.delete","CALENDAR","DELETE","calendar.delete","calendar_delete","D","strong_confirm","SANDBOX_WRITE","active","ACMSFocusCalendar.deleteEventCanonical"],
    ["focus.note.update","FOCUS","UPDATE","focus.note.update","focus_note_update","C","execute_if_complete","BLOCK","active","ACMSFocusBoard.updateNoteCanonical"],
    ["focus.note.delete","FOCUS","DELETE","focus.note.delete","focus_note_delete","D","strong_confirm","BLOCK","active","ACMSFocusBoard.deleteNoteCanonical"],
    ["period.finalize","PERIOD","FINALIZE","period.finalize","period_finalize","D","strong_confirm","BLOCK","active","ACMS_V13.finalizePeriodCanonical"],
    ["period.reopen","PERIOD","REOPEN","period.reopen","period_reopen","D","strong_confirm","BLOCK","active","ACMS_V13.reopenPeriodCanonical"],
    ["undo.last","SYSTEM","UPDATE","undo.last","undo_last","C","execute_if_complete","ALLOW_LOCAL","active","ACMSCompanionUndoJournal + typed canonical restore"],

    // Irreversible / externally destructive actions remain handoff-only.
    ["treasury.delete","TREASURY","DELETE",null,null,"D","high_risk_handoff","BLOCK","registered_high_risk","Pengaturan > Treasury"],
    ["period.delete","PERIOD","DELETE",null,null,"D","high_risk_handoff","BLOCK","registered_high_risk","Laporan > Hapus Periode"],
    ["app.reset","SYSTEM","DELETE",null,null,"D","high_risk_handoff","BLOCK","registered_high_risk","Pengaturan > Reset ACMS"]
  ];

  const records = defs.map(([id,domain,operation,tool,providerAlias,riskLevel,confirmationPolicy,demoPolicy,status,canonicalOwner]) => Object.freeze({
    id, domain, operation, tool, providerAlias, riskLevel, confirmationPolicy, demoPolicy, status, canonicalOwner
  }));
  const byId = new Map(records.map(x => [x.id,x]));
  const byTool = new Map(records.filter(x=>x.tool).map(x => [x.tool,x]));
  const providerMap = Object.freeze(Object.fromEntries(records.filter(x=>x.tool&&x.providerAlias).map(x=>[x.providerAlias,x.tool])));

  function all(){ return records.slice(); }
  function get(id){ return byId.get(String(id||"")) || null; }
  function getByTool(tool){ return byTool.get(String(tool||"")) || null; }
  function providerToCanonical(){ return {...providerMap}; }
  function canonicalTools(){ return new Set(byTool.keys()); }
  function isMutation(cap){ return Boolean(cap && ["CREATE","UPDATE","DELETE","FINALIZE","REOPEN"].includes(cap.operation)); }
  function requiresConfirmation(cap){ return Boolean(cap && ["preview_confirm","strong_confirm","high_risk_handoff"].includes(cap.confirmationPolicy)); }
  function executionPolicy(tool,{demo=false,confirmed=false,strongConfirmed=false}={}){
    const cap=getByTool(tool);
    if(!cap)return{allowed:false,code:"TOOL_NOT_ALLOWED",capability:null};
    if(cap.status!=="active")return{allowed:false,code:"UNAVAILABLE",capability:cap};
    if(demo && cap.demoPolicy==="BLOCK")return{allowed:false,code:"DEMO_RESTRICTION",capability:cap};
    if(demo && cap.demoPolicy==="UI_ONLY")return{allowed:false,code:"DEMO_RESTRICTION",capability:cap};
    if(requiresConfirmation(cap) && !confirmed)return{allowed:false,code:"CONFIRMATION_REQUIRED",capability:cap};
    if(cap.confirmationPolicy==="strong_confirm" && !strongConfirmed)return{allowed:false,code:"STRONG_CONFIRMATION_REQUIRED",capability:cap};
    return{allowed:true,code:null,capability:cap};
  }
  function userSummary(){
    const active=records.filter(x=>x.status==="active");
    const domains=[...new Set(active.map(x=>x.domain))];
    const mutations=active.filter(isMutation).map(x=>x.id);
    return Object.freeze({version:VERSION,active_count:active.length,domains:Object.freeze(domains),active_mutations:Object.freeze(mutations)});
  }
  function integrity(){
    const errors=[];
    const seenId=new Set(), seenTool=new Set(), seenProvider=new Set();
    for(const cap of records){
      if(seenId.has(cap.id))errors.push(`duplicate_id:${cap.id}`);seenId.add(cap.id);
      if(!VALID_RISKS.has(cap.riskLevel))errors.push(`invalid_risk:${cap.id}`);
      if(!VALID_CONFIRM.has(cap.confirmationPolicy))errors.push(`invalid_confirmation:${cap.id}`);
      if(!VALID_DEMO.has(cap.demoPolicy))errors.push(`invalid_demo:${cap.id}`);
      if(!VALID_STATUS.has(cap.status))errors.push(`invalid_status:${cap.id}`);
      if(cap.status==="active"&&!cap.canonicalOwner)errors.push(`missing_owner:${cap.id}`);
      if(cap.tool){if(seenTool.has(cap.tool))errors.push(`duplicate_tool:${cap.tool}`);seenTool.add(cap.tool);}
      if(cap.providerAlias){if(seenProvider.has(cap.providerAlias))errors.push(`duplicate_provider:${cap.providerAlias}`);seenProvider.add(cap.providerAlias);}
      if(isMutation(cap)&&cap.riskLevel==="A")errors.push(`mutation_risk_a:${cap.id}`);
      if(isMutation(cap)&&cap.confirmationPolicy==="none")errors.push(`mutation_without_gate:${cap.id}`);
    }
    return Object.freeze({ok:errors.length===0,errors:Object.freeze(errors),capability_count:records.length,tool_count:seenTool.size});
  }

  window.ACMSCompanionCapabilityRegistry = Object.freeze({
    version:VERSION, all, get, getByTool, providerToCanonical, canonicalTools, isMutation, requiresConfirmation, executionPolicy, userSummary, integrity
  });
})();
