(() => {
  "use strict";

  const VERSION = "m3b-integrated-conversation-transfer-r1";
  const SCHEMA = "ACMS_FIFI_CONVERSATION_TXT_V1";
  const DATA_BEGIN = "--- ACMS_FIFI_CONVERSATION_DATA_BEGIN ---";
  const DATA_END = "--- ACMS_FIFI_CONVERSATION_DATA_END ---";

  function store(){return window.ACMSCompanionChatStore;}

  function ensureTxtFile(file){
    if(!file)throw new Error("Pilih file riwayat percakapan Fifi (.txt) terlebih dahulu.");
    const name=String(file.name||"").trim().toLowerCase();
    if(!name.endsWith(".txt"))throw new Error("Riwayat Percakapan Fifi hanya menerima file .txt.");
    return file;
  }

  function serialize(payload){
    if(!payload||payload.schema!==SCHEMA||!Array.isArray(payload.messages))throw new Error("Payload riwayat percakapan tidak valid.");
    const header=[
      "ACMS FIFI — RIWAYAT PERCAKAPAN",
      `FORMAT: ${SCHEMA}`,
      "ENCRYPTION: NONE (PLAINTEXT TXT)",
      `OWNER_ID: ${String(payload.owner_id||"")}`,
      `EXPORTED_AT: ${String(payload.exported_at||"")}`,
      `MESSAGE_COUNT: ${Number(payload.message_count||payload.messages.length)||0}`,
      "WARNING: File ini berisi riwayat percakapan dalam teks biasa. Simpan dan bagikan dengan hati-hati.",
      DATA_BEGIN
    ];
    const lines=payload.messages.map((message)=>JSON.stringify(message));
    return `${header.join("\n")}\n${lines.join("\n")}\n${DATA_END}\n`;
  }

  function parse(text){
    const raw=String(text||"").replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    if(!raw.trim())throw new Error("File TXT kosong.");
    const lines=raw.split("\n");
    const begin=lines.indexOf(DATA_BEGIN),end=lines.indexOf(DATA_END);
    if(begin<0||end<0||end<=begin)throw new Error("Struktur TXT Riwayat Percakapan Fifi tidak lengkap.");
    const formatLine=lines.find((line)=>line.startsWith("FORMAT:"));
    const ownerLine=lines.find((line)=>line.startsWith("OWNER_ID:"));
    const exportedLine=lines.find((line)=>line.startsWith("EXPORTED_AT:"));
    if(String(formatLine||"").slice("FORMAT:".length).trim()!==SCHEMA)throw new Error("Versi format TXT Riwayat Percakapan Fifi tidak dikenali.");
    const ownerId=String(ownerLine||"").slice("OWNER_ID:".length).trim();
    if(!ownerId)throw new Error("OWNER_ID tidak ditemukan pada file riwayat.");
    const messages=[];
    for(let index=begin+1;index<end;index+=1){
      const line=String(lines[index]||"").trim();
      if(!line)continue;
      let data;
      try{data=JSON.parse(line);}catch(_){throw new Error(`Baris data #${messages.length+1} pada file TXT rusak.`);}
      messages.push(data);
    }
    return {
      schema:SCHEMA,
      package_version:1,
      exported_at:String(exportedLine||"").slice("EXPORTED_AT:".length).trim(),
      owner_id:ownerId,
      message_count:messages.length,
      messages
    };
  }

  function downloadText(filename,text){
    const blob=new Blob([String(text||"")],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;
    link.download=filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function exportFilename(){
    const date=new Date().toISOString().slice(0,10);
    return `ACMS_Fifi_Riwayat_Percakapan_${date}.txt`;
  }

  async function exportTxt(){
    const payload=await store()?.exportConversationPayload?.();
    if(!payload)throw new Error("Conversation Vault belum siap untuk diekspor.");
    const text=serialize(payload);
    downloadText(exportFilename(),text);
    return Object.freeze({message_count:payload.messages.length,filename:exportFilename(),plaintext:true});
  }

  async function importTxt(file,{mode="merge"}={}){
    const selected=ensureTxtFile(file);
    const text=String(await selected.text()).replace(/^\uFEFF/,"");
    const payload=parse(text);
    return await store()?.importConversationPayload?.(payload,{mode});
  }

  window.ACMSCompanionConversationTransfer=Object.freeze({
    version:VERSION,
    schema:SCHEMA,
    exportTxt,
    importTxt,
    parseText:parse,
    serializePayload:serialize,
    persistent_intermediate_storage:false,
    export_encryption:"none"
  });
})();
