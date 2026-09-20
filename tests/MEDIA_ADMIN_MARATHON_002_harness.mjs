import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {
  createAdministratorInvite, acceptAdministratorInvite, resolveAdministratorActor,
  updateAdministratorReferralCommission, readAdministratorReferralRateOverride,
  revokeDelegatedAdministrator, delegatedAdministratorPermissions
} from '../worker/administrator.js';
import {storeTemporaryMedia,readTemporaryMedia,purgeExpiredTemporaryMedia,TEMP_MEDIA_TTL_MS} from '../worker/ephemeral-media-store.js';

class MockR2Object {
  constructor(key,entry){this.key=key;this.entry=entry;this.customMetadata=entry.customMetadata||{};this.httpMetadata=entry.httpMetadata||{};this.size=entry.bytes.byteLength;}
  async text(){return new TextDecoder().decode(this.entry.bytes);}
  async json(){return JSON.parse(await this.text());}
  async arrayBuffer(){return this.entry.bytes.slice(0);}
  writeHttpMetadata(headers){if(this.httpMetadata.contentType)headers.set('Content-Type',this.httpMetadata.contentType);}
}
class MockR2 {
  constructor(){this.map=new Map();}
  async put(key,value,options={}){let bytes;if(typeof value==='string')bytes=new TextEncoder().encode(value).buffer;else if(value instanceof ArrayBuffer)bytes=value.slice(0);else if(ArrayBuffer.isView(value))bytes=value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);else bytes=new TextEncoder().encode(String(value)).buffer;this.map.set(key,{bytes,httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});}
  async get(key){const e=this.map.get(key);return e?new MockR2Object(key,e):null;}
  async head(key){const e=this.map.get(key);return e?new MockR2Object(key,e):null;}
  async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])this.map.delete(key);}
  async list({prefix='',limit=1000,cursor=null}={}){const keys=[...this.map.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit);return {objects:keys.map(k=>{const e=this.map.get(k);return {key:k,customMetadata:e.customMetadata};}),truncated:false,cursor:null};}
}

let pass=0;const check=(name,fn)=>{try{fn();pass++;console.log('PASS',name);}catch(e){console.error('FAIL',name,e.message);process.exitCode=1;}};
const checkAsync=async(name,fn)=>{try{await fn();pass++;console.log('PASS',name);}catch(e){console.error('FAIL',name,e.message);process.exitCode=1;}};

const env={ACMS_USER_ASSETS:new MockR2(),ACMS_FOUNDER_USER_ID:'11111111-1111-4111-8111-111111111111'};
const founder={id:env.ACMS_FOUNDER_USER_ID,email:'founder@example.com'};
const delegated={id:'22222222-2222-4222-8222-222222222222',email:'admin@example.com',user_metadata:{full_name:'Admin Tepercaya'}};

await checkAsync('Founder can create admin invite with personal referral rate',async()=>{const i=await createAdministratorInvite(env,{email:delegated.email,referral_reward_bps:1500,actor_user_id:founder.id});assert.equal(i.status,'PENDING');assert.equal(i.referral_reward_percent,15);});
await checkAsync('Invited user can accept exact-email invite',async()=>{const a=await acceptAdministratorInvite(env,delegated);assert.equal(a.role.status,'ACTIVE');assert.equal(a.role.referral_reward_percent,15);});
await checkAsync('Delegated actor has trusted operational permissions but no hierarchy permission',async()=>{const actor=await resolveAdministratorActor(env,delegated);assert.equal(actor.authorized,true);assert.equal(actor.is_delegated,true);assert(actor.permissions.includes('payment.action'));assert(actor.permissions.includes('reward.action'));assert(!actor.permissions.includes('administrator.invite'));assert(!delegatedAdministratorPermissions().includes('*'));});
await checkAsync('Founder can personalize admin referral commission',async()=>{const role=await updateAdministratorReferralCommission(env,{user_id:delegated.id,referral_reward_bps:2250,actor_user_id:founder.id});assert.equal(role.referral_reward_percent,22.5);const rate=await readAdministratorReferralRateOverride(env,delegated.id);assert.equal(rate.reward_bps,2250);assert.equal(rate.rate_source,'ADMIN_PERSONAL');});
await checkAsync('Founder revoke removes delegated authorization without deleting user identity',async()=>{await revokeDelegatedAdministrator(env,{user_id:delegated.id,actor_user_id:founder.id});const actor=await resolveAdministratorActor(env,delegated);assert.equal(actor.authorized,false);assert.equal(actor.status,'REVOKED');assert.equal(actor.user_id,delegated.id);});

const mediaUser='33333333-3333-4333-8333-333333333333';
let tempRef;
await checkAsync('Temporary media is stored with five-minute hard TTL',async()=>{tempRef=await storeTemporaryMedia(env,{user_id:mediaUser,bytes:new TextEncoder().encode('hello').buffer,mime:'text/plain',name:'note.txt',capability:'document',persona_id:'fifi'});assert.equal(tempRef.ttl_seconds,300);assert.equal(tempRef.temporary_cloudflare_storage,true);const got=await readTemporaryMedia(env,{user_id:mediaUser,media_id:tempRef.media_id,capability:'document',persona_id:'fifi'});assert.equal(new TextDecoder().decode(got.bytes),'hello');});
await checkAsync('Temporary media becomes inaccessible at hard expiry',async()=>{const real=Date.now;try{const expiry=Date.parse(tempRef.expires_at);Date.now=()=>expiry;await assert.rejects(()=>readTemporaryMedia(env,{user_id:mediaUser,media_id:tempRef.media_id}),e=>e?.code==='TEMP_MEDIA_EXPIRED');}finally{Date.now=real;}});
await checkAsync('Scheduled purge removes expired temporary media',async()=>{const ref=await storeTemporaryMedia(env,{user_id:mediaUser,bytes:new TextEncoder().encode('bye').buffer,mime:'text/plain',name:'old.txt',capability:'document',persona_id:'ami'});const result=await purgeExpiredTemporaryMedia(env,{now_ms:Date.parse(ref.expires_at)+1});assert(result.deleted>=1);});
check('TTL contract equals exactly five minutes',()=>assert.equal(TEMP_MEDIA_TTL_MS,5*60*1000));

const worker=await fs.readFile(new URL('../worker/index.js',import.meta.url),'utf8');
const referral=await fs.readFile(new URL('../worker/referral.js',import.meta.url),'utf8');
const mediaJs=await fs.readFile(new URL('../public/assets/companion-ephemeral-media.js',import.meta.url),'utf8');
const chatJs=await fs.readFile(new URL('../public/assets/companion-chat.js',import.meta.url),'utf8');
const html=await fs.readFile(new URL('../public/index.html',import.meta.url),'utf8');
const wrangler=await fs.readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8');

check('Document and vision are no longer Ami-only on server',()=>assert(!worker.includes('Dokumen dan Foto/Scan tahap ini hanya tersedia untuk Dokter Ami')));
check('Media endpoint stores temporary media before provider consent',()=>{assert(worker.includes('storeTemporaryMedia(env'));assert(worker.includes('temporary_media:tempRef'));assert(worker.includes('retry_with_media_id:true'));});
check('Media endpoint supports read-again by media_id',()=>assert(worker.includes('readTemporaryMedia(env,{user_id:String(auth.user.id),media_id:mediaId')));
check('All three personas receive plus attachment menu',()=>{assert(mediaJs.includes('attachPersona("ami")'));assert(mediaJs.includes('attachPersona("fifi")'));assert(mediaJs.includes('attachPersona("fafa")'));assert(mediaJs.includes('Unggah Dokumen'));assert(mediaJs.includes('Unggah Foto / Scan'));assert(mediaJs.includes('Pesan Suara'));});
check('Microphone denied flow has recovery button',()=>{assert(mediaJs.includes('Mikrofon diblokir browser'));assert(mediaJs.includes('Coba Lagi'));assert(mediaJs.includes('NotAllowedError'));});
check('Consent retry preserves temporary media id',()=>{assert(mediaJs.includes('pendingRetry'));assert(mediaJs.includes('mediaId:retry.media_id'));assert(mediaJs.includes('acms:request-companion-consent'));});
check('Fifi/Fafa chat carries temporary media context to provider',()=>{assert(chatJs.includes('peekContext?.(p)'));assert(chatJs.includes('temporary_media_attached'));assert(chatJs.includes('ephemeral_media_context:mediaContext'));});
check('Founder-only is still default for unscoped maintainer endpoints',()=>assert(worker.includes('async function authorizedMaintainerUser(request,env,{permission="founder_only"}={}')));
check('Delegated trusted approval permissions are wired',()=>{assert(worker.includes('permission:"payment.action"'));assert(worker.includes('permission:"reward.action"'));assert(worker.includes('permission:"admin_chat.manage"'));});
check('No conflict-of-interest self-approval blocker was added',()=>{assert(!worker.includes('SELF_APPROVAL_FORBIDDEN'));assert(!worker.includes('COI_BLOCK'));});
check('Administrator management routes exist',()=>{for(const route of ['/api/administrator/me','/api/administrator/invite/accept','/api/maintainer-administrators','/api/maintainer-administrator-invite','/api/maintainer-administrator-action'])assert(worker.includes(route));});
check('Personal administrator referral rate snapshots are wired',()=>{assert(referral.includes('ADMIN_PERSONAL'));assert(referral.includes('global_reward_bps_snapshot'));assert(referral.includes('administrator_role_version'));});
check('System Maintainer Administrator UI exists',()=>{assert(html.includes('systemMaintainerCardAdministrators'));assert(html.includes('Undang Administrator'));assert(html.includes('Komisi referral personal'));});
check('One-minute purge sweep is configured',()=>assert(wrangler.includes('"* * * * *"')));

if(process.exitCode)process.exit(process.exitCode);
console.log(`\n${pass} checks PASS`);
