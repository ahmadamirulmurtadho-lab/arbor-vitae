import { canonical, hash } from './security.js';
import { store } from './store.js';
import { mutationResource } from './operations.js';

export function operationEnvelope(operation) {
  const data = { ok: true, state: operation.phase.toLowerCase(), ...operation };
  return { ...(operation.phase === 'UNCERTAIN' ? { isError: true } : {}), structuredContent: { data, untrusted_content: true }, content: [{ type: 'text', text: JSON.stringify(data) }] };
}
export async function beginMutation(env, tool, args, session) {
  const identity = { protocol: 2, connection: session.connection, user_id: session.user.id, tool: tool.name, id: args.request_id };
  const digest = await hash(canonical([tool.name, args]));
  const operation = await store(env, '/idempotency/begin', { ...identity, digest, resource: await mutationResource(tool, args, session.user.id) });
  return { ...identity, token: operation.token, fence: operation.fence, digest, operation, ...(operation.state === 'complete' && operation.result ? { replay: operation.result } : operation.state !== 'new' ? { replay: operationEnvelope(operation) } : {}) };
}
export async function executeMutation(env, ticket) { return store(env, '/idempotency/phase', { ...ticket, phase: 'EXECUTING' }); }
export async function finishMutation(env, ticket, phase, result) { return store(env, '/idempotency/finish', { ...ticket, phase, result }); }
export async function reconcileMutation(env, ticket, result) { return store(env, '/idempotency/reconcile', { ...ticket, phase: result.isError ? 'FAILED' : 'COMPLETE', result }); }

export async function reconcileKnownMutation(env,tool,args,ticket,dispatch,request){
  if(ticket.operation.phase!=='UNCERTAIN')return null;
  const native=async(path,body)=>{
    const headers=new Headers(request.headers);headers.set('Content-Type','application/json');headers.delete('Content-Length');
    const response=await dispatch(new Request(new URL(path,request.url),{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})}));
    return response.ok?response.json():null;
  };
  let selected;
  if(['arbor_add_book_from_drive','arbor_admin_add_library_book'].includes(tool.name)){
    const data=await native('/api/learning/library/import-status',{source:args.source});if(data?.book)selected={ok:true,book:data.book,cover:data.cover};
  }else if(tool.name==='arbor_import_library_batch'){
    const items=[];
    for(let index=0;index<args.files.length;index++){const data=await native('/api/learning/library/import-status',{source:args.files[index].source});if(!data?.book)return null;items.push({index,phase:'COMPLETE',book:data.book,cover:data.cover});}
    selected={ok:true,items};
  }else if(tool.group==='library-cover-run'){
    const data=await native('/api/learning/library/cover-management?action=command_status&tool_name='+encodeURIComponent(tool.name)+'&request_id='+encodeURIComponent(args.request_id));
    if(data?.result?.receipt?.digest===ticket.digest)selected={ok:true,result:data.result.receipt.result};
    else if(['arbor_admin_repair_all_library_covers','arbor_admin_batch_render_library_covers'].includes(tool.name)){
      const runId=await hash(ticket.user_id+':'+args.request_id),known=await native('/api/learning/library/cover-management?action=report&run_id='+encodeURIComponent(runId));
      if(known?.result?.run_id===runId)selected={ok:true,result:known.result};
    }
  }else if(tool.group==='library-cover'){
    const items=[];
    for(const id of args.book_ids||[args.book_id]){const data=await native('/api/learning/library/cover-management?action=status&book_id='+encodeURIComponent(id));if(data?.result?.operation?.phase!=='COMPLETE')return null;items.push({...data.result.cover,phase:'COMPLETE',reconciled:true});}
    selected={ok:true,result:{items}};
  }else if(tool.group==='thalamus'){
    const data=await native('/api/learning/thalamus/catalog'),rows=data?.catalog?.resources||[];
    const found=args.resource?rows.find(item=>item.id===args.resource.id&&Object.entries(args.resource).every(([key,value])=>canonical(item[key])===canonical(value))):rows.find(item=>item.url===new URL(args.url).href&&item.published===true&&['name','description','category_id','organization','specialty','access'].every(key=>args[key]===undefined||item[key]===args[key]));
    if(found)selected={ok:true,resource:found,catalog_revision:String(data.catalog.revision||'')};
  }
  if(!selected||!tool.outputValidator(selected))return null;
  const data=tool.confirmation?{ok:true,state:'complete',operation_id:ticket.operation.operation_id,result:selected}:selected;
  const envelope={structuredContent:{data,untrusted_content:true},content:[{type:'text',text:JSON.stringify(data)}]};
  await reconcileMutation(env,ticket,envelope);return envelope;
}

export function mutationFailurePhase(code,status){
  // These native errors occur before publication; an unknown database failure still requires readback.
  const beforeWrite=new Set(['LIBRARY_SOURCE_INDEX_BUSY','LIBRARY_SOURCE_INDEX_BUILDING_RETRY','LIBRARY_SOURCE_INDEX_INCOMPLETE','LIBRARY_SOURCE_UPSTREAM_FAILED','LIBRARY_DB_BRIDGE_UNAVAILABLE']);
  return status>=500&&!beforeWrite.has(code)?'UNCERTAIN':'FAILED';
}
