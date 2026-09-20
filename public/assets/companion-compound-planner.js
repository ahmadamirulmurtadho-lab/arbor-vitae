(() => {
  "use strict";

  const VERSION = "comp-multi-001-r1-cal-001";
  const RETRY_WINDOW_MS = 120000;
  const CONFIDENCE = Object.freeze({
    EXPLICIT:"EXPLICIT",
    HIGH_CONFIDENCE:"HIGH_CONFIDENCE",
    AMBIGUOUS:"AMBIGUOUS"
  });
  const TREASURY_KINDS = new Set(["cash","investment"]);
  const TRANSACTION_TYPES = new Set(["income","expense","transfer","debt_increase","debt_payment","loan_given","receivable_payment","dividend_income"]);
  const MUTATION_ALIASES = new Set([
    "transaction_create","transaction_update","transaction_delete","treasury_create","treasury_update","treasury_set_active",
    "balance_set_opening","balance_set_actual","category_create","category_update","category_set_active","category_delete",
    "recurring_create","recurring_update","recurring_delete","investment_valuation_create","calendar_create_event","calendar_update",
    "calendar_delete","reminder_create","pomodoro_reset","focus_note_create","focus_note_update","focus_note_delete",
    "period_finalize","period_reopen","undo_last"
  ]);
  // Founder-approved deterministic bank aliases. Unknown names never inherit cash merely for being unknown.
  const BANK_ALIASES = Object.freeze(new Map([
    ["bca",{name:"BCA",kind:"cash"}],
    ["bank bca",{name:"BCA",kind:"cash"}],
    ["bni",{name:"BNI",kind:"cash"}],
    ["bank bni",{name:"BNI",kind:"cash"}],
    ["bri",{name:"BRI",kind:"cash"}],
    ["bank bri",{name:"BRI",kind:"cash"}],
    ["mandiri",{name:"Mandiri",kind:"cash"}],
    ["bank mandiri",{name:"Mandiri",kind:"cash"}],
    ["cimb",{name:"CIMB",kind:"cash"}],
    ["cimb niaga",{name:"CIMB Niaga",kind:"cash"}],
    ["bank jago",{name:"Bank Jago",kind:"cash"}],
    ["jago",{name:"Bank Jago",kind:"cash"}],
    ["seabank",{name:"SeaBank",kind:"cash"}],
    ["blu",{name:"blu",kind:"cash"}]
  ]));

  function normalize(value){
    return String(value||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[–—]/g,"-").replace(/[^\p{L}\p{N}\s.,:/_&-]/gu," ").replace(/\s+/g," ").trim();
  }
  function cleanName(value){return String(value||"").replace(/^[\s,.;:]+|[\s,.;:]+$/g,"").replace(/\s+/g," ").trim().slice(0,120);}
  function stableHash(value){
    const input=String(value||"");let h1=0x811c9dc5,h2=0x9e3779b9;
    for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);h1=Math.imul(h1^c,0x01000193);h2=Math.imul(h2^c,0x85ebca6b);}
    return `${(h1>>>0).toString(36)}${(h2>>>0).toString(36)}`;
  }
  function stableJSON(value){
    if(Array.isArray(value))return`[${value.map(stableJSON).join(",")}]`;
    if(value&&typeof value==="object")return`{${Object.keys(value).sort().map((key)=>`${JSON.stringify(key)}:${stableJSON(value[key])}`).join(",")}}`;
    return JSON.stringify(value);
  }
  function parseMoneyToken(raw,suffix,hasRp=false){
    let token=String(raw||"").trim();const suf=String(suffix||"").toLowerCase();
    if(!token)return null;
    let value;
    if(/^[0-9]{1,3}(?:[.,][0-9]{3})+$/.test(token))value=Number(token.replace(/[.,]/g,""));
    else value=Number(token.replace(",","."));
    if(!Number.isFinite(value)||value<=0)return null;
    if(["rb","ribu","k"].includes(suf))value*=1000;
    else if(["jt","juta","mio","m"].includes(suf))value*=1000000;
    if(!suf&&!hasRp&&value<100)return null;
    return Math.round(value);
  }
  function parseAmounts(text){
    const n=normalize(text),rows=[];
    const re=/(rp\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta|mio|m)?\b/gi;
    let match;
    while((match=re.exec(n))){
      const nearby=n.slice(Math.max(0,match.index-10),match.index).trim();if(/(?:tanggal|tgl)\s*$/.test(nearby))continue;
      const value=parseMoneyToken(match[2],match[3],Boolean(match[1]));if(value)rows.push(Object.freeze({value,raw:match[0],index:match.index,end:re.lastIndex}));
    }
    return Object.freeze(rows);
  }
  function splitClauses(text){
    return String(text||"").replace(/\r?\n+/g," | ").replace(/[.!?;]+/g," | ").split(/\s*(?:\||\blalu\b|\bkemudian\b|\bsetelah itu\b)\s*/i).map(cleanName).filter(Boolean);
  }
  function inferDirection(text){
    const n=normalize(text);
    if(/\b(penerimaan pembayaran piutang|pembayaran piutang diterima|piutang(?:ku| saya)? dibayar|terima(?: pembayaran)? piutang)\b/.test(n))return"receivable_payment";
    if(/\b(penerimaan utang|terima(?: uang)? utang|utang masuk|pinjam uang dari)\b/.test(n))return"debt_increase";
    if(/\b(pembayaran utang|bayar(?:in)? utang|lunasi utang|pelunasan utang)\b/.test(n))return"debt_payment";
    if(/\b(pemberian pinjaman|beri(?:kan)? pinjaman|kasih pinjaman|pinjamkan)\b/.test(n))return"loan_given";
    if(/\b(dividen|dividend)\b/.test(n))return"dividend_income";
    if((/\b(transfer|tf|pindah(?:kan)?|kirim)\b/.test(n)&&/\bdari\b/.test(n)&&/\bke\b/.test(n))||/\b(transfer antar|transfer internal|tf antar)\b/.test(n))return"transfer";
    if(/\b(tf masuk|transfer masuk|pemasukan|pendapatan|gaji|honor|bonus|uang masuk|terima gaji|terima uang|modal masuk|setoran modal|terima modal|modal)\b/.test(n))return"income";
    if(/\b(tf keluar|transfer keluar|pengeluaran|belanja|makan|minum|ngopi|parkir|beli|bayar|isi bensin|isi bbm|ongkos|ojol|jajan|tagihan|sewa|transport)\b/.test(n))return"expense";
    return"";
  }
  function transactionClauseFor(clauses){return clauses.find((clause)=>Boolean(inferDirection(clause))&&parseAmounts(clause).length)||"";}
  function openingClauseFor(clauses){return clauses.find((clause)=>/\bsaldo awal\b/i.test(clause))||"";}
  function hasCreationCue(text){
    const n=normalize(text);
    return /\btreasury(?:nya)?\b[^.!?]{0,45}\b(?:buat|bikin|tambahkan|buatkan)\b/.test(n)
      || /\b(?:buat|bikin|tambahkan|buatkan)\b[^.!?]{0,60}\b(?:treasury|rekening|saldo awal)\b/.test(n)
      || /\bbuat\s+dulu\b/.test(n)&&/\btreasury|rekening|saldo awal\b/.test(n);
  }
  function explicitOpeningChange(text){
    const n=normalize(text);
    return /\b(?:ubah|set|atur|ganti|koreksi|jadikan)\b[^.!?]{0,50}\bsaldo awal\b/.test(n)
      || /\bsaldo awal\b[^.!?]{0,35}\b(?:ubah|set|atur|ganti|koreksi|jadikan)\b/.test(n);
  }
  function explicitRepeat(text){return /\b(sekali lagi|catat lagi|catet lagi|buat lagi|ulang(?:i|in)?|lagi dong|catat dua kali|catet dua kali|dua kali)\b/i.test(normalize(text));}
  function stripRepeat(text){return normalize(text).replace(/\b(sekali lagi|catat lagi|catet lagi|buat lagi|ulang(?:i|in)?|lagi dong|catat dua kali|catet dua kali|dua kali)\b/g," ").replace(/\s+/g," ").trim();}
  function active(item){return item?.active!==false&&item?.is_active!==false;}
  function significantTokens(name){return normalize(name).split(" ").filter((x)=>x.length>2&&!/^(bank|uang|dana|rekening|rek|wallet|treasury|tabungan|dompet|saku)$/.test(x));}
  function resolveNamed(query,items){
    const list=(Array.isArray(items)?items:[]).filter(active),q=normalize(query);if(!q)return{missing:true,choices:list};
    let matches=list.filter((item)=>normalize(item.name)===q);if(matches.length===1)return{value:matches[0]};if(matches.length>1)return{ambiguous:true,choices:matches};
    matches=list.filter((item)=>{const name=normalize(item.name),tokens=significantTokens(item.name);return name.includes(q)||q.includes(name)||tokens.some((token)=>q===token||q.includes(token));});
    const unique=[...new Map(matches.map((item)=>[item.id,item])).values()];
    if(unique.length===1)return{value:unique[0]};if(unique.length>1)return{ambiguous:true,choices:unique};return{missing:true,choices:list};
  }
  function extractTreasuryName(text,transactionClause,openingClause,accounts){
    const sources=[openingClause,text,transactionClause].filter(Boolean);
    for(const source of sources){
      const n=String(source||"");
      let match=n.match(/\bdari\s+(?:treasury\s+|rekening\s+|bank\s+)?(.+?)(?=\s+(?:dan\s+)?saldo awal\b|\s+kategori\b|\s+tanggal\b|\s+untuk\b|$)/i);
      if(match?.[1])return cleanName(match[1]);
      match=n.match(/\b(?:buat|bikin|tambahkan|buatkan)\s+(?:treasury\s+|rekening\s+)?(.+?)(?=\s+(?:dan\s+)?saldo awal\b|\s+sebagai\b|$)/i);
      if(match?.[1]&&!/^beli\b/i.test(match[1]))return cleanName(match[1].replace(/\b(?:dulu|ya)\b/gi," "));
    }
    const mentioned=(accounts||[]).filter((account)=>active(account)&&normalize(text).includes(normalize(account.name)));
    return mentioned.length===1?cleanName(mentioned[0].name):"";
  }
  function canonicalBankAlias(name){return BANK_ALIASES.get(normalize(name))||null;}
  function inferTreasuryKind(name,text){
    const n=normalize(text);
    if(/\b(investasi|investment|instrumen investasi|reksadana|reksa dana|saham)\b/.test(n))return{value:"investment",confidence:CONFIDENCE.EXPLICIT,reason:"explicit_investment"};
    if(/\b(dana likuid|cash|rekening|rek|tabungan|wallet|dompet|saku)\b/.test(n))return{value:"cash",confidence:CONFIDENCE.EXPLICIT,reason:"explicit_liquid_type"};
    const alias=canonicalBankAlias(name);if(alias)return{value:alias.kind,confidence:CONFIDENCE.HIGH_CONFIDENCE,reason:`approved_bank_alias:${normalize(name)}`};
    return{value:null,confidence:CONFIDENCE.AMBIGUOUS,reason:"unsupported_treasury_kind"};
  }
  function openingAmount(clause){
    const n=normalize(clause),anchor=n.indexOf("saldo awal"),amounts=parseAmounts(clause);if(!amounts.length)return 0;
    return (amounts.find((item)=>item.index>=anchor)||amounts[0]).value;
  }
  function transactionPurpose(clause,treasuryName){
    let value=String(clause||"").trim();
    value=value.replace(/\bfifi\b/ig," ").replace(/\b(?:catat|catet|tambah|tambahkan|simpan|masukkan|masukin|rekam)\b/ig," ");
    value=value.replace(/\b(?:pengeluaran|pemasukan|pendapatan|transfer masuk|transfer keluar|transfer|transaksi)\b/ig," ");
    value=value.replace(/(?:rp\s*)?\d{1,3}(?:[.,]\d{3})+\s*(?:rb|ribu|k|jt|juta|mio|m)?\b/ig," ").replace(/(?:rp\s*)?\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|mio|m)\b/ig," ");
    if(treasuryName){const escaped=treasuryName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");value=value.replace(new RegExp(`\\b(?:dari|ke|pakai|pake|via)\\s+(?:treasury\\s+|rekening\\s+)?${escaped}\\b`,`ig`)," ");}
    value=value.replace(/\bkategori\s+.+$/ig," ").replace(/^\s*buat\s+/i,"").replace(/\s+/g," ").replace(/^[,.;:-]+|[,.;:-]+$/g,"").trim();
    return value.slice(0,240)||"Transaksi";
  }
  function categoryEvidence(text,purpose,categories,transactions){
    const activeCategories=(Array.isArray(categories)?categories:[]).filter(active),n=normalize(text);
    const explicit=n.match(/\bkategori\s+(.+?)(?=\s+\b(?:dari|ke|tanggal|tgl|pada|untuk)\b|$)/);
    if(explicit){
      const resolved=resolveNamed(explicit[1],activeCategories);
      if(resolved.value)return{value:resolved.value,confidence:CONFIDENCE.EXPLICIT,reason:"explicit_category"};
      return{value:null,confidence:CONFIDENCE.AMBIGUOUS,reason:resolved.ambiguous?"explicit_category_ambiguous":"explicit_category_not_found",choices:resolved.choices||[],explicit:true,query:explicit[1]};
    }
    const purposeKey=normalize(purpose),direct=activeCategories.filter((category)=>{const key=normalize(category.name);return key.length>=4&&(purposeKey.includes(key)||significantTokens(category.name).some((token)=>token.length>=4&&purposeKey.includes(token)));});
    if(direct.length===1)return{value:direct[0],confidence:CONFIDENCE.HIGH_CONFIDENCE,reason:"unique_active_category_alias"};
    const realIds=new Set(activeCategories.map((category)=>String(category.id))),history=(Array.isArray(transactions)?transactions:[]).filter((tx)=>normalize(tx.purpose)===purposeKey&&realIds.has(String(tx.category_id||"")));
    if(history.length>=2){const ids=[...new Set(history.map((tx)=>String(tx.category_id)))];if(ids.length===1)return{value:activeCategories.find((category)=>String(category.id)===ids[0])||null,confidence:CONFIDENCE.HIGH_CONFIDENCE,reason:"consistent_runtime_history"};}
    return{value:null,confidence:direct.length>1?CONFIDENCE.AMBIGUOUS:CONFIDENCE.HIGH_CONFIDENCE,reason:direct.length>1?"category_alias_ambiguous":"optional_category_unresolved",choices:direct};
  }
  function todayISO(options){const value=String(options?.today||"");return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:new Date(Number(options?.now_ms)||Date.now()).toISOString().slice(0,10);}
  function makeStep(step_id,action,slots,confidence,depends_on=[],extra={}){
    return Object.freeze({step_id,action,slots:Object.freeze({...slots}),confidence:Object.freeze({...confidence}),depends_on:Object.freeze([...depends_on]),status:"pending",result_reference:null,error:null,...extra});
  }
  function blockedPlan(source,semanticKey,createdAt,explicit,clarification,reason,context={}){
    return Object.freeze({version:VERSION,is_compound:true,plan_id:`cmp-${stableHash(semanticKey)}`,semantic_key:semanticKey,source_text:source,created_at:createdAt,explicit_repeat:explicit,status:"needs_clarification",clarification,reason,context:Object.freeze({...context}),steps:Object.freeze([])});
  }
  function plan(sourceText,options={}){
    const source=String(sourceText||"").trim(),clauses=splitClauses(source),transactionClause=transactionClauseFor(clauses),openingClause=openingClauseFor(clauses),creationRequested=hasCreationCue(source),openingRequested=Boolean(openingClause),explicitBalance=explicitOpeningChange(source),repeat=explicitRepeat(source);
    const transactionType=inferDirection(transactionClause),transactionAmounts=parseAmounts(transactionClause),isCompound=Boolean(transactionClause&&transactionAmounts.length&&(creationRequested||openingRequested||explicitBalance)&&(Number(creationRequested)+Number(openingRequested)+1>=2));
    if(!isCompound)return Object.freeze({version:VERSION,is_compound:false,reason:"single_or_non_action",explicit_repeat:repeat});
    const snapshot=options.snapshot||{},accounts=Array.isArray(snapshot.accounts)?snapshot.accounts:[],categories=Array.isArray(snapshot.categories)?snapshot.categories:[],transactions=Array.isArray(snapshot.transactions)?snapshot.transactions:[];
    const createdAt=new Date(Number(options.now_ms)||Date.now()).toISOString(),date=todayISO(options),semanticKey=`${String(options.account_id||"")}|${date}|${stripRepeat(source)}`;
    let treasuryName=extractTreasuryName(source,transactionClause,openingClause,accounts),alias=canonicalBankAlias(treasuryName);if(alias)treasuryName=alias.name;
    if(!treasuryName)return blockedPlan(source,semanticKey,createdAt,repeat,"Treasury untuk transaksi ini yang mana?","missing_treasury_name");
    const treasuryResolution=resolveNamed(treasuryName,accounts);
    if(treasuryResolution.ambiguous)return blockedPlan(source,semanticKey,createdAt,repeat,`Treasury “${treasuryName}” cocok dengan beberapa data. Pilih satu Treasury yang dimaksud.`,"ambiguous_treasury",{choices:treasuryResolution.choices.map((item)=>({id:item.id,name:item.name}))});
    const txAmount=transactionAmounts[0]?.value||0,openAmount=openingRequested?openingAmount(openingClause):0,purpose=transactionPurpose(transactionClause,treasuryName),category=categoryEvidence(transactionClause,purpose,categories,transactions);
    if(category.confidence===CONFIDENCE.AMBIGUOUS&&category.explicit)return blockedPlan(source,semanticKey,createdAt,repeat,category.reason==="explicit_category_not_found"?`Kategori “${category.query}” belum ada. Pilih kategori aktif yang tersedia atau lanjutkan tanpa kategori.`:`Kategori “${category.query}” ambigu. Pilih satu kategori aktif.`,category.reason,{choices:(category.choices||[]).map((item)=>({id:item.id,name:item.name}))});
    if(!TRANSACTION_TYPES.has(transactionType)||!(txAmount>0))return blockedPlan(source,semanticKey,createdAt,repeat,"Jenis dan nominal transaksi belum cukup jelas.","invalid_transaction_slots");
    const steps=[],resolveStep="resolve_treasury";
    steps.push(makeStep(resolveStep,"finance_list_accounts",{}, {treasury_name:CONFIDENCE.EXPLICIT},[],{resolve:Object.freeze({entity:"treasury",name:treasuryName})}));
    const existing=treasuryResolution.value||null,categoryId=category.value?.id||null;
    const context={treasury_name:treasuryName,treasury_existing:Boolean(existing),preserve_existing_opening_balance:Boolean(existing&&openingRequested&&!explicitBalance),opening_balance_requested:openingRequested,opening_balance_amount:openAmount||null,transaction_amount:txAmount,transaction_type:transactionType,purpose,category_id:categoryId,category_reason:category.reason,explicit_opening_change:explicitBalance};
    let accountRef,txDependency;
    if(existing){
      accountRef={$ref:`${resolveStep}.account_id`};txDependency=resolveStep;
      if(explicitBalance){
        if(!(openAmount>0))return blockedPlan(source,semanticKey,createdAt,repeat,"Nominal saldo awal yang baru berapa?","missing_opening_amount",context);
        steps.push(makeStep("set_opening_balance","balance_set_opening",{account_id:accountRef,period_start:snapshot.period?.start||"",amount:openAmount},{account_id:CONFIDENCE.EXPLICIT,amount:CONFIDENCE.EXPLICIT},[resolveStep]));
        txDependency="set_opening_balance";
      }
    }else{
      if(!creationRequested)return blockedPlan(source,semanticKey,createdAt,repeat,`Treasury ${treasuryName} belum ada. Sebutkan apakah Treasury itu dana likuid atau investasi, dan apakah perlu dibuat.`,"treasury_not_found",context);
      const kind=inferTreasuryKind(treasuryName,openingClause||source);context.treasury_kind=kind.value;context.treasury_kind_reason=kind.reason;
      if(!kind.value||!TREASURY_KINDS.has(kind.value))return blockedPlan(source,semanticKey,createdAt,repeat,`Jenis Treasury ${treasuryName} belum cukup pasti. Pilih dana likuid atau investasi.`,"ambiguous_treasury_kind",context);
      steps.push(makeStep("create_treasury","treasury_create",{name:treasuryName,kind:kind.value},{name:CONFIDENCE.EXPLICIT,kind:kind.confidence},[resolveStep],{condition:Object.freeze({$ref:`${resolveStep}.found`,equals:false})}));
      accountRef={$ref:"create_treasury.account_id"};txDependency="create_treasury";
      if(openingRequested){
        if(!(openAmount>0))return blockedPlan(source,semanticKey,createdAt,repeat,"Nominal saldo awal Treasury yang baru berapa?","missing_opening_amount",context);
        steps.push(makeStep("set_opening_balance","balance_set_opening",{account_id:accountRef,period_start:snapshot.period?.start||"",amount:openAmount},{account_id:CONFIDENCE.HIGH_CONFIDENCE,amount:CONFIDENCE.EXPLICIT},["create_treasury"],{condition:Object.freeze({$ref:"create_treasury.existing",equals:false})}));
        txDependency="set_opening_balance";
      }
    }
    steps.push(makeStep("create_transaction","transaction_create",{transaction_type:transactionType,amount:txAmount,transaction_date:date,from_account_id:transactionType==="expense"?accountRef:null,to_account_id:transactionType==="income"?accountRef:null,category_id:categoryId,purpose,notes:null},{transaction_type:/\b(pengeluaran|pemasukan|transfer)\b/i.test(transactionClause)?CONFIDENCE.EXPLICIT:CONFIDENCE.HIGH_CONFIDENCE,amount:CONFIDENCE.EXPLICIT,treasury:existing?CONFIDENCE.EXPLICIT:CONFIDENCE.HIGH_CONFIDENCE,category:categoryId?category.confidence:CONFIDENCE.HIGH_CONFIDENCE,purpose:CONFIDENCE.EXPLICIT},[txDependency]));
    return Object.freeze({version:VERSION,is_compound:true,plan_id:`cmp-${stableHash(semanticKey)}`,semantic_key:semanticKey,source_text:source,created_at:createdAt,explicit_repeat:repeat,status:"ready",clarification:null,reason:"compound_financial_action",context:Object.freeze(context),steps:Object.freeze(steps)});
  }
  function providerPlan(calls,options={}){
    const rows=Array.isArray(calls)?calls:[],ordinals=new Map(),steps=[],sourceText=String(options.source_text||"provider tool calls"),sourceNormalized=normalize(sourceText);let previous=String(options.depends_on||"");
    for(const call of rows){
      const action=String(call?.tool||""),ordinal=(ordinals.get(action)||0)+1;ordinals.set(action,ordinal);
      const stepId=`provider_${action.replace(/[^a-z0-9]+/gi,"_").replace(/^_|_$/g,"")}_${stableHash(stableJSON(call?.args||{}))}_${ordinal}`;
      const dependencies=previous&&previous!==stepId?[previous]:[];
      const slots={...(call?.args||{})};
      if(action==="calendar_create_event")slots.schedule_type="event";
      if(action==="reminder_create")slots.schedule_type=/\balarm\b/.test(sourceNormalized)?"alarm":"reminder";
      steps.push(makeStep(stepId,action,slots,{provider_slots:CONFIDENCE.HIGH_CONFIDENCE},dependencies,{provider_call_id:String(call?.call_id||""),provider_name:action}));
      if(MUTATION_ALIASES.has(action))previous=stepId;
    }
    const nowMs=Number(options.now_ms)||Date.now(),semanticKey=String(options.semantic_key||options.plan_id||`provider-${stableHash(JSON.stringify(rows))}`);
    return Object.freeze({version:VERSION,is_compound:true,provider_plan:true,plan_id:String(options.plan_id||`provider-${stableHash(semanticKey)}`),semantic_key:semanticKey,source_text:sourceText,created_at:new Date(nowMs).toISOString(),explicit_repeat:false,status:"ready",clarification:null,reason:"provider_action_batch",context:Object.freeze({}),steps:Object.freeze(steps),last_mutation_step:previous||null});
  }
  function money(value){try{return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value)||0);}catch(_){return`Rp${Number(value||0).toLocaleString("id-ID")}`;}}
  function formatExecutionResult(result,{persona_id="fifi"}={}){
    if(result?.clarification)return String(result.clarification);
    const steps=Array.isArray(result?.steps)?result.steps:[],byId=new Map(steps.map((step)=>[step.step_id,step])),context=result?.context||{},name=context.treasury_name||"Treasury",sentences=[];
    const resolve=byId.get("resolve_treasury"),create=byId.get("create_treasury"),opening=byId.get("set_opening_balance"),tx=byId.get("create_transaction");
    if(context.treasury_existing&&resolve?.status==="success")sentences.push(`Treasury ${name} yang sudah ada digunakan kembali; saldo awalnya tidak diubah.`);
    if(create?.status==="success")sentences.push(create.result_reference?.existing?`Treasury ${name} ternyata sudah ada dan digunakan kembali.`:`Treasury ${name} berhasil dibuat sebagai ${create.result_reference?.kind==="investment"?"investasi":"dana likuid"}.`);
    else if(create?.status==="failed")sentences.push(`Pembuatan Treasury ${name} gagal.`);
    if(opening?.status==="success")sentences.push(`Saldo awal ${money(context.opening_balance_amount)} berhasil diterapkan.`);
    else if(opening?.status==="failed")sentences.push(`Saldo awal ${money(context.opening_balance_amount)} gagal diterapkan.`);
    if(tx?.status==="success")sentences.push(`Pengeluaran ${money(context.transaction_amount||tx.result_reference?.amount)} untuk ${context.purpose||"transaksi"} berhasil dicatat dari ${name}.`);
    else if(tx?.status==="failed")sentences.push(`Transaksi ${money(context.transaction_amount)} gagal dicatat.`);
    else if(tx?.status==="blocked")sentences.push(`Transaksi ${money(context.transaction_amount)} tidak dijalankan karena langkah prasyaratnya gagal.`);
    if(!sentences.length){
      for(const step of steps.filter((item)=>item.status==="success"&&!String(item.action||"").startsWith("finance_")))sentences.push(`${step.action} berhasil dijalankan${step.reused?" tanpa mengulang mutasi":""}.`);
      for(const step of steps.filter((item)=>["failed","blocked"].includes(item.status)))sentences.push(`${step.action} ${step.status==="blocked"?"tidak dijalankan karena dependensi gagal":"gagal dijalankan"}.`);
    }
    const lead=result?.retry_reused&&result?.overall_status==="success"?"Permintaan yang sama sudah diproses; hasil sebelumnya digunakan.":result?.overall_status==="success"?"Berhasil.":result?.overall_status==="partial"?"Sebagian berhasil.":result?.overall_status==="blocked"?"Belum dijalankan.":"Gagal.";
    return `${lead} ${sentences.join(" ")}`.trim();
  }

  window.ACMSCompanionCompoundPlanner=Object.freeze({
    version:VERSION,retryWindowMs:RETRY_WINDOW_MS,confidence:CONFIDENCE,knownBankAliases:Object.freeze([...BANK_ALIASES.keys()]),
    plan,providerPlan,parseAmounts,inferDirection,inferTreasuryKind,categoryEvidence,explicitRepeat,formatExecutionResult,stableHash
  });
})();
