"""Offline reader, LaTeX and PDF regression for visible proof citations.

From ADA_Website run /opt/anaconda3/bin/python -B tests/visible_premise_parts.py
after building the reader and publication export assets.
"""

import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


SITE = Path(__file__).resolve().parents[1]
TEST = r"""
const source=[
  'Theory 1 (Principles).',
  'Formulators 1.1. A.',
  'Formulators 1.2. B.',
  'Formulators 1.3. C.',
  'Theorem (substitution rule for equality) 1.4. For any x, y, F() if x = y, F(x) then F(y).',
  '[1.4.1] Let x, y, F() be such that x = y, F(x). Conclude as in [1.4.1]#5. Conclude by [1.4.1]#4 with F(): F(y). QED.',
  'Theorem 1.5. For any x, F(), F(x) iff F(x).',
  'Let x, F() be such that F(x). Conclude F(x). [1.5.3] Now let x, F() be such that F(x). Conclude F(x). QED.'
].join('\n');
const cases=[
  ['expanded',false,[],true],
  ['implicit',true,[],true],
  ['exception',true,['y'],true],
  ['hidden',true,[],false],
  ['typed',false,[],true]
];
const results={};
for(const [name,enabled,exceptTokens,showPartNumbers] of cases){
  const options={enabled:true,entries:[],showPartNumbers,implicitPremises:[{theory:'1',enabled,exceptTokens}]};
  const body=name==='typed'?source.replace('Let x, y, F() be such that','Assume we are given'):source;
  const raw='// @displays v1 '+JSON.stringify(options)+'\n'+body;
  const {verification,blocks}=await window.adaDisplayModel(raw);
  const [{runs},sibling]=blocks.filter(block=>block.kind==='proof');
  const tex=await (await window.adaExportEdition(raw,'tex')).text();
  const [texProof,siblingTex]=tex.split('\n').filter(line=>line.startsWith('\\adaproofstep'));
  const pdf=await window.adaExportEdition(raw,'pdf');
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=reject;
    reader.readAsDataURL(pdf);
  });
  results[name]={
    lines:verification.lines,
    sibling:sibling.runs.map(r=>r.text??r.tex??'').join(''),
    siblingTex,
    proof:runs.map(r=>r.text??r.tex??'').join(''),
    links:runs.filter(r=>r.link==='6.1').map(r=>r.text).join(''),
    tex:texProof,
    pdf:data
  };
}
return results;
"""


def run(tmp):
    scripts = ''.join(f'<script src="{(SITE / "public/assets" / name).as_uri()}"></script>'
                      for name in ('reader-display.js', 'publication-export.js'))
    page = tmp / 'test.html'
    page.write_text('<!DOCTYPE html><meta charset="utf-8"><body>' + scripts)
    script = tmp / 'test.js'
    script.write_text(TEST)
    result = subprocess.run([sys.executable, '-B', str(SITE / 'tools/preview_test.py'),
                             str(page), str(tmp / 'preview.png'), '410', '250', str(script)],
                            env=dict(os.environ, HOME=str(tmp), TMPDIR=str(tmp)),
                            stdout=subprocess.PIPE, text=True, timeout=120)
    assert result.returncode == 0, result.stdout[:1000]
    return json.loads(result.stdout)


def check(tmp, results):
    from PySide6.QtGui import QGuiApplication
    from PySide6.QtPdf import QPdfDocument

    app = QGuiApplication([])
    lines = results['expanded']['lines']
    assert 'Conclude as in @6.1#5' in lines
    assert 'Conclude by @6.1#4 with F(): F(y)' in lines
    for name, assumption, parts in [
        ('expanded', 'Let x, y, F() be such that', ('#5', '#4')),
        ('implicit', 'Assume we are given', ('#2', '#1')),
        ('exception', 'Let y be such that we are given', ('#3', '#2')),
        ('hidden', 'Assume we are given', ('', '')),
        ('typed', 'Assume we are given', ('#2', '#1')),
    ]:
        item = results[name]
        if name == 'typed':
            assert [s for s in item['lines'] if s.startswith('Conclude')] == [
                s for s in lines if s.startswith('Conclude')]
        else:
            assert item['lines'] == lines, f'{name} changed the checker input'
        assert assumption + ' x = y, F(x).' in item['proof'], item['proof']
        refs = ['Assumption 1' + part for part in parts]
        assert item['links'] == ''.join(refs), (name, 'reader links', item['links'])
        tex = item['tex'].replace(r'\#', '#')
        assert re.findall(r'\\adaref\{6\.1\}\{([^}]+)\}', tex) == refs, (name, 'LaTeX links', tex)

        path = tmp / f'{name}.pdf'
        path.write_bytes(base64.b64decode(item['pdf']))
        pdf = QPdfDocument(app)
        assert pdf.load(str(path)) == QPdfDocument.Error.None_
        text = ''.join(pdf.getAllText(i).text() for i in range(pdf.pageCount()))
        pdf.close()
        if name in ('implicit', 'hidden', 'exception'):
            for output in (item['sibling'], item['siblingTex'], text):
                compact = re.sub(r'\s+', '', output)
                assert 'Assumewearegiven' in compact and 'Nowassumewearegiven' in compact, (name, output)
                assert 'NowAssume' not in compact, (name, output)
        else:
            assert 'Now let x, F() be such that' in item['sibling']
        citations = re.findall(r'Conclude(?:by|asin)(Assumption\d+(?:#\d+)?)', re.sub(r'\s+', '', text))
        assert citations == [ref.replace(' ', '') for ref in refs], (name, 'PDF citations', citations, text[-800:])
        print(name, ' '.join(refs), 'OK')


if __name__ == '__main__':
    os.environ['QT_QPA_PLATFORM'] = 'offscreen'
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        check(folder, run(folder))
