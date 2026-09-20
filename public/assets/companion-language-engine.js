(() => {
  "use strict";

  const VERSION = "rc35l-r3c6-r2";

  const MODE = Object.freeze({
    READ:"READ",
    EXPLAIN:"EXPLAIN",
    ANALYZE:"ANALYZE",
    COMPARE:"COMPARE",
    HOW_TO:"HOW_TO",
    NAVIGATE:"NAVIGATE",
    TROUBLESHOOT:"TROUBLESHOOT",
    MUTATE:"MUTATE",
    SETTINGS:"SETTINGS",
    CONVERSATIONAL:"CONVERSATIONAL"
  });

  const DOMAIN = Object.freeze({
    FINANCE:"FINANCE",
    TREASURY:"TREASURY",
    TRANSACTION:"TRANSACTION",
    CASHFLOW:"CASHFLOW",
    EQUITY:"EQUITY",
    DEBT:"DEBT",
    RECEIVABLE:"RECEIVABLE",
    INVESTMENT:"INVESTMENT",
    CALENDAR:"CALENDAR",
    REMINDER:"REMINDER",
    PODOMORO:"PODOMORO",
    FOCUS:"FOCUS",
    REPORT:"REPORT",
    EXPORT:"EXPORT",
    PERIOD:"PERIOD",
    RECONCILIATION:"RECONCILIATION",
    DEMO_MODE:"DEMO_MODE",
    PERSONALIZATION:"PERSONALIZATION",
    COMPANION:"COMPANION",
    PRIVACY:"PRIVACY",
    SECURITY:"SECURITY",
    AUTH:"AUTH",
    LOGIN:"LOGIN",
    RUNTIME:"RUNTIME",
    GENERAL:"GENERAL"
  });

  const session = {
    lastMode:null,
    lastDomain:null,
    lastLegacyIntent:null,
    lastMetric:null,
    lastNavigationTarget:null,
    lastNormalizedText:"",
    turns:0
  };

  const WORD_ALIASES = Object.freeze([
    [/\bbrp\b/g,"berapa"],
    [/\bberapaaan\b/g,"berapa"],
    [/\bgmn\b/g,"bagaimana"],
    [/\bgimana\b/g,"bagaimana"],
    [/\bgmn\b/g,"bagaimana"],
    [/\bga\b|\bgak\b|\bnggak\b|\bngga\b|\benggak\b/g,"tidak"],
    [/\byg\b/g,"yang"],
    [/\bskrg\b/g,"sekarang"],
    [/\bmsh\b/g,"masih"],
    [/\blg\b/g,"sedang"],
    [/\bgua\b|\bgue\b/g,"saya"],
    [/\baku\b/g,"saya"],
    [/\bduit\b/g,"uang"],
    [/\bapaan\b/g,"apa"],
    [/\baja\b/g,"saja"],
    [/\bjelasin\b|\bjelaskanin\b/g,"jelaskan"],
    [/\bboncos\b/g,"defisit"],
    [/\bdimana\b/g,"di mana"],
    [/\bbukain\b/g,"buka"],
    [/\bcatet\b/g,"catat"],
    [/\bmasukin\b/g,"masukkan"],
    [/\btopup\b/g,"top up"],
    [/\bremider\b/g,"reminder"],
    [/\bremnder\b/g,"reminder"],
    [/\bpengluaran\b/g,"pengeluaran"],
    [/\btrbesar\b/g,"terbesar"],
    [/\bequity\b/g,"ekuitas"],
    [/\bcash\s*flow\b/g,"arus kas"],
    [/\bpomodoro\b/g,"podomoro"],
    [/\bkubuat\b/g,"saya buat"],
    [/\bkubikin\b/g,"saya buat"],
    [/\bpunyaku\b/g,"saya punya"],
    [/\bshopee\s*pay\b/g,"shopeepay"],
    [/\butangku\b/g,"utang saya"],
    [/\bpiutangku\b/g,"piutang saya"],
    [/\binvestasiku\b/g,"investasi saya"],
    [/\bsaldoku\b/g,"saldo saya"]
  ]);

  function sanitize(text){
    return String(text||"")
      .normalize("NFKC")
      .toLocaleLowerCase("id-ID")
      .replace(/[^\p{L}\p{N}\s.,%+\-_/]/gu," ")
      .replace(/\s+/g," ")
      .trim();
  }

  function normalize(text){
    let value=sanitize(text);
    for(const [pattern,replacement] of WORD_ALIASES)value=value.replace(pattern,replacement);
    return value.replace(/\s+/g," ").trim();
  }

  function has(text,re){ return re.test(text); }

  function navigationTarget(text){
    const targets=[
      [/(?:\bkalender\b|\bcalendar\b)/,"calendar"],
      [/\bpodomoro\b/,"podomoro"],
      [/\bfifi\b/,"fifi"],
      [/(?:\barus kas\b|\bcash flow\b)/,"cashflow"],
      [/\bcompanion\b/,"companion"],
      [/(?:\bpengaturan companion\b|\bsetting companion\b)/,"companion_settings"],
      [/(?:\bhome companion\b|\bberanda companion\b)/,"companion_home"],
      [/(?:\bfocus first\b|\bpapan fokus\b|\bfocus\b)/,"focus"],
      [/\bdashboard\b/,"dashboard"],
      [/\btransaksi\b/,"transactions"],
      [/(?:\bsaldo bulanan\b|\bhalaman saldo\b|\btab saldo\b)/,"balances"],
      [/(?:\blaporan bulanan\b|\blaporan\b|\breport\b)/,"report"],
      [/(?:\bpengaturan\b|\bsettings\b)/,"settings"]
    ];
    for(const [re,target] of targets)if(re.test(text))return target;
    return null;
  }

  function isExplicitNavigation(text){
    const target=navigationTarget(text);
    if(!target)return false;
    if(/^\s*ke\s+/.test(text))return true;
    return has(text,/\b(buka|pindah|navigasi|masuk ke|pergi ke|tampilkan|lihat halaman)\b/);
  }

  function isHowTo(text){
    return has(text,/\b(cara|bagaimana cara|bagaimana|gimana|langkah|tutorial|kapan saya pakai|kapan pakai|harus bagaimana|apa yang harus saya siapkan|dicatatnya bagaimana|mencatatnya bagaimana)\b/);
  }

  function isConceptualWhy(text){
    return has(text,/\bkenapa\b.*\b(dianggap|dihitung|termasuk|bukan|tidak dianggap|tidak dihitung|tidak menambah|tidak mengurangi|mengurangi kas|menambah kas|mengurangi kewajiban|menambah kewajiban|masuk pemasukan|masuk pengeluaran)\b/) ||
      has(text,/\bkok\b.*\b(bukan|termasuk|dianggap|dihitung|turun|naik)\b/) ||
      has(text,/\b(masuk pemasukan|masuk pengeluaran|termasuk pengeluaran|termasuk pemasukan)\b.*\b(bukan|kan)\b/) ||
      has(text,/\b(pengeluaran|pemasukan)\b.*\b(bukan|kan)\b/);
  }

  function isTroubleshoot(text){
    if(isConceptualWhy(text))return false;
    return has(text,/\b(tidak bisa|tidak bekerja|belum berubah|tidak berubah|kosong padahal|tidak muncul|tidak bunyi|tidak berbunyi|tidak ikut berubah|tidak sesuai|tidak menemukan|tidak mengenali|tidak paham|gagal|error|bug|salah pilih|salah tanggal|salah mengubah|berbeda dengan yang saya lihat|beda dengan yang saya lihat)\b/) ||
      has(text,/^kenapa\b/) || has(text,/\bapa yang perlu dicek\b/);
  }

  function isTransactionHistoryRead(text){
    const n=normalize(text);
    const transactionObject=has(n,/\b(transaksi|pengeluaran|pemasukan)\b/);
    const explicitHistory=has(n,/\b(riwayat|daftar|sebutkan|terakhir)\b/)
      || has(n,/\bapa\s+saja\b/)
      || has(n,/\byang\s+(?:sudah\s+|telah\s+|tadi\s+)?(?:kamu|aku|saya)\s+(?:catat|catet|rekam)\b/);
    const retrospectiveLogging=has(n,/\b(?:tadi\s+)?(?:aku|saya)\s+(?:sudah\s+|telah\s+|pernah\s+|tadi\s+)?(?:catat|catet|rekam)\b.*\bapa\b/)
      || has(n,/\bapa(?:\s+saja)?\s+yang\s+(?:sudah\s+|telah\s+|tadi\s+)?(?:kamu|aku|saya)\s+(?:catat|catet|rekam)\b/);
    return retrospectiveLogging || (transactionObject&&explicitHistory);
  }

  function isWriteCandidate(text){
    if(isTransactionHistoryRead(text))return false;
    if(has(text,/\b(yang saya buat|yang dibuat|sudah dibuat|pernah dibuat)\b/))return false;
    const nonMutationPlan=has(text,/\b(mau|ingin|pengen|pengin|akan|rencana|kalau|sebaiknya|mending|lebih baik|saran|menurutmu|menurut fifi|apakah|worth|kemahalan)\b/);
    const action=has(text,/\b(catat|tambah|tambahkan|buat|bikin|simpan|masukkan|rekam|hapus|edit|ubah|atur|jadwalkan|agendakan|pasang|set|setel|adakan|schedule)\b/);
    const object=has(text,/\b(transaksi|pengeluaran|pemasukan|transfer|utang|piutang|dividen|belanja|makan|bayar|gaji|saldo|treasury|kategori|agenda|jadwal|kegiatan|kalender|calendar|reminder|pengingat|alarm|rapat|meeting|kuliah|kelas|kontrol|janji|acara|ujian|presentasi|konsultasi|deadline)\b/);
    if(action&&object&&!nonMutationPlan)return true;
    const amount=has(text,/\b(?:rp\s*)?\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|mio|m)?\b/);
    const implicitTransaction=has(text,/\b(beli|belanja|makan|ngopi|parkir|jajan|bayar|isi bensin|isi bbm|ongkos|ojol|terima gaji|gajian|gaji masuk|terima honor|dapat honor|honor masuk|terima bonus|dapat bonus|bonus masuk)\b/);
    return Boolean(amount&&implicitTransaction&&!nonMutationPlan);
  }

  function detectMode(text){
    if(isExplicitNavigation(text) && !isHowTo(text))return MODE.NAVIGATE;
    if(isTroubleshoot(text))return MODE.TROUBLESHOOT;
    if(has(text,/\b(bandingkan|dibanding|perbandingan|versus| vs |naik apa turun|naik atau turun|lebih besar dari|lebih kecil dari)\b/))return MODE.COMPARE;
    if(isHowTo(text))return MODE.HOW_TO;
    if(isConceptualWhy(text) || has(text,/\b(apa itu|apa bedanya|bedanya|apa fungsi|fungsi|artinya|maksudnya|jelaskan|penjelasan|definisi|kenapa)\b/))return MODE.EXPLAIN;
    if(has(text,/\b(boros|aman tidak|evaluasi|paling perlu|tidak penting|surplus|defisit|konsisten|persen|berapa persen|ringkas kondisi|analisis|maknanya)\b/))return MODE.ANALYZE;
    if(isTransactionHistoryRead(text))return MODE.READ;
    if(isWriteCandidate(text))return MODE.MUTATE;
    if(has(text,/\b(aktifkan|nonaktifkan|ganti tema|ganti background|sembunyikan header|layar penuh|pasang aplikasi|lupakan perangkat)\b/))return MODE.SETTINGS;
    if(has(text,/^apakah\b/) || has(text,/\b(tidak|bukan|kan)$/) || has(text,/\b(berapa|kapan|ada|apa|apa saja|mana|tunjukkan|cek|lihat|ringkas|sisa|tinggal|sekarang|saat ini|terakhir|terbaru|status|sedang jalan|masih)\b/))return MODE.READ;
    return MODE.CONVERSATIONAL;
  }

  function detectDomain(text){
    // Privacy/security/auth are intentionally evaluated before generic finance keywords.
    if(has(text,/\b(brankas privasi|privasi|privacy|owner acms|owner .* lihat|data sensitif|data transaksi .* dikirim|chat fifi .* dikirim|server ai|ai eksternal|gemini|query database|memory lokal|riwayat sesi fifi|fifi membaca data|data kalender .* disimpan|agenda kalender .* supabase)\b/))return DOMAIN.PRIVACY;
    if(has(text,/\b(password|kata sandi|secure local lock|keamanan|security|izin notifikasi|browser minta izin)\b/))return DOMAIN.SECURITY;
    if(has(text,/\b(simpan login|logout|keluar saat simpan login|lupakan perangkat|trusted device|perangkat ini)\b/))return DOMAIN.LOGIN;
    if(has(text,/\b(mode demo|demo mode|data demo)\b/))return DOMAIN.DEMO_MODE;
    if(has(text,/\b(anime|rain|background|latar tema|latar pribadi|latar museum|sembunyikan header|ganti tema|nama aplikasi|nama panggilan|personalisasi)\b/))return DOMAIN.PERSONALIZATION;
    if(has(text,/\b(pdf|print|excel|xlsx|csv|ekspor)\b/))return DOMAIN.EXPORT;
    if(has(text,/\b(laporan|report)\b/))return DOMAIN.REPORT;
    if(has(text,/\b(rekonsiliasi|rencana rekonsiliasi)\b/))return DOMAIN.RECONCILIATION;
    if(has(text,/\b(arus kas)\b/))return DOMAIN.CASHFLOW;
    if(has(text,/\b(ekuitas)\b/))return DOMAIN.EQUITY;
    if(has(text,/\b(periode|data sampai tanggal|periode berikutnya|tutup periode|buka kembali periode)\b/))return DOMAIN.PERIOD;
    if(has(text,/\b(focus first|papan fokus|prioritas bulan|target uji fitur|catatan disematkan)\b/))return DOMAIN.FOCUS;
    if(has(text,/\b(reminder|pengingat|notifikasi perangkat)\b/))return DOMAIN.REMINDER;
    if(has(text,/\b(podomoro|timer fokus|rehat panjang|rehat singkat)\b/))return DOMAIN.PODOMORO;
    if(has(text,/\b(kalender|calendar|agenda|jadwal|kegiatan)\b/))return DOMAIN.CALENDAR;
    if(has(text,/\b(rapat|meeting|kuliah|kelas|kontrol dokter|janji|acara|ujian|presentasi|konsultasi|deadline)\b/) && (isWriteCandidate(text)||has(text,/\b(kapan|apa|ada|cek|lihat|tunjukkan)\b/)))return DOMAIN.CALENDAR;
    if(has(text,/\b(companion|reset companion|layar companion)\b/))return DOMAIN.COMPANION;
    if(has(text,/\b(piutang)\b/))return DOMAIN.RECEIVABLE;
    if(has(text,/\b(utang)\b/))return DOMAIN.DEBT;
    if(has(text,/\b(stockbit|investasi|valuasi|dividen)\b/))return DOMAIN.INVESTMENT;
    if(has(text,/\b(treasury|rekening|akun keuangan)\b/))return DOMAIN.TREASURY;
    if(isTransactionHistoryRead(text))return DOMAIN.TRANSACTION;
    if(has(text,/\b(transaksi|pengeluaran|pemasukan|transfer|kategori|karakter pengeluaran|status perencanaan)\b/))return DOMAIN.TRANSACTION;
    if(isWriteCandidate(text)&&has(text,/\b(beli|belanja|makan|ngopi|parkir|jajan|bayar|isi bensin|isi bbm|ongkos|ojol)\b/))return DOMAIN.TRANSACTION;
    if(has(text,/\b(saldo|uang|kas|keuangan|gaji|beasiswa|pendapatan)\b/))return DOMAIN.FINANCE;
    if(has(text,/\b(layar|halaman|tab apa|sedang buka|lagi buka|posisi aplikasi|versi acms)\b/))return DOMAIN.RUNTIME;
    return DOMAIN.GENERAL;
  }

  function metricFor(text,domain){
    if(domain===DOMAIN.CASHFLOW)return "cashflow";
    if(domain===DOMAIN.EQUITY)return "equity";
    if(has(text,/\b(pengeluaran terbesar|pengeluaran paling besar|terbesar)\b/))return "largest_expense";
    if(has(text,/\b(saldo|sisa|tinggal)\b/))return "balance";
    if(domain===DOMAIN.REMINDER)return "reminder";
    if(domain===DOMAIN.CALENDAR)return "calendar";
    if(domain===DOMAIN.PODOMORO)return "podomoro";
    return null;
  }

  function legacyIntentFor(text,mode,domain,metric,followUp){
    if(mode===MODE.NAVIGATE)return "navigation";
    if(domain===DOMAIN.RUNTIME && (mode===MODE.READ || mode===MODE.CONVERSATIONAL))return "runtime_status";
    if(domain===DOMAIN.REMINDER && mode===MODE.READ)return "reminder";
    if(domain===DOMAIN.CALENDAR && mode===MODE.READ)return "calendar";
    if(domain===DOMAIN.PODOMORO && mode===MODE.READ)return "pomodoro";
    if(mode!==MODE.READ)return null;

    if(metric==="balance")return "finance_balance";
    if(metric==="largest_expense")return "finance_largest_expense";
    if(domain===DOMAIN.CASHFLOW)return "finance_cashflow";
    if(domain===DOMAIN.EQUITY)return "finance_equity";
    if(domain===DOMAIN.TREASURY && has(text,/\b(apa saja|mana|daftar|punya|rekening apa|treasury apa)\b/))return "finance_accounts";
    if([DOMAIN.FINANCE,DOMAIN.TRANSACTION,DOMAIN.DEBT,DOMAIN.RECEIVABLE,DOMAIN.INVESTMENT,DOMAIN.TREASURY].includes(domain))return "finance_general";

    if(followUp && session.lastLegacyIntent)return session.lastLegacyIntent;
    return null;
  }

  function followUpState(text,domain){
    const cue=has(text,/^(kalau|yang|terus|lalu|dan|itu|tadi)\b/) || has(text,/\b(yang tadi|angka tadi|tadi)\b/);
    if(!cue)return {isFollowUp:false,inherited:false};
    if(!session.lastDomain && !session.lastLegacyIntent)return {isFollowUp:true,inherited:false};
    return {isFollowUp:true,inherited:domain===DOMAIN.GENERAL || domain===DOMAIN.TREASURY || domain===DOMAIN.FINANCE};
  }

  function plan(input){
    const rawText=String(input||"").trim();
    const normalizedText=normalize(rawText);
    let mode=detectMode(normalizedText);
    let domain=detectDomain(normalizedText);
    let metric=metricFor(normalizedText,domain);
    if(domain===DOMAIN.GENERAL && metric==="balance")domain=DOMAIN.FINANCE;
    if(domain===DOMAIN.GENERAL && /\b(defisit|surplus|boros|keuangan|kas)\b/.test(normalizedText))domain=DOMAIN.FINANCE;
    if(domain===DOMAIN.GENERAL && isWriteCandidate(normalizedText))domain=DOMAIN.TRANSACTION;
    const follow=followUpState(normalizedText,domain);
    let inherited=false;
    if(follow.isFollowUp && session.lastLegacyIntent){
      const explicitNewDomain=domain!==DOMAIN.GENERAL && domain!==DOMAIN.TREASURY && domain!==DOMAIN.FINANCE;
      if(!explicitNewDomain){
        if(!metric)metric=session.lastMetric;
        if(domain===DOMAIN.GENERAL)domain=session.lastDomain || domain;
        inherited=true;
      }
      if(mode===MODE.CONVERSATIONAL && session.lastMode)mode=session.lastMode===MODE.NAVIGATE?MODE.READ:session.lastMode;
    }

    let legacyIntent=legacyIntentFor(normalizedText,mode,domain,metric,follow.isFollowUp);
    if(inherited && !legacyIntent)legacyIntent=session.lastLegacyIntent;
    if(inherited && session.lastLegacyIntent==="finance_balance" && [DOMAIN.TREASURY,DOMAIN.FINANCE].includes(domain))legacyIntent="finance_balance";

    const target=mode===MODE.NAVIGATE?navigationTarget(normalizedText):null;
    const protectedKnowledge=[DOMAIN.PRIVACY,DOMAIN.SECURITY,DOMAIN.AUTH,DOMAIN.LOGIN].includes(domain);
    const productKnowledgeMode=[MODE.HOW_TO,MODE.EXPLAIN,MODE.TROUBLESHOOT,MODE.SETTINGS].includes(mode);

    return Object.freeze({
      version:VERSION,
      rawText,
      normalizedText,
      mode,
      domain,
      metric,
      legacyIntent,
      navigationTarget:target,
      writeCandidate:isWriteCandidate(normalizedText),
      followUp:Object.freeze({isFollowUp:follow.isFollowUp,inherited}),
      protectedKnowledge,
      productKnowledgeMode
    });
  }

  function commit(plan){
    if(!plan)return;
    session.lastMode=plan.mode||null;
    session.lastDomain=plan.domain||null;
    session.lastLegacyIntent=plan.legacyIntent||null;
    session.lastMetric=plan.metric||null;
    session.lastNavigationTarget=plan.navigationTarget||null;
    session.lastNormalizedText=plan.normalizedText||"";
    session.turns+=1;
  }

  function resetContext(){
    session.lastMode=null;
    session.lastDomain=null;
    session.lastLegacyIntent=null;
    session.lastMetric=null;
    session.lastNavigationTarget=null;
    session.lastNormalizedText="";
    session.turns=0;
  }

  function getContext(){ return Object.freeze({...session}); }

  window.ACMSCompanionLanguage=Object.freeze({
    version:VERSION,
    MODE,
    DOMAIN,
    normalize,
    isTransactionHistoryRead,
    plan,
    commit,
    resetContext,
    getContext
  });
})();
