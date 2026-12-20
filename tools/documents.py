"""Template-preserving OOXML edits, actual PDF rendering and validation. No CV facts invented."""
import argparse,hashlib,json,os,re,shutil,subprocess,sys,zipfile
from pathlib import Path
from lxml import etree as E
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def safe(base,name):
    p=(base/name).resolve()
    if Path(name).is_absolute() or '..' in Path(name).parts or base not in p.parents:raise ValueError('Path outside private workspace')
    return p
def write_json(p,value):
    p.parent.mkdir(parents=True,exist_ok=True);temp=p.with_name(p.name+'.tmp');temp.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');temp.replace(p)
def patch(source,dest,edits,protected):
    if source.suffix.lower()!='.docx':raise ValueError('Provide an approved DOCX template; the agent must convert PDF inputs separately')
    original=sha(source)
    with zipfile.ZipFile(source) as z:
        if sum(i.file_size for i in z.infolist())>20000000:raise ValueError('Oversized document package')
        parts={i.filename:z.read(i.filename) for i in z.infolist()};infos=z.infolist()
    if any('vbaproject' in n.lower() for n in parts):raise ValueError('Macro content is not allowed')
    for name,content in parts.items():
        if name.endswith('.rels'):
            for r in E.fromstring(content):
                if r.attrib.get('TargetMode')=='External' and not r.attrib.get('Type','').endswith('/hyperlink'):raise ValueError('External document content is not allowed')
    tree=E.fromstring(parts['word/document.xml']);paragraphs=list(tree.findall('.//w:p',NS))
    if re.search(r'\b(DDEAUTO|DDE|INCLUDETEXT|INCLUDEPICTURE|DATABASE|LINK)\b',' '.join(x.text or '' for x in tree.findall('.//w:instrText',NS)),re.I):raise ValueError('Active external Word fields are not allowed')
    text=lambda p:''.join(t.text or '' for t in p.findall('.//w:t',NS))
    before=[text(p) for p in paragraphs]
    for value in protected:
        if value not in '\n'.join(before):raise ValueError('Protected text missing from template')
    for edit in edits:
        old,new=edit.get('from'),edit.get('to')
        if not isinstance(old,str) or not old or not isinstance(new,str) or not new:raise ValueError('Document replacement needs exact nonempty from/to strings')
        hits=[p for p in paragraphs if text(p)==old]
        if len(hits)!=1:raise ValueError('Replacement must match one complete paragraph exactly')
        nodes=hits[0].findall('.//w:t',NS)
        if not nodes:raise ValueError('No editable text nodes')
        nodes[0].text=new;nodes[0].set('{http://www.w3.org/XML/1998/namespace}space','preserve')
        for node in nodes[1:]:node.text=''
    after='\n'.join(text(p) for p in paragraphs)
    for value in protected:
        if '\n'.join(before).count(value)!=after.count(value):raise ValueError('A protected heading, date or achievement changed')
    dest.parent.mkdir(parents=True,exist_ok=True)
    raw=E.tostring(tree,encoding='utf-8',xml_declaration=True,standalone=True)
    temp=dest.with_name(dest.name+'.tmp')
    with zipfile.ZipFile(temp,'w') as z:
        for info in infos:z.writestr(info,raw if info.filename=='word/document.xml' else parts[info.filename])
    temp.replace(dest)
    assert sha(source)==original
    return {'source_sha256':original,'sha256':sha(dest),'changed_parts':['word/document.xml']}
def render(doc,limit):
    pdf=doc.with_suffix('.pdf');soffice=os.environ.get('BRIDGE_SOFFICE') or shutil.which('soffice') or shutil.which('libreoffice')
    if soffice:
        profile=doc.parent/('.lo-'+doc.stem)
        subprocess.run([soffice,'-env:UserInstallation='+profile.resolve().as_uri(),'--headless','--convert-to','pdf','--outdir',str(doc.parent),str(doc)],check=True,timeout=90,capture_output=True)
    elif os.name=='nt':
        script=Path(__file__).with_name('render-word.ps1')
        subprocess.run(['powershell.exe','-NoProfile','-File',str(script),'-InputPath',str(doc),'-OutputPath',str(pdf)],check=True,timeout=90,capture_output=True)
    else:raise RuntimeError('Install LibreOffice or configure BRIDGE_SOFFICE to render DOCX')
    from pypdf import PdfReader
    reader=PdfReader(pdf)
    if len(reader.pages)>limit or not reader.pages:raise ValueError('Rendered document exceeds the approved page limit')
    if not ''.join(p.extract_text() or '' for p in reader.pages).strip():raise ValueError('PDF text is not extractable')
    poppler=os.environ.get('BRIDGE_PDFTOPPM') or shutil.which('pdftoppm')
    if not poppler:raise RuntimeError('Install Poppler or set BRIDGE_PDFTOPPM for required visual-review images')
    subprocess.run([poppler,'-png','-scale-to','1600',str(pdf),str(doc.with_suffix(''))],check=True,timeout=60,capture_output=True)
    return pdf,list(doc.parent.glob(doc.stem+'-*.png')),len(reader.pages)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('base');ap.add_argument('plan');ap.add_argument('--render',action='store_true');a=ap.parse_args()
    base=Path(a.base).resolve();request=safe(base,a.plan);plan=json.loads(request.read_text(encoding='utf-8-sig'));id=plan['id']
    if not re.fullmatch(r'[a-zA-Z0-9_-]+',id):raise ValueError('Invalid vacancy ID')
    checkpoint=base/'checkpoint.json';index=json.loads(checkpoint.read_text()) if checkpoint.exists() else {'packages':{}}
    old=index['packages'].get(id)
    if old and old['status']=='VALIDATED':
        if old['job_hash']!=plan['job_hash'] or old['profile_hash']!=plan['profile_hash']:raise ValueError('Existing validated package has different evidence; preserve and version it')
        if old['plan_sha256']!=sha(request):raise ValueError('Existing validated package uses a different plan; preserve and version it')
        if not all(sha(safe(base,f['path']))==f['sha256'] for f in old['files']):raise ValueError('An existing package file changed')
        print(json.dumps(old));return
    label=re.sub(r'[<>:"/\\|?*\x00-\x1f]',' ',plan['company']+' - '+plan['title']).strip()[:90]
    folder=safe(base,'documents/'+label+'-'+id[:8]);folder.mkdir(parents=True,exist_ok=True)
    files=[];checks=[]
    for kind,template,edits in [('cv',plan['cv_template'],plan['cv_replacements']),('cover-letter',plan['letter_template'],plan['letter_replacements'])]:
        doc=folder/(kind+'.docx');checks.append(patch(safe(base,template),doc,edits,plan.get('protected_texts',{}).get(kind,[])))
        files.append({'kind':kind,'path':str(doc.relative_to(base)),'sha256':sha(doc)})
        if a.render:
            limit=plan.get('cv_page_limit',1) if kind=='cv' else 1
            if not isinstance(limit,int) or not 1<=limit<=3:raise ValueError('Invalid page limit')
            pdf,images,pages=render(doc,limit)
            for f in [pdf,*images]:files.append({'kind':kind,'path':str(f.relative_to(base)),'sha256':sha(f),'pages':pages})
    record={'id':id,'folder':str(folder.relative_to(base)),'status':'RENDERED_AWAITING_VISUAL_REVIEW' if a.render else 'GENERATED_AWAITING_RENDER','visual_review':'PENDING','job_hash':plan['job_hash'],'profile_hash':plan['profile_hash'],'plan_sha256':sha(request),'files':files,'template_checks':checks}
    index['packages'][id]=record;write_json(checkpoint,index);print(json.dumps(record))
if __name__=='__main__':
    try:main()
    except Exception as error:print(str(error),file=sys.stderr);sys.exit(1)
