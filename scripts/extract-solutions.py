"""Extract bilingual Kangaroo solution books locally. Requires pypdf."""
import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path

from pypdf import PdfReader

parser = argparse.ArgumentParser()
parser.add_argument("folder", type=Path, nargs="?", default=Path("training-data"))
parser.add_argument("--cache", type=Path)
args = parser.parse_args()
out = Path("training-data")
out.mkdir(exist_ok=True)
# Verified page breaks in the 2020–24 editions. Key and question may be on different pages.
breaks = {("3-4",2024,10),("3-4",2024,15),("3-4",2024,21),
          ("5-6",2020,28),("5-6",2021,9),("5-6",2023,23),("7-8",2020,24)}
marker=re.compile(r'(?:إجابة\s*السؤال[^A-Z]{0,35}?|الحل(?:\s*هو)?|الجواب(?:\s*هو)?|ل هو الح|اب: الجو|لحال|لحل\s*(?:هو)?\s*ا)[\s.()،:ِ]*([A-Ec])(?![a-z])')
reverse=re.compile(r'([A-E])\s*[).: ]{0,4}\s*(?:الحل|الجواب)')
digits=str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹","01234567890123456789")
def clean(t):
    return " ".join(unicodedata.normalize("NFKC",t).translate(digits).replace("ـ","").split())
seen=set()
archive=[]
pagecount=0
for path in sorted(args.folder.glob("*لحلول-الكاملة-لكانجارو*.pdf"),key=lambda p:" (1)" in p.name):
    match=re.search(r"(\d+-\d+)-(202[0-4])(?: \(1\))?$",path.stem)
    if not match: continue
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    if digest in seen: continue
    seen.add(digest)
    grade,year=match[1],int(match[2])
    if args.cache:
        cache=args.cache/(path.stem+".json")
        if not cache.exists():cache=args.cache/(path.stem+" (1).json")
        pages=list(map(clean,json.loads(cache.read_text(encoding="utf8"))))
    else:
        pages=[clean(page.extract_text()) for page in PdfReader(path).pages]
    pagecount+=len(pages)
    keys=[]
    for pg,text in enumerate(pages[1:],2):
        m=marker.search(text) or reverse.search(text)
        if m:keys.append((pg,m))
    if len(keys)!=(24 if grade=="3-4" else 30):
        raise ValueError(f"Review keys in {path.name}: {len(keys)}")
    for number,(pg,m) in enumerate(keys,1):
        start=pg-int((grade,year,number) in breaks)
        prompt=pages[start-1] if pg!=start else pages[pg-1][:m.start()]
        proof=pages[pg-1][m.end():]
        if start==pg and m.start()<75:
            # Some PDFs serialize the question after the proof.
            matches=list(re.finditer(r'(?<!\d)'+str(number)+r'\s*[-_(.)]',proof))
            if matches:
                pos=matches[0].start()
                prompt,proof=proof[pos:],proof[:pos]
            else:
                print("Review",grade,year,number,proof[-250:])
        prompt=re.sub(r"^"+str(start)+r"\s+(?![.(_-])","",prompt).strip()
        answer=m[1].upper()
        archive.append(dict(grade=grade,year=year,file=path.name,number=number,page=start,keyPage=pg,answer=answer,prompt=prompt,proof=proof.strip(),digest=digest))
print(len(seen),"unique books",pagecount,"pages",len(archive),"keys")
if archive:
    (out/"solutions.json").write_text(json.dumps(archive,ensure_ascii=False),encoding="utf8")
for r in archive:
    if len(r["prompt"])<50 or len(r["proof"])<6:
        print("short",r["grade"],r["year"],r["number"],len(r["prompt"]),len(r["proof"]))
