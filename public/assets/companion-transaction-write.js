(() => {
  "use strict";

  const VERSION = "rc35l-r3c6-r3-fifi-write-routing";
  const TTL_MS = 2 * 60 * 1000;
  const WRITE_CUES = /\b(catat|catet|tambah|tambahkan|buat|bikin|simpan|masukkan|masukin|rekam|bayar|transfer|tf|terima|penerimaan|beri|pinjamkan|setor)\b/i;
  const STRONG_TRANSACTION_WRITE_CUES = /\b(catat|catet|simpan|masukkan|masukin|rekam)\b/i;
  const FINANCE_OBJECTS = /\b(transaksi|pengeluaran|pemasukan|pendapatan|transfer|tf|utang|piutang|dividen|gaji|honor|bonus|belanja|makan|minum|ngopi|parkir|beli|bayar|pinjaman|uang masuk|uang keluar|modal|investasi|bensin|ojol|ongkos)\b/i;
  // BUG-101 / ARCH-103: shorthand transaction actions may be mutation requests even without the word "catat".
  // They are still blocked when the utterance is clearly a plan/question/advice rather than a completed financial action.
  const IMPLICIT_EXPENSE_ACTIONS = /\b(beli|belanja|makan|ngopi|parkir|jajan|bayar|isi bensin|isi bbm|ongkos|ojol)\b/i;
  const IMPLICIT_INCOME_ACTIONS = /\b(terima gaji|gajian|gaji masuk|terima honor|dapat honor|dapet honor|honor masuk|terima bonus|dapat bonus|dapet bonus|bonus masuk|uang masuk|pendapatan|modal masuk|setoran modal)\b/i;
  const NON_MUTATION_ACTION_GUARD = /\b(mau|ingin|pengen|pengin|akan|rencana|kalau|sebaiknya|mending|lebih baik|saran|menurutmu|menurut fifi|gimana|bagaimana|apakah|worth|kemahalan|bagus|aman|boleh nggak|boleh tidak)\b/i;
  const CONFIRM_RE = /^(iya|ya|yap|yup|yes|betul|benar|oke|ok|okay|sip|gas|lanjut|catat|simpan|oke catat|ok catat|iya catat|ya catat|gas catat)$/i;
  const CANCEL_RE = /^(batal|cancel|jangan|jangan jadi|nggak jadi|ga jadi|gak jadi|tidak jadi|udah batal|salah)$/i;
  const TYPE_META = Object.freeze({
    income:{label:"Transfer masuk",needsFrom:false,needsTo:true},
    expense:{label:"Transfer keluar",needsFrom:true,needsTo:false},
    transfer:{label:"Transfer ke rekening lain",needsFrom:true,needsTo:true},
    debt_increase:{label:"Penerimaan utang",needsFrom:false,needsTo:true},
    debt_payment:{label:"Pembayaran utang",needsFrom:true,needsTo:false},
    loan_given:{label:"Pemberian pinjaman",needsFrom:true,needsTo:false},
    receivable_payment:{label:"Penerimaan pembayaran piutang",needsFrom:false,needsTo:true},
    dividend_income:{label:"Penerimaan dividen",needsFrom:false,needsTo:true}
  });
  const MONTHS = Object.freeze({januari:1,jan:1,februari:2,feb:2,maret:3,mar:3,april:4,apr:4,mei:5,juni:6,jun:6,juli:7,jul:7,agustus:8,agu:8,ags:8,september:9,sep:9,oktober:10,okt:10,november:11,nov:11,desember:12,des:12});
  let pending = null;

  function bridge(){ return window.ACMS_APP_BRIDGE; }
  function normalize(value){
    return String(value||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[–—]/g,"-").replace(/[^\p{L}\p{N}\s.,:/_-]/gu," ").replace(/\s+/g," ").trim();
  }
  function currentDate(){
    const value=String(bridge()?.getNetworkDateISO?.()||"");
    return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:new Date().toISOString().slice(0,10);
  }
  function isoDate(y,m,d){
    const year=Number(y),month=Number(m),day=Number(d);
    if(!Number.isInteger(year)||!Number.isInteger(month)||!Number.isInteger(day))return"";
    const dt=new Date(Date.UTC(year,month-1,day));
    if(dt.getUTCFullYear()!==year||dt.getUTCMonth()!==month-1||dt.getUTCDate()!==day)return"";
    return `${String(year).padStart(4,"0")}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  }
  function addDays(iso,days){ const d=new Date(`${iso}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10); }
  function parseDate(text){
    const n=normalize(text),today=currentDate();
    if(/\bkemarin\b/.test(n))return addDays(today,-1);
    if(/\b(hari ini|sekarang)\b/.test(n))return today;
    const iso=n.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/); if(iso)return isoDate(iso[1],iso[2],iso[3]);
    const numeric=n.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
    if(numeric){let y=Number(numeric[3]);if(y<100)y+=2000;return isoDate(y,numeric[2],numeric[1]);}
    const named=n.match(/\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)(?:\s+(20\d{2}))?\b/);
    if(named){const year=Number(named[3]||today.slice(0,4));return isoDate(year,MONTHS[named[2]],named[1]);}
    return today;
  }
  function parseMoneyToken(raw,suffix="",hasRp=false){
    let s=String(raw||"").replace(/\s/g,""); const suf=String(suffix||"").toLowerCase();
    let value;
    if(suf){
      if(s.includes(",")){s=s.replace(/\./g,"").replace(",",".");}
      else if(/^\d{1,3}(?:\.\d{3})+$/.test(s)){s=s.replace(/\./g,"");}
      value=Number(s);
    }else if(/^\d{1,3}(?:\.\d{3})+$/.test(s)){value=Number(s.replace(/\./g,""));}
    else if(/^\d{1,3}(?:,\d{3})+$/.test(s)){value=Number(s.replace(/,/g,""));}
    else value=Number(s.replace(",","."));
    if(!Number.isFinite(value)||value<=0)return null;
    if(["rb","ribu","k"].includes(suf))value*=1_000;
    if(["jt","juta","m","mio"].includes(suf))value*=1_000_000;
    if(!suf&&!hasRp&&value<100)return null;
    return Math.round(value);
  }
  function parseAmount(text){
    const n=normalize(text);
    const re=/(rp\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta|mio|m)?\b/gi;
    let match;
    while((match=re.exec(n))){
      const nearby=n.slice(Math.max(0,match.index-10),match.index).trim();
      if(/(?:tanggal|tgl)\s*$/.test(nearby))continue;
      const value=parseMoneyToken(match[2],match[3],Boolean(match[1]));
      if(value)return {value,raw:match[0],index:match.index};
    }
    return null;
  }
  function inferType(text){
    const n=normalize(text);
    if(/\b(penerimaan pembayaran piutang|pembayaran piutang diterima|piutang(?:ku| saya)? dibayar|terima(?: pembayaran)? piutang)\b/.test(n))return"receivable_payment";
    if(/\b(penerimaan utang|terima(?: uang)? utang|utang masuk|pinjam uang dari)\b/.test(n))return"debt_increase";
    if(/\b(pembayaran utang|bayar(?:in)? utang|lunasi utang|pelunasan utang)\b/.test(n))return"debt_payment";
    if(/\b(pemberian pinjaman|beri(?:kan)? pinjaman|kasih pinjaman|pinjamkan)\b/.test(n))return"loan_given";
    if(/\b(dividen|dividend)\b/.test(n))return"dividend_income";
    if((/\b(transfer|tf|pindah(?:kan)?|kirim)\b/.test(n)&&/\bdari\b/.test(n)&&/\bke\b/.test(n))||/\b(transfer antar|transfer internal|tf antar)\b/.test(n))return"transfer";
    if(/\binvestasi\b/.test(n)&&/\bke\b/.test(n)&&!/(pendapatan|dividen|hasil)\s+investasi/.test(n))return"transfer";
    if(/\b(tf masuk|transfer masuk|pemasukan|pendapatan|gaji|honor|bonus|uang masuk|terima gaji|terima uang|modal masuk|setoran modal|terima modal|modal)\b/.test(n))return"income";
    if(/\b(tf keluar|transfer keluar|pengeluaran|belanja|makan|minum|ngopi|parkir|beli|bayar|isi bensin|isi bbm|ongkos|ojol|jajan|tagihan|sewa|transport)\b/.test(n))return"expense";
    return"";
  }
  function significantTokens(name){return normalize(name).split(" ").filter((x)=>x.length>2&&!/^(bank|uang|dana|rekening|rek|wallet|treasury|tabungan|dompet|saku)$/.test(x));}
  function resolveEntity(query,items){
    const list=Array.isArray(items)?items:[]; const q=normalize(query);
    if(!q)return {missing:true,choices:list};
    let matches=list.filter((item)=>normalize(item.name)===q);
    if(matches.length===1)return {value:matches[0]}; if(matches.length>1)return {ambiguous:true,choices:matches};
    matches=list.filter((item)=>{const name=normalize(item.name),tokens=significantTokens(item.name);return name.includes(q)||q.includes(name)||tokens.some((token)=>q===token||q.includes(token));});
    const unique=[...new Map(matches.map((item)=>[item.id,item])).values()];
    if(unique.length===1)return {value:unique[0]}; if(unique.length>1)return {ambiguous:true,choices:unique};
    return {missing:true,choices:list};
  }
  function clauseAfter(n,keywords,stoppers){
    for(const keyword of keywords){
      const re=new RegExp(`\\b${keyword}\\s+(.+?)(?=\\s+\\b(?:${stoppers.join("|")})\\b|$)`);
      const m=n.match(re); if(m?.[1])return m[1].trim();
    }
    return"";
  }
  function cleanAccountAliasQuery(value){return normalize(value).replace(/\b(treasury|rekening|rek|tabungan|wallet|dompet|saku)\b/g," ").replace(/\s+/g," ").trim();}
  function mentionedAccounts(text,accounts){
    const n=normalize(text);return (accounts||[]).filter((account)=>{const name=normalize(account.name);if(name&&n.includes(name))return true;return significantTokens(account.name).some((token)=>new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}\\b`).test(n));});
  }
  function resolveAccounts(text,type,accounts){
    const n=normalize(text),meta=TYPE_META[type]||{};
    const rawFromQuery=clauseAfter(n,["dari","pakai","pake","via"],["ke","kategori","tanggal","tgl","pada","untuk"]);
    const rawToQuery=clauseAfter(n,["ke","masuk ke","masukkan ke"],["dari","kategori","tanggal","tgl","pada","untuk"]);
    const fromQuery=cleanAccountAliasQuery(rawFromQuery),toQuery=cleanAccountAliasQuery(rawToQuery);
    let from=fromQuery?resolveEntity(fromQuery,accounts):null,to=toQuery?resolveEntity(toQuery,accounts):null;
    const mentioned=mentionedAccounts(text,accounts);
    if(meta.needsFrom&&!from){
      if(type==="transfer"){const candidate=mentioned.find(item=>item.id!==to?.value?.id);from=candidate?{value:candidate}:{missing:true,choices:accounts||[]};}
      else if(mentioned.length===1)from={value:mentioned[0]};
      else from={missing:true,choices:accounts||[]};
    }
    if(meta.needsTo&&!to){
      if(type==="transfer"){const candidate=mentioned.find(item=>item.id!==from?.value?.id);to=candidate?{value:candidate}:{missing:true,choices:accounts||[]};}
      else if(mentioned.length===1)to={value:mentioned[0]};
      else to={missing:true,choices:accounts||[]};
    }
    return {from,to,fromQuery,toQuery};
  }
  function parseCategory(text,categories){
    const n=normalize(text); const m=n.match(/\bkategori\s+(.+?)(?=\s+\b(?:dari|ke|tanggal|tgl|pada|untuk)\b|$)/);
    if(!m)return {value:null,explicit:false};
    const resolved=resolveEntity(m[1],categories||[]);return {...resolved,explicit:true,query:m[1]};
  }
  function typeLabel(type){return TYPE_META[type]?.label||type||"Transaksi";}
  function inferPurpose(text,type,amountMatch){
    const original=String(text||"").trim(); let head=amountMatch?.index>=0?original.slice(0,amountMatch.index):original;
    head=head.replace(/\bfifi\b/ig,"").replace(/\b(catat|catet|tambah|tambahkan|buat|bikin|simpan|masukkan|masukin|rekam)\b/ig,"").replace(/\s+/g," ").trim();
    // Keep the semantic object/purpose, not the command verb itself.
    head=head.replace(/^(?:beli|belanja|bayar|isi|terima|dapat|dapet)\s+/i,"").replace(/\s+/g," ").trim();
    const generic=/^(pengeluaran|pemasukan|transfer|transfer masuk|transfer keluar|penerimaan utang|pembayaran utang|pemberian pinjaman|penerimaan pembayaran piutang|penerimaan dividen|bayar utang|dividen)$/i;
    if(!head||generic.test(head))return typeLabel(type);
    if(head.length>100)return head.slice(0,100).trim();
    return head;
  }
  function money(value){try{return bridge()?.formatMoney?.(value)||new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);}catch{return`Rp${Number(value||0).toLocaleString("id-ID")}`;}}
  function dateLabel(iso){try{return new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric"}).format(new Date(`${iso}T12:00:00Z`));}catch{return iso;}}
  function newMutationId(){return `fifi-tx-${Date.now()}-${Math.random().toString(16).slice(2)}`;}
  function snapshot(){const s=bridge()?.getSnapshot?.();return {accounts:Array.isArray(s?.accounts)?s.accounts:[],categories:Array.isArray(s?.categories)?s.categories:[],period:s?.period||null};}
  function draftNeeds(draft){
    const needs=[];const meta=TYPE_META[draft.transaction_type];
    if(!draft.transaction_type)needs.push("type"); if(!(Number(draft.amount)>0))needs.push("amount");
    if(meta?.needsFrom&&!draft.from_account_id)needs.push("from_account"); if(meta?.needsTo&&!draft.to_account_id)needs.push("to_account");
    return needs;
  }
  function questionFor(state){
    const d=state.draft,choices=(field)=>state.ambiguity?.field===field?(state.ambiguity.choices||[]):[];
    if(state.categoryIssue)return`Kategori “${state.categoryIssue.query}” tidak ditemukan. Mau dicatat tanpa kategori?`;
    if(state.missingAccountIssue){const issue=state.missingAccountIssue,needs=draftNeeds(d).filter(x=>x!==issue.field);if(!needs.length)return chainPreview(state);}
    if(state.ambiguity?.field==="from_account")return`Treasury asalnya masih ambigu. Pilih salah satu: ${choices("from_account").map((x)=>x.name).join(", ")}.`;
    if(state.ambiguity?.field==="to_account")return`Treasury tujuannya masih ambigu. Pilih salah satu: ${choices("to_account").map((x)=>x.name).join(", ")}.`;
    if(state.ambiguity?.field==="category")return`Kategorinya masih ambigu. Pilih salah satu: ${choices("category").map((x)=>x.name).join(", ")}, atau bilang “tanpa kategori”.`;
    const needs=draftNeeds(d);
    if(needs.includes("type"))return"Ini transaksi jenis apa: pemasukan, pengeluaran, transfer antar-Treasury, penerimaan/pembayaran utang, pemberian pinjaman, penerimaan piutang, atau dividen?";
    if(needs.includes("amount"))return"Nominal transaksinya berapa?";
    const accounts=snapshot().accounts.map((x)=>x.name).join(", ")||"belum ada Treasury";
    if(needs.includes("from_account")&&needs.includes("to_account"))return`Sebutkan Treasury asal dan tujuan. Treasury yang tersedia: ${accounts}.`;
    if(needs.includes("from_account"))return`Dari Treasury mana? Pilihan: ${accounts}.`;
    if(needs.includes("to_account"))return`Masuk ke Treasury mana? Pilihan: ${accounts}.`;
    return"Data transaksi belum lengkap.";
  }
  function preview(draft){
    const lines=["Okii, Fifi tangkap begini yaa:",`${typeLabel(draft.transaction_type)} • ${money(draft.amount)}`];
    if(draft.from_account_name)lines.push(`Dari: ${draft.from_account_name}`); if(draft.to_account_name)lines.push(`Ke: ${draft.to_account_name}`);
    lines.push(`Kategori: ${draft.category_name||"Tanpa kategori"}`);lines.push(`Kepentingan: ${draft.purpose||typeLabel(draft.transaction_type)}`);lines.push(`Tanggal: ${dateLabel(draft.transaction_date)}`);lines.push("Catat?");return lines.join("\n");
  }
  function isStale(){return Boolean(pending&&Date.now()-pending.lastTouched>TTL_MS);}
  function clearPending(){pending=null;}
  function isConfirm(text){return CONFIRM_RE.test(normalize(text));}
  function isCancel(text){return CANCEL_RE.test(normalize(text));}
  function shouldHandle(text,plan=null){
    if(plan?.mode==="HOW_TO"||plan?.domain==="CALENDAR"||plan?.domain==="REMINDER")return false; const n=normalize(text);
    if(/\b(hapus|delete|edit|ubah|perbarui|update|koreksi)\b/.test(n))return false;
    if(plan?.mode==="MUTATE"&&FINANCE_OBJECTS.test(n)&&WRITE_CUES.test(n))return true;
    if(/\b(catat|catet|tambah|tambahkan|simpan|masukkan|masukin|rekam)\b/.test(n)&&FINANCE_OBJECTS.test(n))return true;
    const amount=parseAmount(text);
    // BUG-COMP-005: a strong explicit transaction command + nominal must open a draft even when
    // the user has not named the transaction type yet. The draft remains non-destructive and
    // asks for missing type/Treasury before the mandatory preview + confirmation gate.
    if(amount&&STRONG_TRANSACTION_WRITE_CUES.test(n)&&!NON_MUTATION_ACTION_GUARD.test(n))return true;
    const type=inferType(text);
    if(!amount||!type)return false;
    // A planning/advice/question utterance must never become a financial mutation merely because it contains an amount.
    if(NON_MUTATION_ACTION_GUARD.test(n))return false;
    if(String(text||"").includes("?")&&!WRITE_CUES.test(n))return false;
    if(type==="transfer")return /\b(tf|transfer|investasi|pindah(?:kan)?|kirim)\b/.test(n);
    if(["expense","debt_payment","loan_given"].includes(type))return /\b(dari|pakai|pake|via)\b/.test(n)||WRITE_CUES.test(n)||(type==="expense"&&IMPLICIT_EXPENSE_ACTIONS.test(n));
    if(["income","debt_increase","receivable_payment","dividend_income"].includes(type))return /\b(ke|masuk ke)\b/.test(n)||WRITE_CUES.test(n)||IMPLICIT_INCOME_ACTIONS.test(n)||/\b(gaji|pendapatan|uang masuk|modal|tf masuk|transfer masuk|dividen)\b/.test(n);
    return false;
  }
  function inferMissingTreasuryKind(text){return /\b(investasi|investment|instrumen investasi|reksadana|reksa dana|saham)\b/.test(normalize(text))?"investment":"cash";}
  function makeDraft(text){
    const s=snapshot(),type=inferType(text),amountMatch=parseAmount(text),accounts=resolveAccounts(text,type,s.accounts),category=parseCategory(text,s.categories);
    const draft={mutation_id:newMutationId(),transaction_type:type,amount:amountMatch?.value||0,transaction_date:parseDate(text),from_account_id:accounts.from?.value?.id||null,from_account_name:accounts.from?.value?.name||null,to_account_id:accounts.to?.value?.id||null,to_account_name:accounts.to?.value?.name||null,category_id:category.value?.id||null,category_name:category.value?.name||null,purpose:inferPurpose(text,type,amountMatch),notes:null};
    let ambiguity=null;if(accounts.from?.ambiguous)ambiguity={field:"from_account",choices:accounts.from.choices};else if(accounts.to?.ambiguous)ambiguity={field:"to_account",choices:accounts.to.choices};else if(category.ambiguous)ambiguity={field:"category",choices:category.choices};
    const categoryIssue=category.explicit&&category.missing?{query:category.query}:null;
    let missingAccountIssue=null;
    if(TYPE_META[type]?.needsFrom&&accounts.from?.missing&&accounts.fromQuery)missingAccountIssue={field:"from_account",query:accounts.fromQuery,kind:inferMissingTreasuryKind(text)};
    else if(TYPE_META[type]?.needsTo&&accounts.to?.missing&&accounts.toQuery)missingAccountIssue={field:"to_account",query:accounts.toQuery,kind:inferMissingTreasuryKind(text)};
    return {draft,ambiguity,categoryIssue,missingAccountIssue};
  }
  function chainPreview(state){
    const issue=state.missingAccountIssue,d=state.draft,role=issue.field==="from_account"?"asal":"tujuan",lines=[`Treasury ${issue.query} belum ada nihh.`,`Fifi akan membuat Treasury ${issue.query} sebagai ${issue.kind==="investment"?"Investasi":"Dana likuid"}, lalu mencatat:`,`${typeLabel(d.transaction_type)} • ${money(d.amount)}`];
    if(issue.field==="from_account")lines.push(`Dari: ${issue.query}`);else lines.push(`Ke: ${issue.query}`);
    if(d.from_account_name&&issue.field!=="from_account")lines.push(`Dari: ${d.from_account_name}`);if(d.to_account_name&&issue.field!=="to_account")lines.push(`Ke: ${d.to_account_name}`);
    lines.push(`Kepentingan: ${d.purpose||typeLabel(d.transaction_type)}`,`Tanggal: ${dateLabel(d.transaction_date)}`,`Buat Treasury ${role} dan lanjut catat transaksi?`);return lines.join("\n");
  }
  function start(text){
    const built=makeDraft(text);pending={...built,createdAt:Date.now(),lastTouched:Date.now(),status:"clarify"};
    if(built.draft.transaction_type==="transfer"&&built.draft.from_account_id&&built.draft.from_account_id===built.draft.to_account_id){clearPending();return{kind:"invalid",reply:"Treasury asal dan tujuan transfer tidak boleh sama."};}
    const needs=draftNeeds(built.draft),issueField=built.missingAccountIssue?.field;
    const otherNeeds=needs.filter(x=>x!==issueField);
    if(built.missingAccountIssue&&!built.ambiguity&&!built.categoryIssue&&!otherNeeds.length){pending.status="chain_confirm";return{kind:"chain_preview",reply:chainPreview(pending),draft:{...built.draft},missing_treasury:{...built.missingAccountIssue}};}
    if(!built.ambiguity&&!built.categoryIssue&&!built.missingAccountIssue&&!needs.length){pending.status="confirm";return{kind:"preview",reply:preview(built.draft),draft:{...built.draft}};}
    return{kind:"clarify",reply:questionFor(pending)};
  }
  function resolveChoice(text,choices){return resolveEntity(text,choices||[]);}
  function refreshNames(draft){const s=snapshot();draft.from_account_name=s.accounts.find((x)=>x.id===draft.from_account_id)?.name||null;draft.to_account_name=s.accounts.find((x)=>x.id===draft.to_account_id)?.name||null;draft.category_name=s.categories.find((x)=>x.id===draft.category_id)?.name||null;}
  function continueDraft(text){
    if(!pending)return null;if(isStale()){clearPending();return{kind:"expired",reply:"Draft transaksi tadi sudah kedaluwarsa. Coba tulis ulang transaksi yang ingin dicatat yaa."};}
    pending.lastTouched=Date.now();
    if(isCancel(text)){clearPending();return{kind:"cancelled",reply:"Okii, transaksi dibatalkan dan tidak ada data yang diubah."};}
    if(pending.status==="confirm"&&isConfirm(text)){const draft={...pending.draft};clearPending();return{kind:"confirm",draft};}
    if(pending.status==="chain_confirm"&&isConfirm(text)){
      const issue={...pending.missingAccountIssue},draft={...pending.draft},treasury={mutation_id:`${draft.mutation_id}-treasury`,name:issue.query,kind:issue.kind||"cash"};clearPending();return{kind:"chain_confirm",draft,treasury,role:issue.field};
    }
    if(pending.status==="chain_confirm"&&/\b(investasi|investment)\b/.test(normalize(text))){pending.missingAccountIssue.kind="investment";return{kind:"chain_preview",reply:chainPreview(pending),draft:{...pending.draft},missing_treasury:{...pending.missingAccountIssue}};}
    if(pending.status==="chain_confirm"&&/\b(dana likuid|cash|rekening|tabungan|wallet|dompet|saku)\b/.test(normalize(text))){pending.missingAccountIssue.kind="cash";return{kind:"chain_preview",reply:chainPreview(pending),draft:{...pending.draft},missing_treasury:{...pending.missingAccountIssue}};}
    if(pending.categoryIssue){
      const n=normalize(text);
      if(isConfirm(text)||/\b(tanpa kategori|ga usah kategori|gak usah kategori|tidak pakai kategori)\b/.test(n)){pending.draft.category_id=null;pending.draft.category_name=null;pending.categoryIssue=null;}
      else{const r=resolveEntity(text,snapshot().categories);if(r.value){pending.draft.category_id=r.value.id;pending.draft.category_name=r.value.name;pending.categoryIssue=null;}else return{kind:"clarify",reply:questionFor(pending)};}
    }
    if(pending.ambiguity){const r=resolveChoice(text,pending.ambiguity.choices);if(r.value){const field=pending.ambiguity.field;if(field==="from_account")pending.draft.from_account_id=r.value.id;if(field==="to_account")pending.draft.to_account_id=r.value.id;if(field==="category")pending.draft.category_id=r.value.id;pending.ambiguity=null;refreshNames(pending.draft);}else return{kind:"clarify",reply:questionFor(pending)};}
    const needs=draftNeeds(pending.draft);
    if(needs.includes("type")){const type=inferType(text);if(type)pending.draft.transaction_type=type;}
    if(needs.includes("amount")){const amount=parseAmount(text);if(amount)pending.draft.amount=amount.value;}
    const nextNeeds=draftNeeds(pending.draft),s=snapshot();
    if(nextNeeds.includes("from_account")||nextNeeds.includes("to_account")){
      const field=nextNeeds.includes("from_account")?"from_account":"to_account",r=resolveEntity(cleanAccountAliasQuery(text),s.accounts);
      if(r.value){pending.draft[field+"_id"]=r.value.id;pending.draft[field+"_name"]=r.value.name;pending.missingAccountIssue=null;}
      else if(r.ambiguous){pending.ambiguity={field,choices:r.choices};return{kind:"clarify",reply:questionFor(pending)};}
      else if(cleanAccountAliasQuery(text)){pending.missingAccountIssue={field,query:cleanAccountAliasQuery(text),kind:inferMissingTreasuryKind(text)};}
    }
    if(pending.draft.transaction_type==="transfer"&&pending.draft.from_account_id&&pending.draft.from_account_id===pending.draft.to_account_id)return{kind:"clarify",reply:"Treasury asal dan tujuan transfer tidak boleh sama. Sebutkan Treasury tujuan yang berbeda."};
    const remaining=draftNeeds(pending.draft),issueField=pending.missingAccountIssue?.field,other=remaining.filter(x=>x!==issueField);
    if(pending.missingAccountIssue&&!pending.ambiguity&&!pending.categoryIssue&&!other.length){pending.status="chain_confirm";return{kind:"chain_preview",reply:chainPreview(pending),draft:{...pending.draft},missing_treasury:{...pending.missingAccountIssue}};}
    if(!pending.ambiguity&&!pending.categoryIssue&&!pending.missingAccountIssue&&!remaining.length){pending.status="confirm";return{kind:"preview",reply:preview(pending.draft),draft:{...pending.draft}};}
    return{kind:"clarify",reply:questionFor(pending)};
  }
  function applyCreatedTreasury(draft,treasury,role){const d={...draft};if(role==="from_account"){d.from_account_id=treasury.id;d.from_account_name=treasury.name;}else{d.to_account_id=treasury.id;d.to_account_name=treasury.name;}return d;}
  function isPendingFollowUp(text){return Boolean(pending&&(isConfirm(text)||isCancel(text)||pending.status==="clarify"));}
  function committedReply(result,draft){
    const tx=result?.transaction||{};return`Sudahh, ${typeLabel(draft.transaction_type)} ${money(tx.amount||draft.amount)}${draft.purpose?` untuk ${draft.purpose}`:""} berhasil dicatat${draft.from_account_name?` dari ${draft.from_account_name}`:""}${draft.to_account_name?` ke ${draft.to_account_name}`:""}.`;
  }

  window.ACMSCompanionTransactionWrite=Object.freeze({
    version:VERSION, shouldHandle, start, continueDraft, hasPending:()=>Boolean(pending&&!isStale()), isPendingFollowUp,
    isConfirm, isCancel, clearPending, getPending:()=>pending?Object.freeze({status:pending.status,draft:Object.freeze({...pending.draft}),createdAt:pending.createdAt,lastTouched:pending.lastTouched}):null,
    preview, committedReply, applyCreatedTreasury, parseAmount:(text)=>parseAmount(text)?.value||0, inferType, parseDate
  });
})();
