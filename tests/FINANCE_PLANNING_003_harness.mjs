import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");

const sql=read("database/ACMS_FINANCE_PLANNING_003_BUDGET_RECONCILIATION.sql");
const privacy=read("public/assets/privacy-vault.js");
const planning=read("public/assets/finance-planning.js");
const style=read("public/assets/finance-planning.css");
const index=read("public/index.html");
const app=read("public/assets/app.js");
const demo=read("public/assets/demo-mode.js");
const financeQuery=read("public/assets/companion-finance-query.js");

const checks=[];
const check=(name,fn)=>{fn();checks.push(name);};

check("003 schema creates separate Budget adjustment ledger",()=>{
  assert.match(sql,/create table if not exists public\.acms_treasury_budget_adjustments/i);
  assert.match(sql,/adjustment_amount numeric\(18,2\)/i);
  assert.match(sql,/target_period_start date not null/i);
});
check("003 adjustment ledger keeps owner-blind masks and RLS",()=>{
  assert.match(sql,/acms_treasury_budget_adjustments_owner_blind_mask_check/);
  assert.match(sql,/adjustment_amount = 0/);
  assert.match(sql,/reason = ''/);
  assert.match(sql,/enable row level security/i);
  assert.match(sql,/budget adjustments select own/i);
});
check("server Finance retains adjustment amount/reason and the historical ciphertext decoder",()=>{
  assert.match(read('public/assets/finance-server-domain.js'),/acms_treasury_budget_adjustments:[^\n]*adjustment_amount reason/);
  assert.match(read('public/assets/finance-sync.js'),/api\.withSessionRetry/);
  assert.match(privacy,/name\.endsWith\('_cipher'\)/);
});
check("Original Budget is separate from Effective Budget",()=>{
  assert.match(planning,/originalBudgetImmutableByReconciliation:\s*true/);
  assert.match(planning,/originalBudget=budgetSet\?Number\(plan\?\.budget_amount/);
  assert.match(planning,/effectiveBudget=budgetSet\?Math\.max\(0,Number\(originalBudget\|\|0\)\+adjustmentTotal\)/);
});
check("Budget reconciliation writes only to adjustment ledger",()=>{
  const start=planning.indexOf("async function saveBudgetAdjustment");
  const end=planning.indexOf("async function saveReconciliationFromModal",start);
  const block=planning.slice(start,end);
  assert.match(block,/restRequest\(ADJUSTMENT_TABLE/);
  assert.doesNotMatch(block,/restRequest\(TABLE/);
  assert.doesNotMatch(block,/acms_transactions/);
  assert.doesNotMatch(block,/acms_period_balances/);
});
check("reconciliation accepts current or next period only",()=>{
  assert.match(planning,/function targetPeriodOptions\(\)/);
  assert.match(planning,/Periode berjalan/);
  assert.match(planning,/Periode berikutnya/);
  assert.match(planning,/Target rekonsiliasi harus periode berjalan atau periode berikutnya/);
});
check("moving deficit shifts adjustment without overwriting Original Budget",()=>{
  assert.match(planning,/function moveCurrentDeficitToNextPeriod/);
  assert.match(planning,/target_period_start:p\.start,adjustment_amount:-gap/);
  assert.match(planning,/target_period_start:next\.start,adjustment_amount:gap/);
});
check("Dashboard Treasury Budget action opens dedicated editor first",()=>{
  assert.match(app,/treasuryQuickPlanningButton/);
  assert.match(app,/ACMS_FINANCE_PLANNING\?\.openPlanningEditor/);
  assert.match(index,/id="financePlanningEditorModal"/);
  assert.match(index,/id="financePlanningEditorBudget"/);
});
check("dedicated planning editor labels Original Budget explicitly",()=>{
  assert.match(index,/for="financePlanningEditorBudget">Original Budget/);
  assert.match(index,/Rekonsiliasi Budget dicatat sebagai adjustment terpisah/);
});
check("deficit notification is generated from live Planning metrics",()=>{
  assert.match(index,/id="financeDeficitNotifications"/);
  assert.match(planning,/function renderDeficitNotifications\(\)/);
  assert.match(planning,/row\.budgetSet&&Number\(row\.fundingGap\|\|0\)>0\.01/);
  assert.match(planning,/data-finplan-reconcile/);
});
check("clicking deficit notification opens Budget reconciliation",()=>{
  assert.match(planning,/const reconcileButton=event\.target\.closest\?\.\("\[data-finplan-reconcile\]"\)/);
  assert.match(planning,/openReconciliation\(reconcileButton\.dataset\.finplanReconcile\)/);
  assert.match(index,/id="financeReconciliationModal"/);
});
check("reconciliation UI exposes period target and adjustment preview",()=>{
  assert.match(index,/id="financeReconciliationTarget"/);
  assert.match(index,/id="financeReconciliationDirection"/);
  assert.match(index,/id="financeReconciliationAmount"/);
  assert.match(index,/id="financeReconciliationSummary"/);
  assert.match(index,/id="financeReconciliationHistory"/);
});
check("deficit notification refreshes through normal app renders",()=>{
  assert.match(planning,/window\.addEventListener\("acms:app-render"/);
  assert.match(planning,/renderDeficitNotifications\(\)/);
});
check("Finance Planning 003 retains Potential Income as planning-only",()=>{
  assert.match(planning,/potentialIncomeAffectsBudget:\s*false/);
  assert.match(planning,/expectedCoverage=displayBalance\+\(potentialSet\?/);
});
check("Companion reads Original Adjustment and Effective Budget",()=>{
  assert.match(financeQuery,/Original Budget/);
  assert.match(financeQuery,/adjustment/);
  assert.match(financeQuery,/Effective Budget/);
});
check("demo fixture includes Budget adjustment ledger",()=>{
  assert.match(demo,/acms_treasury_budget_adjustments:\s*treasuryBudgetAdjustments/);
});
check("Finance 003 remains theme aware and keyboard visible",()=>{
  assert.match(style,/\.finance-deficit-notice:focus-visible/);
  assert.match(style,/color:inherit/);
  assert.doesNotMatch(style,/background:[^;]*#ffffff/i);
});
check("Finance 003 dialogs retain mobile and print handling",()=>{
  assert.match(style,/@media \(max-width:700px\)/);
  assert.match(style,/#financePlanningEditorModal/);
  assert.match(style,/#financeReconciliationModal/);
});
check("003 assets are cache-busted",()=>{
  assert.match(index,/finance-planning\.css\?v=fin-plan-003-budget-reconciliation/);
  assert.match(index,/finance-planning\.js\?v=fin-plan-003-budget-reconciliation/);
  assert.match(index,/finplan=003/);
});

console.log(`FINANCE_PLANNING_003_HARNESS_PASS ${checks.length}/${checks.length}`);
for(const name of checks)console.log(`PASS: ${name}`);
