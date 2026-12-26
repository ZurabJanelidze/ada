"""Run with python3 -B tests/editor_fresh_aliases.py after building the editor."""
from contextlib import ExitStack
from importlib import import_module
from unittest import TestCase, main

from search_separation import ROOT, runtime, source


class FreshAliases(TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        active = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v55'), 1)
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(active))
        cls.ada = cls.editor.ada

    def setUp(self):
        self.assertEqual(self.ada.__version__, '55')
        self.ada.notebook(printing=False, mode='console')

    def document(self, lines, *, errors=(), engine=None):
        e = self.editor
        numbers = [str(i+1) for i in range(len(lines))]
        cache = e.DocumentCache()
        cache.language_imports = []
        if engine:
            cache.search_engine = engine
        result = e.run_document(lines, numbers, cache=cache, seconds=3 if engine else 0)
        rows = cache.run.rows
        for n, row in enumerate(rows, 1):
            self.assertEqual(row['status'], 'error' if n in errors else 'ok',
                             (n, lines[n-1], row.get('message')))
        if not errors:
            self.assertFalse(result.get('pythonTheoryError'))
            env = {'__name__': 'replay'}
            exec(result['pythonTheory'], env)
            self.assertEqual(env['theory'](), cache.run.frame.arg())
        return rows

    def scope(self):
        refs = self.editor._LineRefs()
        refs.aliases = {'x': 'x₁', 'X[]': 'X₁[]'}
        refs.bind(['x₁', 'X₁[]', 't', 'R[][]'])
        return refs

    def test_hidden_spelling_does_not_supply_evidence(self):
        e, refs = self.editor, self.scope()
        for source_text in ('X(x₁)', 'X₁(x)', 'if X₁(t) then X(t)'):
            with self.assertRaisesRegex(ValueError, 'not in scope'):
                e._statement(source_text, refs)
        with self.assertRaisesRegex(ValueError, 'not in scope'):
            e._word_inputs('x₁', ['a'], refs)
        self.assertEqual(e._statement('X(x)', refs), '[X₁[x₁]]')

    def test_local_pins_and_template_slots(self):
        e, refs = self.editor, self.scope()
        statement = e._statement('for any X₁(), x₁, if X₁(x₁) then X(x)', refs)
        self.assertEqual(statement, '[[X₂[]][x₂][X₂[x₂]]:[X₁[x₁]]]')
        self.assertEqual(e._word_inputs('(X() implies X(t))', ['a'], refs),
                         ('[[X₁[]]:[X₁[t]]]',))
        self.assertEqual(e._read_map('(x₁) ↦ (R(x,x₁))', refs),
                         self.ada.abstract(('x₂',), 'R[x₁][x₂]'))
        self.assertEqual(e._word_slot('X()', ('t', 'X₂[]')), 1)
        with self.assertRaises(ValueError):
            e._word_slot('X()', ('X₁[]', 'X₂[]'))

    def test_assumptions_and_citations_keep_distinct_names(self):
        base = ['Theory R', 'Formulators P(), Q(), R(,)',
                'Axiom For any x, if P(x) then P(x)', 'Proof', 'Assume x, P(x)']
        for line in ('Assume x₁, Q(x₁)', 'Assume Q(x₁)', 'Assume we are given Q(x₁)'):
            with self.subTest(line=line):
                rows = self.document(base + [line, 'Conclude @5#2, @6#2', 'QED'])
                self.assertEqual(rows[6]['value'], '[P[x₁]][Q[x₂]]')
        rows = self.document(base + ['Introduce T(x₁) = R(x,x₁)', 'QED'])
        self.assertIn('R[x₁][x₂]', rows[5]['value'])

    def test_indexed_witness_and_failed_annotation(self):
        base = ['Theory R', 'Formulators P(), S(), a',
                'Axiom there is some x such that P(x) and S(a)', 'Proof',
                'Let u be arbitrary', 'Conclude by @3, calling the witness w₁: w₁ and P(w₁) and S(a)',
                'Conclude P(w₁)', 'QED']
        witness = 'Conclude by @3, calling the witness w₂: w₂ and P(w₂) and S(a)'
        for command in (witness, 'Conclude @3() as w₂'):
            rows = self.document(base + [command, 'Conclude P(w₂)'])
            token, = self.ada.contextTokens(rows[8]['value'])
            self.assertEqual(rows[9]['value'], f'[P[{token}]]')
        # A failed annotation must neither reserve a name nor establish evidence.
        self.document(base + ['Conclude by @3, calling the witness w₂: w₂ and S(w₂)',
                              witness, 'Conclude P(w₂)'], errors=(9,))
        self.document(base + ['Conclude @3() as a'], errors=(9,))
        self.document(base + [witness, witness], errors=(10,))

    def test_tactic_names_are_fresh_across_arities(self):
        search = import_module('ada_search')
        proof = self.ada.argument()
        proof.assume('x[]', 'P[]')
        goal = self.ada.exp('[[y][P[y]]:[P[y]]]')
        scope = search._AnonymousScope(proof, goal)
        self.assertEqual(scope.unmask(scope.mask(goal)), goal)
        values = [scope.original(t) for t in ('xᵐ2', 'xᵐ3[]', 'xᵐ4[][]')]
        self.assertEqual([v.count('[]') for v in values], [0, 1, 2])
        names = {v.replace('[]', '') for v in values}
        self.assertEqual(len(names), 3)
        self.assertFalse(names & {'x', 'y', 'P'})
        self.assertFalse(any("'" in v or 'ᵐ' in v for v in names))
        self.assertEqual(scope.original('xᵐ2'), values[0])
        exhausted = {scope.original(f'Fᵐ{i}[]') for i in range(40)}
        self.assertEqual(len(exhausted), 40)
        self.assertTrue(all(t.endswith('[]') and t[:-2].isascii() for t in exhausted))

    def test_sibling_search_proofs_replay_in_exported_python(self):
        # A closed sibling can allocate F₁(), F₂(), ... while a later
        # subproof still needs a fresh predicate for an application.
        self.document([
            'Theory Example',
            'Axiom For any a, b, X(), if a = b then (X(a) iff X(b))',
            'Axiom For any a, b, c, if a = b, b = c then a = c',
            'Theorem For any u, v, we have ((u = v) iff (for any F(), we have (F(u) ⇔ F(v))))',
            'Prove @4',
        ], engine='anna')


if __name__ == '__main__':
    main()
