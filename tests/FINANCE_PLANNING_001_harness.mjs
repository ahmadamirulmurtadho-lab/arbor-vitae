import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");

const sql=read("database/ACMS_FINANCE_PLANNING_001.sql");
const privacy=read("public/assets/privacy-vault.js");
const moduleJs=read("public/assets/finance-planning.js");
const style=read("public/assets/finance-planning.css");
const index=read("public/index.html");
const demo=read("public/assets/demo-mode.js");
const domain=read('public/assets/finance-server-domain.js'),sync=read('public/assets/finance-sync.js');

const checks=[];
const check=(name,fn)=>{fn();checks.push(name);};

check("schema creates acms_treasury_plans",()=>assert.match(sql,/create table if not exists public\.acms_treasury_plans/i));
check("schema planning mode is orthogonal to account kind",()=>assert.match(sql,/planning_mode text not null default 'non_budget'/));
check("schema enforces owner-blind mask",()=>assert.match(sql,/acms_treasury_plans_owner_blind_mask_check/));
check("schema enables RLS",()=>assert.match(sql,/alter table public\.acms_treasury_plans enable row level security/i));
check("schema has own-user policies",()=>assert.match(sql,/ACMS treasury plans select own/));
check("dynamic budget is not persisted",()=>assert.doesNotMatch(sql,/dynamic_budget\s+(numeric|integer|text)/i));
check("server domain retains planning mode",()=>assert.match(domain,/acms_accounts:[^\n]*planning_mode/));
check("server domain retains budget amount and explicit presence",()=>assert.match(domain,/acms_treasury_plans:[^\n]*budget_amount budget_is_set/));
check("server domain retains potential income and explicit presence",()=>assert.match(domain,/acms_treasury_plans:[^\n]*potential_income_amount potential_income_is_set/));
check("native Finance routes only its canonical tables to the server",()=>assert.match(sync,/d\.financeTables\.includes\(path\)/));
check("historical encrypted columns retain the native decoder",()=>assert.match(privacy,/name\.endsWith\('_cipher'\)/));
check("calculation policy is expense-only",()=>assert.match(moduleJs,/budgetConsumption:\s*"expense_only"/));
check("potential income does not affect budget math",()=>assert.match(moduleJs,/potentialIncomeAffectsBudget:\s*false/));
check("module distinguishes blank potential from explicit zero",()=>assert.match(moduleJs,/potential_income_is_set:potentialRaw!==""/));
check("module blocks non-demo writes when privacy vault locked",()=>assert.match(moduleJs,/if\(!privacyReady\(\)\)/));
check("finance module is loaded after app.js",()=>{
  const app=index.indexOf("./assets/app.js");
  const plan=index.indexOf("./assets/finance-planning.js");
  assert.ok(app>=0&&plan>app);
});
check("finance planning stylesheet is present",()=>assert.match(index,/\.\/assets\/finance-planning\.css\?v=fin-plan-(?:001-theme-002|002-reconcile-carry-companion|003-budget-reconciliation)/));
check("finance planning panel inherits active theme instead of forcing white",()=>{
  assert.doesNotMatch(style,/--panel-bg\s*,\s*#ffffff/i);
  assert.doesNotMatch(style,/background:[^;]*#ffffff/i);
  assert.match(style,/\.finance-planning-panel\{[\s\S]*?color:inherit;[\s\S]*?background:transparent;[\s\S]*?currentColor 4%/);
});
check("demo dataset includes planning table",()=>assert.match(demo,/acms_treasury_plans:\s*treasuryPlans/));

console.log(`FINANCE_PLANNING_001_HARNESS_PASS ${checks.length}/${checks.length}`);
for(const name of checks)console.log(`PASS: ${name}`);
