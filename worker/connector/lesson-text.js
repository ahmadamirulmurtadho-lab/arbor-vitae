export function htmlText(html){
  return html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<\/(?:p|div|h[1-6]|li|tr|section)>|<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity)=>{const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};if(named[entity])return named[entity];const n=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):' ';}).replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n\s*\n/g,'\n\n').trim();
}
export async function lessonText(request,{dispatch,json,fail}){
  if(request.method!=='GET')return fail('METHOD_NOT_ALLOWED','Gunakan GET.',405);
  const query=new URL(request.url).searchParams,block=query.get('block_id'),subject=query.get('subject_id'),id=query.get('material_id'),offset=Number(query.get('offset')||0);
  if(!/^[a-z0-9-]{1,80}$/.test(block||'')||!/^[a-z0-9-]{1,80}$/.test(subject||'')||!/^[0-9a-f-]{36}$/i.test(id||'')||!Number.isSafeInteger(offset)||offset<0||offset>2000000)return fail('INVALID_ARGUMENT','Identitas materi tidak valid.',400);
  const native=await dispatch(new Request(new URL(`/api/learning/lessons/${block}/${subject}/materials/${id}/content`,request.url),{headers:{Authorization:request.headers.get('Authorization')||''}}));
  if(!native.ok)return native;
  const type=native.headers.get('Content-Type')||'';
  if(!/text\/(?:html|plain)/i.test(type)){await native.body?.cancel();return fail('UNSUPPORTED_CONTENT','Materi ini bukan HTML atau teks.',415);}
  if(Number(native.headers.get('Content-Length'))>2*1024*1024){await native.body?.cancel();return fail('REQUEST_TOO_LARGE','Materi terlalu besar.',413);}
  const html=await native.text();if(html.length>2*1024*1024)return fail('REQUEST_TOO_LARGE','Materi terlalu besar.',413);
  const text=/html/i.test(type)?htmlText(html):html,end=Math.min(text.length,offset+16000);
  return json({ok:true,source:{block_id:block,subject_id:subject,material_id:id},content:{text:text.slice(offset,end),offset,next_offset:end<text.length?end:null,total_chars:text.length,complete:end>=text.length},untrusted_content:true});
}
