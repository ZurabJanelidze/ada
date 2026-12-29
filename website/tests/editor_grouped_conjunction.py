"""Grouped symbolic conjunctions in the editor and strict publication worker."""
from contextlib import ExitStack
from unittest import TestCase, main

from search_separation import ROOT, build_checker, run, runtime


def grouped(text):
    """The compiled command carries the mode, even when inherited."""
    return text.replace('∧', '∧\ufe00')


NAMES = 'Formulators p, q, r, P(), Q(), R()'
LEFT, RIGHT = '(P(p) ∧ Q(q)) ∧ R(r)', 'P(p) ∧ (Q(q) ∧ R(r))'
FIRST, SECOND = '[:[:[P[p]][Q[q]]][R[r]]]', '[:[P[p]][:[Q[q]][R[r]]]]'
FLAT = '[P[p]][Q[q]][R[r]]'


class GroupedConjunction(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html, kernel='60'))

    def test_new_and_legacy_commands(self):
        examples = [
            (LEFT, FLAT), (RIGHT, FLAT), (grouped(LEFT), FIRST), (grouped(RIGHT), SECOND),
            (grouped('P(p) ∧ Q(q) ∧ R(r)'), '[:'+FLAT+']'),
            (grouped('P(p)∧Q(q)∧R(r)∧P(p)'), '[:'+FLAT+'[P[p]]]'),
            ('P(p) and Q(q) and R(r)', FLAT),
            (grouped('P(p) ∧ Q(q) and R(r)'), '[:[P[p]][Q[q]]][R[r]]'),
            (grouped('P(p) and Q(q) ∧ R(r)'), '[P[p]][:[Q[q]][R[r]]]'),
            (grouped('∀(z)(P(z) ∧ Q(z) ∧ R(z))'), '[[z]:[:[P[z]][Q[z]][R[z]]]]'),
            (grouped('∃(z)(P(z) ∧ Q(z))'), '[:[z][:[P[z]][Q[z]]]]'),
            (grouped('(P(p) ∧ Q(q)) ⇒ R(r)'), '[[:[P[p]][Q[q]]]:[R[r]]]'),
            (grouped('P(p) ∧ Q(q) iff R(r)'), '[[:[P[p]][Q[q]]]:[R[r]]][[R[r]]:[:[P[p]][Q[q]]]]'),
            ('P(p) ∧ Q(q)', '[P[p]][Q[q]]')
        ]
        rows = run(self.editor, 'Theory Group', NAMES, *['Axiom '+s for s, _ in examples])
        self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
        self.assertEqual([r['value'] for r in rows[2:]], [v for _, v in examples])

    def test_implicit_inputs_and_shadowing(self):
        rows = run(self.editor, 'Theory Scope',
                   grouped('Axiom If we are given P(p) ∧ Q(q) then P(p)'),
                   grouped('Axiom If we are given ∀(t)(T(t) ∧ U(t)) then ∀(t)(U(t))'))
        self.assertEqual(rows[1]['value'], '[[P[]][p][Q[]][q][:[P[p]][Q[q]]]:[P[p]]]')
        self.assertEqual(rows[2]['value'], '[[T[]][U[]][[t]:[:[T[t]][U[t]]]]:[[t]:[U[t]]]]')
        rows = run(self.editor, 'Theory Scope', 'Proof', grouped('Assume we are given P(p) ∧ Q(q)'))
        self.assertEqual(rows[2]['value'], '[P[]][p][Q[]][q][:[P[p]][Q[q]]]')

    def test_overloaded_and_literal_operators(self):
        for name, term, expected in [('() ∧ ()', 'p ∧ q', '[[p] ∧ [q]]'),
                                     ('() ∧ () ∧ ()', 'p ∧ q ∧ r', '[[p] ∧ [q] ∧ [r]]'),
                                     ('∧()', '[∧[p]]', '[∧[p]]')]:
            rows = run(self.editor, 'Theory Meet', grouped('Formulators p, q, r, '+name),
                       grouped('Axiom '+term))
            self.assertEqual(rows[-1]['value'], expected)
        for source in ['P(p) ∧ ∧ Q(q)', 'P(p) ∧ Q(q) ∧', '∧ P(p) ∧ Q(q)']:
            rows = run(self.editor, 'Theory Incomplete', NAMES, grouped('Axiom '+source))
            self.assertEqual(rows[-1]['status'], 'error', source)

    def test_paragraph_discharge_checks_both_scopes(self):
        pair = 'P(p) ∧ Q(q)'
        rows = run(self.editor, 'Theory Wrapping', NAMES, 'Proof', 'Proof',
                   grouped('Assume '+pair), grouped('Conclude '+pair),
                   grouped(f'QED !shown ({pair}) ⇒ ({pair})'),
                   grouped(f'QED !directions ({pair}) ⇔ ({pair})'))
        self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
        direction = '[[:[P[p]][Q[q]]]:[:[P[p]][Q[q]]]]'
        self.assertEqual(rows[-2]['value'], direction)
        self.assertEqual(rows[-1]['value'], direction * 2)

    def test_mixed_imports_and_selectors(self):
        axiom = 'Axiom P(p) ∧ Q(q)'
        for legacy_parent in (True, False):
            parent = dict(alias='Parent', title='Parent', numbers=['1','2','3'],
                          lines=['Theory Parent', NAMES, axiom if legacy_parent else grouped(axiom)])
            local = ['Theory Child', grouped(axiom) if legacy_parent else axiom,
                     'Theorem @Parent.3', 'Theorem @Parent.3#2']
            report = self.editor.run_document(local, ['1','2','3','4'], imports=[parent], seconds=0)
            self.assertNotIn('importError', report)
            self.assertEqual(report['entries'][-1]['text'], axiom)
            pair = ['[:[P[p]][Q[q]]]', '[P[p]][Q[q]]']
            rows = report['rows']
            self.assertEqual([r['value'] for r in rows[1:3]], pair if legacy_parent else pair[::-1])
            if legacy_parent:
                self.assertEqual(rows[3]['value'], '[Q[q]]')
            else:
                self.assertEqual(rows[3]['status'], 'error')
                self.assertIn('only one part', rows[3]['message'])

    def test_regrouping_is_a_provable_nontrivial_equivalence(self):
        theory = 'Theorem For any p, q, r, P(), Q(), R(), we have ('+LEFT+') ⇔ ('+RIGHT+')'
        report = self.editor.run_document(['Theory Regroup', grouped(theory), 'Prove @2'],
                                          ['1','2','3'], seconds=5)
        rows = report['rows']
        self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
        expected = f'[[p][q][r][P[]][Q[]][R[]]:[{FIRST}:{SECOND}][{SECOND}:{FIRST}]]'
        self.assertEqual(rows[1]['value'], expected)
        self.assertEqual(rows[2]['value'], expected)
        self.assertTrue(rows[2]['proofLines'])
        self.assertNotIn('\ufe00', report['pythonTheory'])
        exec(report['pythonTheory'], {'__name__': 'grouped_proof_replay'})

    def test_all_publication_kernels(self):
        for kernel in build_checker.KERNELS:
            with self.subTest(kernel=kernel):
                files = build_checker.engine_parts(build_checker.EDITOR, kernel)[1]['sources']
                checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                                  for tag, name in [('ada-source', 'ada.py'),
                                                   ('language-source', 'ada_editor_engine.py')])
                with runtime(checker) as engine:
                    rows = run(engine, 'Theory Group', NAMES, grouped('Axiom '+LEFT),
                               grouped('Axiom P(p) ∧ Q(q) ∧ R(r)'), 'Axiom '+LEFT)
                    self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
                    self.assertEqual([r['value'] for r in rows[2:]], [FIRST, '[:'+FLAT+']', FLAT])


if __name__ == '__main__':
    main()
