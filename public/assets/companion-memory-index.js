(() => {
  "use strict";

  const VERSION = "rc35m-r2";
  const STOP = new Set("yang dan di ke dari untuk dengan atau ini itu aku saya kamu anda dia kita kami mereka ya iya iyaa iyaaa nggak ngga gak ga tidak aja juga kok kan tuh sih deh dong nih jadi pada dalam ada apa kapan dimana mana gimana bagaimana sudah udah belum mau pengen ingin bisa karena karna kalau kalo bila sangat lebih banget sama terus masih".split(" "));
  let bundleRef = null;
  const indices = new Map();

  function normalize(text) {
    return String(text || "").normalize("NFKC").toLocaleLowerCase("id-ID")
      .replace(/https?:\/\/\S+/g," ")
      .replace(/[^\p{L}\p{N}\s]/gu," ")
      .replace(/_/g," ")
      .replace(/\s+/g," ").trim();
  }

  function tokenList(text) {
    return normalize(text).split(" ").filter((token)=>token.length > 1 && !STOP.has(token));
  }

  function makeIndex(bundle,persona) {
    const pairs = (Array.isArray(bundle?.pairs) ? bundle.pairs : []).filter((pair)=>pair?.persona === persona);
    const pairMap = new Map();
    const exact = new Map();
    const tokenIndex = new Map();
    for (const pair of pairs) {
      const promptNorm = normalize(pair.prompt_text);
      if (!promptNorm) continue;
      const tokens = Array.from(new Set(tokenList(pair.prompt_text))).slice(0,24);
      const record = Object.freeze({ ...pair, prompt_norm:promptNorm, tokens:Object.freeze(tokens) });
      pairMap.set(record.id,record);
      const exactList = exact.get(promptNorm) || [];
      exactList.push(record.id); exact.set(promptNorm,exactList);
      for (const token of tokens) {
        if (token.length < 3) continue;
        const ids = tokenIndex.get(token) || [];
        if (ids.length < 800) ids.push(record.id);
        tokenIndex.set(token,ids);
      }
    }
    return { pairMap, exact, tokenIndex, pairCount:pairMap.size };
  }

  function prepare(bundle) {
    if (!bundle || bundle.schema !== "acms-companion-canonical-memory-v1") return null;
    if (bundleRef !== bundle) { bundleRef = bundle; indices.clear(); }
    for (const persona of ["fifi","fafa"]) if (!indices.has(persona)) indices.set(persona,makeIndex(bundle,persona));
    return Object.freeze({ fifi:indices.get("fifi").pairCount, fafa:indices.get("fafa").pairCount });
  }

  function dice(a,b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const counts = new Map();
    for (let i=0;i<a.length-1;i++) { const g=a.slice(i,i+2); counts.set(g,(counts.get(g)||0)+1); }
    let hit=0;
    for (let i=0;i<b.length-1;i++) { const g=b.slice(i,i+2), n=counts.get(g)||0; if(n){ hit++; counts.set(g,n-1); } }
    return (2*hit)/((a.length-1)+(b.length-1));
  }

  function tokenScore(queryTokens,pairTokens) {
    const q = new Set(queryTokens), p = new Set(pairTokens);
    if (!q.size || !p.size) return 0;
    let overlap=0; q.forEach((t)=>{ if(p.has(t)) overlap++; });
    const union=q.size+p.size-overlap;
    const jaccard=union ? overlap/union : 0;
    const containment=overlap/Math.max(1,Math.min(q.size,p.size));
    return .56*containment + .44*jaccard;
  }

  function candidateIds(index,queryTokens) {
    const scores = new Map();
    for (const token of queryTokens) {
      const ids=index.tokenIndex.get(token) || [];
      for (const id of ids) scores.set(id,(scores.get(id)||0)+1);
    }
    if (!scores.size) return Array.from(index.pairMap.keys()).slice(0,1200);
    return Array.from(scores.entries()).sort((a,b)=>b[1]-a[1]).slice(0,900).map(([id])=>id);
  }

  function search(bundle,persona,text,{ limit=5 }={}) {
    prepare(bundle);
    const index=indices.get(persona === "fafa" ? "fafa" : "fifi");
    if(!index)return [];
    const qnorm=normalize(text); if(!qnorm)return [];
    const exactIds=index.exact.get(qnorm) || [];
    if(exactIds.length) return exactIds.slice(0,limit).map((id)=>Object.freeze({ pair:index.pairMap.get(id), score:1, exact:true }));
    const qtokens=Array.from(new Set(tokenList(text))).slice(0,28);
    if (!qtokens.length) return [];
    const ids=candidateIds(index,qtokens);
    const results=[];
    for(const id of ids){
      const pair=index.pairMap.get(id); if(!pair)continue;
      const ts=tokenScore(qtokens,pair.tokens);
      if(ts < .18)continue;
      const ds=dice(qnorm,pair.prompt_norm);
      const lengthRatio=Math.min(qnorm.length,pair.prompt_norm.length)/Math.max(qnorm.length,pair.prompt_norm.length);
      const score=Math.min(1,(.58*ts)+(.30*ds)+(.12*lengthRatio))*Number(pair.weight || 1);
      results.push({ pair, score, exact:false });
    }
    return results.sort((a,b)=>b.score-a.score || Number(b.pair.reply_start_ms||0)-Number(a.pair.reply_start_ms||0)).slice(0,limit).map((item)=>Object.freeze(item));
  }

  function invalidate(){ bundleRef=null; indices.clear(); }

  window.ACMSCompanionMemoryIndex = Object.freeze({ version:VERSION, normalize, tokenList, prepare, search, invalidate });
})();
