"""Check the actual manual listings, links and illustrated replacement maps with v60."""
import contextlib
from io import StringIO
from itertools import product
from pathlib import Path
import re
import sys
from unittest import TestCase, main

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src/editor'))
sys.path.insert(0, str(ROOT / 'tools'))
import ada_v60 as ada
from build_learning import examples, PUBLIC, PAGES

sys.modules['ada'] = ada


class Manual(TestCase):
    def test_python_listings(self):
        manual = (PUBLIC / 'manual.html').read_text(encoding='utf-8')
        listings = list(examples(manual))
        self.assertEqual(len(listings), manual.count('<pre><code>import ada'))
        self.assertGreaterEqual(len(listings), 13)
        for name, code in listings:
            with self.subTest(listing=name), contextlib.redirect_stdout(StringIO()):
                exec(compile(code, name, 'exec'), {})

    def test_links(self):
        pages = {page:(PUBLIC / (page+'.html')).read_text(encoding='utf-8') for page in PAGES}
        lessons = '\n'.join(p.read_text(encoding='utf-8') for category in ('tutorial', 'masterclass')
                           for p in (PUBLIC / 'assets').glob(category+'*.js'))
        for page, text in pages.items():
            for dest, anchor in re.findall(r'href="(?:(\w+)\.html)?#([\w-]+)"', text):
                dest = dest or page
                if dest not in pages:
                    continue
                with self.subTest(page=page, dest=dest, anchor=anchor):
                    if dest in ('tutorial','masterclass') and dest != page:
                        self.assertRegex(lessons, r"""\bid:\s*['"]"""+re.escape(anchor)+r"""['"]""")
                    else:
                        self.assertIn('id="'+anchor+'"',pages[dest],f'Missing {dest}#{anchor}')

    def test_replacement_exercise(self):
        ada.notebook(printing=False)
        for length in range(5):
            for values in product(range(3), repeat=length):
                body = ''.join('['+'xyz'[i]+']' for i in values) or '[d]'
                result = ''.join('['+'abc'[i]+']' for i in values) or '[d]'
                T = ada.argument()
                T.assume('a','b','c','d','R'+'[]'*max(1,length))
                inference = T.assume('[F[][][]]:[F[a][b][c]]')
                B = ada.argument(T)
                actual = B.deduce(inference, '[x][y][z][F[x][y][z]]%[R'+body+']')
                self.assertEqual(actual, '[R'+result+']')
                grade = ('I0' if values in ((), (0,1,2)) else '' if len(set(values)) != length
                         else 'I1' if tuple(sorted(values)) == values else 'I2')
                self.assertEqual(B.replacementBadge(), f'S{length}{grade}', body)


if __name__ == '__main__':
    main()
