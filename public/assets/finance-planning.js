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
  const privacyReady = () => Boolean(window.ACMS_PRIVACY?.isUnlocked?.() || window.ACMS_FINANCE_SYNC?.isEnabled?.());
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

  function accountById(accountId){
    return (snapshot().accounts||[]).find((item)=>String(item.id)===String(accountId||"")) || null;
  }

  function showModal(id){
    const node=document.getElementById(id);
    if(!node)return false;
    node.classList.remove("hidden");
    document.body.classList.add("modal-open");
    return true;
  }

  function hideModal(id){
    document.getElementById(id)?.classList.add("hidden");
    if(!document.querySelector(".modal-overlay:not(.hidden)"))document.body.classList.remove("modal-open");
  }

  function editorSummaryHtml(m){
    if(!m?.budgetSet)return '<div class="finance-planning-editor-empty">Treasury ini belum memakai Budget.</div>';
    return [
      metricHtml("Original Budget",money(m.originalBudget)),
      metricHtml("Adjustment Periode",money(m.adjustmentTotal)),
      metricHtml("Effective Budget",money(m.effectiveBudget)),
      metricHtml("Sisa Budget",money(m.remaining)),
      metricHtml("Dynamic Budget / Hari",m.days>0?money(m.daily):"Periode selesai"),
      metricHtml("Defisit Pendanaan",money(m.fundingGap))
    ].join("");
  }

  async function openPlanningEditor(accountId){
    await refresh();
    const account=accountById(accountId),p=period();
    if(!account||!p)return false;
    planningEditorAccountId=String(account.id);
    const m=metrics(account);
    const title=document.getElementById("financePlanningEditorTitle");
    if(title)title.textContent=`Perencanaan ${account.name}`;
    const periodNode=document.getElementById("financePlanningEditorPeriod");
    if(periodNode)periodNode.textContent=formatPeriodLabel(p.start,p.end);
    const mode=document.getElementById("financePlanningEditorMode");
    const budget=document.getElementById("financePlanningEditorBudget");
    const potential=document.getElementById("financePlanningEditorPotential");
    const budgetField=document.getElementById("financePlanningEditorBudgetField");
    const summary=document.getElementById("financePlanningEditorSummary");
    const error=document.getElementById("financePlanningEditorError");
    if(mode)mode.value=m.mode;
    if(budget)budget.value=m.budgetSet?String(m.originalBudget):"";
    if(potential)potential.value=m.potentialSet?String(m.potentialIncome):"";
    budgetField?.toggleAttribute("hidden",m.mode!=="budget");
    if(summary)summary.innerHTML=editorSummaryHtml(m);
    if(error){error.textContent="";error.classList.add("hidden");}
    if(showModal("financePlanningEditorModal"))requestAnimationFrame(()=>mode?.focus?.());
    return true;
  }

  function closePlanningEditor(){
    planningEditorAccountId="";
    hideModal("financePlanningEditorModal");
  }

  async function savePlanningEditor(){
    const account=accountById(planningEditorAccountId),p=period();
    if(!account||!p)return false;
    const mode=String(document.getElementById("financePlanningEditorMode")?.value||"non_budget");
    const budgetRaw=document.getElementById("financePlanningEditorBudget")?.value ?? "";
    const potentialRaw=document.getElementById("financePlanningEditorPotential")?.value ?? "";
    const budget=cleanNumber(budgetRaw),potential=cleanNumber(potentialRaw);
    const error=document.getElementById("financePlanningEditorError");
    if(mode==="budget"&&budget===null){
      if(error){error.textContent="Treasury Budget memerlukan Original Budget. Rp0 tetap valid.";error.classList.remove("hidden");}
      return false;
    }
    if(potentialRaw!==""&&potential===null){
      if(error){error.textContent="Potential Income harus Rp0 atau lebih.";error.classList.remove("hidden");}
      return false;
    }
    const button=document.getElementById("saveFinancePlanningEditorButton");
    if(button)button.disabled=true;
    try{
      await savePlan({
        account_id:account.id,
        period_start:p.start,
        mode,
        budget_amount:budget===null?0:budget,
        budget_is_set:mode==="budget",
        potential_income_amount:potential===null?0:potential,
        potential_income_is_set:potentialRaw!==""
      });
      bridge()?.notify?.("Perencanaan Treasury tersimpan.","success",3200);
      await openPlanningEditor(account.id);
      return true;
    }catch(err){
      if(error){error.textContent=String(err?.message||"Perencanaan belum dapat disimpan.");error.classList.remove("hidden");}
      return false;
    }finally{
      if(button)button.disabled=false;
    }
  }

  function reconciliationState(accountId,targetStart){
    const account=accountById(accountId),p=period();
    if(!account||!p||!targetStart)return null;
    const current=metrics(account);
    const currentTarget=String(targetStart)===String(p.start);
    const originalBudget=currentTarget
      ? (current.budgetSet?Number(current.originalBudget||0):null)
      : baseBudgetFor(account.id,targetStart);
    const rows=adjustmentsFor(account.id,targetStart);
    const existingAdjustment=rows.reduce((sum,row)=>sum+Number(row.adjustment_amount||0),0);
    const effectiveBefore=originalBudget===null?null:Math.max(0,originalBudget+existingAdjustment);
    return {account,current,currentTarget,targetStart,originalBudget,rows,existingAdjustment,effectiveBefore};
  }

  function adjustmentHistoryHtml(rows){
    if(!rows.length)return '<p class="finance-reconciliation-empty">Belum ada adjustment pada periode target.</p>';
    return rows.map((row)=>{
      const amount=Number(row.adjustment_amount||0);
      const sign=amount>=0?"+":"";
      const reason=String(row.reason||"").trim();
      return `<div class="finance-reconciliation-history-row"><span>${escapeHtml(String(row.created_at||"").slice(0,10)||"Tersimpan")}</span><strong>${escapeHtml(sign+money(amount))}</strong><small>${escapeHtml(reason||"Tanpa catatan")}</small></div>`;
    }).join("");
  }

  function updateReconciliationPreview(){
    const targetStart=String(document.getElementById("financeReconciliationTarget")?.value||period()?.start||"");
    const state=reconciliationState(reconciliationAccountId,targetStart);
    if(!state)return;
    const direction=String(document.getElementById("financeReconciliationDirection")?.value||"decrease");
    const raw=document.getElementById("financeReconciliationAmount")?.value ?? "";
    const amount=cleanNumber(raw);
    const signed=amount===null?0:(direction==="increase"?amount:-amount);
    const effectiveAfter=state.effectiveBefore===null?null:state.effectiveBefore+signed;
    const summary=document.getElementById("financeReconciliationSummary");
    if(summary){
      summary.innerHTML=[
        metricHtml("Original Budget",state.originalBudget===null?"Belum ditetapkan":money(state.originalBudget)),
        metricHtml("Adjustment Tersimpan",money(state.existingAdjustment)),
        metricHtml("Effective Sebelum",state.effectiveBefore===null?"Tidak tersedia":money(state.effectiveBefore)),
        metricHtml("Adjustment Baru",amount===null?"Belum diisi":`${signed>=0?"+":""}${money(signed)}`),
        metricHtml("Effective Sesudah",effectiveAfter===null?"Tidak tersedia":money(effectiveAfter)),
        state.currentTarget?metricHtml("Defisit Saat Ini",money(state.current.fundingGap)):""
      ].join("");
    }
    const history=document.getElementById("financeReconciliationHistory");
    if(history)history.innerHTML=adjustmentHistoryHtml(state.rows);
    const error=document.getElementById("financeReconciliationError");
    if(error){
      const invalid=effectiveAfter!==null&&effectiveAfter<0;
      error.textContent=invalid?"Adjustment membuat Effective Budget di bawah Rp0.":"";
      error.classList.toggle("hidden",!invalid);
    }
  }

  async function openReconciliation(accountId,{targetPeriodStart=""}={}){
    await refresh();
    const account=accountById(accountId),p=period();
    if(!account||!p)return false;
    const m=metrics(account);
    if(!m.budgetSet){
      bridge()?.notify?.("Aktifkan Budget dan tetapkan Original Budget terlebih dahulu.","warning",4500);
      await openPlanningEditor(account.id);
      return false;
    }
    reconciliationAccountId=String(account.id);
    const title=document.getElementById("financeReconciliationTitle");
    if(title)title.textContent=`Rekonsiliasi Budget ${account.name}`;
    const select=document.getElementById("financeReconciliationTarget");
    const options=targetPeriodOptions();
    if(select){
      select.innerHTML=options.map((item)=>`<option value="${escapeHtml(item.start)}">${escapeHtml(item.label)}</option>`).join("");
      const requested=options.some((item)=>item.start===targetPeriodStart)?targetPeriodStart:p.start;
      select.value=requested;
    }
    const direction=document.getElementById("financeReconciliationDirection");
    const amount=document.getElementById("financeReconciliationAmount");
    const reason=document.getElementById("financeReconciliationReason");
    if(direction)direction.value="decrease";
    if(amount)amount.value=m.fundingGap>0?String(Math.round(m.fundingGap*100)/100):"";
    if(reason)reason.value=m.fundingGap>0?"Rekonsiliasi Defisit Pendanaan periode berjalan.":"";
    document.getElementById("financeReconciliationError")?.classList.add("hidden");
    if(showModal("financeReconciliationModal")){
      updateReconciliationPreview();
      requestAnimationFrame(()=>select?.focus?.());
    }
    return true;
  }

  function closeReconciliation(){
    reconciliationAccountId="";
    hideModal("financeReconciliationModal");
  }

  async function saveBudgetAdjustment(input={}){
    const b=bridge(),p=period(),account=accountById(input.account_id||input.accountId);
    if(!b?.restRequest||!p?.start)throw new Error("Finance Planning belum siap.");
    if(b.isDemoMode?.())throw new Error("Mode Demo bersifat read-only.");
    if(!privacyReady())throw new Error("Buka Privacy Vault sebelum menyimpan rekonsiliasi.");
    if(!account)throw new Error("Treasury tidak ditemukan.");
    const targetStart=String(input.target_period_start||input.targetPeriodStart||p.start);
    if(!targetPeriodOptions().some((item)=>item.start===targetStart))throw new Error("Target rekonsiliasi harus periode berjalan atau periode berikutnya.");
    const amount=cleanSignedNumber(input.adjustment_amount);
    if(amount===null||Math.abs(amount)<0.01)throw new Error("Nominal adjustment tidak boleh Rp0.");
    const state=reconciliationState(account.id,targetStart);
    if(state?.originalBudget===null)throw new Error("Original Budget belum tersedia untuk periode target.");
    if(Number(state.effectiveBefore||0)+amount<0)throw new Error("Adjustment membuat Effective Budget di bawah Rp0.");
    const user=b.getCurrentUser?.();
    if(!user?.id)throw new Error("Sesi pengguna tidak tersedia.");
    const body={
      user_id:user.id,
      account_id:account.id,
      target_period_start:targetStart,
      source_period_start:p.start,
      adjustment_amount:amount,
      reason:String(input.reason||"").trim().slice(0,500)
    };
    const {data}=await b.restRequest(ADJUSTMENT_TABLE,{
      method:"POST",
      body:[body],
      headers:{Prefer:"return=representation"}
    });
    const saved=Array.isArray(data)?data[0]:null;
    if(!saved)throw new Error("Rekonsiliasi Budget belum dapat disimpan.");
    adjustmentRows.push({...saved});
    window.dispatchEvent(new CustomEvent("acms:finance-budget-adjustment",{detail:{accountId:account.id,targetPeriodStart:targetStart}}));
    await refresh();
    return Object.freeze({adjustment:{...saved},metrics:{...metrics(account)}});
  }

  async function saveReconciliationFromModal(){
    const targetStart=String(document.getElementById("financeReconciliationTarget")?.value||period()?.start||"");
    const direction=String(document.getElementById("financeReconciliationDirection")?.value||"decrease");
    const amount=cleanNumber(document.getElementById("financeReconciliationAmount")?.value);
    const reason=String(document.getElementById("financeReconciliationReason")?.value||"");
    const error=document.getElementById("financeReconciliationError");
    if(amount===null||amount<=0){
      if(error){error.textContent="Masukkan nominal adjustment lebih dari Rp0.";error.classList.remove("hidden");}
      return false;
    }
    const signed=direction==="increase"?amount:-amount;
    const button=document.getElementById("saveFinanceReconciliationButton");
    if(button)button.disabled=true;
    try{
      await saveBudgetAdjustment({account_id:reconciliationAccountId,target_period_start:targetStart,adjustment_amount:signed,reason});
      bridge()?.notify?.("Rekonsiliasi Budget tersimpan tanpa mengubah Original Budget.","success",4200);
      await openReconciliation(reconciliationAccountId,{targetPeriodStart:targetStart});
      return true;
    }catch(err){
      if(error){error.textContent=adjustmentUnavailable?"Skema Budget Adjustment belum tersedia pada database.":String(err?.message||"Rekonsiliasi belum dapat disimpan.");error.classList.remove("hidden");}
      return false;
    }finally{
      if(button)button.disabled=false;
    }
  }

  async function moveCurrentDeficitToNextPeriod(accountId){
    const account=accountById(accountId),p=period(),next=nextPeriodTarget();
    if(!account||!p||!next?.start)return false;
    const m=metrics(account),gap=Number(m.fundingGap||0);
    if(gap<=0)throw new Error("Tidak ada Defisit Pendanaan untuk dipindahkan.");
    const currentState=reconciliationState(account.id,p.start),nextState=reconciliationState(account.id,next.start);
    if(!currentState?.budgetSet&&currentState?.originalBudget===null)throw new Error("Original Budget periode berjalan belum tersedia.");
    if(nextState?.originalBudget===null)throw new Error("Budget periode berikutnya belum dapat diturunkan dari rencana saat ini.");
    if(Number(currentState.effectiveBefore||0)-gap<0)throw new Error("Defisit lebih besar daripada Effective Budget periode berjalan.");
    const reason="Pemindahan Defisit Pendanaan ke periode berikutnya.";
    await saveBudgetAdjustment({account_id:account.id,target_period_start:p.start,adjustment_amount:-gap,reason});
    try{
      await saveBudgetAdjustment({account_id:account.id,target_period_start:next.start,adjustment_amount:gap,reason});
    }catch(err){
      await saveBudgetAdjustment({account_id:account.id,target_period_start:p.start,adjustment_amount:gap,reason:"Kompensasi otomatis karena pemindahan ke periode berikutnya gagal."});
      throw err;
    }
    bridge()?.notify?.("Defisit dipindahkan ke periode berikutnya tanpa mengubah Original Budget.","success",4800);
    return true;
  }

  function renderDeficitNotifications(){
    const target=document.getElementById("financeDeficitNotifications");
    if(!target)return;
    const rows=getPlanningSnapshot().accounts.filter((row)=>row.budgetSet&&Number(row.fundingGap||0)>0.01);
    if(!rows.length){target.replaceChildren();target.hidden=true;return;}
    target.hidden=false;
    target.innerHTML=rows.map((row)=>`
      <button class="finance-deficit-notice" data-finplan-reconcile="${escapeHtml(row.account.id)}" type="button">
        <span><strong>Defisit Pendanaan ${escapeHtml(row.account.name)}</strong><small>${escapeHtml(money(row.fundingGap))} belum tercakup pada periode berjalan.</small></span>
        <span class="finance-deficit-notice-action">Buka Rekonsiliasi Budget</span>
      </button>`).join("");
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
      console.error("[FIN-PLAN-003] save failed",error);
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
    await loadAdjustments();
    renderSettings();
    renderDashboard();
    renderEvaluationStrip();
    renderDeficitNotifications();
    if(planningEditorAccountId&&document.getElementById("financePlanningEditorModal")&&!document.getElementById("financePlanningEditorModal").classList.contains("hidden")){
      const account=accountById(planningEditorAccountId);
      const summary=document.getElementById("financePlanningEditorSummary");
      if(account&&summary)summary.innerHTML=editorSummaryHtml(metrics(account));
    }
    if(reconciliationAccountId&&document.getElementById("financeReconciliationModal")&&!document.getElementById("financeReconciliationModal").classList.contains("hidden"))updateReconciliationPreview();
  }

  document.addEventListener("change",(event)=>{
    const select=event.target.closest?.("[data-finplan-mode]");
    if(select){
      const panel=select.closest("[data-finplan-panel]");
      panel?.querySelector("[data-finplan-budget-field]")?.toggleAttribute("hidden",select.value!=="budget");
      return;
    }
    if(event.target?.id==="financePlanningEditorMode"){
      document.getElementById("financePlanningEditorBudgetField")?.toggleAttribute("hidden",event.target.value!=="budget");
      return;
    }
    if(["financeReconciliationTarget","financeReconciliationDirection"].includes(event.target?.id))updateReconciliationPreview();
  });
  document.addEventListener("input",(event)=>{
    if(["financeReconciliationAmount","financeReconciliationReason"].includes(event.target?.id))updateReconciliationPreview();
  });

  document.addEventListener("click",(event)=>{
    const saveButton=event.target.closest?.("[data-finplan-save]");
    if(saveButton){void saveFromButton(saveButton);return;}
    const reconcileButton=event.target.closest?.("[data-finplan-reconcile]");
    if(reconcileButton){void openReconciliation(reconcileButton.dataset.finplanReconcile);return;}
    if(event.target.closest?.("[data-finplan-open-companion]")){void openCompanionForEvaluation();return;}
    if(event.target.closest?.("#closeFinancePlanningEditorButton,#cancelFinancePlanningEditorButton")){closePlanningEditor();return;}
    if(event.target.closest?.("#saveFinancePlanningEditorButton")){void savePlanningEditor();return;}
    if(event.target.closest?.("#financePlanningEditorReconcileButton")){const id=planningEditorAccountId;closePlanningEditor();void openReconciliation(id);return;}
    if(event.target.closest?.("#closeFinanceReconciliationButton,#cancelFinanceReconciliationButton")){closeReconciliation();return;}
    if(event.target.closest?.("#saveFinanceReconciliationButton")){void saveReconciliationFromModal();return;}
    if(event.target.closest?.("#financeReconciliationUseDeficitButton")){
      const account=accountById(reconciliationAccountId),m=account?metrics(account):null;
      const target=document.getElementById("financeReconciliationTarget");
      if(target&&period()?.start)target.value=period().start;
      const direction=document.getElementById("financeReconciliationDirection");
      if(direction)direction.value="decrease";
      const amount=document.getElementById("financeReconciliationAmount");
      if(amount&&m?.fundingGap>0)amount.value=String(Math.round(m.fundingGap*100)/100);
      updateReconciliationPreview();
      return;
    }
    if(event.target.closest?.("#financeReconciliationMoveNextButton")){
      const button=event.target.closest("#financeReconciliationMoveNextButton");
      if(button)button.disabled=true;
      void moveCurrentDeficitToNextPeriod(reconciliationAccountId)
        .then(()=>openReconciliation(reconciliationAccountId,{targetPeriodStart:nextPeriodTarget()?.start||""}))
        .catch((err)=>{
          const node=document.getElementById("financeReconciliationError");
          if(node){node.textContent=String(err?.message||"Defisit belum dapat dipindahkan.");node.classList.remove("hidden");}
        })
        .finally(()=>{if(button)button.disabled=false;});
    }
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
    saveBudgetAdjustment,
    openPlanningEditor,
    openReconciliation,
    closePlanningEditor,
    closeReconciliation,
    moveCurrentDeficitToNextPeriod,
    getAdjustments:(accountId,targetPeriodStart)=>adjustmentsFor(accountId,targetPeriodStart).map((row)=>({...row})),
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
