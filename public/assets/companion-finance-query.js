(() => {
  "use strict";

  const VERSION = "r5-finance-planning-002";
  const INFLOW_TYPES = new Set(["income","debt_increase","receivable_payment","dividend_income"]);
  const OUTFLOW_TYPES = new Set(["expense","debt_payment","loan_given"]);

  const num = (value) => { const n = Number(value); return Number.isFinite(n) ? n : 0; };
  const clean = (value) => String(value ?? "").trim();
  const norm = (value) => window.ACMSCompanionLanguage?.normalize?.(value) || clean(value).toLocaleLowerCase("id-ID");
  const money = (value) => window.ACMS_APP_BRIDGE?.formatMoney?.(num(value)) || new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(num(value));
  const planningApi = () => window.ACMS_FINANCE_PLANNING;

  function accountMetric(snapshot, accountId){
    return snapshot?.summary?.metrics?.find((item)=>String(item?.account?.id)===String(accountId)) || null;
  }

  function resolveNamedItem(items,text){
    const n=norm(text);
    const ranked=(Array.isArray(items)?items:[]).map((item)=>{
      const name=norm(item?.name || item?.label);
      if(!name)return null;
      let score=0;
      if(n===name)score=5;
      else if(n.includes(name))score=4;
      else {
        const tokens=name.split(/\s+/).filter((x)=>x.length>2);
        score=tokens.reduce((sum,t)=>sum+(n.includes(t)?1:0),0);
      }
      return score?{item,score}:null;
    }).filter(Boolean).sort((a,b)=>b.score-a.score);
    if(!ranked.length)return null;
    if(ranked.length>1 && ranked[0].score===ranked[1].score && ranked[0].score<4)return null;
    return ranked[0].item;
  }

  function classify(tx){
    const fields=window.ACMS_V13?.classificationCsvFields?.(tx) || {character:"",planning:""};
    return {character:clean(fields.character),planning:clean(fields.planning)};
  }

  function debtContext(snapshot){
    try{
      const context=window.ACMS_V13?.reportContext?.({
        transactions:snapshot?.summary?.transactions || [],
        metrics:snapshot?.summary?.metrics || [],
        valuation:num(snapshot?.summary?.valuation)
      }) || {};
      return context?.debtPosition || null;
    }catch{return null;}
  }

  function activeTransactions(snapshot){
    const start=snapshot?.period?.start || "";
    const end=snapshot?.period?.end || "";
    return (snapshot?.transactions || []).filter((tx)=>{
      const d=String(tx?.transaction_date||"");
      return (!start || d>=start) && (!end || d<=end);
    });
  }

  function transactionLabel(type){
    return ({
      income:"Transfer masuk", expense:"Transfer keluar", transfer:"Transfer internal",
      valuation:"Perubahan nilai investasi", debt_increase:"Penerimaan utang",
      debt_payment:"Pembayaran utang", loan_given:"Pemberian pinjaman",
      receivable_payment:"Penerimaan pembayaran piutang", dividend_income:"Penerimaan dividen"
    })[type] || type || "Transaksi";
  }

  function txView(snapshot,tx){
    const from=snapshot.accounts?.find((a)=>a.id===tx.from_account_id)?.name || null;
    const to=snapshot.accounts?.find((a)=>a.id===tx.to_account_id)?.name || null;
    const category=snapshot.categories?.find((c)=>c.id===tx.category_id)?.name || "Tanpa kategori";
    const classification=classify(tx);
    return {
      id:tx.id, date:tx.transaction_date || null, type:tx.transaction_type || null,
      type_label:transactionLabel(tx.transaction_type), amount:num(tx.amount), from_account:from,
      to_account:to, category, purpose:clean(tx.purpose), character:classification.character,
      planning:classification.planning
    };
  }

  function queryPlan(text,languagePlan={}){
    const n=norm(text);
    const snapshot=window.ACMSCompanionContext?.getFinanceContext?.();
    const account=resolveNamedItem(snapshot?.accounts,n);
    const category=resolveNamedItem(snapshot?.categories,n);

    const planningTerms=/\b(budget|dynamic budget|budget harian|potential income|potensi pemasukan|defisit pendanaan|defisit rencana|perencanaan treasury|rencana treasury|carry[- ]?forward)\b/;
    if(planningTerms.test(n)){
      if(account)return {kind:"planning_account",account_id:account.id};
      return {kind:"planning_summary"};
    }

    // Small compound finance decomposition stays inside B1; generic multi-intent remains a later stage.
    if(account && /\bsaldo\b/.test(n) && /\bpengeluaran.*\b(terbesar|paling besar)\b/.test(n)){
      return {kind:"compound",queries:[{kind:"account_balance",account_id:account.id},{kind:"largest_expense_transaction",limit:1}]};
    }
    if(/\butang\b/.test(n) && /\bpiutang\b/.test(n)){
      if(/\b(neto|selisih|dibanding|bandingkan|lebih besar|lebih kecil)\b/.test(n))return {kind:"debt_receivable_net"};
      if(/\b(investasi|kas|saldo|aset akun)\b/.test(n))return {kind:"rich_summary"};
      return {kind:"debt_receivable_summary"};
    }
    if(/\b(aset akun)\b/.test(n) && /\butang\b/.test(n))return {kind:"balance_sheet_summary"};

    if(/\butang\b/.test(n) && !/\b(penerimaan utang|utang masuk|bayar utang|pembayaran utang)\b/.test(n))return {kind:"debt_position"};
    if(/\bpiutang\b/.test(n) && !/\b(pembayaran piutang|piutang dibayar|penerimaan pembayaran piutang)\b/.test(n))return {kind:"receivable_position"};

    if(/\b(selisih|rekonsiliasi)\b/.test(n)){
      if(/\b(paling besar|terbesar|mana)\b/.test(n))return {kind:"largest_reconciliation_difference"};
      if(account)return {kind:"account_reconciliation",account_id:account.id};
      return {kind:"reconciliation_summary"};
    }
    if(/\b(saldo aktual.*saldo teoritis|saldo teoritis.*saldo aktual|aktual dan teoritis|teoritis dan aktual)\b/.test(n)){
      if(account)return {kind:"account_reconciliation",account_id:account.id};
      return {kind:"reconciliation_summary"};
    }
    if(/\b(belum punya|belum ada|tanpa).*\bsaldo aktual\b|\bsaldo aktual.*\b(belum punya|belum ada)\b/.test(n))return {kind:"missing_actual_balances"};

    if(account && /\b(saldo|sisa|tinggal)\b/.test(n))return {kind:"account_balance",account_id:account.id};
    if(/\b(total (uang|saldo)|seluruh treasury|semua treasury|total dana|total aset akun|aset akun)\b/.test(n))return {kind:"total_accounts_balance"};
    if(/\b(uang|saldo).*\b(paling banyak|terbesar)\b|\btreasury.*\b(paling besar|terbesar)\b/.test(n))return {kind:"rank_accounts",direction:"desc",limit:5};
    if(/\b(uang|saldo).*\b(paling sedikit|terkecil)\b/.test(n))return {kind:"rank_accounts",direction:"asc",limit:5};

    if(/\b(investasi).*\b(naik|turun|perubahan|berubah)\b/.test(n))return {kind:"investment_change"};
    if(/\b(uang yang saya investasikan|saya investasikan|investasikan bulan|investasi rutin|transfer.*investasi)\b/.test(n))return {kind:"investment_contribution"};
    if(/\b(nilai investasi|total investasi|investasi saya|saldo investasi)\b/.test(n))return {kind:"investment_value"};

    if(/\b(transaksi).*\b(tanpa|belum punya|tidak punya).*\bkategori\b|\bbelum.*kategori\b/.test(n))return {kind:"uncategorized_transactions"};
    if(/\b(jumlah transaksi per kategori|transaksi per kategori)\b/.test(n))return {kind:"category_count_breakdown"};
    if(/\b(kategori).*\b(pengeluaran).*\b(terbesar|paling besar|terbanyak|perlu diperhatikan)\b|\bpengeluaran.*\b(kategori).*\b(terbesar|paling besar)\b/.test(n))return {kind:"largest_expense_category"};
    if(/\bkategori mana.*\b(perlu diperhatikan|hemat|boros)\b/.test(n))return {kind:"expense_category_breakdown"};
    if(category && /\b(pengeluaran|keluar|habis|belanja)\b/.test(n))return {kind:"category_expense",category_id:category.id};
    if(category && /\b(pemasukan|masuk|pendapatan)\b/.test(n))return {kind:"category_income",category_id:category.id};

    if(/\b(pengeluaran|transaksi keluar).*\b(terbesar|paling besar)\b/.test(n))return {kind:"largest_expense_transaction",limit:5};
    if(/\b(pemasukan|transaksi masuk).*\b(terbesar|paling besar)\b/.test(n))return {kind:"largest_income_transaction",limit:5};

    const characterMatch=n.match(/\b(produktif|kebutuhan rutin|konsumtif|impulsif|darurat)\b/);
    if(characterMatch)return {kind:"classification_summary",dimension:"character",value:characterMatch[1]};
    if(/\b(karakter pengeluaran|produktif.*konsumtif|konsumtif.*impulsif|impulsif.*darurat)\b/.test(n))return {kind:"classification_breakdown",dimension:"character"};
    if(/\b(status perencanaan|perencanaan dana|ideal|tidak ideal|belum diklasifikasikan)\b/.test(n)){
      const value=/\btidak ideal\b/.test(n)?"tidak ideal":(/\bideal\b/.test(n)?"ideal":(/\bbelum diklasifikasikan\b/.test(n)?"belum diklasifikasikan":null));
      return value?{kind:"classification_summary",dimension:"planning",value}:{kind:"classification_breakdown",dimension:"planning"};
    }

    if(/\b(berapa|jumlah).*\btransaksi\b|\bjumlah transaksi\b/.test(n))return {kind:"transaction_count"};
    if(/\b(ringkas|ringkasan|kondisi keuangan|keuangan saya|baca data keuangan)\b/.test(n))return {kind:"rich_summary"};

    return null;
  }

  function execute(query,snapshot){
    if(!query || !snapshot?.period)throw new Error("Finance query tidak valid.");
    const txs=activeTransactions(snapshot);
    const metrics=snapshot.summary?.metrics || [];
    const debt=debtContext(snapshot) || {openingDebt:0,openingReceivable:0,debtIncrease:0,debtPayment:0,loanGiven:0,receivablePayment:0,closingDebt:0,closingReceivable:0};
    const metricById=new Map(metrics.map((m)=>[String(m.account?.id),m]));
    const accountRows=metrics.map((m)=>({
      id:m.account?.id,name:m.account?.name,kind:m.account?.kind,
      opening:num(m.opening),theoretical:num(m.theoretical),actual:m.actual==null?null:num(m.actual),
      actual_date:m.actualDate||null,difference:m.difference==null?null:num(m.difference),
      display:m.actual==null?num(m.theoretical):num(m.actual),
      external_in:num(m.externalIn),external_out:num(m.externalOut),transfer_in:num(m.transferIn),transfer_out:num(m.transferOut),valuation:num(m.valuation)
    }));
    const base={query_kind:query.kind,period:{...snapshot.period},source:"acms-runtime",network_refetch:false};

    switch(query.kind){
      case "compound": {
        const results=(query.queries||[]).map((child)=>execute(child,snapshot));
        return {...base,results};
      }
      case "planning_account": {
        const planning=planningApi()?.getMetrics?.(query.account_id);
        if(!planning)throw new Error("Perencanaan Treasury belum tersedia pada runtime.");
        const account=snapshot.accounts?.find((item)=>String(item.id)===String(query.account_id)) || null;
        return {...base,account:account?{id:account.id,name:account.name,kind:account.kind}:null,planning};
      }
      case "planning_summary": {
        const planning=planningApi()?.getPlanningSnapshot?.();
        if(!planning)throw new Error("Ringkasan Finance Planning belum tersedia pada runtime.");
        return {...base,planning};
      }
      case "account_balance": {
        const row=accountRows.find((x)=>String(x.id)===String(query.account_id));
        if(!row)throw new Error("Treasury tidak ditemukan pada runtime.");
        return {...base,account:row};
      }
      case "debt_position": return {...base,...debt,position:num(debt.closingDebt)};
      case "receivable_position": return {...base,...debt,position:num(debt.closingReceivable)};
      case "debt_receivable_summary": return {...base,...debt};
      case "debt_receivable_net": return {...base,...debt,net_position:num(debt.closingReceivable)-num(debt.closingDebt)};
      case "balance_sheet_summary": return {...base,account_assets:accountRows.reduce((s,r)=>s+r.display,0),...debt};
      case "total_accounts_balance": return {...base,total:accountRows.reduce((s,r)=>s+r.display,0),accounts:accountRows};
      case "rank_accounts": {
        const rows=[...accountRows].sort((a,b)=>query.direction==="asc"?a.display-b.display:b.display-a.display).slice(0,query.limit||5);
        return {...base,direction:query.direction||"desc",accounts:rows};
      }
      case "account_reconciliation": {
        const row=accountRows.find((x)=>String(x.id)===String(query.account_id));
        if(!row)throw new Error("Treasury tidak ditemukan pada runtime.");
        return {...base,account:row};
      }
      case "largest_reconciliation_difference": {
        const rows=accountRows.filter((x)=>x.actual!==null && x.difference!==null).sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference));
        return {...base,accounts:rows.slice(0,5),largest:rows[0]||null};
      }
      case "reconciliation_summary": {
        const rows=accountRows.filter((x)=>x.actual!==null && x.difference!==null);
        return {...base,accounts:rows,total_absolute_difference:rows.reduce((s,x)=>s+Math.abs(x.difference),0),net_difference:rows.reduce((s,x)=>s+x.difference,0)};
      }
      case "missing_actual_balances": {
        const rows=accountRows.filter((x)=>x.actual===null);
        return {...base,accounts:rows,count:rows.length};
      }
      case "investment_value": {
        const rows=accountRows.filter((x)=>x.kind==="investment");
        return {...base,total:rows.reduce((s,x)=>s+x.display,0),valuation_effect:num(snapshot.summary?.valuation),accounts:rows};
      }
      case "investment_change": {
        const effect=num(snapshot.summary?.valuation);
        return {...base,valuation_effect:effect,direction:effect>0?"up":effect<0?"down":"flat"};
      }
      case "investment_contribution": {
        const investmentIds=new Set(accountRows.filter((x)=>x.kind==="investment").map((x)=>String(x.id)));
        const rows=txs.filter((tx)=>tx.transaction_type==="transfer" && investmentIds.has(String(tx.to_account_id)));
        return {...base,total:rows.reduce((s,x)=>s+num(x.amount),0),transaction_count:rows.length,transactions:rows.map((tx)=>txView(snapshot,tx))};
      }
      case "largest_expense_transaction": {
        const rows=txs.filter((tx)=>OUTFLOW_TYPES.has(tx.transaction_type)).sort((a,b)=>num(b.amount)-num(a.amount)).slice(0,query.limit||5).map((tx)=>txView(snapshot,tx));
        return {...base,transactions:rows,largest:rows[0]||null};
      }
      case "largest_income_transaction": {
        const rows=txs.filter((tx)=>INFLOW_TYPES.has(tx.transaction_type)).sort((a,b)=>num(b.amount)-num(a.amount)).slice(0,query.limit||5).map((tx)=>txView(snapshot,tx));
        return {...base,transactions:rows,largest:rows[0]||null};
      }
      case "uncategorized_transactions": {
        const rows=txs.filter((tx)=>!tx.category_id);
        return {...base,transaction_count:rows.length,transactions:rows.slice(0,8).map((tx)=>txView(snapshot,tx))};
      }
      case "category_count_breakdown": {
        const map=new Map();
        for(const tx of txs){const name=snapshot.categories?.find((c)=>c.id===tx.category_id)?.name||"Tanpa kategori";map.set(name,(map.get(name)||0)+1);}
        return {...base,categories:[...map.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count)};
      }
      case "expense_category_breakdown": {
        const map=new Map();
        for(const tx of txs.filter((x)=>OUTFLOW_TYPES.has(x.transaction_type))){const name=snapshot.categories?.find((c)=>c.id===tx.category_id)?.name||"Tanpa kategori";if(!map.has(name))map.set(name,{name,total:0,count:0});const row=map.get(name);row.total+=num(tx.amount);row.count+=1;}
        return {...base,categories:[...map.values()].sort((a,b)=>b.total-a.total)};
      }
      case "category_expense":
      case "category_income": {
        const category=snapshot.categories?.find((c)=>String(c.id)===String(query.category_id));
        if(!category)throw new Error("Kategori tidak ditemukan pada runtime.");
        const set=query.kind==="category_expense"?OUTFLOW_TYPES:INFLOW_TYPES;
        const rows=txs.filter((tx)=>tx.category_id===category.id && set.has(tx.transaction_type));
        return {...base,category:{id:category.id,name:category.name},total:rows.reduce((s,x)=>s+num(x.amount),0),transaction_count:rows.length,transactions:rows.slice().sort((a,b)=>num(b.amount)-num(a.amount)).slice(0,8).map((tx)=>txView(snapshot,tx))};
      }
      case "largest_expense_category": {
        const map=new Map();
        for(const tx of txs.filter((x)=>OUTFLOW_TYPES.has(x.transaction_type))){
          const category=snapshot.categories?.find((c)=>c.id===tx.category_id);
          const key=category?.id || "uncategorized";
          if(!map.has(key))map.set(key,{id:key,name:category?.name||"Tanpa kategori",total:0,count:0});
          const row=map.get(key); row.total+=num(tx.amount); row.count+=1;
        }
        const rows=[...map.values()].sort((a,b)=>b.total-a.total);
        return {...base,categories:rows,largest:rows[0]||null};
      }
      case "classification_summary":
      case "classification_breakdown": {
        const dimension=query.dimension==="planning"?"planning":"character";
        const map=new Map();
        const expenseRows=txs.filter((tx)=>tx.transaction_type==="expense");
        for(const tx of expenseRows){
          const c=classify(tx);
          const label=clean(c[dimension]) || "Belum diklasifikasikan";
          const key=norm(label);
          if(!map.has(key))map.set(key,{label,total:0,count:0});
          const row=map.get(key); row.total+=num(tx.amount); row.count+=1;
        }
        const rows=[...map.values()].sort((a,b)=>b.total-a.total);
        if(query.kind==="classification_summary"){
          const wanted=norm(query.value);
          let row=rows.find((x)=>norm(x.label)===wanted || norm(x.label).includes(wanted) || wanted.includes(norm(x.label)));
          if(!row && wanted==="tidak ideal")row={label:"Tidak Ideal",total:0,count:0};
          return {...base,dimension,value:query.value,result:row||{label:query.value,total:0,count:0},breakdown:rows};
        }
        return {...base,dimension,breakdown:rows};
      }
      case "transaction_count": return {...base,transaction_count:txs.length};
      case "rich_summary": {
        const expenseTx=txs.filter((x)=>OUTFLOW_TYPES.has(x.transaction_type));
        const incomeTx=txs.filter((x)=>INFLOW_TYPES.has(x.transaction_type));
        const largestExpense=expenseTx.slice().sort((a,b)=>num(b.amount)-num(a.amount))[0] || null;
        const categoryMap=new Map();
        for(const tx of expenseTx){const name=snapshot.categories?.find((c)=>c.id===tx.category_id)?.name||"Tanpa kategori";categoryMap.set(name,(categoryMap.get(name)||0)+num(tx.amount));}
        const largestCategory=[...categoryMap.entries()].sort((a,b)=>b[1]-a[1])[0] || null;
        return {...base,
          totals:{income:incomeTx.reduce((s,x)=>s+num(x.amount),0),expense:expenseTx.reduce((s,x)=>s+num(x.amount),0),net_cash:incomeTx.reduce((s,x)=>s+num(x.amount),0)-expenseTx.reduce((s,x)=>s+num(x.amount),0),accounts:accountRows.reduce((s,x)=>s+x.display,0),investment:accountRows.filter((x)=>x.kind==="investment").reduce((s,x)=>s+x.display,0)},
          debt:{closing_debt:num(debt.closingDebt),closing_receivable:num(debt.closingReceivable),net:num(debt.closingReceivable)-num(debt.closingDebt)},
          largest_expense:largestExpense?txView(snapshot,largestExpense):null,
          largest_expense_category:largestCategory?{name:largestCategory[0],total:largestCategory[1]}:null,
          transaction_count:txs.length,
          planning:planningApi()?.getPlanningSnapshot?.() || null
        };
      }
      default: throw new Error("Finance query belum didukung.");
    }
  }

  function format(result){
    if(!result)return null;
    switch(result.query_kind){
      case "compound": return (result.results||[]).map((item)=>format(item)).filter(Boolean).join("\n");
      case "planning_account": {
        const p=result.planning,a=result.account;
        const parts=[`Perencanaan ${a?.name||"Treasury"}: ${p.mode==="budget"?"Budget":"Non-Budget"}.`];
        if(p.budgetSet)parts.push(`Original Budget ${money(p.originalBudget)}, adjustment ${money(p.adjustmentTotal)}, Effective Budget ${money(p.effectiveBudget)}, terpakai ${money(p.spent)}, sisa ${money(p.remaining)}, Dynamic Budget ${p.days>0?money(p.daily)+"/hari":"periode selesai"}.`);
        parts.push(p.potentialSet?`Potential Income ${money(p.potentialIncome)}.`:"Potential Income belum ditetapkan.");
        if(p.budgetSet)parts.push(`Dana + Potential ${money(p.expectedCoverage)}; Defisit Pendanaan ${money(p.fundingGap)}.`);
        if(p.reconciliationDifference!==null)parts.push(`Selisih saldo aktual-terhitung ${money(p.reconciliationDifference)}.`);
        if(p.carriedFrom)parts.push(`Rencana ini dibawa dari periode ${p.carriedFrom}.`);
        return parts.join(" ");
      }
      case "planning_summary": {
        const t=result.planning?.totals||{};
        return [
          `Finance Planning periode aktif: ${t.budget_treasuries||0} Treasury Budget.`,
          `Original Budget ${money(t.original_budget||t.budget||0)}; adjustment ${money(t.adjustment_total||0)}; Effective Budget ${money(t.effective_budget||0)}; sisa ${money(t.remaining_budget||0)}; Potential Income ${money(t.potential_income||0)}.`,
          `Defisit Pendanaan ${money(t.funding_gap||0)}; rekonsiliasi saldo ${t.reconciliation_treasuries||0} Treasury dengan total selisih absolut ${money(t.reconciliation_absolute||0)}.`,
          t.carried_plans?`${t.carried_plans} rencana memakai carry-forward periode sebelumnya.`:""
        ].filter(Boolean).join(" ");
      }
      case "account_balance": {const a=result.account;return `Saldo ${a.name}: ${money(a.display)} (${a.actual==null?"saldo teoritis runtime":"saldo aktual tercatat"}). Sumber: data Treasury pada runtime ACMS yang sedang termuat.`; }
      case "debt_position": return num(result.position)===0
        ? `Saat ini Anda tidak memiliki utang tercatat pada periode aktif ACMS. Saldo utang ${money(0)}; tidak ada posisi utang berjalan berdasarkan data runtime yang sedang termuat.`
        : `Posisi utang pada periode aktif: ${money(result.position)}. Saldo awal utang ${money(result.openingDebt)}, penerimaan utang ${money(result.debtIncrease)}, dan pembayaran utang ${money(result.debtPayment)}.`;
      case "receivable_position": return num(result.position)===0
        ? `Saat ini Anda tidak memiliki piutang tercatat pada periode aktif ACMS. Saldo piutang ${money(0)} berdasarkan data runtime yang sedang termuat.`
        : `Posisi piutang pada periode aktif: ${money(result.position)}. Saldo awal piutang ${money(result.openingReceivable)}, pemberian pinjaman ${money(result.loanGiven)}, dan pembayaran piutang yang diterima ${money(result.receivablePayment)}.`;
      case "debt_receivable_summary": return `Utang saat ini ${money(result.closingDebt)} dan piutang ${money(result.closingReceivable)}. Selama periode aktif: penerimaan utang ${money(result.debtIncrease)}, pembayaran utang ${money(result.debtPayment)}, pemberian pinjaman ${money(result.loanGiven)}, dan pembayaran piutang diterima ${money(result.receivablePayment)}.`;
      case "debt_receivable_net": return `Posisi neto utang–piutang: ${money(result.net_position)} (${result.net_position>=0?"piutang lebih besar daripada utang":"utang lebih besar daripada piutang"}). Utang ${money(result.closingDebt)} dan piutang ${money(result.closingReceivable)}.`;
      case "balance_sheet_summary": return `Aset akun/Treasury ${money(result.account_assets)}, piutang ${money(result.closingReceivable)}, dan utang ${money(result.closingDebt)}.`;
      case "total_accounts_balance": return `Total saldo seluruh Treasury yang sedang termuat: ${money(result.total)}. ${result.accounts.map((x)=>`${x.name} ${money(x.display)}`).join("; ")}.`;
      case "rank_accounts": return result.accounts.length?`Urutan Treasury berdasarkan saldo ${result.direction==="asc"?"terkecil":"terbesar"}:\n${result.accounts.map((x,i)=>`${i+1}. ${x.name}: ${money(x.display)}`).join("\n")}`:"Belum ada Treasury yang dapat dibandingkan.";
      case "account_reconciliation": {
        const a=result.account; const diff=a.difference;
        const diffText=diff==null?"Saldo aktual belum dicatat sehingga selisih belum dapat dihitung.":`Selisih ${money(diff)} (${diff>0?"aktual lebih tinggi":diff<0?"aktual lebih rendah":"sesuai"}).`;
        return `${a.name}: saldo teoritis ${money(a.theoretical)}${a.actual==null?", saldo aktual belum dicatat":`, saldo aktual ${money(a.actual)}${a.actual_date?` per ${a.actual_date}`:""}`}. ${diffText}`;
      }
      case "largest_reconciliation_difference": return result.largest?`Selisih saldo terbesar ada pada ${result.largest.name}: ${money(result.largest.difference)}. Saldo teoritis ${money(result.largest.theoretical)} dan aktual ${money(result.largest.actual)}.`:"Belum ada Treasury dengan saldo aktual yang dapat direkonsiliasi.";
      case "reconciliation_summary": return result.accounts.length?`Rekonsiliasi ${result.accounts.length} Treasury: selisih neto ${money(result.net_difference)}, total selisih absolut ${money(result.total_absolute_difference)}.\n${result.accounts.map((x)=>`${x.name}: ${money(x.difference)}`).join("\n")}`:"Belum ada saldo aktual yang cukup untuk rekonsiliasi.";
      case "missing_actual_balances": return result.count?`Ada ${result.count} Treasury yang belum memiliki saldo aktual: ${result.accounts.map((x)=>x.name).join(", ")}.`:`Semua Treasury yang termuat sudah memiliki saldo aktual.`;
      case "investment_value": return result.accounts.length
        ? `Nilai investasi yang sedang termuat: ${money(result.total)}. Efek perubahan nilai pada periode aktif ${money(result.valuation_effect)}. Instrumen: ${result.accounts.map((x)=>`${x.name} ${money(x.display)}`).join("; ")}.`
        : `Saat ini belum ada Treasury investasi yang tercatat/termuat pada periode aktif ACMS.`;
      case "investment_change": return result.direction==="up"?`Nilai investasi naik bersih ${money(result.valuation_effect)} pada periode aktif.`:result.direction==="down"?`Nilai investasi turun bersih ${money(Math.abs(result.valuation_effect))} pada periode aktif.`:`Tidak ada perubahan nilai investasi bersih pada periode aktif.`;
      case "investment_contribution": return `Dana yang ditransfer ke Treasury investasi pada periode aktif: ${money(result.total)} dari ${result.transaction_count} transaksi internal.`;
      case "largest_expense_transaction": return result.largest?`Pengeluaran tunggal terbesar: ${result.largest.date||"-"} • ${result.largest.purpose||result.largest.category||result.largest.type_label} • ${money(result.largest.amount)} • ${result.largest.from_account||"Treasury tidak diketahui"}.`:"Belum ada pengeluaran pada periode aktif.";
      case "largest_income_transaction": return result.largest?`Pemasukan tunggal terbesar: ${result.largest.date||"-"} • ${result.largest.purpose||result.largest.category||result.largest.type_label} • ${money(result.largest.amount)} • ${result.largest.to_account||"Treasury tidak diketahui"}.`:"Belum ada pemasukan pada periode aktif.";
      case "uncategorized_transactions": return result.transaction_count?`Ada ${result.transaction_count} transaksi tanpa kategori pada periode aktif.`:"Tidak ada transaksi tanpa kategori pada periode aktif.";
      case "category_count_breakdown": return result.categories.length?`Jumlah transaksi per kategori:\n${result.categories.map((x)=>`${x.name}: ${x.count}`).join("\n")}`:"Belum ada transaksi pada periode aktif.";
      case "expense_category_breakdown": return result.categories.length?`Kategori pengeluaran yang paling perlu diperhatikan berdasarkan nominal:\n${result.categories.slice(0,5).map((x,i)=>`${i+1}. ${x.name}: ${money(x.total)} • ${x.count} transaksi`).join("\n")}`:"Belum ada pengeluaran pada periode aktif.";
      case "category_expense": return `${result.category.name}: total pengeluaran ${money(result.total)} dari ${result.transaction_count} transaksi pada periode aktif.`;
      case "category_income": return `${result.category.name}: total pemasukan ${money(result.total)} dari ${result.transaction_count} transaksi pada periode aktif.`;
      case "largest_expense_category": return result.largest?`Kategori pengeluaran terbesar adalah ${result.largest.name}: ${money(result.largest.total)} dari ${result.largest.count} transaksi.`:"Belum ada kategori pengeluaran pada periode aktif.";
      case "classification_summary": return `${result.result.label}: ${result.result.count} transaksi pengeluaran dengan total ${money(result.result.total)} pada periode aktif.`;
      case "classification_breakdown": return result.breakdown.length?`${result.dimension==="planning"?"Status perencanaan":"Karakter pengeluaran"}:\n${result.breakdown.map((x)=>`${x.label}: ${x.count} transaksi • ${money(x.total)}`).join("\n")}`:"Belum ada klasifikasi pengeluaran pada periode aktif.";
      case "transaction_count": return `Ada ${result.transaction_count} transaksi pada periode aktif ${result.period.start} s.d. ${result.period.end}.`;
      case "rich_summary": {
        const t=result.totals,d=result.debt;
        const lines=[`Ringkasan kondisi keuangan periode ${result.period.start} s.d. ${result.period.end}:`,`• Total saldo Treasury: ${money(t.accounts)}`,`• Pemasukan: ${money(t.income)}; pengeluaran: ${money(t.expense)}; kas bersih: ${money(t.net_cash)}`,`• Investasi: ${money(t.investment)}`,`• Utang: ${money(d.closing_debt)}; piutang: ${money(d.closing_receivable)}; neto utang–piutang: ${money(d.net)}`,`• Jumlah transaksi: ${result.transaction_count}`];
        const planning=result.planning?.totals;
        if(planning){
          lines.push(`• Original Budget: ${money(planning.original_budget||planning.budget||0)}; adjustment: ${money(planning.adjustment_total||0)}; Effective Budget: ${money(planning.effective_budget||0)}; sisa: ${money(planning.remaining_budget||0)}; Potential Income: ${money(planning.potential_income||0)}; Defisit Pendanaan: ${money(planning.funding_gap||0)}`);
          if(planning.reconciliation_treasuries)lines.push(`• Rekonsiliasi saldo: ${planning.reconciliation_treasuries} Treasury; selisih absolut ${money(planning.reconciliation_absolute||0)}`);
        }
        if(result.largest_expense)lines.push(`• Pengeluaran terbesar: ${result.largest_expense.purpose||result.largest_expense.category||result.largest_expense.type_label} ${money(result.largest_expense.amount)}`);
        if(result.largest_expense_category)lines.push(`• Kategori pengeluaran terbesar: ${result.largest_expense_category.name} ${money(result.largest_expense_category.total)}`);
        return lines.join("\n");
      }
      default:return null;
    }
  }

  window.ACMSCompanionFinanceQuery=Object.freeze({version:VERSION,plan:queryPlan,execute,format});
})();
