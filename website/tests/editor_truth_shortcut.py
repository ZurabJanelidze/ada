"""Exercise the Truth shortcut in the built v60 editor and publication checker."""
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from benchmark_iris_plans import extract
from search_separation import ROOT, build_checker, run, runtime


class TruthShortcut(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        cls.editor = stack.enter_context(runtime(html, kernel='60'))

    def statement(self, text, fixed=()):
        refs = self.editor._LineRefs()
        refs.bind(fixed)
        return self.editor._statement(text, refs)

    def assertMeaning(self, text, expected, fixed=()):
        actual = self.statement(text, fixed)
        self.assertTrue(self.editor.ada.semanticEquivalence(actual, expected, fixed),
                        (text, actual, expected))

    def test_case_and_explicit_syntax(self):
        self.assertEqual(self.statement('Truth'), '[:[x]]')
        for alias in ('True', 'true'):
            self.assertMeaning(alias, '[[R[]][u][R[u]]:[R[u]]]')
        self.assertEqual(self.statement('Truth and true'), '[:[x]]' + self.statement('true'))
        self.assertEqual(self.statement('truth'), '[truth]')
        for literal in ('[Truth]', '[P[Truth]]', '[Truthful]'):
            self.assertEqual(self.statement(literal), literal)
        self.assertEqual(self.statement('P(Truthful)'), '[P[Truthful]]')

    def test_ambient_and_local_pins(self):
        self.assertEqual(self.statement('Truth', ('x',)), '[:[x₀]]')
        self.assertEqual(self.statement('Truth', ('x', 'x₀')), '[:[x₁]]')
        self.assertMeaning('Truth', '[:[w]]', ('x', 'x₀', 'x₁'))
        for source, expected in (
            ('Truth, x', '[:[w]][x]'),
            ('For any x, if P(x) then Truth', '[[x][P[x]]:[:[w]]]'),
            ('There exists x such that Truth', '[:[x][:[w]]]'),
            ('∀(x)(Truth)', '[[x]:[:[w]]]'),
            ('For any x, x₀, we have (Truth implies P(x₀))', '[[x][x₀]:[[:[w]]:[P[x₀]]]]'),
        ):
            with self.subTest(source=source):
                self.assertMeaning(source, expected, ('P[]',))

    def test_standalone_preview_uses_the_active_scope(self):
        row = run(self.editor, 'Theory R', 'Formulators x, x₀', 'Truth')[-1]
        self.assertEqual(row['status'], 'preview', row.get('message'))
        self.assertTrue(self.editor.ada.semanticEquivalence(row['preview'], ':[w]', ('x', 'x₀')))

    def test_reverse_reader_and_declared_name(self):
        refs = self.editor._LineRefs()
        refs.bind(('x', 'P[]'))
        for text in ('Truth', 'P(Truth)', 'x = Truth', 'Truth or P(x)'):
            value = self.editor._statement(text, refs)
            self.assertEqual(self.editor._result_words(value, refs), text)
        for other in ('[:[F[]]]', '[:[y][P[y]]]'):
            self.assertNotEqual(self.editor._result_words(self.editor.ada.exp(other), refs), 'Truth')
        refs.bind(('Truth', 'P[]'))
        self.assertEqual(self.editor._statement('P(Truth)', refs), '[P[Truth]]')
        self.assertNotEqual(self.editor._result_words(self.editor.ada.exp('[:[y]]'), refs), 'Truth')

    def test_definition_avoids_the_new_name_and_its_parameters(self):
        _, first, second = run(self.editor, 'Theory R', 'Theorem-Definition x = Truth',
                               'Theorem-Definition C(x₀) = Truth')
        for row in (first, second):
            self.assertEqual(row['status'], 'ok', row.get('message'))
        self.assertTrue(self.editor.ada.semanticEquivalence(
            first['value'], '[x][[H[]][H[x]]:[H[:[w]]]]'))
        self.assertTrue(self.editor.ada.semanticEquivalence(
            second['value'], '[C[]][[z]:[[H[]][H[C[z]]]:[H[:[w]]]]]', ('x',)))

    def test_terms_equality_and_disjunction(self):
        fixed = ('x', 'x₀', 'F₀[]', 'R₀[]', 'u₀', 'P[]')
        for source, expected in (
            ('P(Truth)', '[P[:[w]]]'),
            ('x = Truth', '[[F[]][F[x]]:[F[:[w]]]]'),
            ('x = (Truth)', '[[F[]][F[x]]:[F[:[w]]]]'),
            ('Truth = x', '[[F[]][F[:[w]]]:[F[x]]]'),
            ('Truth or P(x)', '[[R[]][u][[:[w]]:[R[u]]][[P[x]]:[R[u]]]:[R[u]]]'),
        ):
            with self.subTest(source=source):
                self.assertMeaning(source, expected, fixed)

    def test_fresh_names_in_combined_shortcuts(self):
        fixed = ('x', 'F₀[]', 'R₀[]', 'u₁', 'P[]')
        self.assertEqual(self.statement('x = Truth', fixed), '[[F₁[]][F₁[x]]:[F₁[:[x₀]]]]')
        self.assertEqual(self.statement('Truth or P(x)', fixed),
                         '[[R₂[]][u₂][[:[x₀]]:[R₂[u₂]]][[P[x]]:[R₂[u₂]]]:[R₂[u₂]]]')

    def test_checked_proof_with_pinned_x_and_python_replay(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'truth.ada'
            path.write_text('''Theory 1 (Existence).
Formulators 1.1. x, x₀, x₁.
Theorem 1.2. Truth.
Suppose a. Introduce y = a. QED y.''', encoding='utf-8')
            plan = extract(path)['plan']

        sources = build_checker.engine_parts(build_checker.EDITOR, '60')[1]['sources']
        checker = ''.join(f'<script id="{tag}" type="text/plain">{sources[name]}</script>'
                          for tag, name in [('ada-source', 'ada.py'),
                                            ('language-source', 'ada_editor_engine.py')])
        for mode in ('editor', 'checker'):
            with self.subTest(mode=mode), ExitStack() as stack:
                engine = self.editor if mode == 'editor' else stack.enter_context(runtime(checker))
                engine.ada.notebook(printing=False, mode='console')
                report = engine.run_document(plan['lines'], plan['numbers'], seconds=0)
                self.assertEqual([r['message'] for r in report['rows'] if r['status'] != 'ok'], [])
                goal = report['rows'][2]['value']
                self.assertTrue(engine.ada.semanticEquivalence(goal, '[:[w]]', ('x', 'x₀', 'x₁')), goal)
                self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
                exec(report['pythonTheory'], {'__name__': 'truth_replay'})


if __name__ == '__main__':
    main()
