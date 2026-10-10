export const THALAMUS_VERSION = "thalamus-041";
export const THALAMUS_CATALOG_KEY = "__learning/thalamus/catalog.json";
const MAX_RESOURCES = 120;
const MAX_CATEGORIES = 40;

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

const ACCESS = new Set(["free","login_required","membership_required","paid","access_varies","unverified"]);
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

export function cleanThalamusResource(input){
  if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("INVALID_RESOURCE");
  const id=cleanId(input.id),name=cleanText(input.name,120),organization=cleanText(input.organization,140);
  const specialty=cleanText(input.specialty,80),type=cleanText(input.type,100),description=cleanText(input.description,700);
  if(!name||!organization||!specialty||!type||!description)throw new Error("INVALID_RESOURCE");
  const access=String(input.access||"");if(!ACCESS.has(access))throw new Error("INVALID_ACCESS");
  const icon=ICONS.has(input.icon)?input.icon:"reference";
  const category_id=cleanId(input.category_id||specialty.toLowerCase().replace(/[^a-z0-9]+/g,"-"));
  const opening_mode=MODES.has(input.opening_mode)?input.opening_mode:"smart";
  const verified_at=/^\d{4}-\d{2}-\d{2}$/.test(String(input.verified_at||""))?String(input.verified_at):null;
  return {id,name,organization,specialty,type,description,access,url:validateThalamusUrl(input.url),icon,category_id,
    opening_mode,verified_at,published:input.published===true,order:cleanOrder(input.order)};
}

export function defaultThalamusCatalog(){
  return {version:THALAMUS_VERSION,revision:null,categories:INITIAL_CATEGORIES.map(x=>({...x})),resources:SEED.map(x=>cleanThalamusResource(x))};
}

export function cleanThalamusCatalog(input,{seedMissing=false}={}){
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
  if(seedMissing)for(const item of INITIAL_CATEGORIES)if(!categoryIds.has(item.id)){categoryIds.add(item.id);categories.push({...item});}
  const resources=[],resourceIds=new Set();
  for(const item of rawResources){
    const resource=cleanThalamusResource(item);
    if(resourceIds.has(resource.id))throw new Error("DUPLICATE_RESOURCE");
    if(!categoryIds.has(resource.category_id))throw new Error("INVALID_CATEGORY");
    resourceIds.add(resource.id);resources.push(resource);
  }
  if(seedMissing)for(const item of SEED)if(!resourceIds.has(item.id))resources.push(cleanThalamusResource(item));
  categories.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name));
  resources.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name));
  return {version:THALAMUS_VERSION,revision:typeof input.revision==="string"?input.revision:null,categories,resources};
}

export async function readThalamusCatalog(bucket){
  if(!bucket)throw new Error("THALAMUS_STORE_UNAVAILABLE");
  const object=await bucket.get(THALAMUS_CATALOG_KEY);
  if(!object)return defaultThalamusCatalog();
  return cleanThalamusCatalog(JSON.parse(await object.text()),{seedMissing:true});
}

export async function saveThalamusCatalog(bucket,input,expectedRevision){
  const current=await readThalamusCatalog(bucket);
  if(String(current.revision||"")!==String(expectedRevision||""))throw new Error("CATALOG_CONFLICT");
  const next=cleanThalamusCatalog(input,{seedMissing:true});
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
