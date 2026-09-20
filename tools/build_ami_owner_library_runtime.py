from pathlib import Path
import json, math, hashlib, unicodedata, re, shutil, collections, os

WORK = Path('/mnt/data/ami_owner_library_runtime_001a_work')
OUT = WORK / 'public/assets/ami-owner-library-v1'
ROOTS = [Path(f'/mnt/data/AMI_OWNER_LIBRARY_JSON_00{i}_2026-08-23') for i in range(1,8)]
SHARD_PAGES = 12
BUCKETS = 64

if OUT.exists(): shutil.rmtree(OUT)
(OUT/'terms').mkdir(parents=True)
(OUT/'shards').mkdir(parents=True)

STOP = set('''yang dan di ke dari untuk pada apa itu ini saya aku kamu ami dokter bagaimana kenapa mengapa apakah berapa dengan atau jadi bisa boleh tentang tolong jelaskan jelasin dong ya kalau kalo terus lalu tadi tersebut dia hal mana buku sumber rujukan referensi pustaka the and for from with into onto over under between among this that these those are is was were be been being of to in on at by as an a or not no yes do does did can could should would may might will shall have has had having patient patients clinical medical medicine disease diseases system systems chapter table figure figures page pages using use used based et al serta sebagai dalam karena agar yaitu yakni adalah ialah juga dapat akan telah sudah belum lebih kurang antara terhadap menurut oleh suatu satu dua tiga bagian bab gambar tabel halaman hasil tujuan metode pembahasan kesimpulan daftar pustaka introduction summary review overview'''.split())
TOKEN_RE = re.compile(r'[a-z0-9]+')


def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()

def norm(s):
    s=unicodedata.normalize('NFKD',str(s or ''))
    s=''.join(c for c in s if not unicodedata.combining(c)).lower()
    return ' '.join(TOKEN_RE.findall(s))

def toks(s):
    out=[]
    for t in TOKEN_RE.findall(norm(s)):
        if len(t)<3 or t in STOP or t.isdigit(): continue
        out.append(t)
    return out

def fnv_bucket(token):
    h=2166136261
    for b in token.encode('utf-8'):
        h ^= b
        h = (h * 16777619) & 0xffffffff
    return h % BUCKETS

def classify_type(rec, src):
    raw=str(rec.get('source_type') or src.get('source_type') or '').lower()
    title=(str(rec.get('title') or src.get('title') or '')+' '+str(rec.get('original_filename') or src.get('original_filename') or '')).lower()
    if 'atlas' in raw or 'atlas' in title: return 'atlas'
    if 'lecture' in raw or 'course_material' in raw or 'lecture' in title or 'kuliah' in title or 'praktikum' in title or 'upnvj' in str(rec.get('source_id','')).lower(): return 'lecture'
    if any(x in raw for x in ['textbook','handbook','book']) or any(x in title for x in ['buku ajar','handbook','clinical medicine','hematology','immunology','pathophysiology','parasitology','aging and chronic']): return 'textbook'
    if any(x in raw for x in ['guideline','schedule','algorithm','regulation','consensus']) or any(x in title for x in ['pedoman','panduan praktik','konsensus','jadwal imunisasi','resusitasi neonatus']): return 'guideline'
    if 'journal' in raw or 'article' in raw or 'jurnal' in title: return 'article'
    if 'forensic' in raw: return 'textbook'
    return 'reference'

def citation_base(rec, src):
    title=str(rec.get('title') or src.get('title') or rec.get('source_id') or '').strip()
    edition=rec.get('edition') if rec.get('edition') is not None else src.get('edition')
    year=rec.get('year') if rec.get('year') is not None else src.get('year')
    publisher=rec.get('publisher') or src.get('publisher') or rec.get('institution') or src.get('institution')
    bits=[title]
    if edition: bits.append(str(edition))
    if year: bits.append(f'({year})')
    if publisher: bits.append(str(publisher))
    return ', '.join(bits)

def load_registry(root):
    d=json.loads((root/'source_registry.json').read_text(encoding='utf-8'))
    return d.get('sources',[]) if isinstance(d,dict) else d

def resolve_source_json(root, rec):
    rel=rec.get('json_file') or rec.get('json_path')
    if not rel: raise RuntimeError(f'no json path for {rec.get("source_id")}')
    return root/rel

sources=[]
postings=collections.defaultdict(lambda: collections.defaultdict(int)) # token -> (source,shard) tf via encoded key
lib_stats=[]
page_total=0;text_total=0;visual_total=0
seen_hash=set()

for lib_no,root in enumerate(ROOTS,1):
    registry=load_registry(root)
    lib_pages=0;lib_text=0
    z=Path(str(root)+'.zip')
    for rec in registry:
        h=rec.get('original_sha256')
        if h and h in seen_hash: continue
        if h: seen_hash.add(h)
        sp=resolve_source_json(root,rec)
        data=json.loads(sp.read_text(encoding='utf-8'))
        src=data.get('source',{})
        pages=data.get('pages',[]) if isinstance(data.get('pages'),list) else []
        source_index=len(sources)
        source_id=str(rec.get('source_id') or src.get('source_id'))
        runtime_type=classify_type(rec,src)
        base_citation=citation_base(rec,src)
        age_note=src.get('age_note') or rec.get('age_note') or src.get('version_note') or rec.get('version_note')
        legal_status=src.get('legal_status') or rec.get('legal_status')
        source_meta={
            'i':source_index,
            'source_id':source_id,
            'source_type':runtime_type,
            'title':str(rec.get('title') or src.get('title') or source_id),
            'year':rec.get('year') if rec.get('year') is not None else src.get('year'),
            'edition':rec.get('edition') if rec.get('edition') is not None else src.get('edition'),
            'publisher':rec.get('publisher') or src.get('publisher') or rec.get('institution') or src.get('institution'),
            'public_citation_base':base_citation,
            'public_citation_style':'explicit',
            'library_id':f'AMI_OWNER_LIBRARY_JSON_00{lib_no}',
            'original_sha256':h or src.get('original_sha256'),
            'page_records':len(pages),
            'text_pages':sum(1 for p in pages if str(p.get('text') or '').strip()),
            'visual_pending_pages':sum(1 for p in pages if p.get('needs_visual_extraction') is True or not str(p.get('text') or '').strip()),
            'age_note':str(age_note)[:600] if age_note else None,
            'legal_status':str(legal_status)[:120] if legal_status else None,
            'shards':[]
        }
        # title tokens for direct source-name matching in client
        source_meta['title_tokens']=sorted(set(toks(' '.join([source_meta['title'], str(source_meta.get('publisher') or ''), source_id.replace('_',' ')]))))[:120]
        # shard pages, preserve original page text exactly as source JSON
        for shard_no,start in enumerate(range(0,len(pages),SHARD_PAGES)):
            chunk=pages[start:start+SHARD_PAGES]
            out_pages=[]
            tf=collections.Counter()
            for p in chunk:
                text=p.get('text') if isinstance(p.get('text'),str) else None
                if text:
                    tf.update(toks(text))
                    text_total+=len(text);lib_text+=len(text)
                page_total+=1;lib_pages+=1
                if p.get('needs_visual_extraction') is True or not (text and text.strip()): visual_total+=1
                out_pages.append({
                    'pdf_page':p.get('pdf_page'),
                    **({'printed_page':p.get('printed_page')} if p.get('printed_page') is not None else {}),
                    'needs_visual_extraction':bool(p.get('needs_visual_extraction')),
                    'text':text
                })
            shard_id=f'{shard_no:04d}'
            rel=f'shards/s{source_index:03d}/{shard_id}.json'
            dest=OUT/rel
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(json.dumps({'source_index':source_index,'source_id':source_id,'shard_id':shard_no,'pages':out_pages},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
            source_meta['shards'].append({'id':shard_no,'path':rel,'first_page':out_pages[0].get('pdf_page') if out_pages else None,'last_page':out_pages[-1].get('pdf_page') if out_pages else None})
            for token,c in tf.items():
                postings[token][(source_index,shard_no)] += c
        sources.append(source_meta)
    lib_stats.append({
        'library_id':f'AMI_OWNER_LIBRARY_JSON_00{lib_no}',
        'source_count':sum(1 for s in sources if s['library_id']==f'AMI_OWNER_LIBRARY_JSON_00{lib_no}'),
        'page_records':lib_pages,
        'text_chars':lib_text,
        'zip_sha256':sha256(z) if z.exists() else None
    })

# Add title tokens as small synthetic boosts to first two shards so exact source/topic title is retrievable.
for s in sources:
    for token in s['title_tokens']:
        for sh in s['shards'][:2]: postings[token][(s['i'],sh['id'])] += 3

# Build IDF-weighted bucket files.
doc_count=sum(len(s['shards']) for s in sources)
buckets=[{} for _ in range(BUCKETS)]
for token,post in postings.items():
    df=len(post)
    idf=math.log((doc_count+1)/(df+1))+1.0
    # Prevent giant generic posting lists from dominating; still preserve them.
    plist=[[si,sh,int(tf)] for (si,sh),tf in sorted(post.items())]
    buckets[fnv_bucket(token)][token]={'i':round(idf,4),'p':plist}
for b,obj in enumerate(buckets):
    (OUT/'terms'/f'b{b:02d}.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

manifest={
    'version':'ami-owner-library-runtime-001a',
    'generated_at':'2026-08-23',
    'parent_baseline':'AI_PROVIDER_OBSERVABILITY_001E_R1',
    'source_bound':True,
    'no_source_no_claim':True,
    'derived_from':['AMI_OWNER_LIBRARY_JSON_001','AMI_OWNER_LIBRARY_JSON_002','AMI_OWNER_LIBRARY_JSON_003','AMI_OWNER_LIBRARY_JSON_004','AMI_OWNER_LIBRARY_JSON_005','AMI_OWNER_LIBRARY_JSON_006','AMI_OWNER_LIBRARY_JSON_007'],
    'source_count':len(sources),
    'page_records':page_total,
    'text_chars':text_total,
    'visual_pending_pages':visual_total,
    'shard_pages':SHARD_PAGES,
    'term_bucket_count':BUCKETS,
    'source_libraries':lib_stats,
    'runtime_policy':{
        'full_source_text_loaded_on_demand':True,
        'initial_load_manifest_only':True,
        'page_text_verbatim_from_canonical_json':True,
        'visual_only_content_not_claimed_as_text':True,
        'page_level_citation_required':True,
        'old_clinical_guideline_requires_current_verification':True,
        'old_legal_forensic_reference_requires_current_verification':True
    },
    'sources':sources
}
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

integrity={
    'version':'ami-owner-library-runtime-001a-integrity',
    'source_count':len(sources),'page_records':page_total,'text_chars':text_total,'visual_pending_pages':visual_total,
    'manifest_sha256':sha256(OUT/'manifest.json'),
    'term_bucket_sha256':{f'b{b:02d}':sha256(OUT/'terms'/f'b{b:02d}.json') for b in range(BUCKETS)},
    'source_libraries':lib_stats
}
(OUT/'integrity.json').write_text(json.dumps(integrity,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'sources':len(sources),'pages':page_total,'text_chars':text_total,'visual_pending':visual_total,'shards':doc_count,'assets':sum(1 for _ in OUT.rglob('*') if _.is_file()),'manifest_bytes':(OUT/'manifest.json').stat().st_size,'runtime_bytes':sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())},indent=2))
