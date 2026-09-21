(() => {
  "use strict";

  const VERSION = "finance-planning-003";
  const TABLE = "acms_treasury_plans";
  const ADJUSTMENT_TABLE = "acms_treasury_budget_adjustments";
  const CALCULATION_POLICY = Object.freeze({
    budgetConsumption: "expense_only",
    potentialIncomeAffectsBudget: false,
    potentialIncomeAffectsFundingReconciliation: true,
    fundingGapBasis: "remaining_budget_vs_display_balance_plus_potential_income",
    carryForward: "nearest_prior_plan_virtual_until_saved",
    originalBudgetImmutableByReconciliation: true,
    effectiveBudget: "original_plus_target_period_adjustments",
    deficitNotification: "event_driven_in_app",
    dynamicBudgetPersistence: "derived_only",
    remainingDays: "inclusive_period_days"
  });

  const planCache = new Map();
  const modeOverrides = new Map();
  let adjustmentRows = [];
  let loadingKey = "";
  let adjustmentLoadingKey = "";
  let unavailable = false;
  let adjustmentUnavailable = false;
  let planningEditorAccountId = "";
  let reconciliationAccountId = "";

  const bridge = () => window.ACMS_APP_BRIDGE;
  const privacyReady = () => Boolean(window.ACMS_PRIVACY?.isUnlocked?.());
  const snapshot = () => bridge()?.getSnapshot?.() || {};
  const money = (value) => bridge()?.formatMoney?.(Number(value || 0)) || new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value||0));
  const cleanNumber = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const cleanSignedNumber = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g,(ch)=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#039;",'"':"&quot;"}[ch]));
  const hasOwn = (object,key) => Object.prototype.hasOwnProperty.call(object || {},key);

  function key(accountId, periodStart){ return `${accountId}|${periodStart}`; }
  function period(){ return snapshot().period || null; }
  function addDaysISO(iso,days){
    const d=new Date(`${iso}T00:00:00Z`);
    if(Number.isNaN(d.getTime()))return "";
    d.setUTCDate(d.getUTCDate()+Number(days||0));
    return d.toISOString().slice(0,10);
  }
  function formatPeriodLabel(start,end){
    if(!start)return "Periode";
    return end?`${start} s.d. ${end}`:start;
  }
  function periodByStart(start){
    return (snapshot().periods||[]).find((item)=>String(item?.start||item?.period_start||"")===String(start||"")) || null;
  }
  function nextPeriodTarget(){
    const p=period();if(!p?.start||!p?.end)return null;
    const later=(snapshot().periods||[])
      .map((item)=>({start:String(item?.start||item?.period_start||""),end:String(item?.end||item?.period_end||"")}))
      .filter((item)=>item.start>p.start)
      .sort((a,b)=>a.start.localeCompare(b.start))[0];
    if(later)return later;
    return {start:addDaysISO(p.end,1),end:"",derived:true};
  }
  function targetPeriodOptions(){
    const p=period(),next=nextPeriodTarget(),rows=[];
    if(p?.start)rows.push({start:p.start,end:p.end,label:`Periode berjalan · ${formatPeriodLabel(p.start,p.end)}`,current:true});
    if(next?.start&&next.start!==p?.start)rows.push({start:next.start,end:next.end,label:`Periode berikutnya · ${formatPeriodLabel(next.start,next.end)}`,current:false,derived:Boolean(next.derived)});
    return rows;
  }
  function accountMode(account){
    return modeOverrides.get(String(account?.id||"")) || String(account?.planning_mode||"non_budget");
  }
  function getPlan(accountId, periodStart=period()?.start){
    if(!periodStart)return null;
    if(!privacyReady()&&!bridge()?.isDemoMode?.())return null;
    return planCache.get(key(accountId,periodStart)) || null;
  }
  function daysInclusive(start,end){
    const a=new Date(`${start}T00:00:00Z`),b=new Date(`${end}T00:00:00Z`);
    if(Number.isNaN(a.getTime())||Number.isNaN(b.getTime()))return 0;
    return Math.max(0,Math.floor((b-a)/86400000)+1);
  }
  function remainingDays(p){
    if(!p?.start||!p?.end)return 0;
    const today=String(bridge()?.getNetworkDateISO?.()||new Date().toISOString().slice(0,10));
    if(today>p.end)return 0;
    const from=today<p.start?p.start:today;
    return daysInclusive(from,p.end);
  }
  function spentForAccount(accountId,p){
    return (snapshot().transactions||[]).reduce((sum,tx)=>{
      if(tx?.transaction_type!=="expense")return sum;
      if(String(tx?.from_account_id||"")!==String(accountId))return sum;
      const d=String(tx?.transaction_date||"");
      if(d<p.start||d>p.end)return sum;
      const amount=Number(tx?.amount||0);
      return sum+(Number.isFinite(amount)?amount:0);
    },0);
  }
  function runtimeMetric(accountId){
    try{
      const finance=bridge()?.getCompanionFinanceSnapshot?.();
      return finance?.summary?.metrics?.find?.((item)=>String(item?.account?.id||"")===String(accountId)) || null;
    }catch{return null;}
  }
  function adjustmentsFor(accountId,targetStart){
    return adjustmentRows.filter((row)=>String(row?.account_id||"")===String(accountId||"")&&String(row?.target_period_start||"")===String(targetStart||""));
  }
  function adjustmentTotalFor(accountId,targetStart){
    return adjustmentsFor(accountId,targetStart).reduce((sum,row)=>sum+Number(row?.adjustment_amount||0),0);
  }
  function baseBudgetFor(accountId,targetStart){
    const targetPlan=getPlan(accountId,targetStart);
    if(targetPlan?.budget_is_set)return Number(targetPlan.budget_amount||0);
    const current=period();
    if(targetStart===current?.start)return null;
    const activePlan=getPlan(accountId,current?.start);
    return activePlan?.budget_is_set?Number(activePlan.budget_amount||0):null;
  }
  function metrics(account){
    const p=period(),plan=getPlan(account.id,p?.start),mode=accountMode(account);
    const budgetSet=mode==="budget" && Boolean(plan?.budget_is_set);
    const originalBudget=budgetSet?Number(plan?.budget_amount||0):null;
    const adjustmentTotal=budgetSet?adjustmentTotalFor(account.id,p?.start):0;
    const effectiveBudget=budgetSet?Math.max(0,Number(originalBudget||0)+adjustmentTotal):null;
    const budget=originalBudget;
    const spent=p?spentForAccount(account.id,p):0;
    const remaining=budgetSet?effectiveBudget-spent:null;
    const days=p?remainingDays(p):0;
    const daily=budgetSet&&days>0?remaining/days:null;
    const potentialSet=Boolean(plan?.potential_income_is_set);
    const potentialIncome=potentialSet?Number(plan?.potential_income_amount||0):null;
    const runtime=runtimeMetric(account.id);
    const displayBalance=runtime?(runtime.actual!==null&&runtime.actual!==undefined?Number(runtime.actual||0):Number(runtime.theoretical||0)):0;
    const reconciliationDifference=runtime?.difference===null||runtime?.difference===undefined?null:Number(runtime.difference||0);
    const fundingNeed=budgetSet?Math.max(0,Number(remaining||0)):null;
    const expectedCoverage=displayBalance+(potentialSet?Number(potentialIncome||0):0);
    const fundingDifference=budgetSet?expectedCoverage-fundingNeed:null;
    const fundingGap=budgetSet?Math.max(0,-fundingDifference):null;
    const fundingBuffer=budgetSet?Math.max(0,fundingDifference):null;
    return {
      mode,budgetSet,budget,originalBudget,adjustmentTotal,effectiveBudget,spent,remaining,days,daily,
      potentialSet,potentialIncome,displayBalance,expectedCoverage,
      fundingNeed,fundingDifference,fundingGap,fundingBuffer,
      reconciliationDifference,
      carriedFrom:plan?.__carried_from||null,
      carried:Boolean(plan?.__carried_from),
      adjustmentCount:adjustmentsFor(account.id,p?.start).length
    };
  }

  async function loadPlans(){
    const b=bridge(),p=period(),accounts=snapshot().accounts||[];
    if(!b?.restRequest||!p?.start)return;
    if(!privacyReady()&&!b.isDemoMode?.()){
      for(const account of accounts)planCache.delete(key(account.id,p.start));
      return;
    }
    const loadId=`${p.start}:${accounts.length}`;
    if(loadingKey===loadId)return;
    loadingKey=loadId;
    try{
      const {data}=await b.restRequest(TABLE,{query:{select:"*",period_start:`lte.${p.start}`,order:"period_start.desc"}});
      const rows=Array.isArray(data)?data:[];
      const byAccount=new Map();
      for(const row of rows){
        const accountId=String(row?.account_id||"");
        if(!accountId||byAccount.has(accountId))continue;
        byAccount.set(accountId,row);
      }
      for(const account of accounts){
        const cacheKey=key(account.id,p.start);
        const row=byAccount.get(String(account.id));
        if(!row){planCache.delete(cacheKey);continue;}
        if(String(row.period_start)===String(p.start)){
          planCache.set(cacheKey,{...row});
        }else{
          planCache.set(cacheKey,{
            ...row,
            id:null,
            period_start:p.start,
            __carried_from:String(row.period_start||""),
            __virtual:true
          });
        }
      }
      unavailable=false;
    }catch(error){
      unavailable=true;
      console.warn("[FIN-PLAN-002] planning table unavailable",error);
    }finally{
      loadingKey="";
    }
  }

  async function loadAdjustments(){
    const b=bridge(),p=period();
    if(!b?.restRequest||!p?.start)return;
    if(!privacyReady()&&!b.isDemoMode?.()){
      adjustmentRows=[];
      return;
    }
    const targets=targetPeriodOptions().map((item)=>item.start).filter(Boolean);
    const loadId=`${p.start}:${targets.join(",")}`;
    if(adjustmentLoadingKey===loadId)return;
    adjustmentLoadingKey=loadId;
    try{
      const {data}=await b.restRequest(ADJUSTMENT_TABLE,{query:{select:"*",order:"created_at.asc"}});
      adjustmentRows=(Array.isArray(data)?data:[]).filter((row)=>targets.includes(String(row?.target_period_start||"")));
      adjustmentUnavailable=false;
    }catch(error){
      adjustmentRows=[];
      adjustmentUnavailable=true;
      console.warn("[FIN-PLAN-003] adjustment table unavailable",error);
    }finally{
      adjustmentLoadingKey="";
    }
  }

  function metricHtml(label,value){
    return `<div class="finance-planning-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  }

  function settingsPanel(account){
    const p=period(),m=metrics(account),plan=getPlan(account.id,p?.start),demo=Boolean(bridge()?.isDemoMode?.());
    const budgetValue=m.budgetSet?String(m.originalBudget):"";
    const potentialValue=m.potentialSet?String(m.potentialIncome):"";
    const dynamicText=!m.budgetSet?"Belum tersedia":m.days<=0?"Periode selesai":money(m.daily);
    const remainingText=!m.budgetSet?"Tidak tersedia":money(m.remaining);
    const fundingGapText=!m.budgetSet?"Tidak tersedia":money(m.fundingGap);
    const adjustmentText=!m.budgetSet?"Tidak tersedia":money(m.adjustmentTotal);
    const effectiveBudgetText=!m.budgetSet?"Tidak tersedia":money(m.effectiveBudget);
    const reconciliationText=m.reconciliationDifference===null?"Belum ada saldo aktual":money(m.reconciliationDifference);
    const disabled=demo?"disabled":"";
    const carryNote=plan?.__carried_from
      ? `<p class="finance-planning-carry">Budget/Potential Income dibawa dari periode ${escapeHtml(plan.__carried_from)}. Simpan bila ingin menjadikannya rencana eksplisit periode aktif.</p>`
      : "";
    return `
      <section class="finance-planning-panel" data-finplan-panel="${escapeHtml(account.id)}">
        <h4>Perencanaan Treasury · ${escapeHtml(p?.start||"—")} — ${escapeHtml(p?.end||"—")}</h4>
        <div class="finance-planning-grid">
          <div class="finance-planning-field">
            <label>Mode Perencanaan</label>
            <select data-finplan-mode ${disabled}>
              <option value="non_budget" ${m.mode==="non_budget"?"selected":""}>Non-Budget</option>
              <option value="budget" ${m.mode==="budget"?"selected":""}>Budget</option>
            </select>
          </div>
          <div class="finance-planning-field" data-finplan-budget-field ${m.mode==="budget"?"":"hidden"}>
            <label>Budget Periode</label>
            <input data-finplan-budget type="number" min="0" step="1" inputmode="decimal" value="${escapeHtml(budgetValue)}" placeholder="Belum ditetapkan" ${disabled}/>
          </div>
          <div class="finance-planning-field">
            <label>Potential Income</label>
            <input data-finplan-potential type="number" min="0" step="1" inputmode="decimal" value="${escapeHtml(potentialValue)}" placeholder="Kosong = tidak ditetapkan" ${disabled}/>
          </div>
          <div class="finance-planning-summary">
            ${metricHtml("Original Budget",m.budgetSet?money(m.originalBudget):"Belum ditetapkan")}
            ${metricHtml("Adjustment Periode",adjustmentText)}
            ${metricHtml("Effective Budget",effectiveBudgetText)}
            ${metricHtml("Pengeluaran Budget",money(m.spent))}
            ${metricHtml("Sisa Budget",remainingText)}
            ${metricHtml("Dynamic Budget / Hari",dynamicText)}
            ${metricHtml("Potential Income",m.potentialSet?money(m.potentialIncome):"Belum ditetapkan")}
            ${metricHtml("Dana + Potential",money(m.expectedCoverage))}
            ${metricHtml("Defisit Pendanaan",fundingGapText)}
            ${metricHtml("Rekonsiliasi Saldo",reconciliationText)}
          </div>
          ${carryNote}
          <p class="finance-planning-note">Potential Income dipakai untuk estimasi cakupan pendanaan dan Defisit Pendanaan. Nilai ini tetap tidak membuat transaksi, tidak mengubah saldo aktual, Sisa Budget, atau Dynamic Budget.</p>
          <div class="finance-planning-actions">
            <button class="button primary" data-finplan-save="${escapeHtml(account.id)}" type="button" ${disabled}>Simpan Perencanaan</button>
            <button class="button" data-finplan-reconcile="${escapeHtml(account.id)}" type="button" ${disabled}>Rekonsiliasi Budget</button>
            ${demo?'<span class="muted">Mode Demo bersifat read-only.</span>':""}
            <span class="finance-planning-error hidden" data-finplan-error></span>
          </div>
        </div>
      </section>`;
  }

  function renderSettings(){
    const accounts=snapshot().accounts||[];
    for(const account of accounts){
      const row=document.querySelector(`#accountSettingsList [data-account-row="${CSS.escape(String(account.id))}"]`);
      if(!row)continue;
      const prior=row.querySelector(":scope > .finance-planning-panel");
      const html=settingsPanel(account);
      if(prior)prior.outerHTML=html;
      else row.insertAdjacentHTML("beforeend",html);
    }
  }

  function renderDashboard(){
    const accounts=snapshot().accounts||[];
    for(const account of accounts){
      const hit=document.querySelector(`[data-dashboard-edit-account="${CSS.escape(String(account.id))}"]`);
      const card=hit?.closest(".account-card");
      const body=card?.querySelector("div");
      if(!body)continue;
      body.querySelector(".finance-planning-dashboard")?.remove();
      const m=metrics(account);
      const parts=[m.mode==="budget"?"Budget":"Non-Budget"];
      if(m.mode==="budget"&&m.budgetSet)parts.push(`Efektif ${money(m.effectiveBudget)}`);
      if(m.mode==="budget"&&m.budgetSet)parts.push(`Sisa ${money(m.remaining)}`);
      if(m.mode==="budget"&&m.budgetSet&&m.days>0)parts.push(`Dynamic ${money(m.daily)}/hari`);
      if(m.potentialSet)parts.push(`Potential ${money(m.potentialIncome)}`);
      if(m.fundingGap!==null&&m.fundingGap>0)parts.push(`Defisit ${money(m.fundingGap)}`);
      if(m.carried)parts.push("Carry-forward");
      body.insertAdjacentHTML("beforeend",`<div class="finance-planning-dashboard"><span class="finance-planning-chip">${escapeHtml(parts.join(" • "))}</span></div>`);
    }
  }

  function getPlanningSnapshot(){
    const p=period();
    const rows=(snapshot().accounts||[]).map((account)=>({account:{id:account.id,name:account.name,kind:account.kind},...metrics(account)}));
    const budgetRows=rows.filter((row)=>row.budgetSet);
    const potentialRows=rows.filter((row)=>row.potentialSet);
    const reconciliationRows=rows.filter((row)=>row.reconciliationDifference!==null&&Math.abs(row.reconciliationDifference)>0.01);
    return Object.freeze({
      version:VERSION,
      period:p?{...p}:null,
      accounts:rows.map((row)=>Object.freeze({...row,account:Object.freeze({...row.account})})),
      totals:Object.freeze({
        budget:budgetRows.reduce((sum,row)=>sum+Number(row.originalBudget||0),0),
        original_budget:budgetRows.reduce((sum,row)=>sum+Number(row.originalBudget||0),0),
        adjustment_total:budgetRows.reduce((sum,row)=>sum+Number(row.adjustmentTotal||0),0),
        effective_budget:budgetRows.reduce((sum,row)=>sum+Number(row.effectiveBudget||0),0),
        spent:budgetRows.reduce((sum,row)=>sum+Number(row.spent||0),0),
        remaining_budget:budgetRows.reduce((sum,row)=>sum+Number(row.remaining||0),0),
        potential_income:potentialRows.reduce((sum,row)=>sum+Number(row.potentialIncome||0),0),
        funding_gap:budgetRows.reduce((sum,row)=>sum+Number(row.fundingGap||0),0),
        funding_buffer:budgetRows.reduce((sum,row)=>sum+Number(row.fundingBuffer||0),0),
        reconciliation_absolute:reconciliationRows.reduce((sum,row)=>sum+Math.abs(Number(row.reconciliationDifference||0)),0),
        budget_treasuries:budgetRows.length,
        potential_income_treasuries:potentialRows.length,
        reconciliation_treasuries:reconciliationRows.length,
        carried_plans:rows.filter((row)=>row.carried).length
      })
    });
  }

  function evaluationMessages(){
    const planning=getPlanningSnapshot(),totals=planning.totals,lines=[];
    if(totals.budget_treasuries){
      lines.push(`Budget aktif pada ${totals.budget_treasuries} Treasury. Original Budget ${money(totals.original_budget)}, adjustment ${money(totals.adjustment_total)}, Effective Budget ${money(totals.effective_budget)}, dan sisa Budget ${money(totals.remaining_budget)}.`);
    }else{
      lines.push("Belum ada Treasury Budget pada periode aktif.");
    }
    if(totals.potential_income_treasuries){
      lines.push(`Potential Income tercatat ${money(totals.potential_income)} pada ${totals.potential_income_treasuries} Treasury.`);
    }
    if(totals.funding_gap>0){
      const names=planning.accounts.filter((row)=>Number(row.fundingGap||0)>0).slice(0,3).map((row)=>row.account.name).join(", ");
      lines.push(`Defisit Pendanaan ${money(totals.funding_gap)}${names?` terutama pada ${names}`:""}. Buka Rekonsiliasi Budget untuk menyesuaikan periode berjalan atau periode berikutnya tanpa menimpa Original Budget.`);
    }else if(totals.budget_treasuries){
      lines.push("Cakupan dana + Potential Income saat ini mencukupi sisa Budget yang direncanakan.");
    }
    if(totals.reconciliation_treasuries){
      lines.push(`Rekonsiliasi saldo diperlukan pada ${totals.reconciliation_treasuries} Treasury; total selisih absolut ${money(totals.reconciliation_absolute)}. Periksa transaksi yang belum tercatat atau saldo aktual terbaru.`);
    }else{
      lines.push("Tidak ada selisih saldo aktual-terhitung yang terdeteksi pada data yang tersedia.");
    }
    if(totals.carried_plans){
      lines.push(`${totals.carried_plans} rencana memakai carry-forward dari periode sebelumnya sampai disimpan sebagai rencana periode aktif.`);
    }
    return lines;
  }

  function renderEvaluationStrip(){
    const target=document.getElementById("financeEvaluationStrip");
    if(!target)return;
    const lines=evaluationMessages();
    const text=lines.join("   •   ");
    target.innerHTML=`
      <span class="finance-evaluation-label">Evaluasi Keuangan</span>
      <div class="finance-evaluation-marquee" aria-label="${escapeHtml(text)}">
        <div class="finance-evaluation-track"><span>${escapeHtml(text)}</span><span aria-hidden="true">${escapeHtml(text)}</span></div>
      </div>
      <button class="button finance-evaluation-companion" data-finplan-open-companion type="button">Bahas dengan Fifi</button>`;
  }

  async function openCompanionForEvaluation(){
    const api=window.ACMSFocusCompanion;
    if(!api?.summon){
      bridge()?.notify?.("Companion belum tersedia.","warning",4000);
      return false;
    }
    const prompt="Evaluasi kondisi keuangan saya pada periode aktif berdasarkan data ACMS. Bahas Budget, Potential Income, Defisit Pendanaan, carry-forward, dan rekonsiliasi saldo. Beri saran prioritas yang singkat dan konkret.";
    await api.summon();
    api.powerOn?.();
    await new Promise((resolve)=>window.setTimeout(resolve,30));
    api.openApp?.("fifi");
    const input=document.getElementById("companionFifiInput");
    if(input){input.value=prompt;input.focus?.();}
    const chat=window.ACMSCompanionChat;
    if(chat?.sendMessage && !chat.getState?.()?.busy?.fifi){
      const sent=await chat.sendMessage(prompt,"fifi");
      if(sent&&input)input.value="";
    }
    return true;
  }

  async function savePlan(input={}){
    const b=bridge(),p=period(),accounts=snapshot().accounts||[];
    if(!b?.restRequest||!p?.start)throw new Error("Finance Planning belum siap.");
    if(b.isDemoMode?.())throw new Error("Mode Demo bersifat read-only.");
    if(!privacyReady())throw new Error("Buka Privacy Vault sebelum menyimpan perencanaan.");

    const accountId=String(input.account_id||input.accountId||"");
    const account=accounts.find((item)=>String(item.id)===accountId);
    if(!account)throw new Error("Treasury tidak ditemukan.");
    const periodStart=String(input.period_start||input.periodStart||p.start);
    if(periodStart!==String(p.start))throw new Error("Penyimpanan perencanaan hanya untuk periode aktif.");

    const currentPlan=getPlan(accountId,periodStart);
    const currentMode=accountMode(account);
    const requestedMode=hasOwn(input,"mode")?String(input.mode||"").toLowerCase():currentMode;
    const nextMode=requestedMode==="budget"?"budget":"non_budget";

    let budgetAmount=currentPlan?.budget_is_set?Number(currentPlan.budget_amount||0):0;
    let budgetSet=Boolean(currentPlan?.budget_is_set);
    if(hasOwn(input,"budget_amount")){
      const parsed=cleanNumber(input.budget_amount);
      if(parsed===null)throw new Error("Budget harus Rp0 atau lebih.");
      budgetAmount=parsed;
      if(!hasOwn(input,"budget_is_set"))budgetSet=true;
    }
    if(hasOwn(input,"budget_is_set"))budgetSet=Boolean(input.budget_is_set);
    if(nextMode!=="budget")budgetSet=false;
    if(nextMode==="budget"&&!budgetSet)throw new Error("Treasury Budget memerlukan nominal Budget (Rp0 tetap valid).");

    let potentialAmount=currentPlan?.potential_income_is_set?Number(currentPlan.potential_income_amount||0):0;
    let potentialSet=Boolean(currentPlan?.potential_income_is_set);
    if(hasOwn(input,"potential_income_amount")){
      const parsed=cleanNumber(input.potential_income_amount);
      if(parsed===null)throw new Error("Potential Income harus Rp0 atau lebih.");
      potentialAmount=parsed;
      if(!hasOwn(input,"potential_income_is_set"))potentialSet=true;
    }
    if(hasOwn(input,"potential_income_is_set"))potentialSet=Boolean(input.potential_income_is_set);
    if(!potentialSet)potentialAmount=0;

    await b.restRequest("acms_accounts",{
      method:"PATCH",
      query:{id:`eq.${accountId}`},
      body:{planning_mode:nextMode},
      headers:{Prefer:"return=representation"}
    });

    const user=b.getCurrentUser?.();
    if(!user?.id)throw new Error("Sesi pengguna tidak tersedia.");
    const body={
      user_id:user.id,
      account_id:accountId,
      period_start:periodStart,
      budget_amount:budgetAmount,
      budget_is_set:budgetSet,
      potential_income_amount:potentialAmount,
      potential_income_is_set:potentialSet
    };
    const {data}=await b.restRequest(TABLE,{
      method:"POST",
      query:{on_conflict:"user_id,account_id,period_start"},
      body:[body],
      headers:{Prefer:"resolution=merge-duplicates,return=representation"}
    });
    const saved=Array.isArray(data)?data[0]:null;
    if(!saved)throw new Error("Perencanaan belum dapat disimpan.");
    planCache.set(key(accountId,periodStart),{...saved});
    modeOverrides.set(accountId,nextMode);
    window.dispatchEvent(new CustomEvent("acms:finance-planning-change",{detail:{accountId,periodStart}}));
    await refresh();
    return Object.freeze({
      planning:{...saved,planning_mode:nextMode},
      metrics:{...metrics(account)}
    });
  }

  async function saveFromButton(button){
    const accountId=String(button.dataset.finplanSave||"");
    const account=(snapshot().accounts||[]).find((a)=>String(a.id)===accountId);
    const p=period(),panel=button.closest("[data-finplan-panel]");
    const errorNode=panel?.querySelector("[data-finplan-error]");
    if(!account||!p||!panel)return;
    if(bridge()?.isDemoMode?.())return;
    if(!privacyReady()){
      if(errorNode){errorNode.textContent="Buka Privacy Vault sebelum menyimpan perencanaan.";errorNode.classList.remove("hidden");}
      return;
    }
    const mode=String(panel.querySelector("[data-finplan-mode]")?.value||"non_budget");
    const budgetRaw=panel.querySelector("[data-finplan-budget]")?.value ?? "";
    const potentialRaw=panel.querySelector("[data-finplan-potential]")?.value ?? "";
    const budget=cleanNumber(budgetRaw);
    const potential=cleanNumber(potentialRaw);
    if(mode==="budget"&&budget===null){
      if(errorNode){errorNode.textContent="Treasury Budget memerlukan nominal Budget (Rp0 tetap valid).";errorNode.classList.remove("hidden");}
      return;
    }
    if(potentialRaw!==""&&potential===null){
      if(errorNode){errorNode.textContent="Potential Income harus berupa nominal Rp0 atau lebih.";errorNode.classList.remove("hidden");}
      return;
    }
    button.disabled=true;
    errorNode?.classList.add("hidden");
    try{
      await savePlan({
        account_id:accountId,
        period_start:p.start,
        mode,
        budget_amount:budget===null?0:budget,
        budget_is_set:mode==="budget",
        potential_income_amount:potential===null?0:potential,
        potential_income_is_set:potentialRaw!==""
      });
      bridge()?.notify?.("Perencanaan Treasury tersimpan.","success",3200);
    }catch(error){
      console.error("[FIN-PLAN-002] save failed",error);
      if(errorNode){
        errorNode.textContent=unavailable?"Skema Finance Planning belum diterapkan pada database.":String(error?.message||"Perencanaan belum dapat disimpan.");
        errorNode.classList.remove("hidden");
      }
    }finally{
      button.disabled=false;
    }
  }

  async function refresh(){
    if(!bridge()?.getSnapshot)return;
    await loadPlans();
    renderSettings();
    renderDashboard();
    renderEvaluationStrip();
  }

  document.addEventListener("change",(event)=>{
    const select=event.target.closest?.("[data-finplan-mode]");
    if(!select)return;
    const panel=select.closest("[data-finplan-panel]");
    panel?.querySelector("[data-finplan-budget-field]")?.toggleAttribute("hidden",select.value!=="budget");
  });

  document.addEventListener("click",(event)=>{
    const saveButton=event.target.closest?.("[data-finplan-save]");
    if(saveButton){void saveFromButton(saveButton);return;}
    if(event.target.closest?.("[data-finplan-open-companion]"))void openCompanionForEvaluation();
  });

  window.addEventListener("acms:app-render",()=>{void refresh();});
  window.addEventListener("acms:tab-change",()=>{setTimeout(()=>void refresh(),0);});
  window.addEventListener("acms:demo-mode-change",()=>{setTimeout(()=>void refresh(),0);});
  document.addEventListener("DOMContentLoaded",()=>{setTimeout(()=>void refresh(),0);});

  window.ACMS_FINANCE_PLANNING=Object.freeze({
    VERSION,
    CALCULATION_POLICY,
    refresh,
    savePlan,
    getPlan:(accountId,periodStart)=>getPlan(accountId,periodStart),
    getMetrics:(accountId)=>{
      const account=(snapshot().accounts||[]).find((a)=>String(a.id)===String(accountId));
      return account?{...metrics(account)}:null;
    },
    getPlanningSnapshot,
    evaluationMessages:()=>evaluationMessages().slice(),
    openCompanionForEvaluation
  });
})();
