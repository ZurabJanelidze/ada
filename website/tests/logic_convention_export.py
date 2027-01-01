"""Offline regression for the published LaTeX and PDF display conventions.

From ADA_Website run /opt/anaconda3/bin/python -B tests/logic_convention_export.py
after building the publication export asset.
"""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from PySide6.QtCore import QModelIndex
from PySide6.QtGui import QGuiApplication
from PySide6.QtPdf import QPdfDocument, QPdfLinkModel

SITE = Path(__file__).resolve().parents[1]
TEST = r"""
const source=[
  'Theory 1 (Logic).',
  'Formulators 1.1. P(), Q().',
  'Theorem 1.2. For any x, if P(x) then (for any y, if Q(y) then P(y)).',
  'Theorem 1.3. ∀(x)(P(x) ⇒ P(x)).',
  '[1.3.1] Let x be such that P(x). Conclude as in [1.3.1]#2. We have shown that for any x, if P(x) then P(x). QED.',
  'Theorem 1.4. For any x, if (for any h, b, P(h) iff (for any R(,), if (for any i, j, R(i,j)) then R(h,b))) then P(x).',
  'Theorem 1.5. If (P(x) is false or Q(y) is false) then ((P(x) and Q(y)) is false).',
  'Theorem 1.6. If (¬(Kate feeds Dan)) then (¬(Dan meows at Kate)).',
  'Theorem 1.7. If (¬(∀(x)(P(x) ∧ Q(x)))) then (¬(∀(x)(P(x) ∧ Q(x)) ∧ B)).',
  'Theorem 1.8. If (¬(¬(P(p)))) then (¬(¬(P(p)) ∧ B)).',
  'Theorem 1.9. If (¬(∃(x)(P(x) ∧ Q(x)))) then (¬(A ∧ B)).',
  'Theorem 1.10. If A then (¬(∃(x)(¬(R(x)))) ⇔ ∀(x)(R(x))).',
  'Theorem 1.11. If A then (¬(∃(x)(¬(R(x)))) ⇒ ∀(x)(R(x))).',
  'Theorem 1.12. If (∀(x)(∃(y)(P(x,y)))) then (∃(x)(R(x))).'
].join('\n');
const iff='¬(∃(x)(¬(R(x)))) ⇔ ∀(x)(R(x))';
const written=['Theory 1 (Logic).',
  'Theorem 1.1. For any R(), if ('+iff+') then ('+iff+').',
  'Let R() be arbitrary. [1.1.2] Assume '+iff+'. \\+ Assume ¬(∃(x)(¬(R(x)))). '+
  'Conclude by the forward direction of [1.1.2]: ∀(x)(R(x)). '+
  '\\- [1.1.5] We have shown ¬(∃(x)(¬(R(x)))) ⇒ ∀(x)(R(x)). Conclude as in [1.1.2]: '+iff+'. QED.'
].join('\n');
const results=[];
for(const convention of [0,1,2,3,0,'leo']){
  const settings={enabled:true,entries:[]};
  if(convention==='leo')settings.writer='leo';
  else if(convention)settings.logicConvention=convention;
  const raw='// @displays v1 '+JSON.stringify(settings)+'\n'+(settings.writer?written:source);
  const item={title:'Logic',version:1,publishedAt:'2026-01-10T00:00:00Z'};
  const tex=await (await window.adaExportEdition(raw,'tex',item)).text();
  const blob=await window.adaExportEdition(raw,'pdf',item);
  const pdf=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
  results.push({convention,tex:tex.split('\n').filter(s=>s.includes('Theorem')||s.startsWith('\\adaproofstep')),pdf});
}
return results;
"""


def exports(tmp):
    asset = (SITE / 'public/assets/publication-export.js').as_uri()
    page = tmp / 'test.html'
    page.write_text(f'<!DOCTYPE html><meta charset="utf-8"><body><script src="{asset}"></script>')
    script = tmp / 'test.js'
    script.write_text(TEST)
    result = subprocess.run(
        [sys.executable, '-B', str(SITE / 'tools/preview_test.py'), str(page),
         str(tmp / 'preview.png'), '410', '250', str(script)],
        env=dict(os.environ, HOME=str(tmp), TMPDIR=str(tmp)), stdout=subprocess.PIPE,
        text=True, timeout=120)
    assert result.returncode == 0, result.stdout[:1000]
    return json.loads(result.stdout)


def compact_formula(line):
    compact = re.sub(r'\\(?:adaexpr|textrm|left|right|,)|[\s{}]', '', line)
    for symbol, token in [('¬', r'\neg'), ('∧', r'\land'), ('∀', r'\forall'), ('∃', r'\exists'),
                          ('⇔', r'\Leftrightarrow'), ('⇒', r'\Rightarrow')]:
        compact = compact.replace(token, symbol)
    return compact


def check(tmp, results):
    app = QGuiApplication([])
    assert [item['convention'] for item in results] == [0, 1, 2, 3, 0, 'leo']
    assert results[1]['tex'][:3] == results[2]['tex'][:3], 'The two conventions differ outside the mixed example'
    assert results[2]['tex'] == results[3]['tex'], 'Sentence without a colon changed in Convention 3'
    original = None
    for index, item in enumerate(results):
        path = tmp / f'edition-{index}.pdf'
        path.write_bytes(base64.b64decode(item['pdf']))
        pdf = QPdfDocument(app)
        assert pdf.load(str(path)) == QPdfDocument.Error.None_
        texts = [re.sub(r'\s+', '', pdf.getAllText(i).text()) for i in range(pdf.pageCount())]
        text = ''.join(texts)
        if item['convention'] == 'leo':
            # Two occurrences in the theorem, one assumption and one conclusion.
            iff = '(¬∃x¬R(x))⇔∀x(R(x))'
            implication = '(¬∃x¬R(x))⇒∀x(R(x))'
            for output in [compact_formula(''.join(item['tex'])), text]:
                assert output.count(iff) == 4 and output.count(implication) == 1, output
            assert f'If{iff},then{iff}.' in text and f'Wehaveshown{implication}.' in text, text
            pdf.close()
            print('Leo theorem and proof LaTeX and PDF OK')
            continue
        statement, symbolic, proof, mixed, negative, *scopes = item['tex']
        assert 'Theorem 1.2.' in statement and 'Theorem 1.3.' in symbolic, item['tex']
        assert 'For any ' in statement and ' if ' in statement and ' then ' in statement, statement
        assert r'\adadest{5.1}' in proof and r'\adaref{5.1}{Assumption 1\#2}' in proof, proof
        page = next(i for i, text in enumerate(texts) if 'Theorem1.2.' in text)
        rendered = pdf.render(page, pdf.pagePointSize(page).toSize() * 2)
        assert not rendered.isNull()
        if index == 0:
            original = rendered
        elif item['convention']:
            assert rendered != original, 'The printed page kept its previous display'
        else:
            assert item['tex'] == results[0]['tex'], 'The original edition picked up a display convention'
        links = QPdfLinkModel()
        links.setDocument(pdf)
        links.setPage(page)
        # The book header links to the cover. The proof's only link on
        # this page should instead point back to Assumption 1 on the same page.
        targets = [links.data(links.index(i, 0), QPdfLinkModel.Role.Page.value)
                   for i in range(links.rowCount(QModelIndex()))]
        assert targets.count(page) == 1, targets
        assert 'ConcludeasinAssumption1#2.' in text, text
        expected = [
            'If¬(KatefeedsDan)then¬(DanmeowsatKate).',
            'If¬∀x(P(x)∧Q(x))then¬(∀x(P(x)∧Q(x))∧B).',
            'If¬¬P(p)then¬(¬P(p)∧B).',
            'If¬∃x(P(x)∧Q(x))then¬(A∧B).',
            'IfAthen(¬∃x¬R(x))⇔∀x(R(x)).',
            'IfAthen(¬∃x¬R(x))⇒∀x(R(x)).',
            'If∀x∃y(P(x,y))then∃x(R(x)).'
        ]
        assert len(scopes) == len(expected), scopes
        for number, (line, sentence) in enumerate(zip(scopes, expected), 6):
            assert compact_formula(line).endswith(sentence), line
            assert f'Theorem1.{number}.{sentence}' in text, text
        if item['convention']:
            assert r'\forall' in statement and r'\Rightarrow' in statement and 'for any' not in statement, statement
            assert 'For any ' in symbolic and ' if ' in symbolic and ' then ' in symbolic, symbolic
            assert r'\forall' not in symbolic and r'\Rightarrow' not in symbolic, symbolic
            assert 'Theorem1.2.Foranyx,ifP(x)then∀y(Q(y)⇒P(y)).' in text, text
            assert 'Theorem1.3.Foranyx,ifP(x)thenP(x).' in text, text
            compact = re.sub(r'[\s{}]', '', negative)
            assert r'\negP(x)\lor\negQ(y)' in compact and r'\neg(P(x)\landQ(y))' in compact, negative
            assert 'Theorem1.5.If¬P(x)∨¬Q(y)then¬(P(x)∧Q(y)).' in text, text
            if item['convention'] == 1:
                assert mixed.count(r'\forall') == 3 and 'for any ' not in mixed, mixed
                assert re.search(r'\\forall\s*R\(,\)', mixed), mixed
                assert '∀h,b(P(h)⇔(∀R(,)((∀i,j(R(i,j)))⇒R(h,b))))thenP(x).' in text, text
            else:
                assert mixed.count(r'\forall') == 2 and 'for any ' in mixed, mixed
                assert '∀h,b(P(h)⇔(foranyR(,),if∀i,j(R(i,j))thenR(h,b)))thenP(x).' in text, text
        else:
            assert 'for any ' in statement and r'\forall' not in statement and r'\Rightarrow' not in statement, statement
            assert r'\forall' in symbolic and r'\Rightarrow' in symbolic, symbolic
            assert 'Theorem1.2.Foranyx,ifP(x)then(foranyy,ifQ(y)thenP(y)).' in text, text
            assert 'Theorem1.3.∀x(P(x)⇒P(x)).' in text, text
            assert r'\forall' not in mixed and mixed.count('for any ') == 3, mixed
            assert 'foranyR(,),if(foranyi,j,R(i,j))thenR(h,b)' in text, text
        pdf.close()
        print((f"Convention {item['convention']}" if item['convention'] else 'Original'), 'LaTeX and PDF OK')


if __name__ == '__main__':
    os.environ['QT_QPA_PLATFORM'] = 'offscreen'
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        check(folder, exports(folder))
