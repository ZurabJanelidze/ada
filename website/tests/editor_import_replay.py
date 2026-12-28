"""Exercise the interactive editor's import worker without a browser."""
import json
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source
from check_editions import KERNELS


class ImportReplay(TestCase):
    def test_editor_replay(self):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        worker = source(html, 'worker')
        script = worker[worker.index('import json,gc\nimport ada'):].split('\n  `);', 1)[0]
        for version in KERNELS:
            with self.subTest(kernel=version), runtime(html, kernel=version) as engine:
                env = dict(_look_ahead=False, _proof_counts=None, _search_event=None,
                           _checking_line=None, _search_found=None)
                exec(script, env)
                self.check_replay(version, engine, env['check_document'])

    def check_replay(self, version, engine, check_document):
        def check(job, lines, imports, snapshot=None, **extra):
            packet = dict(id=job, lines=lines, numbers=[str(i+1) for i in range(len(lines))],
                          imports=imports, snapshot=snapshot, seconds=0, searchLines=[], **extra)
            result = json.loads(check_document(json.dumps(packet)))
            self.assertNotIn('importError', result)
            return result

        def prepare(imports, prefix=None):
            result = check('inherit-prepare', [], imports, prefix, captureImports=True)
            self.assertEqual(result['reusedImports'], len(prefix['bindings']) if prefix else 0)
            snapshot = result['verifiedPrefix']
            self.assertEqual(snapshot['editorReplay'], version)
            return snapshot

        lines = ['Theory Parent', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any F(), if F(a) then Q(a)', 'Theorem Q(a)', 'Proof',
                 'Conclude by @4 with P(): Q(a)', 'QED']
        parent = dict(alias='Parent', title='Parent', lines=lines, numbers=list('12345678'))
        second = dict(alias='Other', title='Other', lines=['Extension Other', 'Theorem Q(a)', 'QED'],
                      numbers=['1', '2', '3'])
        branch = dict(parent, branch='B', lines=lines+['Theory B', 'Inherit @1', 'Theorem Q(a)'],
                      numbers=parent['numbers']+['9', '10', '11'])
        extension = dict(parent, python=True, lines=['Theory Parent', 'Axiom [Q[]][a][Q[a]]'],
                         numbers=['1', '2'])
        local = ['Theory Child', 'Theorem Q(a)']
        prefix = prepare([parent])
        # Both publication workers must reject missing, malformed or partial
        # scopes before touching even a single proof of a parent.
        with patch.object(engine, '_verify_import', side_effect=AssertionError('Rechecked an import')):
            for job in ('publication-steps', 'confirmed-publication'):
                for invalid in (None, dict(prefix, entries=None), dict(prefix, kernel='unknown'), prefix):
                    items = [parent, second] if invalid is prefix else [parent]
                    packet = dict(id=job, lines=local, numbers=['1','2'], imports=items, snapshot=invalid,
                                  seconds=0, searchLines=[], confirmations=[], headings=[])
                    failure = json.loads(check_document(json.dumps(packet)))
                    self.assertIn('importError', failure)
                    self.assertNotIn('bodies', failure)
        for imports, snapshot in (
                ([dict(parent, alias='New', title='New')], prefix),
                ([parent, second], prepare([parent, second], prefix)),
                ([branch], prepare([branch])),
                ([extension], prepare([extension]))):
            expected = check('languages', local, imports, pythonReplay=True)
            with patch.object(engine, '_prepare_import', side_effect=AssertionError('Reparsed an import')), \
                    patch.object(engine, '_verify_import', side_effect=AssertionError('Rechecked an import')):
                self.assertEqual(check('languages', local, imports, snapshot, pythonReplay=True), expected)
                export = check(1, local, imports, snapshot, pythonReplay=True)
                self.assertEqual(export['reusedImports'], len(imports))
                self.assertEqual(export['pythonTheory'], expected['pythonTheory'])
                ordinary = check(2, local, imports, snapshot)
                self.assertEqual(ordinary['reusedImports'], len(imports))
                self.assertNotIn('pythonTheory', ordinary)

        expected = check('languages', local, [parent], pythonReplay=True)
        for damaged in (dict(prefix, pythonImports=[]), dict(prefix, languageImports=[]),
                        dict(prefix, editorReplay=''), dict(prefix, entries=None)):
            with patch.object(engine, '_verify_import', wraps=engine._verify_import) as verify:
                self.assertEqual(check('languages', local, [parent], damaged, pythonReplay=True), expected)
                self.assertEqual(verify.call_count, 1)
                self.assertEqual(check(1, local, [parent], damaged, pythonReplay=True)['reusedImports'], 0)

        # Relations 6.5 starts with a local x. In Sets, x is bound by
        # restricted comprehension, whereas a is an exported formulator.
        sets = ['Theory Sets', 'Formulators () is a set, M(,), a',
                'Definition Let {[]∈[]|[]} be such that for any A, F(), we have '
                '(if A is a set then ({x∈A|F(x)}) is a set) and '
                '(for any t, M(t,{x∈A|F(x)}) iff (M(t,A) and F(t)))']
        imported = [dict(alias='Sets', title='Sets', lines=sets, numbers=['1', '2', '3'])]
        proof = ['Theorem For any x, if x is a set then x is a set', 'Proof',
                 'Assume x', 'Assume x is a set', 'Conclude x is a set', 'QED']
        current = prepare(imported)
        self.assertNotIn('x', dict(current['importedNames']))
        stale = dict(current, importedNames=current['importedNames'] + [['x', 'Sets']])
        for snap in (None, current, stale):
            result = check(3, ['Theory Relations', *proof, 'Formulators a'], imported, snap)
            self.assertEqual(result['reusedImports'], int(snap is not None))
            self.assertTrue(all(row['status'] == 'ok' for row in result['rows']))
            self.assertNotIn('formulatorClashes', result['rows'][3])
            self.assertEqual(result['rows'][-1]['formulatorClashes'],
                             [dict(token='a', line='', title='Sets')])
        local_rows = check(4, [*sets, *proof], [])['rows']
        self.assertNotIn('formulatorClashes', local_rows[len(sets)+2])

        # A presentation failure may lose the rendering, never the checked scope.
        with patch.object(engine, '_language_rows', side_effect=RuntimeError('Unavailable')):
            plain = check('inherit-prepare', [], [parent], captureImports=True)['verifiedPrefix']
            self.assertNotIn('editorReplay', plain)
            self.assertEqual(check(1, local, [parent], plain)['reusedImports'], 1)


if __name__ == '__main__':
    main()
