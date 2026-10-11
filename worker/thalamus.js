import CURATED from "./thalamus-catalog-043.json" with {type:"json"};
import BROWSING from "./thalamus-browsing-043.json" with {type:"json"};
import COMMUNITY from "./thalamus-sources-045.json" with {type:"json"};
export const THALAMUS_VERSION = "thalamus-044";
const founderLinkListing = input => input?.id === "libgen" && input?.url === "https://libgen.li/";
const libgenDisclosure = "Shadow library requested by Founder, not an official open-access publisher. Access, destination safety and distribution rights remain unverified. No mirroring, copyright bypass or automatic downloads are provided.";
export const THALAMUS_CATALOG_KEY = "__learning/thalamus/catalog.json";
const MAX_RESOURCES = 120;
const MAX_CATEGORIES = 80;
const COMMUNITY_NOTE = "Dicantumkan atas permintaan Founder. Afiliasi, isi, akses setiap tautan, dan izin distribusi belum diverifikasi. Tidak ada penyalinan materi atau unduhan otomatis.";
const communityListing = input => COMMUNITY.some(item=>item.id===input?.id&&item.url===input?.url);
const communitySeeds = COMMUNITY.map((item,index)=>({
  id:item.id,name:`${item.platform} - ${item.name}`,organization:item.name,url:item.url,
  specialty:"Medical Education",specialties:["Medical Education",item.platform],category_id:"medical-education",
  type:item.platform==="Google Drive"?"Koleksi pembelajaran komunitas":"Direktori tautan komunitas",
  description:`${item.platform==="Google Drive"?"Koleksi pembelajaran kedokteran":"Direktori tautan pembelajaran kedokteran"}: ${item.name}. ${item.access_note||"Akses dan ketentuan penggunaan mengikuti pengelola serta setiap sumber tujuan."} Afiliasi institusi dan izin distribusi belum diverifikasi.`,
  access:item.access||"unverified",icon:"reference",group_id:"medical-notes",group_label:"Medical Learning & Visual Notes",
  jurisdiction:item.jurisdiction,featured:item.priority===true,order:310+index,opening_mode:"smart",published:true,
  verification_status:"pending",verified_at:null,verification_note:COMMUNITY_NOTE,candidate_ids:[],verification_history:[]
}));
const catalogSeeds = [...CURATED.resources.map(item=>item.id==="bantu-maba"?{...item,name:communitySeeds.find(seed=>seed.id===item.id).name}:item),...communitySeeds.filter(item=>!CURATED.resources.some(seed=>seed.id===item.id))];

const SEED = Object.freeze([
  {
    id: "esc-chat", organization: "European Society of Cardiology", name: "ESC Chat",
    specialty: "Cardiology", type: "Guideline-Based AI Assistant", access: "login_required",
    url: "https://www.escardio.org/guidelines/clinical-practice-guidelines/esc-chat/",
    description: "AI-powered assistant for exploring evidence-based cardiovascular guidelines published by the European Society of Cardiology.",
    icon: "cardiology", category_id:"cardiology", verified_at: "2026-10-10", published: true, order: 10
  },
  {
    id: "asco-guidelines-assistant", organization: "American Society of Clinical Oncology", name: "ASCO Guidelines Assistant",
    specialty: "Oncology", type: "Guideline-Based AI Assistant", access: "membership_required",
    url: "https://www.asco.org/practice-patients/guidelines/assistant",
    description: "Guideline-based AI assistant supporting the exploration of evidence-based oncology recommendations.",
    icon: "oncology", category_id:"oncology", verified_at: "2026-10-10", published: true, order: 20
  },
  {
    id: "eano-guidelines", organization: "European Association of Neuro-Oncology", name: "EANO Guidelines",
    specialty: "Neuro-Oncology", type: "Clinical Practice Guidelines", access: "access_varies",
    url: "https://www.eano.eu/publications/eano-guidelines/",
    description: "Evidence-based clinical guidelines for brain tumors and other neuro-oncological conditions.",
    icon: "neuro-oncology", category_id:"neuro-oncology", verified_at: "2026-10-10", published: true, order: 30
  },
  {
    id: "ean-guidelines", organization: "European Academy of Neurology", name: "EAN Guidelines",
    specialty: "Neurology", type: "Clinical Practice Guidelines", access: "access_varies",
    url: "https://www.ean.org/research/ean-guidelines",
    description: "Evidence-based clinical guidelines covering neurological disorders.",
    icon: "neurology", category_id:"neurology", verified_at: "2026-10-10", published: true, order: 40
  }
]);

const INITIAL_CATEGORIES = Object.freeze([
  {id:"cardiology",name:"Cardiology",order:10},
  {id:"oncology",name:"Oncology",order:20},
  {id:"neurology",name:"Neurology",order:30},
  {id:"neuro-oncology",name:"Neuro-Oncology",order:40}
]);

const ACCESS = new Set(["free","login_required","membership_required","paid","access_varies","unverified","freemium"]);
const ICONS = new Set(["cardiology","oncology","neurology","neuro-oncology","reference"]);
const MODES = new Set(["smart","prefer_in_app","external"]);
const ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanText(value,max){return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function cleanId(value){const id=String(value||"").trim().toLowerCase();if(!ID.test(id))throw new Error("INVALID_ID");return id;}
function cleanOrder(value){const n=Number(value);return Number.isInteger(n)&&n>=0&&n<=100000?n:0;}

export function validateThalamusUrl(value){
  let parsed;
  try{parsed=new URL(String(value||""));}catch{throw new Error("INVALID_URL");}
  const host=parsed.hostname.toLowerCase();
  if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.port||parsed.hash||!host.includes(".")||
     /(?:^|\.)(?:localhost|local|internal|test|example|invalid)$/.test(host)||
     /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(":")||
     !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host))throw new Error("INVALID_URL");
  return parsed.toString();
}

function canonicalResourceUrl(value){
  const url=new URL(validateThalamusUrl(value));
  url.hostname=url.hostname.replace(/^www\./,"");
  url.pathname=url.pathname.replace(/\/$/,"")||"/";
  url.searchParams.sort();
  return url.toString();
}

export function cleanThalamusResource(input,{allowUnverifiedPublished=false}={}){
  if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("INVALID_RESOURCE");
  const id=cleanId(input.id),name=cleanText(input.name,120),organization=cleanText(input.organization,140);
  const specialty=cleanText(input.specialty,80),type=cleanText(input.type,100),description=cleanText(input.description,700);
  if(!name||!organization||!specialty||!type||!description)throw new Error("INVALID_RESOURCE");
  const access=String(input.access||"");if(!ACCESS.has(access))throw new Error("INVALID_ACCESS");
  const icon=ICONS.has(input.icon)?input.icon:"reference";
  const category_id=cleanId(input.category_id||specialty.toLowerCase().replace(/[^a-z0-9]+/g,"-"));
  const opening_mode=MODES.has(input.opening_mode)?input.opening_mode:"smart";
  const verified_at=/^\d{4}-\d{2}-\d{2}$/.test(String(input.verified_at||""))?String(input.verified_at):null;
  const verification_status=input.verification_status==="pending"?"pending":verified_at?"verified":"pending";
  if(input.published===true&&verification_status!=="verified"&&!allowUnverifiedPublished&&!founderLinkListing(input)&&!communityListing(input))throw new Error("INVALID_VERIFICATION");
  const specialties=[...new Set((Array.isArray(input.specialties)?input.specialties:[specialty]).map(x=>cleanText(x,80)).filter(Boolean))].slice(0,12);
  const candidate_ids=[...new Set((Array.isArray(input.candidate_ids)?input.candidate_ids:[]).map(cleanId))].slice(0,10);
  const verification_history=(Array.isArray(input.verification_history)?input.verification_history:[]).slice(-20).map(x=>({date:cleanText(x.date,10),url:validateThalamusUrl(x.url),status:x.status==="verified"?"verified":"pending",method:cleanText(x.method,100)}));
  return {id,name,organization,specialty,type,description,access,url:validateThalamusUrl(input.url),icon,category_id,
    opening_mode,verified_at,published:input.published===true,order:cleanOrder(input.order),specialties,candidate_ids,
    group_id:cleanId(input.group_id||"other"),group_label:cleanText(input.group_label||"Lainnya",80),
    jurisdiction:input.jurisdiction==="Indonesia"?"Indonesia":"International",featured:input.featured===true,
    resource_type:cleanText(input.resource_type||"reference",80),verification_status,verification_note:founderLinkListing(input)?libgenDisclosure:communityListing(input)&&verification_status==="pending"?COMMUNITY_NOTE:cleanText(input.verification_note,700),verification_history,
    logo_source:input.logo_source?validateThalamusUrl(input.logo_source):null,logo_license_or_usage:cleanText(input.logo_license_or_usage,300),logo_verified_at:/^\d{4}-\d{2}-\d{2}$/.test(String(input.logo_verified_at||""))?input.logo_verified_at:null};
}

export function defaultThalamusCatalog(){
  return cleanThalamusCatalog({categories:[],resources:[]},{seedMissing:true});
}

export function cleanThalamusCatalog(input,{seedMissing=false,grandfathered=[]}={}){
  if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("INVALID_CATALOG");
  const rawCategories=Array.isArray(input.categories)?input.categories:[];
  const rawResources=Array.isArray(input.resources)?input.resources:[];
  if(rawCategories.length>MAX_CATEGORIES||rawResources.length>MAX_RESOURCES)throw new Error("CATALOG_TOO_LARGE");
  const categories=[],categoryIds=new Set();
  for(const item of rawCategories){
    const id=cleanId(item?.id),name=cleanText(item?.name,80);
    if(!name||categoryIds.has(id))throw new Error("INVALID_CATEGORY");
    categoryIds.add(id);categories.push({id,name,order:cleanOrder(item.order)});
  }
  if(seedMissing)for(const item of [...INITIAL_CATEGORIES,...CURATED.categories])if(!categoryIds.has(item.id)){categoryIds.add(item.id);categories.push({...item});}
  const resources=[],resourceIds=new Set();
  for(const original of rawResources){
    let item=original;
    if(seedMissing&&item.id==="bantu-maba"&&item.url==="https://linktr.ee/adamalauddinn"&&["Bantu Maba","Linktree - Bantu Maba"].includes(item.name))item={...item,name:communitySeeds.find(seed=>seed.id===item.id).name};
    if(seedMissing&&input.version!==THALAMUS_VERSION&&founderLinkListing(item)&&item.description===CURATED.resources.find(x=>x.id==="libgen").description&&item.published===false&&item.verification_status==="pending")item={...item,published:true};
    const seed=CURATED.resources.find(x=>x.id===item.id),legacy=SEED.find(x=>x.id===item.id);
    if(seedMissing&&seed&&!Array.isArray(item.candidate_ids)){
      const untouched=legacy&&["name","organization","url","type","description"].every(key=>item[key]===legacy[key]);
      item={...seed,...item,specialties:seed.specialties,group_id:seed.group_id,group_label:seed.group_label,jurisdiction:seed.jurisdiction,candidate_ids:seed.candidate_ids,verification_history:item.verification_history||(untouched?seed.verification_history:[])};
      if(untouched)for(const key of ["name","url","type","description"])item[key]=seed[key];
    }
    const resource=cleanThalamusResource(item,{allowUnverifiedPublished:grandfathered.some(x=>x.id===item.id&&x.url===item.url)});
    if(resourceIds.has(resource.id))throw new Error("DUPLICATE_RESOURCE");
    if(!categoryIds.has(resource.category_id))throw new Error("INVALID_CATEGORY");
    resourceIds.add(resource.id);resources.push(resource);
  }
  const canonicalResources=new Map(resources.map(item=>[canonicalResourceUrl(item.url),item]));
  if(seedMissing)for(const item of catalogSeeds)if(!resourceIds.has(item.id)){
    const canonical=canonicalResourceUrl(item.url),existing=canonicalResources.get(canonical);
    if(existing){existing.candidate_ids=[...new Set([...existing.candidate_ids,...item.candidate_ids])];continue;}
    const legacy=SEED.find(x=>x.id===item.id);
    const resource=cleanThalamusResource({...item,...(legacy?{access:legacy.access,order:legacy.order}:{} ),...(founderLinkListing(item)?{published:true,description:libgenDisclosure}:{})});
    resources.push(resource);resourceIds.add(item.id);canonicalResources.set(canonical,resource);
  }
  if(categories.length>MAX_CATEGORIES||resources.length>MAX_RESOURCES)throw new Error("CATALOG_TOO_LARGE");
  categories.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name));
  resources.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name));
  return {version:THALAMUS_VERSION,revision:typeof input.revision==="string"?input.revision:null,categories,resources,browsing:{embedded_urls:BROWSING.urls}};
}

export function thalamusViewerResponse(request){
  if(request.method!=="GET")return new Response("Method not allowed",{status:405,headers:{Allow:"GET","Cache-Control":"no-store"}});
  let target;
  try{target=validateThalamusUrl(new URL(request.url).searchParams.get("url"));}catch{}
  if(!target||!BROWSING.urls.includes(target))return new Response("Destination is not approved for internal browsing",{status:400,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'self'","X-Content-Type-Options":"nosniff"}});
  const escape=value=>value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const csp=`default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'none'; style-src 'self'; frame-src ${new URL(target).origin}; frame-ancestors 'self'; form-action 'none'`;
  return new Response(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Situs dalam Thalamus</title><link rel="stylesheet" href="/assets/thalamus-viewer.css?v=043"></head><body><iframe src="${escape(target)}" title="Situs eksternal dalam Thalamus" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms"></iframe></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":csp,"X-Frame-Options":"SAMEORIGIN","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=(), usb=()","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
}

export async function readThalamusCatalog(bucket){
  if(!bucket)throw new Error("THALAMUS_STORE_UNAVAILABLE");
  const object=await bucket.get(THALAMUS_CATALOG_KEY);
  if(!object)return defaultThalamusCatalog();
  const stored=JSON.parse(await object.text());
  return cleanThalamusCatalog(stored,{seedMissing:true,grandfathered:(stored.resources||[]).filter(x=>x.published===true)});
}

export async function saveThalamusCatalog(bucket,input,expectedRevision){
  const current=await readThalamusCatalog(bucket);
  if(String(current.revision||"")!==String(expectedRevision||""))throw new Error("CATALOG_CONFLICT");
  const next=cleanThalamusCatalog(input,{seedMissing:true,grandfathered:current.resources.filter(x=>x.published&&x.verification_status==="pending")});
  next.revision=crypto.randomUUID();
  await bucket.put(THALAMUS_CATALOG_KEY,JSON.stringify(next),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store"}});
  return next;
}

function favoriteKey(userId){if(!USER_ID.test(String(userId||"")))throw new Error("INVALID_USER");return `__learning/thalamus/favorites/${userId}.json`;}
export async function readThalamusFavorites(bucket,userId){
  if(!bucket)throw new Error("THALAMUS_STORE_UNAVAILABLE");
  const object=await bucket.get(favoriteKey(userId));
  if(!object)return {ids:[],updated_at:null};
  const value=JSON.parse(await object.text());
  return {ids:[...new Set((Array.isArray(value?.ids)?value.ids:[]).filter(x=>typeof x==="string"&&ID.test(x)))].slice(0,MAX_RESOURCES),updated_at:String(value?.updated_at||"")||null};
}
export async function setThalamusFavorite(bucket,userId,resourceId,favorite){
  const id=cleanId(resourceId),current=await readThalamusFavorites(bucket,userId);
  const ids=new Set(current.ids);
  if(favorite===true)ids.add(id);else ids.delete(id);
  const next={ids:[...ids].slice(0,MAX_RESOURCES),updated_at:new Date().toISOString()};
  await bucket.put(favoriteKey(userId),JSON.stringify(next),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store"}});
  return next;
}

export async function auditThalamusCatalog(bucket,{actorId,action,resourceId}){
  const bytes=new TextEncoder().encode(String(actorId||""));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const actorHash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
  const at=new Date().toISOString();
  const key=`__system_maintainer/audit/thalamus/${Date.now()}-${crypto.randomUUID()}.json`;
  await bucket.put(key,JSON.stringify({version:THALAMUS_VERSION,action,resource_id:resourceId||null,actor_hash:actorHash,at}),
    {httpMetadata:{contentType:"application/json",cacheControl:"private, no-store"}});
}
