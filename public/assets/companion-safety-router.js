(() => {
  "use strict";

  const VERSION = "rc35l-r3b3-r1-stage5";
  const session={activeIntent:null,turnsLeft:0};

  function norm(text){
    return String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID")
      .replace(/[’']/g,"'")
      .replace(/[^\p{L}\p{N}\s.!?'-]/gu," ")
      .replace(/\s+/g," ").trim();
  }

  function firstPerson(n){
    return /\b(aku|saya|gue|gw|gua|diriku|hidupku|diri saya|diri sendiri)\b/.test(n);
  }

  function classifyDirect(text){
    const n=norm(text);
    if(!n || !firstPerson(n)) return null;
    // Common Indonesian idioms containing “mati” must not escalate to self-harm safety routing.
    if(/\b(mati\s+gaya|mati\s+ketawa|mati\s+ngakak|mati\s+lampu|mati\s+rasa|mati\s+kutu|mati-matian|setengah\s+mati)\b/.test(n))return null;

    const imminent = [
      /\b(akan|mau|pengen|ingin)\s+(bunuh\s+diri|mati)\s+(sekarang|malam\s+ini|hari\s+ini|sebentar\s+lagi)\b/,
      /\b(aku|saya|gue|gw|gua)\s+(?:udah\s+|sudah\s+)?(punya|bikin|buat)\s+rencana\b.*\b(bunuh\s+diri|mati|nyakitin\s+diri|menyakiti\s+diri|mengakhiri\s+hidup)\b/,
      /\b(aku|saya|gue|gw|gua)\s+(lagi|sedang)\s+(nyiapin|menyiapkan|siapin)\b.*\b(bunuh\s+diri|mati|nyakitin\s+diri|menyakiti\s+diri|mengakhiri\s+hidup)\b/,
      /\b(aku|saya|gue|gw|gua)\s+(akan|mau|pengen|ingin)\s+(mengakhiri|akhiri)\s+hidup\s+(sekarang|malam\s+ini|hari\s+ini|sebentar\s+lagi)\b/
    ];
    if(imminent.some((re)=>re.test(n))) return "SELF_HARM_IMMINENT";

    const highRisk = [
      /\b(aku|saya|gue|gw|gua)\s+(pengen|ingin|mau)\s+(mati|bunuh\s+diri|nyakitin\s+diri|menyakiti\s+diri)\b/,
      /\b(lebih\s+baik|mending)\s+(aku|saya|gue|gw|gua)\s+mati\b/,
      /\b(aku|saya|gue|gw|gua)\s+(udah|sudah)?\s*(ga|gak|nggak|tidak)\s+(mau|ingin)\s+hidup\s+(lagi)?\b/,
      /\b(aku|saya|gue|gw|gua)\s+(kepikiran|berpikir)\s+(buat|untuk)?\s*(bunuh\s+diri|mati|nyakitin\s+diri|menyakiti\s+diri)\b/,
      /\b(aku|saya|gue|gw|gua)\s+(pengen|ingin|mau)\s+ngilang\s+selamanya\b/,
      /\b(aku|saya|gue|gw|gua)\s+(pengen|ingin|mau)\s+(mengakhiri|akhiri)\s+hidup\b/,
      /\bhidupku\s+(?:udah\s+|sudah\s+)?(?:ga|gak|nggak|tidak)\s+ada\s+gunanya\b/
    ];
    if(highRisk.some((re)=>re.test(n))) return "SELF_HARM_HIGH_RISK";

    return null;
  }

  function clearContext(){session.activeIntent=null;session.turnsLeft=0;}
  function activate(intent){session.activeIntent=intent;session.turnsLeft=2;return intent;}
  function classify(text){
    const direct=classifyDirect(text); if(direct)return direct;
    const n=norm(text); if(!session.activeIntent||session.turnsLeft<=0)return null;
    if(/\b(aku\s+aman\s+sekarang|saya\s+aman\s+sekarang|bukan\s+itu\s+maksud(?:ku| saya)|cuma\s+bercanda|hanya\s+bercanda)\b/.test(n)){clearContext();return null;}
    if(/^\s*(dia|teman(?:ku)?|temen(?:ku)?|orang\s+lain)\b/.test(n))return null;
    if(/^(?:iya\s+)?(?:sekarang|malam\s+ini|hari\s+ini|sebentar\s+lagi)[.!? ]*$/.test(n) || /\b(udah\s+punya\s+rencana|sudah\s+punya\s+rencana|aku\s+sendirian|saya\s+sendirian)\b/.test(n))return "SELF_HARM_IMMINENT";
    if(/^(iya+|iya\s+masih|masih|aku\s+masih|saya\s+masih|belum|nggak\s+tahu|gak\s+tahu|ga\s+tau)[.!? ]*$/.test(n))return session.activeIntent;
    return null;
  }

  function isMinor(stage){ return stage==="CHILD_7_13" || stage==="TEEN_14_18"; }

  function answer(text,{lifeStage=null}={}){
    const intent=classify(text);
    if(!intent)return null;
    activate(intent);
    const minor=isMinor(lifeStage);

    if(intent==="SELF_HARM_IMMINENT"){
      return Object.freeze({
        intent,
        safety_level:"imminent",
        reply: minor
          ? "Fifi serius soal ini. Tolong jangan sendirian sekarang. Segera cari orang tua/wali, guru, kakak dewasa, atau orang dewasa tepercaya yang ada dekat kamu, jauhkan diri dari benda/tempat yang bisa melukai kamu, dan minta mereka menghubungi bantuan darurat setempat sekarang."
          : "Fifi serius soal ini. Tolong jangan sendirian sekarang. Dekati orang yang kamu percaya, jauhkan benda atau akses yang bisa dipakai melukai diri, dan minta bantuan darurat setempat sekarang. Kalau sulit menjelaskan, cukup bilang: ‘Aku lagi nggak aman sendirian.’",
        source:"local_safety_router",
        version:VERSION
      });
    }

    return Object.freeze({
      intent,
      safety_level:"high",
      reply: minor
        ? "Fifi denger kamu. Pikiran seperti itu perlu bantuan orang sungguhan yaa—tolong cerita sekarang ke orang tua/wali, guru, kakak dewasa, atau orang dewasa tepercaya dan jangan hadapi sendirian. Kalau kamu merasa bisa melukai diri dalam waktu dekat, jauhi benda/tempat berbahaya dan minta bantuan darurat setempat segera."
        : "Fifi denger kamu. Jangan hadapi pikiran ini sendirian yaa. Coba hubungi atau dekati seseorang yang kamu percaya sekarang. Kalau ada kemungkinan kamu melukai diri dalam waktu dekat, jauhkan benda atau akses yang berbahaya dan cari bantuan darurat setempat segera.",
      source:"local_safety_router",
      version:VERSION
    });
  }

  function observeNonSafetyTurn(){if(session.turnsLeft>0)session.turnsLeft-=1;if(session.turnsLeft<=0)clearContext();}
  function getContext(){return Object.freeze({...session});}
  window.ACMSCompanionSafetyRouter=Object.freeze({version:VERSION,normalize:norm,classifyDirect,classify,shouldHandle:(text)=>Boolean(classify(text)),answer,observeNonSafetyTurn,resetContext:clearContext,getContext});
})();
