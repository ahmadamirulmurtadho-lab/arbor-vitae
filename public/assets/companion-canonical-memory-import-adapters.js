(() => {
  "use strict";

  const VERSION="mem-canon-import-013c";
  const MAX_FILE_BYTES=5*1024*1024;
  const MAX_RECORDS=10000;
  const MAX_ITEM_CHARS=65536;
  const MAX_JSON_DEPTH=12;
  const MAX_JSON_NODES=50000;
  const FORMAT_BY_EXTENSION=Object.freeze({txt:"txt",md:"markdown",json:"json",js:"js-data"});
  const PROVENANCE=Object.freeze({txt:"imported-txt",markdown:"imported-markdown",json:"imported-json","js-data":"imported-js-data"});

  function cleanText(value){return String(value??"").normalize("NFKC").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();}
  function cleanFilename(file){return String(file?.name||"").trim();}
  function extensionOf(name){const match=String(name||"").toLowerCase().match(/\.([a-z0-9]+)$/);return match?.[1]||"";}
  function detectFormat(file){
    const extension=extensionOf(typeof file==="string"?file:cleanFilename(file));
    const format=FORMAT_BY_EXTENSION[extension];
    if(!format)throw new Error("Format file tidak didukung. Gunakan TXT, MD, JSON, atau JS-data.");
    return format;
  }
  function clipText(value){const text=cleanText(value);return text.length>MAX_ITEM_CHARS?text.slice(0,MAX_ITEM_CHARS):text;}
  function timestampOf(value){
    if(value===null||value===undefined||value==="")return null;
    const numeric=typeof value==="number"?value:Number(String(value).trim());
    const ms=Number.isFinite(numeric)&&numeric>0?(numeric<1e12?numeric*1000:numeric):Date.parse(String(value));
    return Number.isFinite(ms)?new Date(ms).toISOString():null;
  }
  function roleOf(value){
    const raw=cleanText(typeof value==="object"?(value?.role||value?.name||value?.display_name||""):value).toLocaleLowerCase("id-ID");
    if(/^(user|human|owner|you|me|aku|saya|pengguna|founder)$/.test(raw))return"user";
    if(/^(assistant|ai|bot|fifi|fafa|chatgpt|gemini|model)$/.test(raw))return"assistant";
    return"unknown";
  }
  function textValue(value,depth=0){
    if(depth>3)return"";
    if(typeof value==="string")return clipText(value);
    if(!Array.isArray(value))return"";
    return clipText(value.slice(0,100).map((part)=>{
      if(typeof part==="string")return part;
      if(part&&typeof part==="object")return textValue(part.text??part.content??part.message,depth+1);
      return"";
    }).filter(Boolean).join("\n"));
  }
  function objectText(item){
    if(typeof item==="string")return clipText(item);
    if(!item||typeof item!=="object"||Array.isArray(item))return"";
    for(const key of ["content","text","message","body"]){const value=textValue(item[key]);if(value)return value;}
    return"";
  }
  function speakerOf(item){
    if(!item||typeof item!=="object")return"";
    for(const key of ["role","sender","speaker","author","from","name"]){
      const value=item[key];
      if(typeof value==="string"&&value.trim())return clipText(value).slice(0,120);
      if(value&&typeof value==="object"){
        const nested=value.name??value.role??value.display_name;
        if(typeof nested==="string"&&nested.trim())return clipText(nested).slice(0,120);
      }
    }
    return"";
  }
  function recordOf(item,index,{threadId=""}={}){
    const text=objectText(item);if(!text)return null;
    const speaker=speakerOf(item),rawTimestamp=item&&typeof item==="object"?(item.timestamp??item.created_at??item.createdAt??item.date??item.time??item.timestamp_ms):null;
    const ownThread=item&&typeof item==="object"?(item.thread_id??item.threadId??item.conversation_id??item.conversationId??item.chat_id):"";
    return Object.freeze({order:index,role:roleOf(speaker),speaker:speaker||null,text,timestamp:timestampOf(rawTimestamp),thread_id:cleanText(ownThread||threadId)||null});
  }

  function inspectJsonBounds(root){
    const stack=[{value:root,depth:0}];let nodes=0;
    while(stack.length){
      const {value,depth}=stack.pop();nodes+=1;
      if(nodes>MAX_JSON_NODES)throw new Error("Struktur JSON terlalu besar untuk diperiksa dengan aman.");
      if(depth>MAX_JSON_DEPTH)throw new Error("Kedalaman JSON melebihi batas aman.");
      if(!value||typeof value!=="object")continue;
      if(Array.isArray(value)){for(let index=value.length-1;index>=0;index-=1)stack.push({value:value[index],depth:depth+1});continue;}
      for(const key of Object.keys(value))stack.push({value:value[key],depth:depth+1});
    }
  }
  function knownMessageArray(data){
    if(Array.isArray(data))return{items:data,threadId:""};
    if(!data||typeof data!=="object")return null;
    const candidates=[
      [data.messages,data.thread_id||data.conversation_id||""],
      [data.conversation,data.thread_id||data.conversation_id||""],
      [data.chat?.messages,data.chat?.id||data.thread_id||""],
      [data.conversation?.messages,data.conversation?.id||data.thread_id||""],
      [data.data?.messages,data.data?.thread_id||data.thread_id||""],
      [data.data?.conversation,data.data?.conversation_id||data.thread_id||""],
      [data.data?.conversation?.messages,data.data?.conversation?.id||data.thread_id||""]
    ];
    for(const [items,threadId] of candidates)if(Array.isArray(items))return{items,threadId};
    return null;
  }
  function parseJsonData(data){
    inspectJsonBounds(data);
    const found=knownMessageArray(data);
    if(!found)throw new Error("Struktur JSON valid, tetapi bentuk percakapannya tidak didukung.");
    if(found.items.length>MAX_RECORDS)throw new Error(`Jumlah record melebihi batas ${MAX_RECORDS.toLocaleString("id-ID")}.`);
    const records=[];let skipped=0;
    found.items.forEach((item,index)=>{const record=recordOf(item,index,{threadId:found.threadId});if(record)records.push(record);else skipped+=1;});
    if(!records.length)throw new Error("Tidak ada isi percakapan yang dapat digunakan.");
    return{records,skipped};
  }
  function parseJsonText(text){let data;try{data=JSON.parse(text);}catch(_){throw new Error("File JSON tidak valid.");}return parseJsonData(data);}
  function parseJsData(text){
    const raw=String(text||"").replace(/^\uFEFF/,"").trim();
    let match=raw.match(/^(?:(?:const|let|var)\s+[A-Za-z_$][\w$]*|window\.[A-Za-z_$][\w$]*|module\.exports)\s*=\s*([\s\S]*?)\s*;?\s*$/);
    if(!match)match=raw.match(/^export\s+default\s+([\s\S]*?)\s*;?\s*$/);
    if(!match)throw new Error("Wrapper JS-data tidak didukung atau memuat perintah tambahan.");
    let data;try{data=JSON.parse(match[1]);}catch(_){throw new Error("Payload JS-data harus berupa JSON ketat yang valid.");}
    return parseJsonData(data);
  }

  function normalizeTranscriptLine(line,{markdown=false}={}){
    let value=String(line||"").replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/\u202f|\u00a0/g," ");
    if(markdown){
      if(/^\s*```/.test(value))return"";
      value=value.replace(/^\s{0,3}#{1,6}\s+/,"").replace(/^\s*[-*+]\s+/,"").replace(/^\s*>\s?/,"");
    }
    return value;
  }
  function isDateSeparator(line){
    const value=cleanText(line);
    return /^[-=_*\s]*(?:\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu|january|february|march|april|may|june|july|august|september|october|november|december|januari|februari|maret|mei|juni|juli|agustus|oktober|november|desember).*)[-=_*\s]*$/i.test(value);
  }
  function headerOf(line){
    const value=String(line||"");
    const whatsapp=value.match(/^\s*(?:\[)?(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}[^\]]{0,30})(?:\])?\s*(?:-\s*)?([^:\n]{1,80}):\s*(.*)$/u);
    if(whatsapp)return{timestamp:timestampOf(whatsapp[1]),speaker:cleanText(whatsapp[2]),text:whatsapp[3]};
    const timed=value.match(/^\s*\[([^\]]{1,64})\]\s*([^:\n]{1,80}):\s*(.*)$/u);
    if(timed)return{timestamp:timestampOf(timed[1]),speaker:cleanText(timed[2]),text:timed[3]};
    const simple=value.match(/^\s*([^:\n]{1,80}):\s*(.*)$/u);
    if(simple&&!/^https?$/i.test(simple[1].trim()))return{timestamp:null,speaker:cleanText(simple[1]),text:simple[2]};
    return null;
  }
  function parseTranscript(text,{markdown=false}={}){
    const lines=String(text||"").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n");
    const records=[];let current=null,paragraph=[];
    function commitCurrent(){if(!current)return;const body=clipText(current.lines.join("\n"));if(body)records.push(Object.freeze({order:records.length,role:roleOf(current.speaker),speaker:current.speaker||null,text:body,timestamp:current.timestamp,thread_id:null}));current=null;}
    function commitParagraph(){const body=clipText(paragraph.join("\n"));if(body)records.push(Object.freeze({order:records.length,role:"unknown",speaker:null,text:body,timestamp:null,thread_id:null}));paragraph=[];}
    for(const rawLine of lines){
      const line=normalizeTranscriptLine(rawLine,{markdown});
      const header=headerOf(line);
      if(header){commitParagraph();commitCurrent();current={speaker:header.speaker,timestamp:header.timestamp,lines:[header.text]};continue;}
      if(isDateSeparator(line)){commitParagraph();commitCurrent();continue;}
      if(!line.trim()){if(current)current.lines.push("");else commitParagraph();continue;}
      if(current)current.lines.push(line.replace(/^\s*>\s?/,""));else paragraph.push(line.replace(/^\s*>\s?/,""));
      if(records.length>MAX_RECORDS)throw new Error(`Jumlah record melebihi batas ${MAX_RECORDS.toLocaleString("id-ID")}.`);
    }
    commitParagraph();commitCurrent();
    if(!records.length)throw new Error("Tidak ada isi teks yang dapat digunakan.");
    if(records.length>MAX_RECORDS)throw new Error(`Jumlah record melebihi batas ${MAX_RECORDS.toLocaleString("id-ID")}.`);
    return{records,skipped:0};
  }

  function weakFingerprint(text){let value=2166136261;for(const char of String(text||"")){value^=char.codePointAt(0)||0;value=Math.imul(value,16777619);}return(value>>>0).toString(16).padStart(8,"0").repeat(8);}
  function normalizePersona(value){return String(value||"").toLowerCase()==="fafa"?"fafa":"fifi";}
  function roleForPersona(record,persona){
    if(record?.role==="user"||record?.role==="assistant")return record.role;
    const speaker=cleanText(record?.speaker||"").toLocaleLowerCase("id-ID");
    if(!speaker)return"unknown";
    if(speaker===normalizePersona(persona))return"assistant";
    // Import target is explicit in the UI. A named non-assistant participant in a two-party transcript
    // is treated as the user side so real exported conversations can form prompt/reply pairs.
    return"user";
  }
  function buildSegment(parsed,{format,filename,fingerprint,sourceBytes,persona="fifi"}){
    const provenance=PROVENANCE[format];if(!provenance)throw new Error("Format canonical memory tidak dikenali.");
    const targetPersona=normalizePersona(persona);
    const sha=String(fingerprint||weakFingerprint(JSON.stringify(parsed.records))).toLowerCase();
    const sourceId=`user-import-${targetPersona}-${provenance}-${sha.slice(0,16)}`;
    const pairs=[];
    for(let index=0;index<parsed.records.length;index+=1){
      const prompt=parsed.records[index],next=parsed.records[index+1];let reply=null,consume=false,roleSource="user_imported_note";
      const promptRole=roleForPersona(prompt,targetPersona),nextRole=roleForPersona(next,targetPersona);
      if(promptRole==="user"&&next&&nextRole==="assistant"){reply=next;consume=true;roleSource="user_imported_conversation";}else reply=prompt;
      const pairIndex=pairs.length;
      pairs.push(Object.freeze({
        id:`${targetPersona}-${provenance}-${sha.slice(0,12)}-${String(pairIndex).padStart(6,"0")}`,
        persona:targetPersona,prompt_text:prompt.text,reply_text:reply.text,source_id:sourceId,role_source:roleSource,
        prompt_participant:prompt.speaker||"",reply_participant:reply.speaker||"",prompt_start_ms:prompt.timestamp?Date.parse(prompt.timestamp):null,reply_start_ms:reply.timestamp?Date.parse(reply.timestamp):null,
        thread_id:prompt.thread_id||reply.thread_id||"",source_format:provenance,source_order:pairIndex,privacy_transform:"none_user_supplied",weight:1.04
      }));
      if(consume)index+=1;
    }
    if(!pairs.length)throw new Error("Tidak ada pasangan canonical memory yang dapat digunakan.");
    const speakers=Array.from(new Set(parsed.records.map((record)=>record.speaker).filter(Boolean)));
    const source=Object.freeze({source_id:sourceId,source_origin:"user-imported",memory_scope:"user-imported-memory",source_format:provenance,platform:provenance,original_filename:String(filename||`memory.${format}`),source_sha256:sha,source_bytes:Number(sourceBytes||0),target_persona:targetPersona,continuity_role:"prior_real_conversation",private:true,raw_off_deploy:true,enabled:true,message_count:parsed.records.length,pair_count:pairs.length,participants:Object.freeze(speakers),content_sanitized:false});
    return Object.freeze({schema:"acms-companion-canonical-memory-segment-v1",source,sources:Object.freeze([source]),pairs:Object.freeze(pairs),stats:Object.freeze({recognized:parsed.records.length,usable_pairs:pairs.length,skipped:Number(parsed.skipped||0),source_bytes:Number(sourceBytes||0)}),source_format:provenance});
  }
  function parseContent(text,{format,filename="",fingerprint="",sourceBytes=0,persona="fifi"}={}){
    const normalized=String(format||detectFormat(filename));
    const raw=String(text??"").replace(/^\uFEFF/,"");if(!raw.trim())throw new Error("File memory kosong.");
    let parsed;
    if(normalized==="txt")parsed=parseTranscript(raw);
    else if(normalized==="markdown")parsed=parseTranscript(raw,{markdown:true});
    else if(normalized==="json")parsed=parseJsonText(raw);
    else if(normalized==="js-data")parsed=parseJsData(raw);
    else throw new Error("Format canonical memory tidak didukung.");
    return buildSegment(parsed,{format:normalized,filename,fingerprint,sourceBytes:sourceBytes||new TextEncoder().encode(raw).byteLength,persona});
  }
  async function parseFile(file,{persona="fifi"}={}){
    if(!file)throw new Error("Pilih file memory terlebih dahulu.");
    const size=Number(file.size||0);if(size>MAX_FILE_BYTES)throw new Error("Total sumber User Imported Memory dibatasi 5 MB.");
    const format=detectFormat(file),buffer=typeof file.arrayBuffer==="function"?await file.arrayBuffer():new TextEncoder().encode(String(await file.text())).buffer;
    let text;try{text=new TextDecoder("utf-8",{fatal:true}).decode(buffer);}catch(_){throw new Error("File harus berupa teks UTF-8 yang valid.");}
    const digest=await crypto.subtle.digest("SHA-256",buffer),fingerprint=Array.from(new Uint8Array(digest),(byte)=>byte.toString(16).padStart(2,"0")).join("");
    return parseContent(text,{format,filename:cleanFilename(file),fingerprint,sourceBytes:size||buffer.byteLength,persona});
  }

  window.ACMSCompanionCanonicalMemoryImportAdapters=Object.freeze({
    version:VERSION,detectFormat,parseContent,parseFile,parseJsonData,normalizePersona,
    limits:Object.freeze({file_bytes:MAX_FILE_BYTES,records:MAX_RECORDS,item_chars:MAX_ITEM_CHARS,json_depth:MAX_JSON_DEPTH,json_nodes:MAX_JSON_NODES}),
    provenance:PROVENANCE
  });
})();
