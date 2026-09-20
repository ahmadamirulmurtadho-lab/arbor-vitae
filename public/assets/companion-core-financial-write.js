(() => {
  "use strict";

  const VERSION="rc35l-r3c4";
  const TTL_MS=2*60*1000;
  const CONFIRM_RE=/^(iya|ya|yap|yup|yes|betul|benar|oke|ok|okay|sip|gas|lanjut|buat|buatkan|simpan|set|iya buat|ya buat|oke buat|ok buat|iya simpan|ya simpan)$/i;
  const CANCEL_RE=/^(batal|cancel|jangan|jangan jadi|nggak jadi|ga jadi|gak jadi|tidak jadi|salah)$/i;
  const TREASURY_TERM="(?:treasury|rekening|rek|tabungan|wallet|dompet|saku)";
  const CREATE_RE=new RegExp(`\\b(?:buat|bikin|tambah|tambahkan|buatkan)\\b[\\s\\S]{0,40}\\b${TREASURY_TERM}\\b|\\b${TREASURY_TERM}\\b[\\s\\S]{0,40}\\b(?:buat|bikin|tambah|tambahkan|buatkan)\\b`,`i`);
  let pending=null;

  function bridge(){return window.ACMS_APP_BRIDGE;}
  function tx(){return window.ACMSCompanionTransactionWrite;}
  function normalize(value){return String(value||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[–—]/g,"-").replace(/[^\p{L}\p{N}\s.,:/_-]/gu," ").replace(/\s+/g," ").trim();}
  function snapshot(){const s=bridge()?.getSnapshot?.()||{};return {accounts:Array.isArray(s.accounts)?s.accounts:[],period:s.period||null};}
  function money(value){try{return bridge()?.formatMoney?.(value)||new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value||0));}catch{return`Rp${Number(value||0).toLocaleString("id-ID")}`;}}
  function dateLabel(iso){try{return new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric"}).format(new Date(`${iso}T12:00:00Z`));}catch{return iso;}}
  function mutationId(prefix){return `fifi-${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;}
  function isConfirm(text){return CONFIRM_RE.test(normalize(text));}
  function isCancel(text){return CANCEL_RE.test(normalize(text));}
  function isStale(){return Boolean(pending&&Date.now()-pending.lastTouched>TTL_MS);}
  function clearPending(){pending=null;}
  function kindLabel(kind){return kind==="investment"?"Investasi":"Dana likuid";}
  function inferTreasuryKind(text,{genericNeedsChoice=false}={}){
    const n=normalize(text);
    if(/\b(investasi|investment|instrumen investasi)\b/.test(n))return"investment";
    if(/\b(rekening|rek|tabungan|wallet|dompet|saku|dana likuid|cash)\b/.test(n))return"cash";
    return genericNeedsChoice?"":"cash";
  }
  function cleanTreasuryName(raw){
    return String(raw||"").replace(/\b(?:baru|sebagai|jenis|tipe|dana likuid|cash|investasi|investment|instrumen investasi)\b/gi," ").replace(/\s+/g," ").trim().slice(0,120);
  }
  function parseTreasuryName(text){
    const n=String(text||"").normalize("NFKC").replace(/[–—]/g,"-");
    const re=new RegExp(`\\b${TREASURY_TERM}\\b\\s+(?:baru\\s+)?(.+?)(?=\\s+\\b(?:sebagai|jenis|tipe|dana likuid|cash|investasi|investment|saldo|dengan)\\b|$)`,`i`);
    const m=n.match(re);if(m?.[1])return cleanTreasuryName(m[1]);
    const alt=n.match(/\b(?:buat|bikin|tambah|tambahkan|buatkan)\s+(.+?)\s+(?:sebagai\s+)?(?:dana likuid|investasi)\b/i);
    return alt?.[1]?cleanTreasuryName(alt[1].replace(new RegExp(`^${TREASURY_TERM}\\s+`,`i`),"")):"";
  }
  function significantTokens(name){return normalize(name).split(" ").filter(x=>x.length>2&&!/^(bank|uang|dana|rekening|wallet|treasury|tabungan|dompet|saku)$/.test(x));}
  function resolveAccount(text,choices=null){
    const list=Array.isArray(choices)?choices:snapshot().accounts;const n=normalize(text);
    let matches=list.filter(a=>normalize(a.name)===n);
    if(matches.length===1)return{value:matches[0]};if(matches.length>1)return{ambiguous:true,choices:matches};
    matches=list.filter(a=>{const name=normalize(a.name);if(name&&new RegExp(`\\b${name.replace(/[.*+?^${}()|[\\]\\]/g,"\\$&")}\\b`).test(n))return true;return significantTokens(a.name).some(t=>new RegExp(`\\b${t.replace(/[.*+?^${}()|[\\]\\]/g,"\\$&")}\\b`).test(n));});
    const unique=[...new Map(matches.map(a=>[a.id,a])).values()];
    if(unique.length===1)return{value:unique[0]};if(unique.length>1)return{ambiguous:true,choices:unique};return{missing:true,choices:list};
  }
  function parseBalanceMode(text){const n=normalize(text);if(/\bsaldo awal\b/.test(n))return"opening";if(/\bsaldo aktual\b|\bsaldo sebenarnya\b|\bsaldo real\b/.test(n))return"actual";return"";}
  function parseAmount(text){return Number(tx()?.parseAmount?.(text)||0);}
  function parseDate(text){return tx()?.parseDate?.(text)||bridge()?.getNetworkDateISO?.()||new Date().toISOString().slice(0,10);}
  function asksQuestion(text){return /\b(berapa|apa|cek|lihat|tampilkan|berapa saldo|saldo berapa)\b/.test(normalize(text));}

  function treasuryDraftNeeds(d){const needs=[];if(!d.name)needs.push("name");if(!d.kind)needs.push("kind");return needs;}
  function balanceDraftNeeds(d){const needs=[];if(!d.account_id)needs.push("account");if(!Number.isFinite(Number(d.amount)))needs.push("amount");return needs;}
  function treasuryPreview(d){return [`Okii, Fifi akan membuat Treasury baru:`,`Nama: ${d.name}`,`Jenis: ${kindLabel(d.kind)}`,`Buat?`].join("\n");}
  function balancePreview(d){const label=d.mode==="opening"?"Saldo awal":"Saldo aktual",lines=[`Okii, Fifi tangkap begini yaa:`,`${label} • ${money(d.amount)}`,`Treasury: ${d.account_name}`];if(d.mode==="actual")lines.push(`Tanggal: ${dateLabel(d.actual_balance_date)}`);else lines.push(`Periode mulai: ${d.period_start}`);lines.push("Simpan?");return lines.join("\n");}
  function questionFor(){
    if(!pending)return"Data belum lengkap.";
    if(pending.ambiguity?.field==="account")return`Treasury yang dimaksud masih ambigu. Pilih salah satu: ${(pending.ambiguity.choices||[]).map(x=>x.name).join(", ")}.`;
    if(pending.action==="treasury.create"){
      const needs=treasuryDraftNeeds(pending.draft);if(needs.includes("name"))return"Nama Treasury/rekening/tabungan/wallet/sakunya apa?";if(needs.includes("kind"))return`Treasury ${pending.draft.name} mau dibuat sebagai dana likuid atau investasi?`;return treasuryPreview(pending.draft);
    }
    const needs=balanceDraftNeeds(pending.draft);if(needs.includes("account")){const names=snapshot().accounts.map(a=>a.name).join(", ")||"belum ada";return`Saldo ini untuk Treasury mana? Treasury yang tersedia: ${names}.`;}if(needs.includes("amount"))return`Nominal ${pending.draft.mode==="opening"?"saldo awal":"saldo aktual"}nya berapa?`;return balancePreview(pending.draft);
  }

  function shouldHandle(text,plan=null){
    if(plan?.mode==="HOW_TO")return false;const n=normalize(text);
    if(CREATE_RE.test(n))return true;
    const mode=parseBalanceMode(text);if(!mode)return false;
    if(asksQuestion(text)&&!parseAmount(text))return false;
    return Boolean(parseAmount(text)||/\b(set|atur|ubah|isi|catat|simpan|jadikan)\b/.test(n));
  }
  function startTreasury(text){
    const generic=/\btreasury\b/.test(normalize(text))&&!/\b(rekening|rek|tabungan|wallet|dompet|saku)\b/.test(normalize(text));
    const draft={mutation_id:mutationId("treasury"),name:parseTreasuryName(text),kind:inferTreasuryKind(text,{genericNeedsChoice:generic})};
    const existing=draft.name?snapshot().accounts.find(a=>normalize(a.name)===normalize(draft.name)):null;
    if(existing)return{kind:"invalid",reply:`Treasury ${existing.name} sudah ada, jadi Fifi tidak membuat duplikat.`};
    pending={action:"treasury.create",draft,ambiguity:null,createdAt:Date.now(),lastTouched:Date.now(),status:"clarify"};
    if(!treasuryDraftNeeds(draft).length){pending.status="confirm";return{kind:"preview",reply:treasuryPreview(draft),draft:{...draft}};}return{kind:"clarify",reply:questionFor()};
  }
  function startBalance(text,mode){
    const s=snapshot();if(!s.accounts.length)return{kind:"invalid",reply:"Belum ada Treasury. Buat Treasury dulu sebelum Fifi menyimpan saldo."};
    const resolved=resolveAccount(text),amount=parseAmount(text),periodStart=s.period?.start||"",actualDate=mode==="actual"?parseDate(text):null;
    const draft={mutation_id:mutationId(mode==="opening"?"opening-balance":"actual-balance"),mode,account_id:resolved.value?.id||null,account_name:resolved.value?.name||null,period_start:periodStart,amount:amount||NaN,actual_balance_date:actualDate};
    pending={action:mode==="opening"?"balance.set_opening":"balance.set_actual",draft,ambiguity:resolved.ambiguous?{field:"account",choices:resolved.choices}:null,createdAt:Date.now(),lastTouched:Date.now(),status:"clarify"};
    if(!pending.ambiguity&&!balanceDraftNeeds(draft).length){pending.status="confirm";return{kind:"preview",reply:balancePreview(draft),draft:{...draft}};}return{kind:"clarify",reply:questionFor()};
  }
  function start(text){
    if(CREATE_RE.test(normalize(text)))return startTreasury(text);
    const mode=parseBalanceMode(text);if(mode)return startBalance(text,mode);
    return null;
  }
  function continueDraft(text){
    if(!pending)return null;if(isStale()){clearPending();return{kind:"expired",reply:"Draft tadi sudah kedaluwarsa. Coba tulis ulang yaa."};}pending.lastTouched=Date.now();
    if(isCancel(text)){clearPending();return{kind:"cancelled",reply:"Okii, dibatalkan dan tidak ada data yang diubah."};}
    if(pending.status==="confirm"&&isConfirm(text)){const out={kind:"confirm",tool:pending.action,draft:{...pending.draft}};clearPending();return out;}
    if(pending.ambiguity){const r=resolveAccount(text,pending.ambiguity.choices);if(r.value){pending.draft.account_id=r.value.id;pending.draft.account_name=r.value.name;pending.ambiguity=null;}else return{kind:"clarify",reply:questionFor()};}
    if(pending.action==="treasury.create"){
      const needs=treasuryDraftNeeds(pending.draft);
      if(needs.includes("name")){const raw=String(text||"").trim();if(raw&&!/\b(dana likuid|cash|investasi|investment)\b/i.test(raw))pending.draft.name=cleanTreasuryName(raw.replace(new RegExp(`^${TREASURY_TERM}\\s+`,`i`),""));}
      if(treasuryDraftNeeds(pending.draft).includes("kind")){const kind=inferTreasuryKind(text,{genericNeedsChoice:true});if(kind)pending.draft.kind=kind;}
      if(pending.draft.name){const exists=snapshot().accounts.find(a=>normalize(a.name)===normalize(pending.draft.name));if(exists){clearPending();return{kind:"invalid",reply:`Treasury ${exists.name} sudah ada, jadi Fifi tidak membuat duplikat.`};}}
      if(!treasuryDraftNeeds(pending.draft).length){pending.status="confirm";return{kind:"preview",reply:treasuryPreview(pending.draft),draft:{...pending.draft}};}return{kind:"clarify",reply:questionFor()};
    }
    const needs=balanceDraftNeeds(pending.draft);
    if(needs.includes("account")){const r=resolveAccount(text);if(r.value){pending.draft.account_id=r.value.id;pending.draft.account_name=r.value.name;}else if(r.ambiguous){pending.ambiguity={field:"account",choices:r.choices};return{kind:"clarify",reply:questionFor()};}}
    if(balanceDraftNeeds(pending.draft).includes("amount")){const amount=parseAmount(text);if(amount)pending.draft.amount=amount;}
    if(pending.draft.mode==="actual"&&/\b(kemarin|hari ini|sekarang|\d{1,2}[\/-]\d{1,2}|\d{1,2}\s+[a-z]+)\b/i.test(String(text||"")))pending.draft.actual_balance_date=parseDate(text);
    if(!pending.ambiguity&&!balanceDraftNeeds(pending.draft).length){pending.status="confirm";return{kind:"preview",reply:balancePreview(pending.draft),draft:{...pending.draft}};}return{kind:"clarify",reply:questionFor()};
  }
  function committedReply(result,draft){
    if(draft.mode==="opening")return`Sudahh, saldo awal ${draft.account_name} disimpan menjadi ${money(draft.amount)} untuk periode aktif.`;
    if(draft.mode==="actual")return`Sudahh, saldo aktual ${draft.account_name} disimpan ${money(draft.amount)} per ${dateLabel(draft.actual_balance_date)}.`;
    const t=result?.treasury||{};return result?.existing?`Treasury ${t.name||draft.name} ternyata sudah ada, jadi Fifi tidak membuat duplikat.`:`Sudahh, Treasury ${t.name||draft.name} berhasil dibuat sebagai ${kindLabel(t.kind||draft.kind)}.`;
  }
  function hasPending(){return Boolean(pending&&!isStale());}
  function isPendingFollowUp(text){return Boolean(pending&&(isConfirm(text)||isCancel(text)||pending.status==="clarify"));}
  function getPending(){return pending?Object.freeze({action:pending.action,status:pending.status,draft:Object.freeze({...pending.draft}),createdAt:pending.createdAt,lastTouched:pending.lastTouched}):null;}

  window.ACMSCompanionCoreFinancialWrite=Object.freeze({version:VERSION,shouldHandle,start,continueDraft,hasPending,isPendingFollowUp,clearPending,getPending,isConfirm,isCancel,committedReply,parseBalanceMode});
})();
