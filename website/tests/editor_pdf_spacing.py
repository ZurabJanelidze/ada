"""Run with /opt/anaconda3/bin/python -B tests/editor_pdf_spacing.py."""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from PySide6.QtGui import QGuiApplication
from PySide6.QtPdf import QPdfDocument


ROOT = Path(__file__).resolve().parents[1]
STATEMENTS = [
    'Axiom A1.1. [:].',
    'Corollary A1.2. [:][:].',
    'Proposition A1.3. [:[:]].',
    'Theorem A1.4. [:][:[:]].',
    'Lemma A1.5. [[:]:[:]].',
    'Theorem A1.6 (Named). [:][:[:]].',
]
SOURCE = '\n'.join([
    '// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[],"logicConvention":3}',
    'Theory (Spacing).', 'Section (Expressions).', 'Subsection (Inference).',
    *STATEMENTS,
])


PREVIEW = r"""
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([source],'Spacing.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="7"]'));
const line=[...document.querySelectorAll('.nbPaper>svg>g')].find(g=>g.textContent.startsWith('TheoremA1.4.'));
if(!line||line.textContent!=='TheoremA1.4.[:][:[:]].')throw Error('Unexpected Notebook theorem');
const [title,number,expression]=line.querySelectorAll('text');
const start=t=>t.getStartPositionOfChar(0).x;
const end=t=>t.getEndPositionOfChar(t.getNumberOfChars()-1).x;
if(start(number)-end(title)<2||start(expression)-end(number)<2)throw Error('Missing Notebook space');
async function inspect(blob){
 // Read the emitted glyph bytes without inferring spaces from coordinates.
 // A viewer may copy adjacent text runs without inserting a word separator.
 const doc=await PDFLib.PDFDocument.load(await blob.arrayBuffer());
 let printed='';
 for(const page of doc.getPages()){
   const streams=page.node.Contents();
   if(!streams)continue;
   for(const ref of streams.asArray?.()||[streams]){
     const bytes=new Blob([doc.context.lookup(ref).getContents()]);
     const ops=await new Response(bytes.stream().pipeThrough(new DecompressionStream('deflate'))).text();
     for(const [,hex] of ops.matchAll(/<([0-9a-f]+)>\s*Tj/gi))
       printed+=hex.replace(/../g,pair=>String.fromCharCode(parseInt(pair,16)))
   }
 }
 const pdf=await new Promise(resolve=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)
 });
 return {pdf,printed}
}
let file;
const click=HTMLAnchorElement.prototype.click;
try{
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
 q('#exportPDF').click();await until(()=>file||q('.importError'),30000);
 if(!file)throw Error(q('.importError')?.textContent||'Missing editor PDF')
}finally{HTMLAnchorElement.prototype.click=click}
const script=document.createElement('script');
script.src='../assets/publication-export.js';document.head.append(script);
await until(()=>window.adaExportEdition);
return {editor:await inspect(await file),publication:await inspect(await adaExportEdition(source,'pdf'))}
"""


def check(app, path, export):
    path.write_bytes(base64.b64decode(export['pdf']))
    pdf = QPdfDocument(app)
    assert pdf.load(str(path)) == QPdfDocument.Error.None_
    pages = [pdf.getAllText(i).text() for i in range(pdf.pageCount())]
    page = next(i for i, text in enumerate(pages) if 'A1.4.' in text)
    text = pages[page]
    row = next(line for line in text.splitlines() if 'A1.4.' in line)
    offset = text.index(row)
    # PDFium returns glyph bounds rounded to whole points. Skip synthetic
    # spaces so the geometry check does not depend on copy heuristics.
    glyphs = [pdf.getSelectionAtIndex(page, offset + i, 1).boundingRectangle()
              for i, ch in enumerate(row) if not ch.isspace()]
    number = len('Theorem')
    first = number + len('A1.4.')
    for index in (number, first):
        gap = glyphs[index].left() - glyphs[index - 1].right()
        assert 2 <= gap <= 7, (path.name, row, 'label gap', gap)
    # The two occurrences of ":]" should have the same advance. The bug
    # inserted a full word space at just the first switch back to brackets.
    gaps = [glyphs[first + i + 1].left() - glyphs[first + i].left() for i in (1, 6)]
    assert abs(gaps[0] - gaps[1]) <= 1, (path.name, row, 'colon gaps', gaps)
    for label in ('Theorem A1.4.', 'Lemma A1.5.'):
        assert label in export['printed'], (path.name, 'missing literal space', label, export['printed'])
    for statement in STATEMENTS:
        assert statement in text.splitlines(), (path.name, statement, text)
    pdf.close()
    print(path.name, row, 'colon gaps', gaps)


def main():
    os.environ['QT_QPA_PLATFORM'] = 'offscreen'
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        script = tmp / 'export.js'
        script.write_text('const source=' + json.dumps(SOURCE) + ';\n' + PREVIEW)
        run = subprocess.run([sys.executable, '-B', ROOT / 'tools/preview_test.py',
                              ROOT / 'public/editor/index.html', tmp / 'preview.png',
                              '1440', '900', script], stdout=subprocess.PIPE, text=True, timeout=90)
        assert run.returncode == 0, run.stdout[:1000]
        app = QGuiApplication([])
        for name, export in json.loads(run.stdout).items():
            check(app, tmp / f'{name}.pdf', export)


if __name__ == '__main__':
    main()
