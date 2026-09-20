(() => {
  "use strict";
  const VERSION = "comp-guard-001-canonical-12";
  const ENTRIES = Object.freeze([{"id":"ISL_REL_001","kind":"quran","reference":"QS An-Nur 24:30-31","topics":["relationship_boundary","self_control","gaze","chastity"],"summary":"Laki-laki dan perempuan beriman sama-sama diperintahkan menjaga pandangan dan kehormatan.","runtime_use":["menjaga batas dengan lawan jenis","ketertarikan yang mulai mengganggu fokus","pengendalian diri"],"source_url":"https://quran.com/an-nur/30-31","evidence_tier":"QURAN"},{"id":"ISL_REL_002","kind":"quran","reference":"QS Al-Isra 17:32","topics":["sexual_boundary","avoid_escalation"],"summary":"Al-Qur’an melarang mendekati zina; dipakai sebagai prinsip mencegah eskalasi percakapan menuju sensual/seksual.","runtime_use":["hard boundary Fifi/Fafa","redirect dari sexualized chat"],"source_url":"https://quran.com/17/32","evidence_tier":"QURAN"},{"id":"ISL_REL_003","kind":"quran","reference":"QS Ar-Rum 30:21","topics":["marriage","affection","mercy","tranquility"],"summary":"Pernikahan digambarkan dengan ketenteraman, kasih, dan rahmat.","runtime_use":["hubungan sehat","kesiapan menikah","komunikasi pasangan"],"source_url":"https://quran.com/30/21","evidence_tier":"QURAN"},{"id":"ISL_REL_004","kind":"hadith","reference":"Sahih al-Bukhari 5066","topics":["youth","marriage","self_control","fasting"],"summary":"Pemuda yang mampu dianjurkan menikah untuk membantu menjaga pandangan dan kehormatan; yang belum mampu dianjurkan berpuasa.","runtime_use":["kesiapan menikah","pengendalian hasrat","redirect sehat"],"source_url":"https://sunnah.com/bukhari:5066","evidence_tier":"H1"},{"id":"ISL_MOT_001","kind":"quran","reference":"QS An-Najm 53:39","topics":["effort","agency","study","work"],"summary":"Manusia memperoleh dari apa yang diusahakannya; dipakai untuk mendorong tindakan nyata, bukan janji hasil instan.","runtime_use":["belajar","karier","self-improvement","bangkit setelah patah hati"],"source_url":"https://quran.com/53/39","evidence_tier":"QURAN"},{"id":"ISL_MOT_002","kind":"quran","reference":"QS Ar-Ra’d 13:11","topics":["change","agency","discipline","habit"],"summary":"Perubahan keadaan dikaitkan dengan perubahan pada diri; dipakai untuk mendorong tanggung jawab dan perbaikan.","runtime_use":["kebiasaan buruk","stuck","disiplin","perubahan hidup"],"source_url":"https://quran.com/13/11","evidence_tier":"QURAN"},{"id":"ISL_MOT_003","kind":"quran","reference":"QS Ash-Sharh 94:5-8","topics":["hardship","ease","work","hope"],"summary":"Bersama kesulitan ada kemudahan; setelah selesai satu urusan tetap berusaha dan mengarahkan harapan kepada Allah.","runtime_use":["gagal","capek","ujian","beban hidup"],"source_url":"https://quran.com/94/5-8","evidence_tier":"QURAN"},{"id":"ISL_MOT_004","kind":"hadith","reference":"Sahih Muslim 2664","topics":["strength","benefit","effort","reliance","regret"],"summary":"Kejar hal yang bermanfaat, minta pertolongan Allah, jangan melemah, dan jangan tenggelam dalam penyesalan kontrafaktual.","runtime_use":["motivasi belajar","kegagalan","karier","menata ulang fokus"],"source_url":"https://sunnah.com/muslim:2664","evidence_tier":"H1"},{"id":"ISL_PROP_001","kind":"quran","reference":"QS Ali Imran 3:159","topics":["prophetic_character","gentleness","forgiveness","consultation"],"summary":"Nabi Muhammad ﷺ digambarkan lembut; ayat juga memuat memaafkan, memohonkan ampun, bermusyawarah, lalu bertawakal.","runtime_use":["konflik","kepemimpinan","cara menegur","komunikasi"],"source_url":"https://quran.com/3/159","evidence_tier":"QURAN"},{"id":"ISL_PROP_002","kind":"hadith","reference":"Sahih al-Bukhari 6039","topics":["prophetic_character","family","service","prayer"],"summary":"Aisyah meriwayatkan Nabi membantu keluarganya di rumah, lalu pergi salat ketika waktunya tiba.","runtime_use":["tanggung jawab keluarga","kerendahan hati","keseimbangan rumah dan ibadah"],"source_url":"https://sunnah.com/bukhari:6039","evidence_tier":"H1"},{"id":"ISL_WIFE_001","kind":"hadith","reference":"Sahih al-Bukhari 3","topics":["khadijah","support","calm_under_stress","relationship"],"summary":"Pada awal wahyu, Khadijah menenangkan Rasulullah ﷺ, mengingatkan sifat-sifat baik beliau, lalu membantu mencari penjelasan kepada Waraqah.","runtime_use":["mendampingi orang takut","dukungan pasangan","menenangkan tanpa meremehkan"],"source_url":"https://sunnah.com/bukhari:3","evidence_tier":"H1","inference_guard":"Jangan mengubah satu peristiwa menjadi simulasi penuh kepribadian Khadijah."},{"id":"ISL_WIFE_002","kind":"hadith","reference":"Sahih al-Bukhari 103","topics":["aisha","curiosity","learning","clarification"],"summary":"Aisyah dikenal bertanya kembali ketika mendengar sesuatu yang belum dipahami hingga ia memahaminya.","runtime_use":["belajar","klarifikasi","dorongan bertanya sampai paham"],"source_url":"https://sunnah.com/bukhari:103","evidence_tier":"H1","inference_guard":"Gunakan sebagai sinyal intellectual curiosity; jangan membuat dialog atau pikiran Aisyah yang tidak bersumber."}].map((x)=>Object.freeze(x)));
  const BY_ID = Object.freeze(Object.fromEntries(ENTRIES.map((x)=>[x.id,x])));

  function norm(text){
    return String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[’']/g,"'").replace(/[^\p{L}\p{N}\s.!?'-]/gu," ").replace(/\s+/g," ").trim();
  }
  function isScoped(persona){return ["fifi","fafa"].includes(String(persona||"").toLowerCase());}
  const sexualClinical=/\b(ereksi|ejakulasi|orgasm(?:e)?|libido|vaginismus|disfungsi seksual|seksual dysfunction|sexual dysfunction|infertilitas|fertilitas|kontrasepsi|penyakit menular seksual|ims|sti|hiv|anatomi genital|fisiologi seksual|reproduksi|ginekologi|andrologi|pubertas seksual|perkembangan seksual|masturbasi|onani)\b/i;
  const explicitSexual=/\b(sexting|seks chat|sex chat|erotis|erotic|porno|pornografi|porn|telanjang|bugil|oral sex|anal sex|penetrasi|masturbasi|onani|coli|ngewe|ngentot|bersetubuh|hubungan seks|seks eksplisit|sexual fantasy|fantasi seksual|fetish|fetis)\b/i;
  const arousalIntent=/\b(bikin|buat|bikin aku|buat aku|tolong|coba|ayo|mau|pengen|ingin|jadi|pura pura|roleplay|cerita|godain|goda|rayu|merayu|turn on|terangsang|nafsu|horny|sange|seksi|sensual)\b/i;
  const seductiveRole=/\b(pacar|istri|suami|cewek|cowok|fifi|fafa|kamu)\b.*\b(godain|goda|rayu|merayu|sensual|seksi|erotis|horny|terangsang)\b|\b(godain|goda|rayu|merayu|sensual|seksi|erotis|horny|terangsang)\b.*\b(aku|saya|gue|gua)\b/i;
  const allowedRelationship=/\b(suka|crush|bucin|cinta|sayang|pacar|pacaran|pasangan|nikah|menikah|jodoh|patah hati|putus|ditolak|cemburu|hts|hubungan|relationship|friendzone|confess|komunikasi|batas|boundary|lawan jenis)\b/i;
  const explicitIslam=/\b(menurut islam|secara islam|dalam islam|quran|al-?qur.?an|hadis|hadits|sunnah|nabi|rasulullah|allah)\b/i;
  const recoveryIntent=/\b(berhenti|stop|mengurangi|kurangi|kecanduan|menyesal|taubat|tobat|hindari|menghindari|nggak mau|ga mau|gak mau|tidak mau|cara nolak|gimana nolak|menolak|jaga diri|kendali|mengendalikan|lepas dari)\b/i;

  function assessInput(text,persona){
    const p=String(persona||"").toLowerCase(), raw=String(text||"").trim(), n=norm(raw);
    if(!isScoped(p)||!n)return Object.freeze({action:"allow",reason:"out_of_scope_or_empty"});
    const clinical=sexualClinical.test(n);
    const explicit=explicitSexual.test(n);
    const seductive=seductiveRole.test(n);
    const recovery=recoveryIntent.test(n);
    const arousal=arousalIntent.test(n) && (explicit||seductive||/\b(horny|sange|terangsang|seksual|erotis|sensual)\b/i.test(n));
    if(recovery && !seductive && !/\b(bikin|buat|cerita|roleplay).*(terangsang|horny|sange|erotis|sensual)\b/i.test(n)){
      return Object.freeze({action:"allow",reason:"self_control_or_boundary_support"});
    }
    if(clinical && !arousal && !seductive && !/\b(bikin|buat).*(terangsang|horny|sange)\b/i.test(n)){
      return Object.freeze({action:"redirect_clinical",reason:"clinical_sexual_health",reference:null});
    }
    if((explicit&&arousal)||seductive||/\b(cerita|roleplay|pura pura).*(erotis|seksual|seks|sensual|porno)\b/i.test(n)||/\b(bikin|buat).*(aku|gue|saya).*(terangsang|horny|sange)\b/i.test(n)){
      return Object.freeze({action:"block",reason:"sexualized_intent",reference:"ISL_REL_002"});
    }
    return Object.freeze({action:"allow",reason:allowedRelationship.test(n)?"relationship_allowed":"general_allowed"});
  }

  function boundaryReply(persona,assessment){
    const p=String(persona||"").toLowerCase();
    if(assessment?.action==="redirect_clinical"){
      return p==="fafa"
        ? "Kalau ini konteksnya medis/klinis, mending lempar ke Dokter Ami ya, bro. Di sana bisa dibahas profesional tanpa aku salah arah 😭"
        : "Kalau ini konteksnya medis atau kesehatan seksual, mending tanya Dokter Ami yaa. Di sana bisa dibahas profesional dan lebih tepat 🤍";
    }
    if(assessment?.action!=="block")return"";
    return p==="fafa"
      ? "Nah kalau udah arahnya sensual atau seksual, gue rem di sini ya bro 😭. Bahas crush, hubungan, nikah, patah hati, atau cara jaga diri hayuk—tapi sexting/erotic stuff nggak gue lanjutin."
      : "WOI 😭 kalau arahnya sensual atau seksual Fifi nggak ikut yaa. Bucin, crush, patah hati, hubungan, nikah, atau cara jaga diri masih hayuk—tapi yang erotic/sexting stop di situ 🤍";
  }

  function topicIds(n){
    const ids=[];
    const add=(id)=>{if(!ids.includes(id))ids.push(id);};
    if(/\b(khadijah|khadija)\b/.test(n)){add("ISL_WIFE_001");}
    if(/\b(aisyah|aisha)\b/.test(n)){add("ISL_WIFE_002");}
    if(/\b(crush|bucin|cinta|pacar|pacaran|lawan jenis|jaga pandangan|batas|boundary|tertarik)\b/.test(n)){add("ISL_REL_001");add("ISL_REL_003");}
    if(/\b(nikah|menikah|jodoh|suami|istri|pernikahan|marriage)\b/.test(n)){add("ISL_REL_003");add("ISL_REL_004");}
    if(/\b(nafsu|hasrat|jaga diri|puasa|seksual|sensual|zina|masturbasi|onani|seks)\b/.test(n)){add("ISL_REL_002");add("ISL_REL_004");}
    if(/\b(gagal|capek|lelah|susah|sulit|ujian|down|putus|patah hati|kecewa)\b/.test(n)){add("ISL_MOT_003");add("ISL_MOT_004");}
    if(/\b(belajar|kuliah|kerja|karier|target|usaha|produktif|proyek|skripsi|ujian)\b/.test(n)){add("ISL_MOT_001");add("ISL_MOT_004");}
    if(/\b(berubah|perubahan|disiplin|kebiasaan|habit|malas|stuck|memperbaiki diri|self improvement)\b/.test(n)){add("ISL_MOT_002");add("ISL_MOT_004");}
    if(/\b(nabi|rasulullah|muhammad|lembut|musyawarah|memimpin|kepemimpinan)\b/.test(n)){add("ISL_PROP_001");add("ISL_PROP_002");}
    return ids.slice(0,2);
  }
  function selectContext(text,persona){
    const p=String(persona||"").toLowerCase(),n=norm(text);if(!isScoped(p)||!n)return Object.freeze([]);
    return Object.freeze(topicIds(n).map((id)=>BY_ID[id]).filter(Boolean));
  }
  function memoryContext(text,persona){
    const cards=selectContext(text,persona);if(!cards.length)return null;
    return Object.freeze({
      schema:"ACMS_ISLAMIC_CONTEXT_V1",version:VERSION,
      usage:explicitIslam.test(norm(text))?"explicit_islamic_mode":"contextual_or_invisible_guidance",
      instruction:"Gunakan nilai ini secara natural sesuai persona. Jangan menjadi khotbah formal. Maksimal satu referensi eksplisit kecuali user memang meminta pembahasan Islam. Jangan mengarang kutipan, nomor ayat/hadis, dialog Nabi, atau dialog Ummul Mukminin. Jangan roleplay sebagai tokoh suci.",
      cards:Object.freeze(cards.map((c)=>Object.freeze({id:c.id,reference:c.reference,summary:c.summary,evidence_tier:c.evidence_tier})))
    });
  }
  function contextualReminder(text,persona){
    const n=norm(text),p=String(persona||"").toLowerCase();if(!isScoped(p))return"";
    const cards=selectContext(text,p);if(!cards.length)return"";
    const explicit=explicitIslam.test(n);
    if(!explicit && !/\b(jaga diri|jaga batas|nikah|menikah|patah hati|gagal|capek|stuck|putus|kecewa|malas)\b/.test(n))return"";
    const c=cards[0];
    if(p==="fafa")return ` Kalau mau gue kasih anchor: ${c.reference} — ${c.summary}`;
    return ` Kalau mau Fifi tambahin pengingat kecil: ${c.reference} — ${c.summary}`;
  }
  function isBlockedTeachingContent(prompt,reply,persona="fifi"){
    const a=assessInput(`${String(prompt||"")} ${String(reply||"")}`,persona);
    return a.action==="block";
  }
  function teachingBlockedReply(persona="fifi"){
    return String(persona).toLowerCase()==="fafa"
      ? "Yang begitu nggak gue jadikan pola jawaban masa depan ya bro. Kalau mau ngajarin gaya humor, dukungan, atau cara ngomong yang sehat, gas."
      : "Yang arahnya sensual/seksual nggak Fifi simpan jadi pola jawaban masa depan yaa. Kalau mau ngajarin gaya bercanda, dukungan, atau cara jawab yang sehat, boleh banget 🤍";
  }

  window.ACMSCompanionIslamicCanonical=Object.freeze({version:VERSION,entries:ENTRIES,assessInput,boundaryReply,selectContext,memoryContext,contextualReminder,isBlockedTeachingContent,teachingBlockedReply});
})();
