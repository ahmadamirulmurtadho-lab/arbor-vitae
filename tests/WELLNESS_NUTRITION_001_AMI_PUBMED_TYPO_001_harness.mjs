import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {normalizeNcbiSpellingXml,searchNcbiPubMed} from "../worker/ami-ncbi.js";

let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.stack||error.message}`);}}

const engineSource=fs.readFileSync("public/assets/companion-ami-wellness-engine.js","utf8");
const uiSource=fs.readFileSync("public/assets/companion-ami-ui.js","utf8");
const html=fs.readFileSync("public/index.html","utf8");
const chat=fs.readFileSync("public/assets/companion-ami-chat.js","utf8");
const worker=fs.readFileSync("worker/index.js","utf8");
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(engineSource,ctx);const engine=ctx.window.ACMSCompanionAmiWellnessEngine;

await check("WELL-001 BMI reference is Asia-Pacific",()=>{assert.equal(engine.bmiReference.id,"ASIA_PACIFIC_ADULT_BMI_CLASSIFICATION");assert.equal(engine.bmiReference.source_id,"KEMENKES_IMT_ASIA_PASIFIK");});
await check("WELL-002 BMI 24.6 is overweight",()=>{const r=engine.calculateBmiCategory(24.6,20);assert.equal(r.key,"overweight");assert.equal(r.label,"Kelebihan berat badan");});
await check("WELL-003 BMI 25 is obesity I",()=>assert.equal(engine.calculateBmiCategory(25,20).key,"obesity_1"));
await check("WELL-004 BMI 30 is obesity II",()=>assert.equal(engine.calculateBmiCategory(30,20).key,"obesity_2"));
await check("WELL-005 under 18 remains BMI-for-age",()=>assert.equal(engine.calculateBmiCategory(22,16).status,"needs_bmi_for_age"));
await check("WELL-006 Kemenkes macro range metadata",()=>{assert.deepEqual(JSON.parse(JSON.stringify(engine.macroReference.carbohydrate)),{min_percent:45,max_percent:65,kcal_per_g:4});assert.deepEqual(JSON.parse(JSON.stringify(engine.macroReference.protein)),{min_percent:10,max_percent:20,kcal_per_g:4});assert.deepEqual(JSON.parse(JSON.stringify(engine.macroReference.fat)),{min_percent:20,max_percent:25,kcal_per_g:9});});
await check("WELL-007 2000 kcal carbohydrate range",()=>{const r=engine.macroRangeFromEnergy(2000,engine.macroReference.carbohydrate);assert.equal(r.min_g,225);assert.equal(r.max_g,325);});
await check("WELL-008 2000 kcal protein range",()=>{const r=engine.macroRangeFromEnergy(2000,engine.macroReference.protein);assert.equal(r.min_g,50);assert.equal(r.max_g,100);});
await check("WELL-009 2000 kcal fat range",()=>{const r=engine.macroRangeFromEnergy(2000,engine.macroReference.fat);assert.ok(Math.abs(r.min_g-44.44444444444444)<1e-9);assert.ok(Math.abs(r.max_g-55.55555555555556)<1e-9);});
await check("WELL-010 calculated result exposes explicit ranges",()=>{const r=engine.calculate({age:20,sex:"male",weight_kg:68,height_cm:166,activity_level:"moderate"});for(const k of ["carbohydrate_g_min","carbohydrate_g_max","protein_g_min","protein_g_max","fat_g_min","fat_g_max"])assert.ok(Number.isFinite(r[k]),k);});
await check("WELL-011 UI renders range with percent",()=>{assert.match(uiSource,/setRangeResult/);assert.match(uiSource,/% energi/);assert.match(html,/Karbohidrat \(rentang energi\)/);});
await check("WELL-012 chat sends range canonical fields",()=>{assert.match(chat,/carbohydrate_g_min:result\.carbohydrate_g_min/);assert.match(chat,/protein_percent_max:result\.protein_percent_max/);assert.match(chat,/KEMENKES_IMT_ASIA_PASIFIK/);});
await check("WELL-013 worker tells Ami to use ranges, not single target",()=>{assert.match(worker,/rentang makronutrien canonical berbasis TDEE/);assert.match(worker,/jangan mengganti dengan satu angka target/);});

await check("NCBI-TYPO-001 ESpell correction parser",()=>{const r=normalizeNcbiSpellingXml("<?xml version=\"1.0\"?><eSpellResult><Query>denguee</Query><CorrectedQuery>dengue</CorrectedQuery></eSpellResult>","denguee");assert.equal(r.ok,true);assert.equal(r.corrected_query,"dengue");assert.equal(r.changed,true);});
await check("NCBI-TYPO-002 unchanged ESpell suggestion ignored",()=>{const r=normalizeNcbiSpellingXml("<eSpellResult><CorrectedQuery>dengue</CorrectedQuery></eSpellResult>","dengue");assert.equal(r.ok,true);assert.equal(r.corrected_query,null);assert.equal(r.changed,false);});
await check("NCBI-TYPO-003 zero-result typo auto-corrects once",async()=>{
  const urls=[],sleeps=[];let searchCalls=0;
  const fetchFn=async(url)=>{const u=String(url);urls.push(u);
    if(u.includes("esearch.fcgi")){searchCalls++;return new Response(JSON.stringify(searchCalls===1?{esearchresult:{count:"0",idlist:[]}}:{esearchresult:{count:"1",idlist:["37334355"]}}),{status:200,headers:{"content-type":"application/json"}});}
    if(u.includes("espell.fcgi"))return new Response("<eSpellResult><Query>denguee</Query><CorrectedQuery>dengue</CorrectedQuery></eSpellResult>",{status:200,headers:{"content-type":"application/xml"}});
    if(u.includes("esummary.fcgi"))return new Response(JSON.stringify({result:{uids:["37334355"],"37334355":{uid:"37334355",title:"Dengue virus neutralizing antibody: a review of targets, cross-reactivity, and antibody-dependent enhancement.",authors:[{name:"Sarker A"}],fulljournalname:"Frontiers in immunology",pubdate:"2023",articleids:[]}}}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error(`unexpected URL ${u}`);
  };
  const result=await searchNcbiPubMed({query:"denguee",limit:1,fetchFn,cacheApi:null,sleepFn:async(ms)=>sleeps.push(ms)});
  assert.equal(result.ok,true);assert.equal(result.auto_corrected,true);assert.equal(result.original_query,"denguee");assert.equal(result.corrected_query,"dengue");assert.equal(result.results[0].pmid,"37334355");assert.equal(searchCalls,2);assert.equal(urls.filter(u=>u.includes("espell.fcgi")).length,1);assert.deepEqual(sleeps,[340,340,340]);assert.equal(result.request_discipline.request_count,4);
});
await check("NCBI-TYPO-004 no correction does not invent source",async()=>{
  let calls=0;const fetchFn=async(url)=>{calls++;const u=String(url);if(u.includes("esearch.fcgi"))return new Response(JSON.stringify({esearchresult:{count:"0",idlist:[]}}),{status:200});if(u.includes("espell.fcgi"))return new Response("<eSpellResult><CorrectedQuery></CorrectedQuery></eSpellResult>",{status:200});throw new Error("unexpected");};
  const result=await searchNcbiPubMed({query:"xyzqwertymedical",limit:1,fetchFn,cacheApi:null,sleepFn:async()=>{}});assert.equal(result.ok,true);assert.equal(result.result_count,0);assert.equal(result.auto_corrected,false);assert.equal(calls,2);
});

console.log(`WELLNESS-NUTRITION-001 + AMI-PUBMED-TYPO-001: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
