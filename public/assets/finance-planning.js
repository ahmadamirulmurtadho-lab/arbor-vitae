(() => {
  "use strict";

  const VERSION = "finance-planning-001";
  const TABLE = "acms_treasury_plans";
  const CALCULATION_POLICY = Object.freeze({
    budgetConsumption: "expense_only",
    potentialIncomeAffectsBudget: false,
    dynamicBudgetPersistence: "derived_only",
    remainingDays: "inclusive_period_days"
  });

  const planCache = new Map();
  const modeOverrides = new Map();
  let loadingKey = "";
  let unavailable = false;

  const bridge = () => window.ACMS_APP_BRIDGE;
  const privacyReady = () => Boolean(window.ACMS_PRIVACY?.isUnlocked?.());
  const snapshot = () => bridge()?.getSnapshot?.() || {};
  const money = (value) => bridge()?.formatMoney?.(Number(value || 0)) || new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value||0));
  const cleanNumber = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g,(ch)=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#039;",'"':"&quot;"}[ch]));

  function key(accountId, periodStart){ return `${accountId}|${periodStart}`; }
  function period(){
    const s=snapshot();
    return s.period || null;
  }
  function accountMode(account){
    return modeOverrides.get(String(account?.id||"")) || String(account?.planning_mode||"non_budget");
  }
  function getPlan(accountId, periodStart=period()?.start){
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
  function metrics(account){
    const p=period(),plan=getPlan(account.id,p?.start),mode=accountMode(account);
    const budgetSet=Boolean(plan?.budget_is_set);
    const budget=budgetSet?Number(plan?.budget_amount||0):null;
    const spent=p?spentForAccount(account.id,p):0;
    const remaining=budgetSet?budget-spent:null;
    const days=p?remainingDays(p):0;
    const daily=budgetSet&&days>0?remaining/days:null;
    const potentialSet=Boolean(plan?.potential_income_is_set);
    return {
      mode,budgetSet,budget,spent,remaining,days,daily,
      potentialSet,potentialIncome:potentialSet?Number(plan?.potential_income_amount||0):null
    };
  }

  async function loadPlans(){
    const b=bridge(),p=period();
    if(!b?.restRequest||!p?.start)return;
    if(!privacyReady()&&!b.isDemoMode?.())return;
    const loadId=`${p.start}:${snapshot().accounts?.length||0}`;
    if(loadingKey===loadId)return;
    loadingKey=loadId;
    try{
      const {data}=await b.restRequest(TABLE,{query:{select:"*",period_start:`eq.${p.start}`,order:"created_at.asc"}});
      for(const row of (Array.isArray(data)?data:[])){
        planCache.set(key(row.account_id,row.period_start),row);
      }
      unavailable=false;
    }catch(error){
      unavailable=true;
      console.warn("[FIN-PLAN-001] planning table unavailable",error);
    }finally{
      loadingKey="";
    }
  }

  function metricHtml(label,value){
    return `<div class="finance-planning-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  }

  function settingsPanel(account){
    const p=period(),m=metrics(account),demo=Boolean(bridge()?.isDemoMode?.());
    const budgetValue=m.budgetSet?String(m.budget):"";
    const potentialValue=m.potentialSet?String(m.potentialIncome):"";
    const dynamicText=!m.budgetSet?"Belum tersedia":m.days<=0?"Periode selesai":money(m.daily);
    const remainingText=!m.budgetSet?"—":money(m.remaining);
    const overrun=m.budgetSet&&m.remaining<0?money(Math.abs(m.remaining)):"—";
    const disabled=demo?"disabled":"";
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
            ${metricHtml("Pengeluaran Budget",money(m.spent))}
            ${metricHtml("Sisa Budget",remainingText)}
            ${metricHtml("Dynamic Budget / Hari",dynamicText)}
            ${metricHtml("Melebihi Budget",overrun)}
          </div>
          <p class="finance-planning-note">Potential Income disimpan sebagai data perencanaan dan belum memengaruhi saldo, transaksi, Sisa Budget, atau Dynamic Budget pada FIN-PLAN-001.</p>
          <div class="finance-planning-actions">
            <button class="button primary" data-finplan-save="${escapeHtml(account.id)}" type="button" ${disabled}>Simpan Perencanaan</button>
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
      if(m.mode==="budget"&&m.budgetSet)parts.push(`Sisa ${money(m.remaining)}`);
      if(m.mode==="budget"&&m.budgetSet&&m.days>0)parts.push(`Dynamic ${money(m.daily)}/hari`);
      if(m.potentialSet)parts.push(`Potential Income ${money(m.potentialIncome)}`);
      body.insertAdjacentHTML("beforeend",`<div class="finance-planning-dashboard"><span class="finance-planning-chip">${escapeHtml(parts.join(" • "))}</span></div>`);
    }
  }

  async function refresh(){
    if(!bridge()?.getSnapshot)return;
    await loadPlans();
    renderSettings();
    renderDashboard();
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
      const b=bridge(),user=b.getCurrentUser?.();
      await b.restRequest("acms_accounts",{
        method:"PATCH",
        query:{id:`eq.${accountId}`},
        body:{planning_mode:mode},
        headers:{Prefer:"return=representation"}
      });
      const body={
        user_id:user?.id,
        account_id:accountId,
        period_start:p.start,
        budget_amount:budget===null?0:budget,
        budget_is_set:mode==="budget",
        potential_income_amount:potential===null?0:potential,
        potential_income_is_set:potentialRaw!==""
      };
      const {data}=await b.restRequest(TABLE,{
        method:"POST",
        query:{on_conflict:"user_id,account_id,period_start"},
        body:[body],
        headers:{Prefer:"resolution=merge-duplicates,return=representation"}
      });
      const saved=Array.isArray(data)?data[0]:null;
      if(saved)planCache.set(key(accountId,p.start),saved);
      modeOverrides.set(accountId,mode);
      b.notify?.("Perencanaan Treasury tersimpan.","success",3200);
      await refresh();
    }catch(error){
      console.error("[FIN-PLAN-001] save failed",error);
      if(errorNode){
        errorNode.textContent=unavailable?"Skema Finance Planning belum diterapkan pada database.":"Perencanaan belum dapat disimpan.";
        errorNode.classList.remove("hidden");
      }
    }finally{
      button.disabled=false;
    }
  }

  document.addEventListener("change",(event)=>{
    const select=event.target.closest?.("[data-finplan-mode]");
    if(!select)return;
    const panel=select.closest("[data-finplan-panel]");
    panel?.querySelector("[data-finplan-budget-field]")?.toggleAttribute("hidden",select.value!=="budget");
  });

  document.addEventListener("click",(event)=>{
    const button=event.target.closest?.("[data-finplan-save]");
    if(button)void saveFromButton(button);
  });

  window.addEventListener("acms:app-render",()=>{void refresh();});
  window.addEventListener("acms:tab-change",()=>{setTimeout(()=>void refresh(),0);});
  window.addEventListener("acms:demo-mode-change",()=>{setTimeout(()=>void refresh(),0);});
  document.addEventListener("DOMContentLoaded",()=>{setTimeout(()=>void refresh(),0);});

  window.ACMS_FINANCE_PLANNING=Object.freeze({
    VERSION,
    CALCULATION_POLICY,
    refresh,
    getPlan:(accountId,periodStart)=>getPlan(accountId,periodStart),
    getMetrics:(accountId)=>{
      const account=(snapshot().accounts||[]).find((a)=>String(a.id)===String(accountId));
      return account?{...metrics(account)}:null;
    }
  });
})();
