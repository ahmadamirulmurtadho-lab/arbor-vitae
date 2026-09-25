import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {webcrypto} from "node:crypto";

const context=vm.createContext({window:{},crypto:webcrypto,TextEncoder});
vm.runInContext(fs.readFileSync("public/assets/transaction-admin-fees.js","utf8"),context);
const fees=context.window.ACMSAdminFees;
const plain=value=>JSON.parse(JSON.stringify(value));
let checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++;console.log(`PASS ${checks}: ${message}`);};
const parent={id:"00000000-0000-4000-8000-000000000019",user_id:"user-a",transaction_date:"2026-09-24",transaction_type:"transfer",amount:100000,from_account_id:"A",to_account_id:"B",category_id:null,valuation_direction:1,compliance_status:"Patuh",purpose:null,evaluation:null,reconciliation_plan:null,notes:"Catatan asli",admin_fee:2500};
const rows=plain(await fees.buildRows(parent,null,[]));
check(rows.length===2&&rows[1].amount===2500&&rows[1].from_account_id==="A","transfer fee debits sender only");
check(rows[0].amount===100000&&rows[0].to_account_id==="B","recipient receives principal intact");
const retry=plain(await fees.buildRows(parent,null,[]));
check(retry[1].id===rows[1].id,"retry retains fee identity");
const wire=fees.encode("acms_transactions",rows);
check(!Object.hasOwn(wire[0],"admin_fee_id")&&!Object.hasOwn(wire[1],"admin_parent_id"),"no new plaintext schema fields");
assert.deepEqual(plain(fees.decode("acms_transactions",wire)),rows);checks++;
const zero=plain(await fees.buildRows({...parent,admin_fee:0},rows[0],rows));
check(zero[1].amount===0&&zero[1].id===rows[1].id&&!fees.visible(zero[1]),"zeroing fee retains atomic pair and hides inactive fee");
const changed=plain(await fees.buildRows({...parent,transaction_date:"2026-10-01",from_account_id:"C",admin_fee:6500},rows[0],rows));
check(changed[1].transaction_date==="2026-10-01"&&changed[1].from_account_id==="C"&&changed[1].amount===6500,"fee follows date, treasury and amount edits");
for(const type of ["income","debt_increase","receivable_payment","dividend_income"]){
 const income=plain(await fees.buildRows({...parent,transaction_type:type,from_account_id:null},null,[]));
 check(income[1].from_account_id==="B"&&income[0].amount-income[1].amount===97500,`${type} retains gross and net receipt`);
}
for(const type of ["expense","debt_payment","loan_given"]){
 const expense=plain(await fees.buildRows({...parent,transaction_type:type,to_account_id:null},null,[]));
 check(expense[0].amount+expense[1].amount===102500,`${type} total includes fee once`);
}
for(const value of [-1,1.5,Infinity,NaN,"bad",Number.MAX_SAFE_INTEGER+1])assert.throws(()=>fees.amount(value));
checks++;check((await fees.buildRows({...parent,admin_fee:0},null,[])).length===1,"zero fee creates no extra row");
await assert.rejects(()=>fees.buildRows(parent,rows[0],[]));checks++;
await assert.rejects(()=>fees.buildRows(parent,rows[1],rows));checks++;
const settings={user_id:"A",report_note:"Catatan laporan",admin_fee_presets:[0,1500,5000]};
assert.deepEqual(plain(fees.decode("acms_settings",fees.encode("acms_settings",settings))),settings);checks++;
check(fees.decode("acms_transactions",{notes:"legacy note"}).notes==="legacy note","legacy notes remain intact");
check(fees.decode("acms_transactions",{notes:'{"format":"other","notes":"x"}'}).notes.includes("other"),"ordinary JSON notes remain intact");

const app=fs.readFileSync("public/assets/app.js","utf8");
function extract(name){const start=app.search(new RegExp(`  (?:async )?function ${name}\\(`));assert.ok(start>=0,name);const tail=app.slice(start);const end=tail.slice(3).search(/\n  (?:async )?function /);return end<0?tail:tail.slice(0,end+3);}
const state={transactions:[],settings:{},user:{id:"A"}};
const database=new Map();let requests=0,fail=false;
const api={
 async upsert(table,items){requests++;if(fail)throw new Error("offline");const decoded=plain(fees.decode(table,fees.encode(table,items)));decoded.forEach(row=>database.set(row.id,row));return decoded;},
 async insert(table,items){return this.upsert(table,items);},
 async update(table,id,row){return (await this.upsert(table,[row]))[0];},
 async delete(table,id){requests++;if(fail)throw new Error("offline");database.delete(id);},
 async restRequest(table,options){requests++;if(fail)throw new Error("offline");for(const id of options.query.id.slice(4,-1).split(","))database.delete(id);}
};
state.api=api;context.state=state;
vm.runInContext(extract("persistTransactionWithAdminFee")+extract("removeTransactionWithAdminFee"),context);
const saved=await context.persistTransactionWithAdminFee(parent);
check(requests===1&&database.size===2&&state.transactions.length===2,"parent and fee save in one request");
fail=true;await assert.rejects(()=>context.persistTransactionWithAdminFee({...parent,admin_fee:6500},saved));
check(database.get(rows[1].id).amount===2500&&state.transactions.find(row=>row.admin_parent_id).amount===2500,"failed write leaves both local and stored amounts unchanged");
fail=false;await context.persistTransactionWithAdminFee({...parent,admin_fee:6500},saved);
check(database.size===2&&state.transactions.length===2,"editing does not duplicate fee rows");
const prior=requests;await context.removeTransactionWithAdminFee(state.transactions.find(row=>row.id===parent.id));
check(requests===prior+1&&database.size===0&&state.transactions.length===0,"one delete removes parent and fee");
await context.persistTransactionWithAdminFee(parent);
check(database.size===2&&database.get(rows[1].id).amount===2500,"restore reuses pair identity and fee value");
console.log(`ADMIN_FEES_019: ${checks} checks PASS`);
