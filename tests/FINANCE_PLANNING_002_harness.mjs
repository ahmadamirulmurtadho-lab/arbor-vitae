import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");

const planning=read("public/assets/finance-planning.js");
const style=read("public/assets/finance-planning.css");
const index=read("public/index.html");
const app=read("public/assets/app.js");
const financeQuery=read("public/assets/companion-finance-query.js");
const coreWrite=read("public/assets/companion-core-financial-write.js");
const chatActions=read("public/assets/companion-chat-actions.js");
const registry=read("public/assets/companion-capability-registry.js");
const fifi=read("public/assets/companion-fifi-generic-engine.js");

const checks=[];
const check=(name,fn)=>{fn();checks.push(name);};

check("Finance Planning 002 contract remains present in successor",()=>assert.match(planning,/VERSION\s*=\s*"finance-planning-(?:002|003)"/));
check("Potential Income enters funding reconciliation only",()=>{
  assert.match(planning,/potentialIncomeAffectsBudget:\s*false/);
  assert.match(planning,/potentialIncomeAffectsFundingReconciliation:\s*true/);
  assert.match(planning,/expectedCoverage=displayBalance\+\(potentialSet\?/);
  assert.match(planning,/fundingGap=budgetSet\?Math\.max\(0,-fundingDifference\)/);
});
check("Defisit Pendanaan remains distinct from saldo reconciliation",()=>{
  assert.match(planning,/fundingGap/);
  assert.match(planning,/reconciliationDifference/);
  assert.match(planning,/Defisit Pendanaan/);
  assert.match(planning,/Rekonsiliasi Saldo/);
});
check("carry-forward reads nearest prior planning row",()=>{
  assert.match(planning,/period_start:`lte\.\$\{p\.start\}`/);
  assert.match(planning,/order:"period_start\.desc"/);
  assert.match(planning,/__carried_from/);
  assert.match(planning,/__virtual:true/);
});
check("carry-forward stays virtual until an explicit save",()=>{
  assert.match(planning,/id:null/);
  assert.match(planning,/savePlan/);
  assert.match(planning,/period_start:periodStart/);
});
check("planning snapshot exposes aggregate finance evaluation",()=>{
  assert.match(planning,/function getPlanningSnapshot\(\)/);
  assert.match(planning,/funding_gap:/);
  assert.match(planning,/reconciliation_absolute:/);
  assert.match(planning,/carried_plans:/);
});
check("Komposisi Dana has evaluation ticker and Fifi handoff",()=>{
  assert.match(index,/id="financeEvaluationStrip"/);
  assert.match(planning,/function renderEvaluationStrip\(\)/);
  assert.match(planning,/data-finplan-open-companion/);
  assert.match(planning,/ACMSFocusCompanion/);
  assert.match(planning,/ACMSCompanionChat/);
});
check("ticker is not an aria-live loop",()=>assert.doesNotMatch(index,/id="financeEvaluationStrip"[^>]*aria-live/));
check("ticker respects reduced motion",()=>assert.match(style,/@media \(prefers-reduced-motion:reduce\)/));
check("Treasury quick actions expose canonical Settings and Finance Planning",()=>{
  assert.match(index,/id="treasuryQuickManageButton"/);
  assert.match(index,/id="treasuryQuickPlanningButton"/);
  assert.match(app,/function openDashboardTreasurySettings/);
  assert.match(app,/revealAccountEditor\(targetId/);
  assert.match(app,/ACMS_FINANCE_PLANNING\?\.refresh/);
});
check("Companion finance query can read planning",()=>{
  assert.match(financeQuery,/planning_account/);
  assert.match(financeQuery,/planning_summary/);
  assert.match(financeQuery,/ACMS_FINANCE_PLANNING/);
});
check("Companion write flow owns Budget and Potential Income",()=>{
  assert.match(coreWrite,/finance\.planning\.set/);
  assert.match(coreWrite,/planningIntent/);
  assert.match(coreWrite,/potential_income_amount/);
  assert.match(coreWrite,/budget_amount/);
});
check("Companion action executor exposes planning read and write",()=>{
  assert.match(chatActions,/case "finance\.get_planning"/);
  assert.match(chatActions,/case "finance\.planning\.set"/);
  assert.match(chatActions,/ACMS_FINANCE_PLANNING\?\.savePlan/);
});
check("Capability registry governs planning read and write",()=>{
  assert.match(registry,/finance\.planning\.read/);
  assert.match(registry,/finance\.planning\.set/);
  assert.match(registry,/ACMS_FINANCE_PLANNING\.savePlan/);
});
check("Fifi local finance arbitration recognizes planning terms",()=>{
  assert.match(fifi,/potential income/);
  assert.match(fifi,/defisit pendanaan/);
  assert.match(fifi,/carry\[- \]\?forward/);
});
check("Finance Planning 002 assets remain cache-busted in approved successor",()=>{
  assert.match(index,/finance-planning\.css\?v=fin-plan-(?:002-reconcile-carry-companion|003-budget-reconciliation)/);
  assert.match(index,/finance-planning\.js\?v=fin-plan-(?:002-reconcile-carry-companion|003-budget-reconciliation)/);
  assert.match(index,/finplan=00[23]/);
});

console.log(`FINANCE_PLANNING_002_HARNESS_PASS ${checks.length}/${checks.length}`);
for(const name of checks)console.log(`PASS: ${name}`);
