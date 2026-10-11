import fs from 'node:fs/promises';
const read=async path=>JSON.parse(await fs.readFile(path,'utf8'));
const base=await read('worker/thalamus-catalog-042.json');
const approved=await read('docs/evidence/THALAMUS_043_approved_additions.json');
const evidence=await read('docs/evidence/THALAMUS_043_public_headers.json');
const today=evidence.checkedAt.slice(0,10);
const slug=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const additions=approved.resources.map(([id,name,url,group_id,group_label,specialty,access,description],index)=>{
  const check=evidence.results.find(x=>x.id===id),candidate=id==='libgen';
  const jurisdiction=['garuda','sinta','medical-journal-indonesia','acta-medica-indonesiana','bantu-maba'].includes(id)?'Indonesia':'International';
  return {id,name,organization:name,url,group_id,group_label,specialty,specialties:[specialty],category_id:slug(specialty),access,description,jurisdiction,icon:'reference',featured:false,order:300+index,opening_mode:'smart',published:!candidate,verification_status:candidate?'pending':'verified',verified_at:candidate?null:today,
    verification_note:candidate?'Founder-requested candidate retained separately; destination safety and distribution rights unverified.':'Founder-approved destination reconciled with public source/header checks. URL verification is not a medical-content or redistribution-rights endorsement. '+(check?.status>=200&&check.status<300?'Public endpoint responded successfully.':`Automated endpoint availability is limited (${check?.status||'unreachable'}); browser access may differ.`),
    candidate_ids:[],verification_history:candidate?[]:[{date:today,url,status:'verified',method:'founder-approved-url-and-public-source-review'}],type:group_id==='medical-notes'?'Medical study notes':group_id==='medical-dictionaries'?'Medical dictionary':group_id==='medical-books'?'Digital library':group_id==='alternative-libraries'?'Shadow library candidate':'Journals & literature discovery',resource_type:group_id==='alternative-libraries'?'shadow_library':'reference',logo_source:null,logo_license_or_usage:'Clean monogram fallback; no third-party logo rights assumed.',logo_verified_at:null};
});
const resources=[...base.resources,...additions];
const categories=[...base.categories];
for(const item of additions)if(!categories.some(x=>x.id===item.category_id))categories.push({id:item.category_id,name:item.specialty,order:100+categories.length});
const groups=[...base.groups];for(const item of additions)if(!groups.some(x=>x.id===item.group_id))groups.push({id:item.group_id,name:item.group_label});
await fs.writeFile('worker/thalamus-catalog-043.json',JSON.stringify({groups,categories,resources},null,2)+'\n');
const urls=evidence.results.filter(x=>x.embedding==='eligible'&&resources.some(r=>r.id===x.id&&r.published&&!['login_required','membership_required','paid'].includes(r.access))).map(x=>x.url);
await fs.writeFile('worker/thalamus-browsing-043.json',JSON.stringify({checkedAt:evidence.checkedAt,urls},null,2)+'\n');
for(const item of evidence.results)if(item.finalUrl){const u=new URL(item.finalUrl);item.finalUrl=u.origin+u.pathname;}
await fs.writeFile('docs/evidence/THALAMUS_043_public_headers.json',JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({existing:base.resources.length,restoredSubsequentApprovals:additions.length-4,newlyApproved:4,total:resources.length,published:resources.filter(x=>x.published).length,pending:resources.filter(x=>!x.published).map(x=>x.id),embeddedDestinations:urls.length}));
