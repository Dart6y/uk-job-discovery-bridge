"""Create neutral editable DOCX layouts; no candidate facts or automatic layout approval."""
import io,json,sys,zipfile
from pathlib import Path
from xml.etree import ElementTree as E
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';E.register_namespace('w',W)
def docx(lines):
    doc=E.Element('{'+W+'}document');body=E.SubElement(doc,'{'+W+'}body')
    for text,bold in lines:
        p=E.SubElement(body,'{'+W+'}p');pp=E.SubElement(p,'{'+W+'}pPr');E.SubElement(pp,'{'+W+'}spacing',{'{'+W+'}after':'90','{'+W+'}line':'240','{'+W+'}lineRule':'auto'})
        r=E.SubElement(p,'{'+W+'}r');rp=E.SubElement(r,'{'+W+'}rPr');E.SubElement(rp,'{'+W+'}rFonts',{'{'+W+'}ascii':'Arial','{'+W+'}hAnsi':'Arial'});E.SubElement(rp,'{'+W+'}sz',{'{'+W+'}val':'22' if bold else '20'})
        if bold:E.SubElement(rp,'{'+W+'}b')
        E.SubElement(r,'{'+W+'}t').text=text
    section=E.SubElement(body,'{'+W+'}sectPr');E.SubElement(section,'{'+W+'}pgSz',{'{'+W+'}w':'11906','{'+W+'}h':'16838'});E.SubElement(section,'{'+W+'}pgMar',{'{'+W+'}top':'850','{'+W+'}bottom':'850','{'+W+'}left':'850','{'+W+'}right':'850'})
    parts={'[Content_Types].xml':b'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>','_rels/.rels':b'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':E.tostring(doc,encoding='utf-8',xml_declaration=True)}
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for name,data in parts.items():z.writestr(zipfile.ZipInfo(name,(1980,1,1,0,0,0)),data)
    return out.getvalue()
def create(base):
    base=Path(base).resolve();folder=base/'templates';folder.mkdir(parents=True,exist_ok=True)
    templates={'cv-template.docx':[(x,x in ['CANDIDATE_NAME','Experience','Projects','Education','Certifications','Skills']) for x in ['CANDIDATE_NAME','CANDIDATE_CONTACT','CV_PROFILE','Experience','CV_EXPERIENCE','Projects','CV_PROJECTS','Education','CV_EDUCATION','Certifications','CV_CERTIFICATIONS','Skills','CV_SKILLS']],'letter-template.docx':[(x,x in ['CANDIDATE_NAME','LETTER_ROLE']) for x in ['CANDIDATE_NAME','CANDIDATE_CONTACT','LETTER_DATE','COMPANY','LETTER_ROLE','LETTER_OPENING','LETTER_QUALIFICATIONS','LETTER_EXPERIENCE','LETTER_CONNECTION','LETTER_CLOSING','LETTER_SIGNATURE']]}
    for name,lines in templates.items():
        target=folder/name;data=docx(lines)
        if target.exists() and target.read_bytes()!=data:raise ValueError('Existing template differs; preserve and ask the user')
        if not target.exists():target.write_bytes(data)
    return {'templates':[str(folder/n) for n in templates],'layout_approval':'REQUIRED_BEFORE_USE'}
if __name__=='__main__':
    try:print(json.dumps(create(sys.argv[1])))
    except Exception as e:print(str(e),file=sys.stderr);sys.exit(1)
