from pathlib import Path
import json, math, hashlib, unicodedata, re, collections, shutil, os

WORK = Path('/mnt/data/acms_ami_lib_011_work')
OUT = WORK / 'public/assets/ami-owner-library-v1'
NEW_LIBS = [
    ('AMI_OWNER_LIBRARY_JSON_008', Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_008_2026-08-25'), Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_008_2026-08-25.zip')),
    ('AMI_OWNER_LIBRARY_JSON_009', Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_009_ADAM1_2026-08-25'), Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_009_ADAM1_2026-08-25.zip')),
    ('AMI_OWNER_LIBRARY_JSON_010', Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_010_ADAM2_2026-08-25'), Path('/mnt/data/AMI_OWNER_LIBRARY_JSON_010_ADAM2_2026-08-25.zip')),
]
SHARD_UNITS = 12
BUCKETS = 64

STOP = set('''yang dan di ke dari untuk pada apa itu ini saya aku kamu ami dokter bagaimana kenapa mengapa apakah berapa dengan atau jadi bisa boleh tentang tolong jelaskan jelasin dong ya kalau kalo terus lalu tadi tersebut dia hal mana buku sumber rujukan referensi pustaka the and for from with into onto over under between among this that these those are is was were be been being of to in on at by as an a or not no yes do does did can could should would may might will shall have has had having patient patients clinical medical medicine disease diseases system systems chapter table figure figures page pages using use used based et al serta sebagai dalam karena agar yaitu yakni adalah ialah juga dapat akan telah sudah belum lebih kurang antara terhadap menurut oleh suatu satu dua tiga bagian bab gambar tabel halaman hasil tujuan metode pembahasan kesimpulan daftar pustaka introduction summary review overview'''.split())
TOKEN_RE = re.compile(r'[a-z0-9]+')

def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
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
        h ^= b; h=(h*16777619)&0xffffffff
    return h % BUCKETS

def load_registry(root):
    d=json.loads((root/'source_registry.json').read_text(encoding='utf-8'))
    return d.get('sources',[]) if isinstance(d,dict) else d

def resolve_source_json(root,rec):
    rel=rec.get('json_file') or rec.get('json_path')
    return root/rel if rel else None

def infer_type(rec,src):
    raw=' '.join(str(x or '') for x in [rec.get('source_type'),rec.get('source_class'),rec.get('category'),src.get('source_type'),src.get('source_class'),src.get('category')]).lower()
    title=' '.join(str(x or '') for x in [rec.get('title'),src.get('title'),rec.get('original_path'),rec.get('relative_path'),src.get('original_path'),src.get('original_filename')]).lower()
    if 'atlas' in raw or 'atlas' in title: return 'atlas'
    if 'lecture' in raw or 'teaching_slide' in raw or 'lecture_notes' in raw or 'kuliah' in title or 'praktikum' in title: return 'lecture'
    if 'textbook' in raw or 'handbook' in raw or 'book' in raw or 'buku ajar' in title or 'pocket guide' in title: return 'textbook'
    if 'guideline' in raw or 'consensus' in raw or 'official' in raw or 'regulation' in raw or 'pedoman' in title or 'konsensus' in title or 'ppk' in title: return 'guideline'
    if 'journal' in raw or 'article' in raw: return 'article'
    return 'reference'

def source_title(rec,src):
    val=rec.get('title') or src.get('title')
    if val: return str(val).strip()
    path=rec.get('original_path') or rec.get('relative_path') or src.get('original_path') or src.get('original_filename') or rec.get('source_id') or src.get('source_id') or 'Source'
    name=Path(str(path)).name
    name=re.sub(r'\.(pdf|docx?|pptx?|xlsx?|txt|jpe?g|png|webp)_?$','',name,flags=re.I)
    return re.sub(r'[_]+',' ',name).strip()

def citation_base(rec,src):
    title=source_title(rec,src)
    edition=rec.get('edition') if rec.get('edition') is not None else src.get('edition')
    year=rec.get('year') if rec.get('year') is not None else (src.get('year') if src.get('year') is not None else src.get('year_inferred'))
    publisher=rec.get('publisher') or src.get('publisher') or rec.get('institution') or src.get('institution')
    bits=[title]
    if edition: bits.append(str(edition))
    if year: bits.append(f'({year})')
    if publisher: bits.append(str(publisher))
    return ', '.join(bits)

def normalize_unit(u):
    text=u.get('text') if isinstance(u.get('text'),str) else None
    locator={}
    if isinstance(u.get('locator'),dict):
        locator=dict(u['locator'])
    else:
        typ=u.get('locator_type') or ('pdf_page' if u.get('pdf_page') is not None else 'unit')
        locator={'type':typ}
        for key in ['pdf_page','printed_page','paragraph','table','slide','sheet']:
            if u.get(key) is not None: locator[key]=u.get(key)
        if u.get('printed_page_mapping_method') is not None: locator['page_mapping_method']=u.get('printed_page_mapping_method')
        if u.get('printed_page_mapping_confidence') is not None: locator['page_mapping_confidence']=u.get('printed_page_mapping_confidence')
    typ=str(locator.get('type') or 'unit')
    # Stable local key for dedupe/citation. Never invent book pagination.
    if typ=='pdf_page': local=f"pdf:{locator.get('pdf_page')}"
    elif typ=='slide': local=f"slide:{locator.get('slide')}"
    elif typ in ('docx_paragraph','doc_paragraph','legacy_doc_paragraph'): local=f"paragraph:{locator.get('paragraph')}"
    elif typ=='docx_table': local=f"table:{locator.get('table')}"
    elif typ=='xlsx_sheet': local=f"sheet:{locator.get('sheet')}"
    elif typ=='image_file': local='image:1'
    elif typ=='text_file': local='text:1'
    else: local=f"unit:{hashlib.sha256(json.dumps(locator,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:12]}"
    out={
        'locator_type':typ,
        'locator_key':local,
        'needs_visual_extraction':bool(u.get('needs_visual_extraction')),
        'text':text
    }
    for key in ['pdf_page','printed_page','embedded_pdf_label','page_mapping_method','page_mapping_confidence','citation_rule','slide','paragraph','table','sheet']:
        if locator.get(key) is not None: out[key]=locator.get(key)
    # 008 stores printed mapping fields outside locator.
    if out.get('printed_page') is None and u.get('printed_page') is not None: out['printed_page']=u.get('printed_page')
    if out.get('page_mapping_method') is None and u.get('printed_page_mapping_method') is not None: out['page_mapping_method']=u.get('printed_page_mapping_method')
    if out.get('page_mapping_confidence') is None and u.get('printed_page_mapping_confidence') is not None: out['page_mapping_confidence']=u.get('printed_page_mapping_confidence')
    if u.get('outline_path') is not None: out['outline_path']=u.get('outline_path')
    return out

manifest=json.loads((OUT/'manifest.json').read_text(encoding='utf-8'))
existing_sources=manifest['sources']
seen_hash={s.get('original_sha256') for s in existing_sources if s.get('original_sha256')}
start_source_count=len(existing_sources)
old_shard_count=sum(len(s.get('shards') or []) for s in existing_sources)

# New postings only; existing term files are merged later.
new_postings=[collections.defaultdict(collections.Counter) for _ in range(BUCKETS)]
new_lib_stats=[]
added_sources=[]
new_page_total=new_text_total=new_visual_total=0
skipped_duplicates=[]

for library_id,root,zpath in NEW_LIBS:
    registry=load_registry(root)
    lib_sources=lib_units=lib_text=lib_visual=0
    for rec in registry:
        sp=resolve_source_json(root,rec)
        if not sp or not sp.exists():
            continue
        h=rec.get('original_sha256') or rec.get('sha256')
        if h and h in seen_hash:
            skipped_duplicates.append({'library_id':library_id,'source_id':rec.get('source_id'),'original_sha256':h})
            continue
        if h: seen_hash.add(h)
        data=json.loads(sp.read_text(encoding='utf-8'))
        src=data.get('source') or {}
        raw_units=data.get('pages') if isinstance(data.get('pages'),list) else data.get('units') if isinstance(data.get('units'),list) else []
        units=[normalize_unit(u) for u in raw_units]
        si=len(existing_sources)
        source_id=str(rec.get('source_id') or src.get('source_id') or f'{library_id}_S{si}')
        runtime_type=infer_type(rec,src)
        title=source_title(rec,src)
        year=rec.get('year') if rec.get('year') is not None else (src.get('year') if src.get('year') is not None else src.get('year_inferred'))
        edition=rec.get('edition') if rec.get('edition') is not None else src.get('edition')
        publisher=rec.get('publisher') or src.get('publisher') or rec.get('institution') or src.get('institution')
        date_sensitive=bool(rec.get('date_sensitive') or src.get('date_sensitive'))
        original_path=rec.get('original_path') or rec.get('relative_path') or src.get('original_path') or src.get('original_relative_path')
        domain=rec.get('domain') or src.get('domain')
        authority_tier=rec.get('authority_tier') or src.get('authority_tier')
        source_class=rec.get('source_class') or src.get('source_class') or rec.get('category') or src.get('category')
        legal_status='historical_legal_reference' if ('forensik' in str(original_path or '').lower() or 'health_law' in str(source_class or '').lower()) else None
        meta={
            'i':si,'source_id':source_id,'source_type':runtime_type,'title':title,'year':year,'edition':edition,'publisher':publisher,
            'public_citation_base':citation_base(rec,src),'public_citation_style':'explicit','library_id':library_id,
            'original_sha256':h or src.get('original_sha256'),'page_records':len(units),
            'text_pages':sum(1 for u in units if str(u.get('text') or '').strip()),
            'visual_pending_pages':sum(1 for u in units if u.get('needs_visual_extraction') is True or not str(u.get('text') or '').strip()),
            'age_note':None,'legal_status':legal_status,'date_sensitive':date_sensitive,
            'authority_tier':authority_tier,'source_class':source_class,'domain':domain,'original_path':original_path,
            'locator_policy':'verified_printed_page_first_else_explicit_technical_locator','shards':[]
        }
        meta['title_tokens']=sorted(set(toks(' '.join([title,str(publisher or ''),source_id.replace('_',' '),str(domain or '')]))))[:120]
        for shard_no,start in enumerate(range(0,len(units),SHARD_UNITS)):
            chunk=units[start:start+SHARD_UNITS]
            tf=collections.Counter()
            for u in chunk:
                text=u.get('text') if isinstance(u.get('text'),str) else None
                if text:
                    tf.update(toks(text)); new_text_total+=len(text); lib_text+=len(text)
                new_page_total+=1;lib_units+=1
                if u.get('needs_visual_extraction') is True or not (text and text.strip()): new_visual_total+=1;lib_visual+=1
            rel=f'shards/s{si:03d}/{shard_no:04d}.json'
            dest=OUT/rel;dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(json.dumps({'source_index':si,'source_id':source_id,'shard_id':shard_no,'pages':chunk},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
            first=chunk[0].get('locator_key') if chunk else None; last=chunk[-1].get('locator_key') if chunk else None
            meta['shards'].append({'id':shard_no,'path':rel,'first_locator':first,'last_locator':last})
            for token,c in tf.items(): new_postings[fnv_bucket(token)][token][(si,shard_no)] += c
        # Title token boost to first two shards.
        for token in meta['title_tokens']:
            for sh in meta['shards'][:2]: new_postings[fnv_bucket(token)][token][(si,sh['id'])] += 3
        existing_sources.append(meta);added_sources.append(meta);lib_sources+=1
    new_lib_stats.append({'library_id':library_id,'source_count':lib_sources,'page_records':lib_units,'text_chars':lib_text,'visual_pending_pages':lib_visual,'zip_sha256':sha256(zpath)})

new_shard_count=sum(len(s.get('shards') or []) for s in added_sources)
total_doc_count=old_shard_count+new_shard_count

# Merge existing postings with new postings and recompute IDF using the expanded shard universe.
for b in range(BUCKETS):
    path=OUT/'terms'/f'b{b:02d}.json'
    obj=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    for token,counter in new_postings[b].items():
        entry=obj.get(token)
        merged={}
        if isinstance(entry,dict):
            for post in entry.get('p') or []:
                if isinstance(post,list) and len(post)>=3: merged[(int(post[0]),int(post[1]))]=int(post[2])
        for key,tf in counter.items(): merged[key]=merged.get(key,0)+int(tf)
        obj[token]={'i':1.0,'p':[[si,sh,tf] for (si,sh),tf in sorted(merged.items())]}
    # Recompute IDF for all terms because corpus size changed.
    for token,entry in obj.items():
        post=entry.get('p') or []
        entry['i']=round(math.log((total_doc_count+1)/(len(post)+1))+1.0,4)
    path.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

# Update manifest, preserving original 001-007 library stats and appending 008-010.
manifest['version']='ami-owner-library-runtime-001b-transparent-locator'
manifest['generated_at']='2026-08-25'
manifest['parent_baseline']='COMP-UX-004'
manifest['derived_from']=[f'AMI_OWNER_LIBRARY_JSON_{i:03d}' for i in range(1,11)]
manifest['source_count']=len(existing_sources)
manifest['page_records']=int(manifest.get('page_records') or 0)+new_page_total
manifest['text_chars']=int(manifest.get('text_chars') or 0)+new_text_total
manifest['visual_pending_pages']=int(manifest.get('visual_pending_pages') or 0)+new_visual_total
manifest['source_libraries']=(manifest.get('source_libraries') or [])+new_lib_stats
manifest['runtime_policy'].update({
    'transparent_locator_citation':True,
    'verified_printed_page_preferred':True,
    'unverified_printed_page_never_fabricated':True,
    'non_pdf_locators_supported':['slide','paragraph','table','worksheet','image','text_file'],
    'date_sensitive_sources_require_current_verification':True,
    'exact_byte_cross_library_deduplication':True
})
manifest['sources']=existing_sources
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

lib_stats=manifest['source_libraries']
integrity={
    'version':'ami-owner-library-runtime-001b-transparent-locator-integrity',
    'source_count':manifest['source_count'],'page_records':manifest['page_records'],'text_chars':manifest['text_chars'],'visual_pending_pages':manifest['visual_pending_pages'],
    'manifest_sha256':sha256(OUT/'manifest.json'),
    'term_bucket_sha256':{f'b{b:02d}':sha256(OUT/'terms'/f'b{b:02d}.json') for b in range(BUCKETS)},
    'source_libraries':lib_stats,
    'cross_library_duplicates_skipped':skipped_duplicates
}
(OUT/'integrity.json').write_text(json.dumps(integrity,ensure_ascii=False,indent=2),encoding='utf-8')

print(json.dumps({
    'baseline_sources':start_source_count,'added_sources':len(added_sources),'total_sources':manifest['source_count'],
    'added_units':new_page_total,'total_units':manifest['page_records'],'added_text_chars':new_text_total,'total_text_chars':manifest['text_chars'],
    'added_visual_pending':new_visual_total,'total_visual_pending':manifest['visual_pending_pages'],
    'old_shards':old_shard_count,'new_shards':new_shard_count,'total_shards':total_doc_count,
    'cross_library_duplicates_skipped':len(skipped_duplicates),'libraries':new_lib_stats
},ensure_ascii=False,indent=2))
