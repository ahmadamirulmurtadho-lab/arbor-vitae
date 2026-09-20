(() => {
  "use strict";

  const VERSION = "rc35l-r3b2-r1";
  const money = (value) => window.ACMS_APP_BRIDGE?.formatMoney?.(Number(value)||0) || new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value)||0);
  const norm = (value) => window.ACMSCompanionLanguage?.normalize?.(value) || String(value||"").toLocaleLowerCase("id-ID");
  const PAGE_TITLES = Object.freeze({focus:"Papan Fokus",dashboard:"Dashboard",transactions:"Transaksi",balances:"Saldo",report:"Laporan",settings:"Pengaturan"});

  function snapshot(){ return window.ACMSCompanionContext?.getFinanceContext?.() || null; }
  function activeTab(){ return window.ACMS_APP_BRIDGE?.getActiveTab?.() || null; }
  function pageTitle(tab){ return PAGE_TITLES[tab] || tab || "halaman ACMS"; }
  function labelOf(row, index){ return row?.date || row?.label || `Titik ${index+1}`; }
  function finiteRows(rows){ return (Array.isArray(rows)?rows:[]).filter(Boolean); }
  function maxBy(rows,key){ return rows.reduce((best,row)=>best===null || Number(row?.[key]||0)>Number(best?.[key]||0)?row:best,null); }
  function minBy(rows,key){ return rows.reduce((best,row)=>best===null || Number(row?.[key]||0)<Number(best?.[key]||0)?row:best,null); }

  function dashboardView(){ return window.ACMS_DASHBOARD?.getCompanionDashboardView?.() || null; }
  function cashflowView(){ return window.ACMSDashboardHotfix7H?.getCompanionCashflowViewContext?.() || null; }
  function equityView(){ return window.ACMSDashboardHotfix7I?.getCompanionEquityViewContext?.() || null; }
  function cashflowModel(options={}){ return window.ACMSDashboardHotfix7H?.getCompanionCashflowAnalysisModel?.(options) || null; }
  function equityModel(options={}){ return window.ACMSDashboardHotfix7I?.getCompanionEquityAnalysisModel?.(options) || null; }

  function query(kind){
    const s=snapshot(); const engine=window.ACMSCompanionFinanceQuery;
    if(!s || !engine?.execute)return null;
    try{return engine.execute({kind},s);}catch{return null;}
  }

  function analyzeCashflow(view=cashflowModel()){
    const rows=finiteRows(view?.series);
    if(!rows.length)return Object.freeze({chart:"cashflow",available:false,display_mode:view?.display_mode||null,source:view?.source||"acms-runtime"});
    const mode=view.display_mode||"daily";
    const first=rows[0], last=rows[rows.length-1];
    const peakIncome=maxBy(rows,"income"), peakExpense=maxBy(rows,"expense"), best=maxBy(rows,"net_cash"), worst=minBy(rows,"net_cash");
    const positive=rows.filter((r)=>Number(r.net_cash)>0).length;
    const negative=rows.filter((r)=>Number(r.net_cash)<0).length;
    const zero=rows.length-positive-negative;
    const totals=mode==="cumulative"
      ? {income:Number(last.income)||0,expense:Number(last.expense)||0,net_cash:Number(last.net_cash)||0}
      : rows.reduce((a,r)=>({income:a.income+(Number(r.income)||0),expense:a.expense+(Number(r.expense)||0),net_cash:a.net_cash+(Number(r.net_cash)||0)}),{income:0,expense:0,net_cash:0});
    const steps=rows.slice(1).map((r,i)=>({row:r,prev:rows[i],delta:(Number(r.net_cash)||0)-(Number(rows[i].net_cash)||0)}));
    const sharpUp=maxBy(steps,"delta"), sharpDown=minBy(steps,"delta");
    return Object.freeze({
      chart:"cashflow",available:true,display_mode:mode,row_count:rows.length,first,last,totals,
      peak_income:peakIncome,peak_expense:peakExpense,best_net:best,worst_net:worst,
      positive_points:positive,negative_points:negative,zero_points:zero,
      sharpest_rise:sharpUp||null,sharpest_drop:sharpDown||null,
      selected_detail_date:view.selected_detail_date||null,details_visible:Boolean(view.details_visible),
      requested_display_mode:view.requested_display_mode||view.display_mode||mode,mode_fallback:Boolean(view.mode_fallback),fallback_reason:view.fallback_reason||null,
      source:view.source||"acms-runtime-chart-model",network_refetch:false
    });
  }

  function analyzeEquity(view=equityModel()){
    const rows=finiteRows(view?.series);
    if(!rows.length)return Object.freeze({chart:"equity",available:false,display_mode:view?.display_mode||null,source:view?.source||"acms-runtime"});
    const first=rows[0],last=rows[rows.length-1],peak=maxBy(rows,"equity"),trough=minBy(rows,"equity");
    const moves=rows.slice(1).map((r,i)=>({row:r,prev:rows[i],delta:(Number(r.equity)||0)-(Number(rows[i].equity)||0)}));
    const rise=maxBy(moves,"delta"),drop=minBy(moves,"delta");
    return Object.freeze({
      chart:"equity",available:true,display_mode:view.display_mode||"daily",row_count:rows.length,first,last,
      change:(Number(last.equity)||0)-(Number(first.equity)||0),peak,trough,largest_rise:rise||null,largest_drop:drop||null,
      selected_detail_date:view.selected_detail_date||null,details_visible:Boolean(view.details_visible),
      requested_display_mode:view.requested_display_mode||view.display_mode||"daily",mode_fallback:Boolean(view.mode_fallback),fallback_reason:view.fallback_reason||null,
      source:view.source||"acms-runtime-chart-model",network_refetch:false
    });
  }

  function getPageContext(){
    const tab=activeTab(); const s=snapshot(); const period=s?.period||null;
    const base={active_tab:tab,page_title:pageTitle(tab),period,source:"acms-runtime",network_refetch:false};
    if(tab==="dashboard"){
      const dashboard=dashboardView();
      return Object.freeze({...base,dashboard,cashflow:cashflowView(),equity:equityView()});
    }
    if(tab==="transactions"){
      const tx=(s?.transactions||[]).slice().sort((a,b)=>String(b.transaction_date||"").localeCompare(String(a.transaction_date||"")));
      return Object.freeze({...base,transaction_count:tx.length,recent_transactions:Object.freeze(tx.slice(0,5).map((x)=>Object.freeze({date:x.transaction_date||null,type:x.transaction_type||null,amount:Number(x.amount)||0,purpose:String(x.purpose||"").slice(0,160)})))});
    }
    if(tab==="balances"){
      const rows=(s?.summary?.metrics||[]).map((m)=>Object.freeze({name:m.account?.name||"Treasury",kind:m.account?.kind||null,theoretical:Number(m.theoretical)||0,actual:m.actual==null?null:Number(m.actual)||0,difference:m.difference==null?null:Number(m.difference)||0}));
      return Object.freeze({...base,accounts:Object.freeze(rows)});
    }
    if(tab==="report")return Object.freeze({...base,summary:query("rich_summary")});
    if(tab==="focus")return Object.freeze({...base,description:"Papan Fokus adalah workspace produktivitas ACMS. Calendar, Reminder, Pomodoro, dan Companion memiliki owner runtime terpisah."});
    if(tab==="settings")return Object.freeze({...base,description:"Pengaturan ACMS sedang aktif. Page Context tidak menyalin secret, password, token, atau data sensitif dari UI."});
    return Object.freeze(base);
  }

  function explicitChartTarget(text=""){
    const n=norm(text);
    if(/\b(arus kas|cash flow)\b/.test(n))return "cashflow";
    if(/\b(ekuitas|equity)\b/.test(n))return "equity";
    return null;
  }

  function visibleChartTarget(){
    if(activeTab()!=="dashboard")return null;
    const key=dashboardView()?.current_slide?.key;
    return key==="cashflow"||key==="equity"?key:null;
  }

  function isDeicticChartRequest(text=""){
    const n=norm(text);
    return /\b(grafik ini|chart ini|grafik yang sedang|yang sedang tampil|yang tampil sekarang|yang sedang saya lihat|panel ini|bagian ini)\b/.test(n);
  }

  function currentChartTarget(text=""){
    return explicitChartTarget(text) || visibleChartTarget();
  }

  function shouldHandle(text,plan=null){
    const n=norm(text);
    const pageCue=/\b(halaman ini|halaman yang sedang|sedang saya buka|lagi saya buka|yang sedang tampil|yang tampil sekarang|panel ini|bagian ini|apa yang saya lihat|baca halaman|jelaskan halaman)\b/.test(n);
    const namedChart=Boolean(explicitChartTarget(n));
    const chartCue=/\b(grafik|chart|traffic|tren|trend|kurva|garis|puncak|titik tertinggi|titik terendah|naik|turun|naik turun|penurunan|kenaikan|bagaimana|jelaskan|analisis)\b/.test(n);
    if(namedChart && chartCue)return true;
    if(pageCue)return true;
    if(isDeicticChartRequest(n))return true;
    if(chartCue && ["CASHFLOW","EQUITY"].includes(plan?.domain))return true;
    if(plan?.domain==="RUNTIME" && ["READ","EXPLAIN","ANALYZE","CONVERSATIONAL"].includes(plan?.mode))return true;
    return false;
  }

  function formatCashflow(result){
    if(!result?.available)return"Grafik Arus Kas belum memiliki seri yang sudah dirender untuk saya baca pada view ini.";
    const modeLabel={daily:"Harian",cumulative:"Kumulatif",period:"Antarperiode"}[result.display_mode]||result.display_mode;
    const peakIn=result.peak_income,peakOut=result.peak_expense,worst=result.worst_net,best=result.best_net;
    const lines=[`Model Arus Kas runtime memakai mode ${modeLabel} dengan ${result.row_count} titik.`];
    lines.push(`Total pada view ini: pemasukan ${money(result.totals.income)}, pengeluaran ${money(result.totals.expense)}, kas bersih ${money(result.totals.net_cash)}.`);
    if(peakIn)lines.push(`Pemasukan tertinggi: ${labelOf(peakIn,0)} sebesar ${money(peakIn.income)}.`);
    if(peakOut)lines.push(`Pengeluaran tertinggi: ${labelOf(peakOut,0)} sebesar ${money(peakOut.expense)}.`);
    if(best&&worst)lines.push(`Kas bersih terbaik ${labelOf(best,0)} (${money(best.net_cash)}), sedangkan terendah ${labelOf(worst,0)} (${money(worst.net_cash)}).`);
    if(worst)lines.push(`Pada titik terendah ${labelOf(worst,0)}, pemasukan ${money(worst.income)} berhadapan dengan pengeluaran ${money(worst.expense)}, sehingga kas bersih ${money(worst.net_cash)}.`);
    if(result.sharpest_drop && result.sharpest_drop.delta<0)lines.push(`Penurunan kas bersih antar-titik paling tajam terjadi menuju ${labelOf(result.sharpest_drop.row,0)} sebesar ${money(Math.abs(result.sharpest_drop.delta))}.`);
    if(result.sharpest_rise && result.sharpest_rise.delta>0)lines.push(`Kenaikan kas bersih antar-titik paling tajam terjadi menuju ${labelOf(result.sharpest_rise.row,0)} sebesar ${money(result.sharpest_rise.delta)}.`);
    lines.push(`Titik kas bersih positif ${result.positive_points}, negatif ${result.negative_points}, dan nol ${result.zero_points}.`);
    if(result.mode_fallback)lines.push("Catatan: mode Antarperiode tersimpan, tetapi histori antarperiode belum termuat di runtime. Saya menganalisis periode aktif tanpa melakukan refetch jaringan.");
    return lines.join("\n");
  }

  function formatEquity(result){
    if(!result?.available)return"Grafik Ekuitas belum memiliki seri yang sudah dirender untuk saya baca pada view ini.";
    const modeLabel={daily:"Harian",period:"Antarperiode"}[result.display_mode]||result.display_mode;
    const lines=[`Model Ekuitas runtime memakai mode ${modeLabel} dengan ${result.row_count} titik.`];
    lines.push(`Ekuitas bergerak dari ${money(result.first.equity)} menjadi ${money(result.last.equity)}, perubahan ${money(result.change)}.`);
    if(result.peak)lines.push(`Titik tertinggi ${labelOf(result.peak,0)} sebesar ${money(result.peak.equity)}; titik terendah ${labelOf(result.trough,0)} sebesar ${money(result.trough.equity)}.`);
    if(result.largest_drop && result.largest_drop.delta<0){
      const r=result.largest_drop.row,p=result.largest_drop.prev;
      const assetDelta=(Number(r.account_assets)||0)-(Number(p.account_assets)||0);
      const receivableDelta=(Number(r.receivable)||0)-(Number(p.receivable)||0);
      const debtDelta=(Number(r.debt)||0)-(Number(p.debt)||0);
      const valuationDelta=(Number(r.valuation_effect)||0)-(Number(p.valuation_effect)||0);
      lines.push(`Penurunan antar-titik terbesar terjadi menuju ${labelOf(r,0)} sebesar ${money(Math.abs(result.largest_drop.delta))}. Perubahan komponennya: aset ${money(assetDelta)}, piutang ${money(receivableDelta)}, utang ${money(debtDelta)}, dan efek valuasi ${money(valuationDelta)}.`);
    }
    if(result.largest_rise && result.largest_rise.delta>0)lines.push(`Kenaikan antar-titik terbesar terjadi menuju ${labelOf(result.largest_rise.row,0)} sebesar ${money(result.largest_rise.delta)}.`);
    lines.push(`Pada titik terakhir: aset ${money(result.last.account_assets)}, piutang ${money(result.last.receivable)}, utang ${money(result.last.debt)}, efek valuasi investasi ${money(result.last.valuation_effect)}.`);
    if(result.mode_fallback)lines.push("Catatan: mode Antarperiode tersimpan, tetapi histori antarperiode belum termuat di runtime. Saya menganalisis periode aktif tanpa melakukan refetch jaringan.");
    return lines.join("\n");
  }

  function formatPage(context){
    if(!context)return"Konteks halaman ACMS belum tersedia.";
    const tab=context.active_tab;
    if(tab==="dashboard"){
      const slide=context.dashboard?.current_slide;
      const head=`Anda sedang membuka Dashboard${slide?` • panel ${slide.title} (${context.dashboard.slide_index+1}/${context.dashboard.slide_count})`:""}.`;
      if(slide?.key==="cashflow")return `${head}\n${formatCashflow(analyzeCashflow(context.cashflow))}`;
      if(slide?.key==="equity")return `${head}\n${formatEquity(analyzeEquity(context.equity))}`;
      if(slide?.key==="expense_category"){
        const largest=query("largest_expense_category");
        return `${head}${largest?.largest?` Kategori pengeluaran terbesar pada runtime adalah ${largest.largest.name} sebesar ${money(largest.largest.total)} dari ${largest.largest.count} transaksi.`:" Belum ada kategori pengeluaran yang dapat diringkas."}`;
      }
      const rich=query("rich_summary");
      return `${head}${rich?` Total saldo Treasury ${money(rich.totals.accounts)}, investasi ${money(rich.totals.investment)}, utang ${money(rich.debt.closing_debt)}, dan piutang ${money(rich.debt.closing_receivable)}.`:""}`;
    }
    if(tab==="transactions")return `Anda sedang membuka halaman Transaksi. Ada ${context.transaction_count||0} transaksi yang termuat pada runtime periode aktif.${context.recent_transactions?.length?` Transaksi terbaru: ${context.recent_transactions.map((x)=>`${x.date||"-"} ${x.purpose||x.type||"transaksi"} ${money(x.amount)}`).join("; ")}.`:""}`;
    if(tab==="balances")return `Anda sedang membuka halaman Saldo. ${context.accounts?.length||0} Treasury termuat.${context.accounts?.length?` ${context.accounts.map((x)=>`${x.name}: teoritis ${money(x.theoretical)}${x.actual==null?", aktual belum dicatat":`, aktual ${money(x.actual)}, selisih ${money(x.difference)}`}`).join("; ")}.`:""}`;
    if(tab==="report")return `Anda sedang membuka halaman Laporan.${context.summary?` Ringkasan runtime: saldo Treasury ${money(context.summary.totals.accounts)}, kas bersih ${money(context.summary.totals.net_cash)}, utang ${money(context.summary.debt.closing_debt)}, piutang ${money(context.summary.debt.closing_receivable)}.`:""}`;
    return `Anda sedang membuka ${context.page_title}.${context.description?` ${context.description}`:""}`;
  }

  function answer(text,plan=null){
    const n=norm(text);
    const named=explicitChartTarget(n);
    const deictic=isDeicticChartRequest(n);
    if(named==="cashflow")return formatCashflow(analyzeCashflow(cashflowModel()));
    if(named==="equity")return formatEquity(analyzeEquity(equityModel()));
    if(deictic){
      const visible=visibleChartTarget();
      if(visible==="cashflow")return formatCashflow(analyzeCashflow(cashflowView()));
      if(visible==="equity")return formatEquity(analyzeEquity(equityView()));
    }
    return formatPage(getPageContext());
  }

  window.ACMSCompanionPageContext=Object.freeze({
    version:VERSION,getPageContext,getDashboardView:dashboardView,getCashflowView:cashflowView,getEquityView:equityView,
    getCashflowModel:cashflowModel,getEquityModel:equityModel,explicitChartTarget,visibleChartTarget,isDeicticChartRequest,
    analyzeCashflow,analyzeEquity,currentChartTarget,shouldHandle,answer,formatPage,formatCashflow,formatEquity
  });
})();
