import policy from '../../config/curation_policy.json' with {type:'json'};
export const curationPolicy=Object.freeze(policy);
export const contextLossMessage='Data kurasi sebelumnya tidak lagi tersedia secara lengkap dalam konteks percakapan. Apakah Anda mengizinkan saya melakukan kurasi ulang terhadap buku yang belum selesai diproses?';
export const curationInstructions='Book curation belongs only to the available ChatGPT conversation, never a permanent backend manifest. Curate at most 10 books per user-directed session; upload at most 5 per session using individual native imports and catalog readback. Record source file ID, order, title, known authors, labels, edition/language/year, duplicate and upload status in the conversation. Do not repeat full metadata research while complete valid context exists. Missing conversation notes do not prove a source was never imported. If context is incomplete or ambiguous, STOP and ask exactly: '+contextLossMessage+' Choices: Ya, kurasi ulang; Tidak, batalkan. Recurate only after explicit permission, at most 10 at a time, checking the current catalog first; ask for the folder URL again if absent. Never reimport UNCERTAIN/UNKNOWN items: reconcile the original operation/source with catalog readback. Source commit deduplication, permissions, rights, idempotency and audit remain mandatory. Never disclose private source Drive links to ordinary users. External covers require specific rights and administrator approval.';

export function curationDecision(entries,{phase='curate',completeContext=true,permission=null,folderAvailable=true}={}){
  if(!completeContext){
    if(permission===false)return {action:'STOP',reason:'permission_declined'};
    if(permission!==true)return {action:'ASK_PERMISSION',message:contextLossMessage,options:['Ya, kurasi ulang','Tidak, batalkan']};
    if(!folderAvailable)return {action:'ASK_FOLDER'};
    return {action:'RECURATE',limit:policy.curation_batch_size,check_current_catalog:true};
  }
  if(!Array.isArray(entries))return {action:'STOP',reason:'incomplete_context'};
  if(entries.some(item=>['UNKNOWN','UNCERTAIN'].includes(item.upload_status)))return {action:'RECONCILE',reason:'uncertain_import'};
  if(phase==='upload'&&entries.some(item=>!item.source_file_id||!item.source_url||!item.title||item.duplicate_status==='UNRESOLVED'))return {action:'STOP',reason:'incomplete_or_unresolved_curation'};
  const limit=phase==='upload'?policy.upload_batch_size:policy.curation_batch_size;
  return {action:phase==='upload'?'UPLOAD':'CURATE',items:entries.filter(item=>item.upload_status!=='COMPLETE'&&item.duplicate_status!=='EXISTS').slice(0,limit),repeat_full_curation:false};
}
