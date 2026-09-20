"""Reproducible source/asset/regression evidence; no network or deployment."""
from pathlib import Path
from html.parser import HTMLParser
from collections import Counter
import zipfile, hashlib, json, re, subprocess, sys

root = Path(__file__).resolve().parents[1]
parent = Path(sys.argv[1]).resolve()
expected = "18dab1d4b1b42877ff87027de2f3a749a03cf56b3d8ce1cb51e6366be1b05264"
assert hashlib.sha256(parent.read_bytes()).hexdigest() == expected
class Markup(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.refs=[]
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if "id" in attrs: self.ids.append(attrs["id"])
        for key in ("src","href","data-href"):
            value=attrs.get(key,"")
            if value.startswith("./"): self.refs.append(value.split("?")[0])
def markup(text):
    parser=Markup(); parser.feed(text); return parser
with zipfile.ZipFile(parent) as archive:
    changed=[]; unchanged=[]; removed=[]
    for info in archive.infolist():
        if info.is_dir(): continue
        current=root/info.filename
        if not current.exists(): removed.append(info.filename)
        elif hashlib.sha256(current.read_bytes()).digest()!=hashlib.sha256(archive.read(info.filename)).digest(): changed.append(info.filename)
        else: unchanged.append(info.filename)
    original=markup(archive.read("public/index.html").decode())
    current=markup((root/"public/index.html").read_text())
    duplicates={key:value for key,value in Counter(current.ids).items() if value>1}
    baseline_duplicates={key:value for key,value in Counter(original.ids).items() if value>1}
    missing=sorted({ref for ref in current.refs if not (root/"public"/ref).is_file()})
    baseline_missing=sorted({ref for ref in original.refs if not (root/"public"/ref).is_file()})
    assert duplicates==baseline_duplicates, "New duplicate DOM IDs"
    assert not set(original.ids)-set(current.ids), "Existing DOM ID removed"
    assert not set(missing)-set(baseline_missing), "New missing asset"
    css=(root/"public/assets/arbor-vitae-launcher.css").read_text()
    css_missing=[]
    for ref in re.findall(r'url\(["\x27]?([^)"\x27]+)',css):
        if ref.startswith("./") and not (root/"public/assets"/ref.split("?")[0]).exists(): css_missing.append(ref)
    assert not css_missing
    assert not removed
    production=[p for p in changed if p.startswith(("public/","worker/","database/"))]
    assert set(production)=={"public/index.html","public/assets/app.js","public/assets/arbor-vitae-launcher.css"}
    old_app=archive.read("public/assets/app.js").decode()
    new_app=(root/"public/assets/app.js").read_text()
    # Byte-level preservation of auth, registration, activation and ACMS-entry functions.
    protected=["activateLearningAccess","normalizeLearningToken","openAcmsWorkspace","completeArborRegistrationToLogin","showLearningActivation","performTrueLogout"]
    def function(text,name):
        match=re.search(r"^([ ]+)(?:async )?function "+name+r"\(",text,re.M)
        assert match, name
        first_end=text.index("\n",match.end())
        if text[match.start():first_end].rstrip().endswith("}"):
            return text[match.start():first_end]
        following=re.search(r"^"+match.group(1)+r"}\s*$",text[first_end:],re.M)
        assert following,name
        return text[match.start():first_end+following.end()]
    for name in protected: assert function(old_app,name)==function(new_app,name),name
    results=[]
    names=["ARBOR_VITAE_LEARNING_EXPERIENCE_011","ARBOR_VITAE_ACCOUNT_REGISTRATION_010","MEDIA_PICKER_SIMPLIFY_014B","ARBOR_VITAE_HIERARCHICAL_BACK_008","ARBOR_VITAE_LEARNING_SCAFFOLD_009","ARBOR_VITAE_BRAND_LIFECYCLE_007","ARBOR_VITAE_VISUAL_CONTINUITY_006","ARBOR_VITAE_AUTH_IDENTITY_003"]
    for name in names:
        result=subprocess.run(["node",str(root/"tests"/(name+"_harness.mjs"))],capture_output=True,text=True,cwd=root)
        lines=(result.stdout+"\n"+result.stderr).splitlines()
        results.append({"suite":name,"exit_code":result.returncode,"passed_checks":sum(line.startswith("PASS ") for line in lines),"failures":[line for line in lines if line.startswith("FAIL ")]})
    syntax=subprocess.run(["node","--check",str(root/"public/assets/app.js")],capture_output=True,text=True)
    assert syntax.returncode==0
    result={"baseline_sha256":expected,"changed_parent_files":changed,"unchanged_count":len(unchanged),"unchanged_backend_database":[p for p in unchanged if p.startswith(("worker/","database/"))],"removed_files":removed,"duplicate_ids":duplicates,"baseline_duplicate_ids":baseline_duplicates,"missing_refs":missing,"baseline_missing_refs":baseline_missing,"css_missing_refs":css_missing,"protected_functions_identical":protected,"syntax":"PASS","browser":"NOT TESTED — Chromium unavailable; download timed out","suites":results}
    (root/"docs/QA_LEARNING_011_EVIDENCE.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
