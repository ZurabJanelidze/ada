"""Transfer a checked editor import to the Python publisher and back.

Exercise the actual generated runtimes without starting a browser or contacting
the live catalogue. The matching worker-side plan guards are tested in JS.
"""
import json
import unittest
from unittest.mock import patch

from search_separation import ROOT, runtime, source
from check_editions import KERNELS


def check_function(worker):
    script = worker[worker.index('import json,gc\nimport ada'):].split('\n  `);', 1)[0]
    env = dict(_look_ahead=False, _proof_counts=None, _search_event=None,
               _checking_line=None, _search_found=None)
    exec(script, env)

    def check(imports, snapshot=None, prepare=False):
        lines = [] if prepare else ['Theory Child', 'Theorem Q(a)']
        packet = dict(id='inherit-prepare' if prepare else 1,
                      lines=lines, numbers=['1', '2'] if lines else [],
                      imports=imports, snapshot=snapshot, captureImports=prepare,
                      seconds=0, searchLines=[], pythonReplay=not prepare)
        return json.loads(env['check_document'](json.dumps(packet)))

    return check


def publisher(version):
    name = 'python-export' + ('' if version == '53' else '-v' + version)
    asset = (ROOT / 'public/assets' / (name + '.js')).read_text()
    worker = json.JSONDecoder().raw_decode(asset.split('const script=new Blob([', 1)[1])[0]
    modules = json.JSONDecoder().raw_decode(worker.split('await check({"packed":', 1)[1].split('"sources": ', 1)[1])[0]
    document = ''.join(f'<script id="{tag}">{modules[key]}</script>'
                       for tag, key in [('ada-source', 'ada.py'), ('language-source', 'ada_editor_engine.py')])
    return worker, document


class PublicationImports(unittest.TestCase):
    def test_matching_replay(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        lines = ['Theory Parent', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any F(), if F(a) then Q(a)', 'Theorem Q(a)', 'Proof',
                 'Conclude by @4 with P(): Q(a)', 'QED']
        parent = dict(alias='Parent', title='Parent', lines=lines, numbers=list('12345678'))
        second = dict(alias='Other', title='Other', lines=['Extension Other', 'Theorem Q(a)', 'QED'],
                      numbers=['1', '2', '3'])
        for version in KERNELS:
            with self.subTest(kernel=version):
                with runtime(html, kernel=version) as engine:
                    check = check_function(source(html, 'worker'))
                    snap = check([parent], prepare=True)['verifiedPrefix']
                    self.assertEqual(snap.get('kernel', '53'), version)
                    # Public snapshots lack the private, per-line editor view.
                    public = {k: v for k, v in snap.items()
                              if k not in ('languageImports', 'languageEdits', 'editorReplay')}
                    with patch.object(engine, '_verify_import', side_effect=AssertionError('Rechecked a parent')):
                        self.assertEqual(check([parent], public, prepare=True)['reusedImports'], 1)
                        self.assertEqual(check([parent], public)['reusedImports'], 1)
                    with patch.object(engine, '_verify_import', wraps=engine._verify_import) as verify:
                        partial = check([parent, second], public, prepare=True)
                        self.assertEqual(partial['reusedImports'], 1)
                        self.assertEqual(verify.call_count, 1)
                        both = partial['verifiedPrefix']
                        self.assertEqual(len(both['pythonImports']), 2)

                worker, document = publisher(version)
                with runtime(document) as engine:
                    publish = check_function(worker)
                    for imports, snapshot in [([parent], snap), ([parent, second], both)]:
                        expected = publish(imports)
                        self.assertIn('pythonTheory', expected)
                        with patch.object(engine, '_verify_import', side_effect=AssertionError('Rechecked a parent')):
                            restored = publish(imports, snapshot)
                            self.assertEqual(restored['reusedImports'], len(imports))
                            self.assertEqual(restored['pythonTheory'], expected['pythonTheory'])
                            self.assertEqual(restored['rows'], expected['rows'])


if __name__ == '__main__':
    unittest.main()
