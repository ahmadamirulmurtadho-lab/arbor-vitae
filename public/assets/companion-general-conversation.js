(() => {
  "use strict";

  const VERSION="rc35l-r3m3c";
  const session={
    lastIntent:null,lastTopic:null,lastUserText:"",turns:0,lifeStage:null,supportMode:null,
    activeEmotion:null,activeSubject:null,activeSubjectIntent:null,contextTurn:-99,lastRouteKind:null,
    selfStatus:Object.create(null),pendingReciprocal:null,pendingAgeClarification:null,pendingEmotionClarification:null
  };
  const allowedModes=new Set(["CONVERSATIONAL","READ","EXPLAIN","TROUBLESHOOT"]);

  function norm(text){
    return String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID")
      .replace(/[’']/g,"'").replace(/[^\p{L}\p{N}\s.!?'-]/gu," ").replace(/\s+/g," ").trim();
  }
  function corpus(){return window.ACMSCompanionWarmthCorpus;}
  function lifeCorpus(){return window.ACMSCompanionLifeStageCorpus;}
  function allIntents(){return [...(corpus()?.intents||[]),...(lifeCorpus()?.intents||[])];}
  function item(id){return corpus()?.getIntent?.(id)||lifeCorpus()?.getIntent?.(id)||null;}
  function hash(seed){let h=2166136261;for(const ch of String(seed||"")){h^=ch.codePointAt(0)||0;h=Math.imul(h,16777619);}return h>>>0;}
  function pick(seed,arr){if(!arr?.length)return"";return arr[hash(seed)%arr.length]||arr[0]||"";}
  function exactExample(text){
    const original=norm(text).replace(/[.!?]+$/g,"").trim();
    for(const row of allIntents()){for(const ex of row.examples||[]){if(original===norm(ex))return row.id;}}
    const softened=original.replace(/\s+(?:ya|nih|dong|deh|sih)$/," ").trim();
    if(softened!==original){for(const row of allIntents()){for(const ex of row.examples||[]){if(softened===norm(ex))return row.id;}}}
    return null;
  }
  function has(n,re){return re.test(n);}


  // UX-062 / ARCH-063 — casual persona-play only. These states are ephemeral and
  // intentionally never used for ACMS facts, medication, money movement, location,
  // or other real-world actions that require evidence.
  const RECIPROCAL_ACTIVITIES=Object.freeze([
    Object.freeze({id:"makan",aliases:["makan"],done:"Fifi sudah makan",notDone:"Fifi belum makan",ask:"kamu sendiri sudah makan belum?"}),
    Object.freeze({id:"sarapan",aliases:["sarapan","makan pagi"],done:"Fifi sudah sarapan",notDone:"Fifi belum sarapan",ask:"kamu sendiri sudah sarapan belum?"}),
    Object.freeze({id:"makan_siang",aliases:["makan siang"],done:"Fifi sudah makan siang",notDone:"Fifi belum makan siang",ask:"kamu sendiri sudah makan siang belum?"}),
    Object.freeze({id:"makan_malam",aliases:["makan malam"],done:"Fifi sudah makan malam",notDone:"Fifi belum makan malam",ask:"kamu sendiri sudah makan malam belum?"}),
    Object.freeze({id:"minum",aliases:["minum"],done:"Fifi sudah minum",notDone:"Fifi belum minum",ask:"kamu sendiri sudah minum belum?"}),
    Object.freeze({id:"ngemil",aliases:["ngemil","nyemil"],done:"Fifi sudah ngemil",notDone:"Fifi belum ngemil",ask:"kamu sendiri sudah ngemil belum?"}),
    Object.freeze({id:"ngopi",aliases:["ngopi","minum kopi"],done:"Fifi sudah ngopi",notDone:"Fifi belum ngopi",ask:"kamu sendiri sudah ngopi belum?"}),
    Object.freeze({id:"mandi",aliases:["mandi"],done:"Fifi sudah mandi",notDone:"Fifi belum mandi",ask:"kamu sendiri sudah mandi belum?"}),
    Object.freeze({id:"istirahat",aliases:["istirahat","rehat"],done:"Fifi sudah istirahat",notDone:"Fifi belum istirahat",ask:"kamu sendiri sudah istirahat belum?"}),
    Object.freeze({id:"belajar",aliases:["belajar"],done:"Fifi sudah belajar",notDone:"Fifi belum belajar",ask:"kamu sendiri sudah belajar belum?"}),
    Object.freeze({id:"olahraga",aliases:["olahraga","olah raga"],done:"Fifi sudah olahraga",notDone:"Fifi belum olahraga",ask:"kamu sendiri sudah olahraga belum?"})
  ]);
  const RECIPROCAL_BLOCKED=/\b(obat|vitamin|transfer|transaksi|bayar|utang|piutang|investasi|beli saham|jual saham|nyetir|mengemudi|telepon|telpon|chat orang|pergi|sampai|lokasi|rumah|kampus|kantor|dokter|rumah sakit|saldo|treasury|arus kas|ekuitas|reminder|kalender)\b/;
  function escapeRe(text){return String(text||"").replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
  function activityFromQuestion(text){
    const n=norm(text).replace(/[.!?]+$/g,"").trim();
    if(!n||RECIPROCAL_BLOCKED.test(n))return null;
    for(const cfg of RECIPROCAL_ACTIVITIES){
      for(const alias of cfg.aliases){
        const a=escapeRe(alias);
        const patterns=[
          new RegExp(`^(?:fifi[ ,]*)?(?:udah|sudah)\\s+${a}\\s+(?:atau\\s+)?(?:belum|belom)$`),
          new RegExp(`^(?:fifi[ ,]*)?(?:udah|sudah)\\s+${a}$`),
          new RegExp(`^(?:fifi[ ,]*)?${a}\\s+(?:udah|sudah)\\s+(?:atau\\s+)?(?:belum|belom)$`),
          new RegExp(`^(?:fifi[ ,]*)?${a}\\s+(?:belum|belom)$`),
          new RegExp(`^(?:fifi[ ,]*)?(?:belum|belom)\\s+${a}$`)
        ];
        if(patterns.some((re)=>re.test(n)))return cfg;
      }
    }
    return null;
  }
  function randomBool(){
    try{const a=new Uint32Array(1);globalThis.crypto?.getRandomValues?.(a);if(a[0]||globalThis.crypto?.getRandomValues)return Boolean(a[0]&1);}catch(_){}
    return Math.random()>=0.5;
  }
  function statusFor(cfg){
    if(!Object.prototype.hasOwnProperty.call(session.selfStatus,cfg.id))session.selfStatus[cfg.id]=randomBool();
    return Boolean(session.selfStatus[cfg.id]);
  }
  function isSimpleReciprocalAnswer(text){
    const n=norm(text).replace(/[.!?]+$/g,"").trim();
    if(!n||n.split(/\s+/).length>8)return false;
    return /^(?:iya|ya|yap|yup|udah|sudah|belum|belom|nggak|gak|ga|tidak)(?:\s+.*)?$/.test(n);
  }
  function isReciprocalSelfStatus(text){return Boolean(activityFromQuestion(text));}
  function hasPendingReciprocal(){return Boolean(session.pendingReciprocal);}
  function answerReciprocal(text){
    const cfg=activityFromQuestion(text);
    if(cfg){
      const done=statusFor(cfg);
      session.pendingReciprocal={activityId:cfg.id,turn:session.turns};
      session.lastIntent="RECIPROCAL_SELF_STATUS";session.lastTopic="casual_self_status";session.lastUserText=String(text||"");session.lastRouteKind="casual_reciprocal";session.turns+=1;
      const lead=done?pick(`${cfg.id}|done|${session.turns}`,["Udahh 😆","Sudahh ehehe","Udah kokk"]):pick(`${cfg.id}|not|${session.turns}`,["Belumm nihh 😭","Belum ehehe","Belumm"]);
      const statement=done?cfg.done:cfg.notDone;
      return Object.freeze({reply:`${lead} ${statement}. ${cfg.ask}`,intent:"RECIPROCAL_SELF_STATUS",activity:cfg.id,status:done?"done":"not_done",source:"synthetic_fifi_reciprocal",canonical_quote:false,version:VERSION});
    }
    if(session.pendingReciprocal){
      if(isSimpleReciprocalAnswer(text)){
        const pending=session.pendingReciprocal;session.pendingReciprocal=null;session.lastIntent="RECIPROCAL_USER_ANSWER";session.lastTopic="casual_self_status";session.lastUserText=String(text||"");session.lastRouteKind="casual_reciprocal_followup";session.turns+=1;
        return Object.freeze({reply:"Oalahh begituu 😆",intent:"RECIPROCAL_USER_ANSWER",activity:pending.activityId,source:"synthetic_fifi_reciprocal",canonical_quote:false,version:VERSION});
      }
      // The reciprocal follow-up lasts for one immediate user turn only.
      session.pendingReciprocal=null;
    }
    return null;
  }

  const EXT_RULES=[
    ["AGE_DISCLOSURE",/\b(?:umur(?:ku)?|usia(?:ku)?|aku|saya)?\s*(?:[7-9]|[1-8]\d|90)\s*(?:tahun|thn|th)\b|\b(kelas\s*[1-6]\s*sd|anak\s*sd|sma|smk|mahasiswa|fresh\s*graduate|freshgrad|jadi\s+orang\s+tua|sebagai\s+orang\s+tua|aku\s+orang\s+tua|saya\s+orang\s+tua|aku\s+ibu|aku\s+ayah)\b/],
    ["SUPPORT_LISTEN_ONLY",/\b(cuma|hanya)?\s*(mau|pengen)?\s*(didengerin|didengarkan|cerita)\b|\b(jangan|ga|gak|nggak)\s+(kasih\s+)?(solusi|saran|nasihat|nasehat)\b/],
    ["SUPPORT_ADVICE_REQUEST",/\b(kasih\s+(saran|advice|nasihat|nasehat)|butuh\s+(saran|advice|nasihat)|harus\s+gimana|sebaiknya\s+(aku|saya)\s+gimana|bantu\s+.*solusi)\b/],
    ["FINANCE_EMOTION_ANXIETY",/\b(cemas|takut|panik|stres|stress|kepikiran|pusing)\b.*\b(uang|keuangan|saldo|duit|finansial|utang|cicilan|tagihan)\b|\b(uang|keuangan|saldo|duit|finansial|utang|cicilan|tagihan)\b.*\b(cemas|takut|panik|stres|stress|kepikiran|pusing)\b/],
    ["FINANCE_EMOTION_REGRET",/\b(nyesel|menyesal|bersalah|malu|kecewa)\b.*\b(uang|keuangan|boros|utang|belanja|checkout)\b/],
    ["FINANCE_ADVICE_PARENT",/\b(anakku|anak\s+saya|putra\s+saya|putri\s+saya)\b.*\b(boros|uang|nabung|menabung|uang\s+saku)\b/],
    ["FINANCE_ADVICE_BOROS",/\b(boros|kebanyakan\s+jajan|uang.*selalu\s+habis|pengeluaran.*bocor|susah\s+nahan\s+belanja)\b|\bpengeluaran.*(terlalu|kebanyakan|besar).*\b(saran|advice|gimana|bagaimana)\b/],
    ["FINANCE_ADVICE_SAVE",/\b(cara|gimana|mau|mulai|susah)?\s*(nabung|menabung|tabungan)\b/],
    ["FINANCE_ADVICE_BUDGET",/\b(bikin|buat|atur|cara|gimana)?\s*(budget|anggaran|bagi\s+uang|atur\s+gaji|atur\s+uang\s+bulanan)\b/],
    ["FINANCE_ADVICE_EMERGENCY",/\b(dana\s+darurat|dana\s+cadangan|kebutuhan\s+mendadak)\b/],
    ["FINANCE_ADVICE_DEBT",/\b(cara|gimana|bagaimana|mulai)?\s*(ngatur|atur|mengatur|beresin|lunasin|bayar)?\s*utang\b(?:.*\b(stres|pusing|banyak|cicilan|bayar|beres|keluar|teratur|rapi)\b)?|\b(banyak\s+cicilan|utang.*bikin\s+stres)\b/],
    ["FINANCE_ADVICE_INVESTING",/\b(mulai\s+investasi|mau\s+investasi|investasi\s+apa\s+yang\s+bagus|investasi\s+atau\s+nabung|uang\s+berkembang)\b/],
    ["FINANCE_ADVICE_IMPULSE",/\b(impulsif\s+belanja|nyesel\s+checkout|belanja\s+karena\s+(mood|sedih)|kalap\s+(saat\s+)?promo|nahan\s+diskon)\b/],
    ["FINANCE_SCAM_SAFETY",/\b(investasi|pinjaman|promo)\b.*\b(untung\s+besar|profit\s+pasti|cepat\s+untung|aman\s+nggak|aman\s+ga|transfer\s+dulu|terbatas)\b/],
    ["ROMANCE_CONFESS_ACCEPTED",/\b(confess(?:ku)?\s+(?:diterima|berhasil)|dia\s+(?:nerima\s+aku|suka\s+balik|bilang\s+suka\s+juga)|ternyata\s+dia\s+juga\s+suka|perasaannya\s+sama)\b/],
    ["ROMANCE_CONFESS_REJECTED",/\b(confess(?:ku)?\s+ditolak|dia\s+(?:nolak\s+aku|nggak\s+suka\s+balik|ga\s+suka\s+balik|bilang\s+cuma\s+teman|bilang\s+cuma\s+temen)|nggak\s+punya\s+perasaan\s+yang\s+sama|ditolak\s+sama\s+dia)\b/],
    ["ROMANCE_CONFESS_AFRAID",/\b(takut\s+(?:confess|bilang\s+suka|dia\s+nolak)|pengen\s+confess\s+tapi\s+takut|takut.*(?:awkward|hubungan\s+berubah))\b/],
    ["ROMANCE_CONFESS_DONE",/\b(habis\s+confess|baru\s+confess|tadi\s+confess|akhirnya\s+(?:aku\s+)?bilang\s+suka|udah\s+bilang\s+perasaan|udah\s+jujur\s+ke\s+dia)\b/],
    ["ROMANCE_CONFESS_WANT",/\b(pengen\s+confess|mau\s+confess|mau\s+bilang\s+suka|pengen\s+bilang\s+perasaan|pengen\s+jujur\s+soal\s+perasaan)\b/],
    ["ROMANCE_GEBETAN_PDKT",/\b(gebetan|pdkt|lagi\s+deket\s+sama\s+(?:dia|seseorang))\b/],
    ["ROMANCE_FRIENDZONE",/\b(friendzone|cuma\s+(?:dianggap|nganggep)\s+(?:teman|temen|sahabat)|kita\s+temenan\s+aja)\b/],
    ["ROMANCE_UNCLEAR_STATUS",/\b(mixed\s+signal|hubungan.*nggak\s+jelas|hubungan.*ga\s+jelas|status\s+kita|dia\s+suka\s+aku\s+atau\s+nggak|dia\s+serius\s+apa\s+nggak|perhati.*tapi.*nggak\s+jelas)\b/],
    ["ROMANCE_MISS_PERSON",/\b(kangen\s+(?:dia|gebetan|pacar(?:ku)?|seseorang)|pengen\s+ketemu\s+dia)\b/],
    ["ROMANCE_LIKING",/\b(kayaknya\s+aku\s+suka\s+dia|mulai\s+suka\s+sama\s+dia|ada\s+rasa\s+sama\s+dia|makin\s+suka\s+dia|jatuh\s+cinta|seneng\s+banget\s+kalau\s+ketemu\s+dia)\b/],
    ["TEEN_RELATIONSHIP_BOUNDARY",/\b(pacar|dia)\b.*\b(maksa|minta\s+password|ngatur\s+teman|ngatur\s+temen|cek\s+hp|marah\s+kalau.*nggak\s+bales)\b/],
    ["TEEN_BREAKUP",/\b(putus|diputusin|mantan|balikan)\b/],
    ["TEEN_GHOSTED",/\b(ghosting|nggak\s+bales\s+chat|ga\s+bales\s+chat|chat.*cuma\s+dibaca|online.*nggak\s+bales)\b/],
    ["TEEN_JEALOUS",/\b(cemburu|jealous)\b/],
    ["TEEN_BUCIN",/\b(bucin|pacarku\s+segalanya|rela\s+apa\s+aja|nggak\s+bisa\s+tanpa\s+dia|takut\s+kehilangan\s+dia)\b/],
    ["TEEN_CRUSH",/\b(crush|naksir|suka\s+sama\s+seseorang|suka\s+temen\s+sekelas)\b/],
    ["PARENT_CHILD_WORRY",/\b(anakku|anak\s+saya)\b.*\b(khawatir|sedih|susah\s+belajar|tertutup|nggak\s+mau\s+cerita)\b/],
    ["PARENT_FAMILY_FINANCE",/\b(keuangan\s+keluarga|biaya\s+anak|uang\s+keluarga|pengeluaran\s+rumah\s+tangga|bayar\s+sekolah\s+anak)\b/],
    ["YA_FUTURE_ANXIETY",/\b(takut\s+masa\s+depan|belum\s+jadi\s+apa|ngerasa\s+tertinggal|merasa\s+tertinggal|bingung\s+hidup\s+mau\s+kemana)\b/],
    ["ADULT_MARRIAGE_PRESSURE",/\b(kapan\s+nikah|belum\s+nikah|nyuruh\s+nikah|tekan.*menikah|takut\s+telat\s+nikah)\b/],
    ["OVERWHELMED",/\b(kewalahan|semuanya\s+terlalu\s+banyak|kepala.*penuh|semua.*barengan|nggak\s+sanggup.*semua)\b/],
    ["FEELING_GUILTY",/\b(merasa\s+bersalah|ngerasa\s+bersalah|nggak\s+bisa\s+maafin\s+diri|rasa\s+bersalah)\b/],
    ["REGRET",/\b(menyesal|nyesel|pengen\s+putar\s+waktu|andai\s+tadi)\b/],
    ["DISAPPOINTED",/\b(kecewa|hasilnya\s+nggak\s+sesuai\s+harapan|berharap\s+lebih)\b/],
    ["UNAPPRECIATED",/\b(nggak\s+dihargai|usaha.*nggak\s+dianggap|nggak\s+ada.*apresiasi|cuma\s+lihat\s+salah)\b/],
    ["NEED_REASSURANCE",/\b(yakinin\s+aku|butuh\s+diyakinin|semuanya\s+bakal\s+oke|bilang\s+aku\s+bakal\s+baik)\b/],
    ["HAPPY_SHARE",/\b(kabar\s+bagus|mau\s+cerita\s+hal\s+baik|bahagia\s+banget.*cerita|happy.*cerita)\b/]
  ];

  const RULES=[
    ["SALAM",/^(assalamu?\s*alaikum|assalamu'?alaikum|salam)\b/],
    ["GOOD_NIGHT",/\b(good\s*night|goodnight|\bgn+n?\b|selamat\s+(tidur|istirahat)|tidur\s+dulu|mau\s+(tidur|bobok)|bobok\s+dulu|nite+|night\s+fifi)\b/],
    ["GREETING_MORNING",/^(selamat\s+)?pagi+\b|\b(good\s*morning|morningg?|met\s+pagi)\b/],
    ["GREETING_NOON",/^(selamat\s+)?siang+\b|\b(good\s+noon|\bnoon\b|met\s+siang)\b/],
    ["GREETING_AFTERNOON",/^(selamat\s+)?sore+\b|\b(good\s+afternoon|afternoon|met\s+sore)\b/],
    ["GREETING_EVENING",/^(selamat\s+)?malam+\b|\b(good\s+evening|evening|met\s+malam)\b/],
    ["HOW_ARE_YOU",/\b(apa\s+kabar|gimana\s+kabarnya|bagaimana\s+kabarnya|kabar\s+(kamu|fifi)|fifi\s+(apa\s+kabar|sehat|gimana)|how\s+(are|r)\s+(you|u)|lagi\s+baik|baik\s+(ga|gak|nggak|tidak)|kamu\s+gimana)\b/],
    ["WAKE_UP",/\b(baru\s+bangun|bangun\s+tidur|baru\s+melek|ketiduran|habis\s+tidur)\b/],
    ["USER_NOT_GOOD",/\b(aku|saya)?\s*(nggak|ga|gak|tidak)\s+(baik|oke)|\b(not\s+good|bad\s+day|hari\s+ini\s+berat|lagi\s+(berat|kacau))\b/],
    ["USER_GOOD",/\b(alhamdulillah\s+)?(aku|saya)?\s*(baik|oke)\b|\b(aman\s+kok|fine|i'?m\s+fine)\b/],
    ["TIRED",/\b(cap+e+k*|lelah|remuk|capek\s+pol|capek\s+bgt)\b/],
    ["SLEEPY",/\b(ngantuk+|mata\s+berat|pengen\s+tidur|mau\s+tidur\s+banget)\b/],
    ["LONELY",/\b(kesepian|ngerasa\s+sendiri|merasa\s+sendiri|sepi\s+banget|lagi\s+sepi|lonely|i\s+feel\s+lonely)\b/],
    ["SAD",/\b(sedih|pengen\s+nangis|mau\s+nangis|nangis|down|bad\s+mood|murung)\b/],
    ["ANXIOUS",/\b(cemas|khawatir|deg[ -]?degan|nervous|overthinking|kepikiran\s+terus|gelisah|panik)\b/],
    ["AFRAID",/\b(takut|serem|ngeri|i'?m\s+scared|im\s+scared)\b/],
    ["CONFUSED",/\b(bingung|ga\s+paham|gak\s+paham|nggak\s+paham|tidak\s+paham|ga\s+ngerti|nggak\s+ngerti|confused|mumet)\b/],
    ["ANGRY",/\b(kesel|marah|jengkel|sebel|emosi|geram)\b/],
    ["HAPPY",/\b(seneng|senang|bahagia|happy|mood\s+bagus)\b/],
    ["EXCITED",/\b(excited|semangat\s+banget|ga\s+sabar|nggak\s+sabar|cant\s+wait|antusias)\b/],
    ["RELIEVED",/\b(lega|akhirnya\s+lega|syukurlah|udah\s+tenang|sekarang\s+tenang)\b/],
    ["NOT_FEELING_WELL",/\b(kurang\s+enak\s+badan|ga\s+enak\s+badan|nggak\s+enak\s+badan|meriang|pusing\s+dikit|lagi\s+sakit|aku\s+sakit)\b/],
    ["HUNGRY",/\b(lapar|laper|belum\s+makan|belom\s+makan)\b/],
    ["ATE",/\b(udah\s+makan|sudah\s+makan|baru\s+makan|habis\s+makan|abis\s+makan|kenyang)\b/],
    ["THIRSTY",/\b(haus|belum\s+minum|kurang\s+minum|lupa\s+minum)\b/],
    ["THANKS",/\b(makasi+h*|terima\s+kasih|thanks?|thank\s+(you|u)|\bty\b|\bthx\b)\b/],
    ["APOLOGY",/\b(maaf|sorry|sori|minta\s+maaf|maapin)\b/],
    ["BIRTHDAY_USER",/\b(hari\s+ini\s+ulang\s+tahunku|aku\s+ulang\s+tahun|ultah\s+aku|birthday\s+aku|it'?s\s+my\s+birthday)\b/],
    ["EXAM_DONE",/\b(selesai|habis|udah|baru\s+selesai)\s+(ujian|mde|soca|osce|quiz|kuis|tes)\b/],
    ["EXAM_UPCOMING",/\b(besok|nanti|mau|ada)\s+(ujian|mde|soca|osce|quiz|kuis|tes)\b|\b(ujian|mde|soca|osce|quiz|kuis|tes)\s+besok\b/],
    ["SUCCESS",/\b(aku\s+)?(berhasil|lulus|sukses)|\b(nilai\s+bagus|dapet\s+nilai\s+bagus|akhirnya\s+bisa|aku\s+menang)\b/],
    ["FAILURE",/\b(aku\s+)?gagal|\b(nggak|ga|gak|tidak)\s+lulus|\b(nilai\s+jelek|hasilnya\s+jelek|aku\s+kalah|nggak\s+berhasil|ga\s+berhasil)\b/],
    ["PRAYER_REQUEST",/\b(doain|doakan|minta\s+doa|semoga\s+lancar|bismillah\s+besok)\b/],
    ["AMEN",/^(alhamdulillah|a+mi+n+|a+mi+nn+|insya\s*allah|insha\s*allah)[.! ]*$/],
    ["PRESENTATION",/\b(presentasi)\b/],
    ["ASSIGNMENT",/\b(nugas|tugas\s+numpuk|deadline|ngerjain\s+tugas|kerjain\s+tugas)\b/],
    ["PROCRASTINATE",/\b(males|malas|mager|nunda\s+terus|prokrastinasi|ga\s+mood\s+belajar|nggak\s+mood\s+belajar)\b/],
    ["STUDY",/\b(belajar|kuliah|habis\s+kuliah|baru\s+pulang\s+kuliah|kelas\s+tadi)\b/],
    ["BUSY",/\b(sibuk|padet|padat\s+banget|jadwal\s+padat|full\s+banget|banyak\s+kegiatan)\b/],
    ["BREAK",/\b(istirahat\s+dulu|mau\s+istirahat|break\s+dulu|rehat\s+dulu|rebahan\s+dulu|mau\s+rebahan)\b/],
    ["ARRIVED",/\b(udah|sudah|baru|akhirnya)?\s*(sampai|sampe|nyampe)\b/],
    ["GOING_HOME",/\b(mau\s+pulang|pulang\s+dulu|lagi\s+pulang|otw\s+pulang|balik\s+dulu)\b/],
    ["TRAVEL_PROGRESS",/\b(lagi\s+di\s+jalan|masih\s+di\s+jalan|perjalanan|macet|otw\s+nih)\b/],
    ["TRAVEL_DEPART",/\b(aku\s+berangkat|mau\s+berangkat|berangkat\s+dulu|aku\s+jalan\s+dulu|\botw\b|on\s+the\s+way|mau\s+pergi|pergi\s+dulu)\b/],
    ["SAFE_CHECK",/\b(aku\s+aman|aman\s+kok|udah\s+aman|semua\s+aman|i'?m\s+safe|im\s+safe)\b/],
    ["WEATHER_RAIN",/\b(hujan|kehujanan)\b/],
    ["WEATHER_HOT",/\b(panas|gerah|terik|sumuk)\b/],
    ["MOTIVATION",/\b(semangatin\s+aku|kasih\s+semangat|butuh\s+semangat|mangat\s+dong|support\s+aku|butuh\s+support|motivasi\s+aku)\b/],
    ["SELF_DOUBT",/\b(aku\s+bisa\s+(ga|gak|nggak)|bisa\s+(ga|gak|nggak)\s+ya|kayaknya\s+aku\s+(ga|gak|nggak)\s+bisa|aku\s+(nggak|ga|tidak)\s+mampu|aku\s+bodoh|aku\s+payah)\b/],
    ["COMPLIMENT_FIFI",/\b(fifi|kamu)\s+(lucu|baik|keren|pintar|pinter)|\bcute\s+fifi\b/],
    ["AFFECTION",/\b(sayang\s+fifi|aku\s+sayang\s+fifi|love\s+you\s+fifi|i\s+love\s+you|luv\s+u|love\s+u)\b/],
    ["MISS_CHAT",/\b(kangen\s+(ngobrol|fifi)|lama\s+(ga|gak|nggak)\s+ngobrol|miss\s+talking|miss\s+u\s+fifi)\b/],
    ["RANDOM_CHAT",/\b(ngobrol\s+yuk|ayo\s+ngobrol|temenin\s+ngobrol|mau\s+ngobrol|cerita\s+random|random\s+chat|ajak\s+ngobrol|ngobrol\s+bentar)\b/],
    ["CAN_YOU_EAT",/\b(fifi|kamu)\s+(udah\s+makan|makan\s+apa)|\bfifi\s+udah\s+makan\b/],
    ["CAN_YOU_SLEEP",/\b(fifi|kamu)\s+(tidur|ngantuk)|\budah\s+tidur\s+fifi\b/],
    ["WHAT_DOING",/\b(lagi\s+apa|lagi\s+ngapain|what\s+are\s+you\s+doing|\bwyd\b|sedang\s+apa)\b/],
    ["CALL_FIFI",/^\s*(f+i+f+i+|fi|wo[yi]\s+fifi|hei\s+fifi|hey\s+fifi)[.!? ]*$/],
    ["TEASING",/^(cie+|ih\s+kamu|alah\s+fifi|halah|sok\s+tau|sotoy)[.!? ]*$/],
    ["LAUGH",/^(w+k+w+k+|haha+|hehe+|ehehe+|lol|ngakak|kwkwk+)[.!? ]*$/],
    ["GOODBYE",/\b(bye+|dadah+|aku\s+pergi\s+dulu|aku\s+cabut\s+dulu|off\s+dulu|see\s+you|see\s+ya|aku\s+lanjut\s+dulu)\b/],
    ["SEE_YOU",/\b(sampai\s+ketemu+|ketemu\s+lagi\s+nanti|nanti\s+ngobrol\s+lagi|kita\s+lanjut\s+nanti|sampai\s+besok)\b/],
    ["WAIT",/^(tunggu|bentar|sebentar|wait|tunggu\s+ya|bentar\s+ya|brb|nanti\s+dulu)[.!? ]*$/],
    ["LATER",/^(nanti|nanti\s+aja|besok\s+aja|lain\s+kali|later|ntar|ntar\s+aja)[.!? ]*$/],
    ["CASUAL_YES",/^(iya+|iyah|yoi|yes|yep|yup|betul|bener|benar|oke+|ok|okey|okay+)[.!? ]*$/],
    ["CASUAL_NO",/^(nggak|ga|gak|enggak|tidak|no|nope|belum|belom)[.!? ]*$/],
    ["CASUAL_MAYBE",/^(mungkin|maybe|kayaknya|keknya|bisa\s+jadi|ntahlah|entahlah|gatau|ga\s+tau|nggak\s+tau)[.!? ]*$/],
    ["ASK_OPINION_CASUAL",/\b(menurut\s+(kamu|fifi)\s+gimana|gimana\s+menurutmu|what\s+do\s+you\s+think|pendapat\s+fifi)\b/],
    ["HMM",/^(h+m+|huh|uhm|umm|\.{2,}|hehe\s+iya)[.!? ]*$/],
    ["GREETING_GENERIC",/^(halo+|hai+|hi+|hello+|hallo+|helo+|hey+|p|permisi)[.!? ]*$/]
  ];

  const topicFor={
    TIRED:"energy",SLEEPY:"energy",BORED:"mood",LONELY:"mood",SAD:"mood",ANXIOUS:"mood",AFRAID:"mood",CONFUSED:"mood",ANGRY:"mood",HAPPY:"mood",EXCITED:"mood",RELIEVED:"mood",
    HUNGRY:"care",ATE:"care",THIRSTY:"care",NOT_FEELING_WELL:"care",STUDY:"study",ASSIGNMENT:"study",PRESENTATION:"study",EXAM_UPCOMING:"study",EXAM_DONE:"study",SUCCESS:"achievement",FAILURE:"achievement"
  };

  const EMOTION_INTENTS=new Set(["SAD","ANXIOUS","AFRAID","ANGRY","LONELY","CONFUSED","DISAPPOINTED","REJECTED","UNAPPRECIATED","FEELING_GUILTY","REGRET","OVERWHELMED","EMOTIONAL_EXHAUSTION","SOCIAL_INSECURITY","LIFE_UNCERTAINTY","DECISION_OVERWHELM","USER_NOT_GOOD"]);
  const RESET_CONTEXT_INTENTS=new Set(["GREETING_MORNING","GREETING_NOON","GREETING_AFTERNOON","GREETING_EVENING","GOOD_NIGHT","GOODBYE","SEE_YOU","WAKE_UP"]);
  const CONTEXT_WINDOW=4;

  function classify(text,plan=null){
    const n=norm(text);
    if(!n)return null;
    const exact=exactExample(n); if(exact)return exact;
    for(const [id,re] of EXT_RULES){if(re.test(n))return id;}
    for(const [id,re] of RULES){if(re.test(n))return id;}
    return null;
  }

  function isStructuredPlan(plan){
    if(!plan)return false;
    const domain=String(plan.domain||"GENERAL").toUpperCase();
    if(domain!=="GENERAL")return true;
    const mode=String(plan.mode||"CONVERSATIONAL").toUpperCase();
    return !allowedModes.has(mode);
  }

  function explicitFinanceRead(text){
    const n=norm(text);
    return /\b(berapa|berapa\s+banyak|saldo\b.*\bberapa|posisi\b.*\bberapa|selisih\b.*\bberapa|total(?:nya)?\b(?:\s+berapa)?|jumlah(?:nya)?\b(?:\s+berapa)?|terbesar\s+(?:apa|mana|berapa)|terkecil\s+(?:apa|mana|berapa)|naik\s+atau\s+turun|turun\s+atau\s+naik)\b/.test(n);
  }

  function explicitProductHowTo(text,plan=null){
    const n=norm(text);
    const mode=String(plan?.mode||"").toUpperCase();
    if(mode!=="HOW_TO")return false;
    return /\b(di\s+acms|menu|fitur|tombol|halaman|cara\s+(lihat|cek|buka|pakai|gunakan)|bagaimana\s+(lihat|cek|buka|pakai|gunakan))\b/.test(n);
  }

  function contextActive(){return Boolean(session.activeEmotion||session.activeSubject) && (session.turns-session.contextTurn)<=CONTEXT_WINDOW;}
  function clearTransientContext(){session.activeEmotion=null;session.activeSubject=null;session.activeSubjectIntent=null;session.contextTurn=-99;session.supportMode=null;session.pendingAgeClarification=null;session.pendingEmotionClarification=null;}

  const EMOTION_LABELS=Object.freeze({SAD:"sedih",ANXIOUS:"cemas",ANGRY:"marah",DISAPPOINTED:"kecewa",AFRAID:"takut",FEELING_GUILTY:"bersalah",REGRET:"menyesal",LONELY:"kesepian",CONFUSED:"bingung"});
  function explicitEmotionFromText(text){
    const n=norm(text);
    if(/\b(sedih|nangis|down|murung)\b/.test(n))return"SAD";
    if(/\b(cemas|khawatir|overthinking|gelisah|panik|deg[ -]?degan)\b/.test(n))return"ANXIOUS";
    if(/\b(marah|kesel|jengkel|sebel|geram)\b/.test(n))return"ANGRY";
    if(/\b(kecewa)\b/.test(n))return"DISAPPOINTED";
    if(/\b(takut|ngeri|scared)\b/.test(n))return"AFRAID";
    if(/\b(merasa bersalah|ngerasa bersalah|rasa bersalah)\b/.test(n))return"FEELING_GUILTY";
    if(/\b(menyesal|nyesel)\b/.test(n))return"REGRET";
    if(/\b(kesepian|lonely|ngerasa sendiri|merasa sendiri)\b/.test(n))return"LONELY";
    if(/\b(bingung|confused)\b/.test(n))return"CONFUSED";
    return null;
  }
  function isEmotionMaterial(text,plan=null){
    if(isStructuredPlan(plan))return false;
    const n=norm(text),direct=classify(n,plan),explicit=explicitEmotionFromText(n)||emotionBase(direct);
    if(explicit)return false;
    if(direct==="USER_NOT_GOOD")return true;
    return /\b(perasaanku\s+(?:aneh|nggak jelas|ga jelas|gak jelas)|perasaan\s+campur\s+aduk|campur\s+aduk|nggak\s+tau\s+harus\s+ngerasa\s+apa|ga\s+tau\s+harus\s+ngerasa\s+apa|gak\s+tau\s+harus\s+ngerasa\s+apa|nggak\s+tahu\s+perasaanku|ga\s+tahu\s+perasaanku|rasanya\s+aneh|hati\s+nggak\s+enak|hati\s+ga\s+enak)\b/.test(n);
  }
  function prepareAdaptiveTurn(text,plan=null){
    const raw=String(text||"").trim(),life=lifeCorpus(),normalized=norm(raw);
    let detectedStage=life?.detectStage?.(raw)||null;
    if(!detectedStage&&session.pendingAgeClarification&&/^\d{1,2}$/.test(normalized)){
      detectedStage=life?.stageFromAge?.(Number(normalized))||null;
    }
    if(detectedStage)session.lifeStage=detectedStage;

    const directEmotion=explicitEmotionFromText(raw);
    if((session.pendingAgeClarification||session.pendingEmotionClarification)&&isStructuredPlan(plan)&&!detectedStage&&!directEmotion){
      session.pendingAgeClarification=null;session.pendingEmotionClarification=null;
      return null;
    }

    if(session.pendingAgeClarification){
      const pending=session.pendingAgeClarification;
      if(detectedStage){
        session.pendingAgeClarification=null;
        return Object.freeze({handled:false,resume_text:String(pending.original_text||""),kind:"age-resume",life_stage:session.lifeStage});
      }
      return Object.freeze({handled:true,kind:"age-repeat",reply:"Fifi nggak mau nebak umurmu. Cukup bilang umurmu sekarang, atau fase hidupmu seperti SMA/kuliah/dewasa kalau itu lebih nyaman."});
    }

    if(session.pendingEmotionClarification){
      const pending=session.pendingEmotionClarification,explicit=directEmotion;
      if(/\b(campur\s+aduk|semuanya|lebih\s+dari\s+satu)\b/.test(norm(raw))){
        session.pendingEmotionClarification=null;
        session.activeSubject=pending.subject||session.activeSubject;session.contextTurn=session.turns;session.turns+=1;
        return Object.freeze({handled:true,kind:"emotion-mixed",reply:"Okii, berarti rasanya memang campur aduk. Fifi nggak akan maksa menamai satu emosi. Cerita bagian yang paling berat dulu ajaa—atau bilang kalau kamu maunya Fifi bantu mikirin langkahnya."});
      }
      if(explicit){
        session.pendingEmotionClarification=null;session.activeEmotion=explicit;session.activeSubject=pending.subject||session.activeSubject;session.contextTurn=session.turns;session.turns+=1;
        const label=EMOTION_LABELS[explicit]||"emosi itu";
        return Object.freeze({handled:true,kind:"emotion-confirmed",emotion:explicit,reply:`Okii, berarti yang paling kerasa sekarang ${label}. Fifi catat konteks itu untuk percakapan ini aja—nggak akan nebak lebih jauh. Kamu mau Fifi dengerin dulu atau bantu mikirin langkahnya?`});
      }
      return Object.freeze({handled:true,kind:"emotion-repeat",reply:"Fifi nggak mau asal menebak perasaanmu. Yang paling dekat sekarang apa: sedih, cemas, marah, kecewa, takut, atau memang campur aduk?"});
    }

    if(!session.lifeStage && life?.isAgeMaterial?.(raw,plan)){
      session.pendingAgeClarification={original_text:raw,created_at:Date.now()};
      return Object.freeze({handled:true,kind:"age-ask",reply:"Biar Fifi nggak asal menebak dan sarannya sesuai konteks, umurmu sekarang berapa? Kalau nggak mau sebut angka, boleh bilang fase hidupmu seperti SMA, kuliah, atau dewasa."});
    }

    if(isEmotionMaterial(raw,plan)){
      session.pendingEmotionClarification={original_text:raw,subject:detectSubject(raw),created_at:Date.now()};
      return Object.freeze({handled:true,kind:"emotion-ask",reply:"Fifi nangkep ada sesuatu yang lagi berat, tapi Fifi nggak mau menebak emosimu. Yang paling dekat sekarang apa: sedih, cemas, marah, kecewa, takut, atau campur aduk?"});
    }
    return null;
  }
  function adviceCue(n){return /\b(terus\s+gimana|jadi\s+gimana|harus\s+gimana|sebaiknya\s+gimana|solusinya|saran\s+dong|kasih\s+saran|minta\s+saran|what\s+should\s+i\s+do|aku\s+harus\s+apa)\b/.test(n);}
  function contextualFragment(n){return /^(soal|tentang|gara[ -]?gara|karena|soalnya|makanya|yang\s+tadi|itu|terus|dan)\b/.test(n) || n.split(/\s+/).length<=4;}

  function detectSubject(text){
    const n=norm(text);
    if(/\b(utang|cicilan|tagihan)\b/.test(n))return{domain:"finance",kind:"debt",adviceIntent:"FINANCE_ADVICE_DEBT"};
    if(/\b(boros|belanja|checkout|jajan|pengeluaran|impulsif|diskon|promo)\b/.test(n))return{domain:"finance",kind:"spending",adviceIntent:"FINANCE_ADVICE_BOROS"};
    if(/\b(budget|anggaran|atur\s+gaji|atur\s+uang|bagi\s+uang)\b/.test(n))return{domain:"finance",kind:"budget",adviceIntent:"FINANCE_ADVICE_BUDGET"};
    if(/\b(nabung|menabung|tabungan|saving)\b/.test(n))return{domain:"finance",kind:"saving",adviceIntent:"FINANCE_ADVICE_SAVE"};
    if(/\b(investasi|invest|saham|reksa\s*dana|emas)\b/.test(n))return{domain:"finance",kind:"investing",adviceIntent:"FINANCE_ADVICE_INVESTING"};
    if(/\b(piutang|uang.*belum\s+dibayar|orang.*belum\s+bayar)\b/.test(n))return{domain:"finance",kind:"receivable",adviceIntent:"FINANCE_ADVICE_BUDGET"};
    if(/\b(uang|duit|keuangan|finansial|saldo)\b/.test(n))return{domain:"finance",kind:"money",adviceIntent:"FINANCE_ADVICE_BUDGET"};
    if(/\b(ujian|ulangan|sekolah|kelas|pelajaran|pr|tugas|kuliah|skripsi|presentasi)\b/.test(n))return{domain:"study",kind:/ujian|ulangan/.test(n)?"exam":"study",adviceIntent:null};
    if(/\b(temen|teman|sahabat|circle|dikucilin|cuekin)\b/.test(n))return{domain:"social",kind:"friendship",adviceIntent:null};
    if(/\b(crush|pacar|mantan|bucin|cemburu|ghosting|gebetan|pdkt|confess|friendzone|mixed\s+signal|jatuh\s+cinta|suka\s+dia|suka\s+sama\s+dia|kangen\s+dia|dia\s+cuekin|dia\s+nggak\s+bales|dia\s+ga\s+bales)\b/.test(n))return{domain:"relationship",kind:"romance",adviceIntent:null};
    if(/\b(kerja|kantor|atasan|bos|pekerjaan|karier|career)\b/.test(n))return{domain:"work",kind:"work",adviceIntent:null};
    if(/\b(keluarga|orang\s+tua|mama|ayah|ibu|anak|pasangan|suami|istri)\b/.test(n))return{domain:"family",kind:"family",adviceIntent:null};
    return null;
  }

  function emotionBase(intent){
    if(intent==="FINANCE_EMOTION_ANXIETY")return"ANXIOUS";
    if(intent==="FINANCE_EMOTION_REGRET")return"REGRET";
    return EMOTION_INTENTS.has(intent)?intent:null;
  }
  function financeEmotionFromCurrent(){return ["REGRET","FEELING_GUILTY","DISAPPOINTED"].includes(session.activeEmotion)?"FINANCE_EMOTION_REGRET":"FINANCE_EMOTION_ANXIETY";}

  function resolveIntent(text,plan=null){
    const n=norm(text); const direct=classify(n,plan); const subject=detectSubject(n); const active=contextActive(); const wantsAdvice=adviceCue(n);
    if(direct==="AGE_DISCLOSURE"||direct==="SUPPORT_LISTEN_ONLY")return{intent:direct,direct,subject,contextual:false};
    if(session.supportMode==="listen" && !explicitFinanceRead(n) && !explicitProductHowTo(n,plan)){
      if(subject?.domain==="finance" || lifeCorpus()?.isFinanceAdviceIntent?.(direct))return{intent:"FINANCE_EMOTION_ANXIETY",direct,subject:subject||session.activeSubject||{domain:"finance",kind:"money",adviceIntent:"FINANCE_ADVICE_BUDGET"},contextual:true};
      if(!direct && subject)return{intent:"SUPPORT_LISTEN_ONLY",direct,subject,contextual:true};
    }
    if(direct==="SUPPORT_ADVICE_REQUEST" && active && session.activeSubject?.domain==="finance")return{intent:session.activeSubjectIntent||"FINANCE_ADVICE_BUDGET",direct,subject:session.activeSubject,contextual:true};
    if(wantsAdvice && active && session.activeSubject?.domain==="finance")return{intent:session.activeSubjectIntent||"FINANCE_ADVICE_BUDGET",direct,subject:session.activeSubject,contextual:true};
    if(active && session.activeEmotion){
      const financeSubject=subject?.domain==="finance" || session.activeSubject?.domain==="finance";
      if(financeSubject && !explicitFinanceRead(n) && !explicitProductHowTo(n,plan)){
        if(wantsAdvice)return{intent:subject?.adviceIntent||session.activeSubjectIntent||"FINANCE_ADVICE_BUDGET",direct,subject:subject||session.activeSubject,contextual:true};
        if(!direct || lifeCorpus()?.isFinanceAdviceIntent?.(direct) || contextualFragment(n))return{intent:financeEmotionFromCurrent(),direct,subject:subject||session.activeSubject,contextual:true};
      }
      if((!direct || contextualFragment(n)) && (subject||/^(karena|gara[ -]?gara|soal|tentang|soalnya)\b/.test(n)))return{intent:session.activeEmotion,direct,subject:subject||session.activeSubject,contextual:true};
    }
    return{intent:direct,direct,subject,contextual:false};
  }

  function routeKind(text,plan=null){
    const resolved=resolveIntent(text,plan); const intent=resolved.intent;
    if(!intent){
      const domain=String(plan?.domain||"").toUpperCase();
      if(["FINANCE","TRANSACTION","TREASURY","CASHFLOW","EQUITY","DEBT","RECEIVABLE","INVESTMENT","RECONCILIATION"].includes(domain) && explicitFinanceRead(text))return Object.freeze({kind:"finance_read",intent:null,contextual:false});
      return Object.freeze({kind:"none",intent:null,contextual:false});
    }
    if(["AGE_DISCLOSURE","SUPPORT_LISTEN_ONLY","SUPPORT_ADVICE_REQUEST"].includes(intent))return Object.freeze({kind:"support_directive",intent,contextual:resolved.contextual});
    if(lifeCorpus()?.isFinanceAdviceIntent?.(intent)){
      if(explicitProductHowTo(text,plan))return Object.freeze({kind:"product_howto",intent,contextual:resolved.contextual});
      if(explicitFinanceRead(text))return Object.freeze({kind:"finance_read",intent,contextual:resolved.contextual});
      if(intent==="FINANCE_EMOTION_ANXIETY"||intent==="FINANCE_EMOTION_REGRET")return Object.freeze({kind:"finance_emotion",intent,contextual:resolved.contextual});
      if(intent==="FINANCE_SCAM_SAFETY")return Object.freeze({kind:"finance_safety_advice",intent,contextual:resolved.contextual});
      return Object.freeze({kind:"finance_advice",intent,contextual:resolved.contextual});
    }
    return Object.freeze({kind:"casual",intent,contextual:resolved.contextual});
  }

  function shouldHandle(text,plan=null){
    const n=norm(text);
    if(/\b(kamu\s+bisa\s+apa|bisa\s+apa|fitur\s+fifi|bantuan|help)\b/.test(n))return false;
    const routed=routeKind(n,plan); const intent=routed.intent;
    if(!intent)return false;
    if(routed.kind==="finance_read" || routed.kind==="product_howto")return false;
    if(isStructuredPlan(plan) && !lifeCorpus()?.isStructuredSafeIntent?.(intent) && !routed.contextual)return false;
    return true;
  }

  function isPrioritySupport(text,plan=null){
    const routed=routeKind(text,plan);
    return ["support_directive","finance_emotion","finance_safety_advice","finance_advice"].includes(routed.kind);
  }

  function isExternalStructuredTurn(text,plan=null){
    const r=routeKind(text,plan);
    if(isPrioritySupport(text,plan))return false;
    return r.kind==="finance_read"||r.kind==="product_howto"||isStructuredPlan(plan);
  }

  function followupReply(intent,text){
    const prev=session.lastIntent;
    if(intent==="CASUAL_YES"){
      if(session.activeEmotion&&session.activeSubject?.domain==="finance")return pick(text+session.turns,["Iyaa, pantes masih kepikiran. Cerita bagian uang yang paling bikin berat duluu","Hmm iya yaa. Kita pelan-pelan aja, bagian mana yang paling bikin cemas?","Iyaa, Fifi nangkep. Nggak harus langsung beres semuanya sekarang"]);
      if(prev==="TIRED"||prev==="BUSY"||prev==="STUDY"||prev==="ASSIGNMENT")return pick(text+session.turns,["Pantesann 😭 istirahat bentarr yaa, jangan langsung dipaksa lanjut terus","Okii, semangatt yaa. Tapi kasih diri sendiri jeda juga","Nahh, satu-satu dulu yaa. Jangan keburu habis energinyaa"]);
      if(prev==="HUNGRY")return pick(text+session.turns,["Nahh gituu, makan dulu yaa 😆","Goodd, isi energi duluu","Yapp, jangan ditunda makannyaa"]);
      if(prev==="RANDOM_CHAT")return pick(text+session.turns,["Ehehe okii, cerita ajaa mulai dari mana pun","Gas, Fifi dengerin 😆","Yapp, lanjuttt"]);
    }
    if(intent==="CASUAL_NO"){
      if(prev==="HUNGRY"||prev==="ATE")return"Belum? Makan duluu kalau bisa yaa 😭";
      if(prev==="HOW_ARE_YOU")return"Aduhh :( berarti hari ini lagi nggak terlalu oke yaa?";
      if(prev==="RANDOM_CHAT")return"Okii gapapaa, santai ajaa ehehe";
    }
    if(intent==="CASUAL_MAYBE"&&prev)return"Ehehe gapapaa, nggak harus yakin sekarang. Pelan-pelan ajaa";
    return null;
  }

  function updateConversationContext(intent,text,resolved){
    const row=item(intent); const subject=resolved?.subject||detectSubject(text); const emotion=emotionBase(intent);
    if(RESET_CONTEXT_INTENTS.has(intent)){clearTransientContext();return;}
    if(emotion){session.activeEmotion=emotion;session.contextTurn=session.turns;}
    if(subject){session.activeSubject=subject;session.activeSubjectIntent=subject.adviceIntent||session.activeSubjectIntent;session.contextTurn=session.turns;}
    if(intent==="FINANCE_EMOTION_ANXIETY"||intent==="FINANCE_EMOTION_REGRET"||/^FINANCE_ADVICE_/.test(String(intent||""))){
      session.activeSubject=subject||session.activeSubject||{domain:"finance",kind:"money",adviceIntent:"FINANCE_ADVICE_BUDGET"};
      if(/^FINANCE_ADVICE_/.test(String(intent||"")))session.activeSubjectIntent=intent;
      session.contextTurn=session.turns;
    }
    session.lastIntent=intent;
    session.lastTopic=row?.topic||topicFor[intent]||subject?.domain||session.lastTopic||null;
    session.lastUserText=String(text||"");
    session.lastRouteKind=routeKind(text,null)?.kind||null;
  }

  function answer(text,plan=null){
    const detectedStage=lifeCorpus()?.detectStage?.(text)||null;
    if(detectedStage)session.lifeStage=detectedStage;
    const resolved=resolveIntent(text,plan); const intent=resolved.intent; if(!intent)return null;
    if(intent==="SUPPORT_LISTEN_ONLY")session.supportMode="listen";
    else if(intent==="SUPPORT_ADVICE_REQUEST")session.supportMode="advice";
    const follow=followupReply(intent,text); const row=item(intent); let pool=row?.responses||[];
    if(session.lifeStage){const staged=lifeCorpus()?.getStageResponses?.(intent,session.lifeStage);if(staged?.length)pool=staged;}
    if(session.supportMode==="listen"){const listen=lifeCorpus()?.getListenResponses?.(intent);if(listen?.length)pool=listen;}
    const reply=follow || pick(`${norm(text)}|${session.turns}|${intent}|${session.lifeStage||"none"}|${session.supportMode||"none"}`,pool);
    const consumedSupportMode=!["SUPPORT_LISTEN_ONLY","SUPPORT_ADVICE_REQUEST"].includes(intent) && Boolean(session.supportMode);
    const usedSupportMode=session.supportMode;
    updateConversationContext(intent,text,resolved); session.turns+=1;
    if(consumedSupportMode)session.supportMode=null;
    return Object.freeze({reply,intent,life_stage:session.lifeStage,support_mode:usedSupportMode,contextual:Boolean(resolved.contextual),active_emotion:session.activeEmotion,active_subject:session.activeSubject?.kind||null,source:row&&lifeCorpus()?.getIntent?.(intent)?"synthetic_life_stage_warmth":"synthetic_fifi_warmth",canonical_quote:false,version:VERSION});
  }

  function observeMemoryTurn(text,plan=null){
    const detectedStage=lifeCorpus()?.detectStage?.(text)||null;if(detectedStage)session.lifeStage=detectedStage;
    const resolved=resolveIntent(text,plan); if(resolved.intent)updateConversationContext(resolved.intent,text,resolved);
    session.turns+=1; return getContext();
  }

  function observeExternalTurn(text,plan=null){
    const detectedStage=lifeCorpus()?.detectStage?.(text)||null;if(detectedStage)session.lifeStage=detectedStage;
    clearTransientContext(); session.pendingReciprocal=null; session.lastIntent=null; session.lastTopic=String(plan?.domain||"external").toLowerCase(); session.lastUserText=String(text||""); session.lastRouteKind="external"; session.turns+=1; return getContext();
  }

  function resetContext(){session.lastIntent=null;session.lastTopic=null;session.lastUserText="";session.turns=0;session.lifeStage=null;session.supportMode=null;session.activeEmotion=null;session.activeSubject=null;session.activeSubjectIntent=null;session.contextTurn=-99;session.lastRouteKind=null;session.selfStatus=Object.create(null);session.pendingReciprocal=null;session.pendingAgeClarification=null;session.pendingEmotionClarification=null;}
  function getContext(){return Object.freeze({...session,activeSubject:session.activeSubject?Object.freeze({...session.activeSubject}):null});}
  function getStats(){const a=corpus()?.getStats?.()||{};const b=lifeCorpus()?.getStats?.()||{};return Object.freeze({base:a,extension:b,total_intents:(a.intent_count||0)+(b.intent_count||0),total_base_examples:(a.base_example_count||0)+(b.base_example_count||0),total_response_variants:(a.response_variant_count||0)+(b.response_variant_count||0),total_expanded_examples:(a.expanded_example_count||0)+(b.expanded_example_count||0)});}

  window.ACMSCompanionGeneralConversation=Object.freeze({version:VERSION,normalize:norm,classify,resolveIntent,routeKind,shouldHandle,isPrioritySupport,isExternalStructuredTurn,isReciprocalSelfStatus,hasPendingReciprocal,answerReciprocal,prepareAdaptiveTurn,answer,observeMemoryTurn,observeExternalTurn,resetContext,getContext,getStats});
})();
