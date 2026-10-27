(() => {
  "use strict";
  const SCHEMA = "arbor.neuroscribe.v1";
  const ID = /^[a-zA-Z0-9-]{1,180}$/;
  const text = (v,max) => String(v ?? "").slice(0,max);
  const review = value => ({due:Number.isFinite(value?.due)?value.due:0,interval:Math.max(0,Math.min(365,Number(value?.interval)||0))});
  function cards(input) {
    if (!Object.hasOwn(input,'recallCards')) return [{id:'legacy-'+input.id.slice(0,150),question:text(input.question,2000),answer:text(input.answer,10000),review:review(input.review)}];
    if (!Array.isArray(input.recallCards) || input.recallCards.length>10000) throw Error('Daftar pertanyaan tidak valid atau terlalu panjang.');
    const result=input.recallCards.map(card=>{
      if(!card||typeof card.id!=='string'||!ID.test(card.id)||typeof card.question!=='string'||typeof card.answer!=='string'||card.question.length>2000||card.answer.length>10000)throw Error('Pertanyaan atau jawaban tidak valid atau terlalu panjang.');
      return {id:card.id,question:card.question,answer:card.answer,review:review(card.review)};
    });
    if(new Set(result.map(card=>card.id)).size!==result.length)throw Error('Daftar memuat ID pertanyaan ganda.');
    return result;
  }
  function parsePages(value) {
    const raw=String(value??'').trim();if(!raw)return {page:0,pageEnd:0};
    const match=/^(\d{1,6})(?:\s*(?:[-–—]|s\.?\s*d\.?|sampai)\s*(\d{1,6}))?$/i.exec(raw);
    const page=Number(match?.[1]),pageEnd=Number(match?.[2]||match?.[1]);
    if(!match||page<1||pageEnd<page||pageEnd>100000)throw Error('Isi halaman seperti 8 atau 1–5, dengan akhir tidak lebih kecil dari awal.');
    return {page,pageEnd};
  }
  function pageLabel(value) {return value?.page?String(value.page)+(value.pageEnd>value.page?'–'+value.pageEnd:''):'';}
  function source(input) {
    let url = "";
    if (input?.url) {try {const u=new URL(input.url);if (["https:","http:"].includes(u.protocol)&&!u.username&&!u.password) url=u.href;} catch {}}
    const documentId = text(input?.documentId,80);
    if(url){const canonical=new URL(url);canonical.hash="";for(const key of [...canonical.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(key))canonical.searchParams.delete(key);url=canonical.href;}
    const inputKey=String(input?.key||'');
    const page=Math.max(0,Math.min(100000,Math.floor(Number(input?.page)||0))),pageEnd=page?Math.max(page,Math.min(100000,Math.floor(Number(input?.pageEnd)||page))):0;
    return {key:text(documentId||(/^https?:\/\//i.test(inputKey)?url:inputKey)||url,240),title:text(input?.title,240),menu:text(input?.menu,60),url,documentId,page,pageEnd,accessedAt:text(input?.accessedAt || new Date().toISOString(),40)};
  }
  function note(input) {
    if (!input || typeof input.id!=='string' || typeof input.version!=='string' || !ID.test(input.id) || !ID.test(input.version)) throw Error("Berkas memuat identitas catatan tidak valid.");
    if (typeof input.title!=="string" || typeof input.body!=="string" || input.title.length>240 || input.body.length>200000) throw Error("Isi catatan tidak valid atau terlalu panjang.");
    const recallCards=cards(input),first=recallCards[0];
    return {id:input.id,version:input.version,ancestors:Array.isArray(input.ancestors)?input.ancestors.filter(v=>typeof v==="string"&&ID.test(v)).slice(0,64):[],title:input.title,body:input.body,
      collection:text(input.collection,80),tags:[...new Set((Array.isArray(input.tags)?input.tags:[]).map(v=>text(v,40).trim()).filter(Boolean))].slice(0,20),
      sources:(Array.isArray(input.sources)?input.sources:[]).slice(0,40).map(source),sourceGroupKey:text(input.sourceGroupKey,240),recallCards,question:first?.question||'',answer:first?.answer||'',review:review(first?.review),
      createdAt:text(input.createdAt,40),updatedAt:text(input.updatedAt,40),deleted:input.deleted===true};
  }
  function validate(data) {
    if (data?.schema!==SCHEMA || !Array.isArray(data.notes) || data.notes.length>5000) throw Error("Format backup NeuroScribe tidak sesuai.");
    const notes=data.notes.map(note);
    if (new Set(notes.map(n=>n.id)).size!==notes.length) throw Error("Backup memuat ID catatan ganda.");
    return {schema:SCHEMA,notes};
  }
  function edit(current,changes) {
    let recallCards=cards(current);
    if(!Object.hasOwn(changes,'recallCards')&&['question','answer','review'].some(key=>Object.hasOwn(changes,key))){
      const first=recallCards[0]||{id:'legacy-'+current.id.slice(0,150),question:'',answer:'',review:review()};
      recallCards=[{...first,...Object.fromEntries(['question','answer','review'].filter(key=>Object.hasOwn(changes,key)).map(key=>[key,changes[key]]))},...recallCards.slice(1)];
    }
    return note({...current,recallCards,...changes,version:crypto.randomUUID(),ancestors:[current.version,...current.ancestors].slice(0,64),updatedAt:new Date().toISOString()});
  }
  function create(changes={}) {
    const now=new Date().toISOString();
    return note({id:crypto.randomUUID(),version:crypto.randomUUID(),title:"Catatan baru",body:"",createdAt:now,updatedAt:now,...changes});
  }
  function groupNotes(notes) {
    const groups=new Map();
    for(const n of notes){
      if(n.deleted)continue;
      const key=n.sourceGroupKey||n.sources.find(s=>s.menu!=='Manual')?.key||'',source=n.sources.find(s=>s.key===key);
      if(!groups.has(key))groups.set(key,{key,title:source?.title||n.title,notes:[]});
      groups.get(key).notes.push(n);
    }
    return [...groups.values()];
  }
  function merge(left,right) {
    const map=new Map(validate(left).notes.map(n=>[n.id,n]));
    let conflicts=0;
    for (const incoming of validate(right).notes) {
      const existing=map.get(incoming.id);
      if (!existing) {map.set(incoming.id,incoming);continue;}
      if (existing.version===incoming.version) continue;
      if (existing.ancestors.includes(incoming.version)) continue;
      if (incoming.ancestors.includes(existing.version)) {map.set(incoming.id,incoming);continue;}
      if(existing.id.startsWith('source-')&&!existing.deleted&&!incoming.deleted&&existing.sources.some(a=>a.key&&incoming.sources.some(b=>b.key===a.key))){
        const pair=[existing,incoming].sort((a,b)=>a.version.localeCompare(b.version));
        const sources=[...new Map(pair.flatMap(n=>n.sources).map(s=>[JSON.stringify([s.key,s.url,s.documentId,s.page,s.pageEnd]),s])).values()];
        const recallCards=new Map();
        for(const version of pair)for(const card of version.recallCards){
          const previous=recallCards.get(card.id);
          if(!previous){recallCards.set(card.id,card);continue;}
          if(previous.question===card.question&&previous.answer===card.answer){if(card.review.due>previous.review.due)recallCards.set(card.id,card);continue;}
          if(!previous.question&&!previous.answer){recallCards.set(card.id,card);continue;}
          if(card.question||card.answer){const id='conflict-'+card.id.slice(0,90)+'-'+version.version;recallCards.set(id,{...card,id});}
        }
        let body;
        if(pair[0].body.includes(pair[1].body))body=pair[0].body;
        else if(pair[1].body.includes(pair[0].body))body=pair[1].body;
        else {const a=pair[0].body.split('\n'),b=pair[1].body.split('\n');let shared=0;while(shared<a.length&&shared<b.length&&a[shared]===b[shared])shared++;body=[a.slice(0,shared).join('\n'),a.slice(shared).join('\n'),b.slice(shared).join('\n')].filter(Boolean).join('\n\n');}
        map.set(existing.id,note({...pair[0],body,sources,recallCards:[...recallCards.values()],version:crypto.randomUUID(),ancestors:[...new Set(pair.flatMap(n=>[n.version,...n.ancestors]))].slice(0,64),updatedAt:pair.map(n=>n.updatedAt).sort().at(-1)}));
        continue;
      }
      const pair=[existing,incoming].sort((a,b)=>a.deleted!==b.deleted?(a.deleted?-1:1):a.version.localeCompare(b.version));
      map.set(pair[0].id,pair[0]);
      const loser=pair[1];
      if (!loser.deleted) {
        const conflictId=`conflict-${loser.id.slice(0,90)}-${loser.version}`;
        if (!map.has(conflictId)) {map.set(conflictId,note({...loser,id:conflictId,title:text(`${loser.title} (salinan konflik)`,240)}));conflicts++;}
      }
    }
    return {data:{schema:SCHEMA,notes:[...map.values()]},conflicts};
  }
  const b64=bytes=>{let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);};
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function derive(passphrase,salt) {
    const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(passphrase),"PBKDF2",false,["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  }
  async function encrypt(data,passphrase,userId,saltText) {
    const salt=saltText?unb64(saltText):crypto.getRandomValues(new Uint8Array(16));
    const iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(passphrase,salt);
    const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(`${SCHEMA}:${userId}`)},key,new TextEncoder().encode(JSON.stringify(validate(data))));
    return {version:1,algorithm:"AES-GCM-PBKDF2-SHA256",iterations:310000,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ciphertext))};
  }
  async function decrypt(envelope,passphrase,userId) {
    if (envelope?.version!==1 || envelope.iterations!==310000 || envelope.algorithm!=="AES-GCM-PBKDF2-SHA256") throw Error("Format sinkronisasi tidak didukung.");
    try {
      const key=await derive(passphrase,unb64(envelope.salt));
      const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(envelope.iv),additionalData:new TextEncoder().encode(`${SCHEMA}:${userId}`)},key,unb64(envelope.ciphertext));
      return validate(JSON.parse(new TextDecoder().decode(raw)));
    } catch {throw Error("Frasa sinkronisasi salah atau data terenkripsi tidak valid. Catatan lokal tidak berubah.");}
  }
  async function checksum(data) {
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(data)));
    return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("");
  }
  async function backup(data) {const payload=validate(data);return {format:"neuroscribe-backup-1",exportedAt:new Date().toISOString(),checksum:await checksum(payload),payload};}
  async function restore(file) {
    if (file?.format!=="neuroscribe-backup-1" || await checksum(file.payload)!==file.checksum) throw Error("Checksum backup tidak cocok. Impor dibatalkan.");
    return validate(file.payload);
  }
  globalThis.ArborNeuroScribeCore=Object.freeze({SCHEMA,source,pageLabel,parsePages,note,create,edit,groupNotes,validate,merge,encrypt,decrypt,backup,restore});
})();
