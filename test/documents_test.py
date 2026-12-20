import importlib.util,tempfile,unittest,zipfile
from pathlib import Path
TOOLS=Path(__file__).resolve().parent.parent/'tools'
def module(name,file):
    spec=importlib.util.spec_from_file_location(name,TOOLS/file);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
templates=module('templates','create-templates.py');builder=module('builder','documents.py')
class DocumentTests(unittest.TestCase):
    def test_only_document_xml_changes_and_original_is_preserved(self):
        with tempfile.TemporaryDirectory(prefix='bridge-doc-test-') as folder:
            base=Path(folder);templates.create(base);src=base/'templates/cv-template.docx';old=src.read_bytes();dest=base/'cv.docx'
            builder.patch(src,dest,[{'from':'CV_PROFILE','to':'Synthetic Python project experience.'}],['Education'])
            self.assertEqual(old,src.read_bytes())
            with zipfile.ZipFile(src) as a,zipfile.ZipFile(dest) as b:self.assertEqual([n for n in a.namelist() if a.read(n)!=b.read(n)],['word/document.xml'])
    def test_protected_headings_and_missing_exact_paragraph_fail(self):
        with tempfile.TemporaryDirectory(prefix='bridge-doc-test-') as folder:
            base=Path(folder);templates.create(base);src=base/'templates/cv-template.docx'
            with self.assertRaises(ValueError):builder.patch(src,base/'bad.docx',[{'from':'Education','to':'Renamed'}],['Education'])
            with self.assertRaises(ValueError):builder.patch(src,base/'bad.docx',[{'from':'Not in template','to':'Text'}],[])
    def test_confined_paths_reject_escape(self):
        with tempfile.TemporaryDirectory(prefix='bridge-doc-test-') as folder:
            with self.assertRaises(ValueError):builder.safe(Path(folder).resolve(),'../escape.docx')
if __name__=='__main__':unittest.main()
