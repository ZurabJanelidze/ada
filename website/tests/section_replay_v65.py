"""Exercise section editing and reload the exact archived sibling context."""
import json
from unittest import TestCase, main

from search_separation import ROOT, runtime
from python_archive import module_bodies


def module(alias, lines):
    return dict(alias=alias, title=alias, lines=lines,
                numbers=[str(i+1) for i in range(len(lines))])


class SectionReplay(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(), kernel='65')
        cls.addClassCleanup(worker.__exit__, None, None, None)
        cls.e = worker.__enter__()

    def verify(self, lines, *, imports=(), cache=None, valid=True):
        cache = cache or self.e.DocumentCache()
        cache.strict_insertion = True
        self.e.ada.notebook(printing=False, mode='console')
        numbers = [str(i+1) for i in range(len(lines))]
        res = self.e.run_document(lines, numbers, seconds=0, cache=cache, imports=imports)
        self.assertNotIn('importError', res)
        issues = [(n, row['status'], row.get('message')) for n, row in zip(numbers, res['rows'])
                  if row['status'] not in ('ok', 'idle') or row.get('pending')]
        if not valid:
            self.assertTrue(issues)
            self.assertNotIn('pythonTheory', res)
            return
        self.assertEqual(issues, [])
        self.assertIn('pythonTheory', res, res.get('pythonTheoryError'))
        replay = {'__name__': 'replay'}
        exec(res['pythonTheory'], replay)
        return replay, module_bodies(res['pythonTheory'], lines, numbers,
                                     count=len(imports), boolean=False, headings=[])

    def test_sections_are_checked_commands(self):
        root = ['Theory !named Test']
        commands = ['Section First', 'Subsection Inner', 'End Subsection', 'End Section']
        self.assertEqual([self.e._parse(line)[0] for line in commands],
                         ['section', 'subsection', 'end subsection', 'end section'])
        self.verify(root + commands)
        for malformed in (['Subsection Inner'], ['End Section'],
                          ['Section First', 'End Subsection']):
            self.verify(root + malformed, valid=False)

    def test_two_levels_of_specialisation(self):
        # The outer P(x) is unused by the inner identity proof.
        prefix = ['Theory !named Foo', 'Formulators P(), Q(), a, b',
                  'Section Alpha', 'Formulators x', 'Axiom P(x)',
                  'Theorem For any y, if Q(y) then Q(y)', 'Proof !checking @6',
                  'Assume y, Q(y)', 'Conclude Q(y)', 'QED', 'Proof of @6 by @7',
                  'Section Beta']
        cite = 'Theorem Q(b) by @6 with a, b'
        self.verify(prefix + ['Axiom P(a)', 'Axiom Q(b)', cite])
        self.verify(prefix + ['Axiom P(a)', cite], valid=False)
        self.verify(prefix + ['Axiom Q(b)', cite], valid=False)

    def test_implicit_end_rewinds_on_append(self):
        cache = self.e.DocumentCache()
        prefix = ['Theory !named Editing', 'Formulators P(), a',
                  'Section Alpha', 'Subsection A', 'Axiom P(a)', 'Theorem P(a)']
        self.verify(prefix, cache=cache)
        longer = prefix + ['Theorem @6']
        self.verify(longer, cache=cache)
        self.verify(longer, cache=cache)
        across = longer + ['Subsection B', 'Theorem P(a) by @7']
        self.verify(across, cache=cache, valid=False)
        self.verify(across[:-1] + ['Axiom P(a)', across[-1]], cache=cache)
        self.verify(prefix, cache=cache)
        self.verify(longer, cache=cache)

    def test_restored_sibling_and_its_child(self):
        base = module('Base', ['Theory !named Base', 'Formulators P(), Q(), a, b'])
        left = module('Left', ['Theory !named Left', 'Formulators x', 'Axiom P(x)',
                               'Section Results', 'Theorem For any y, if Q(y) then Q(y)',
                               'Proof !checking @5', 'Assume y, Q(y)', 'Conclude Q(y)', 'QED',
                               'Proof of @5 by @6'])
        right = module('Right', ['Theory !named Right', 'Extract from Theory Left',
                                 'Axiom P(a)', 'Axiom Q(b)', 'Theorem Q(b) by @Left.5 with a, b'])
        imports = [base, left, right]
        lines = ['Theory !named Child', 'Theorem Q(b) by @Left.5 with a, b', 'Theorem @Right.5']
        cache = self.e.DocumentCache()
        cache.capture_imports = cache.prepare_replay = cache.requested_replay = True
        replay, bodies = self.verify(lines, imports=imports, cache=cache)
        self.assertIs(replay['imported_3']._parent, replay['imported_1'])
        self.assertIs(replay['theory']._parent, replay['imported_3'])
        self.assertEqual(len(bodies), 4)
        snapshot = json.loads(json.dumps(cache.captured_imports))
        self.assertTrue(snapshot['scopes'][2]['extractsPrevious'])
        self.assertNotIn('Left.3', [entry['key'] for entry in snapshot['entries']])
        restored = self.e.DocumentCache()
        restored.import_snapshot = snapshot
        restored.requested_replay = True
        again, saved = self.verify(lines, imports=imports, cache=restored)
        self.assertEqual(restored.reused_imports, 3)
        self.assertEqual(saved, bodies)
        self.assertIs(again['imported_3']._parent, again['imported_1'])
        self.verify(['Theory !named Child', 'Theorem @Left.3'], imports=imports, valid=False)

        peer = module('Peer', ['Theory !named Peer', 'Extract from Theory Right',
                               'Axiom P(a)', 'Axiom Q(b)', 'Theorem Q(b) by @Right.5'])
        replay, bodies = self.verify(['Theory !named Next', 'Theorem @Peer.5'],
                                     imports=[*imports, peer])
        self.assertEqual(len(bodies), 5)
        self.assertIs(replay['imported_4']._parent, replay['imported_1'])


if __name__ == '__main__':
    main()
