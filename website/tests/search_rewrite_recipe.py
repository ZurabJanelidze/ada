"""Exercise the v60 simultaneous-search format without running a search."""
from contextlib import ExitStack
from unittest import TestCase, main

from benchmark_uniform_search import numbers
from search_separation import ROOT, build_checker, runtime, source


class RewriteRecipes(TestCase):
    rule = '[x][P[x]]:[Q[x]][R[x]]'
    context = ['Theory Test', 'Formulators a, P(), Q(), R()',
               'Axiom ' + rule, 'Axiom P(a)']

    @classmethod
    def setUpClass(cls):
        page = (ROOT / 'public/editor/index.html').read_text()
        bundle = page.replace(source(page, 'ada-source'), source(page, 'ada-source-v60'), 1)
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(bundle))

    def check(self, editor, lines, steps=None):
        editor.ada.notebook(printing=False, mode='console')
        cache = editor.DocumentCache()
        cache.strict_insertion = True
        labels = list(numbers(lines))
        if steps is not None:
            cache.replay_lines = {labels[-1]: steps}
        result = editor.run_document(lines, labels, seconds=0, cache=cache)
        for row in result['rows']:
            self.assertEqual(row['status'], 'ok', row['message'])
        self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
        return result

    def test_written_step_to_recipe_and_back(self):
        lines = self.context + ['Theorem R(a), P(a), Q(a), R(a)', 'Proof',
            'Conclude by @3 with a taking 2, 1, 2 and by @4 in order 1, 4, 2, 3', 'QED']
        checked = self.check(self.editor, lines)
        env = {'__name__': 'recipe'}
        exec(checked['pythonTheory'], env)
        recipe = self.editor._proof_recipe(env['proof_6'], 0)
        self.assertEqual(recipe, [['rewrite', [
            ['apply', self.rule, ['a'], [], [2, 1, 2]],
            ['restate', '[P[a]]']], [1, 4, 2, 3]]])
        replay = self.check(self.editor, lines[:5] + ['Prove @5'], recipe)['rows'][-1]
        self.assertEqual(replay['checkedSteps'], recipe)
        self.assertEqual(replay['value'], '[R[a]][P[a]][Q[a]][R[a]]')
        self.assertIn(lines[-2] + ': ', replay['sourceSteps'][1])

    def test_replay_in_unmodified_publication_checker(self):
        _, payload, _ = build_checker.engine_parts(build_checker.EDITOR, '60')
        files = payload['sources']
        checker = ''.join(f'<script id="{tag}">{files[name]}</script>' for tag, name in
                          [('ada-source', 'ada.py'), ('language-source', 'ada_editor_engine.py')])
        projection = ['apply', self.rule, ['a'], [], [2]]
        raw = '[[u][P[u]]:[R[u]][P[u]][Q[u]]]'
        local = ['rewrite', [['apply', self.rule, ['u'], [], [2, 1]],
                             ['restate', '[P[u]]']], [1, 3, 2]]
        cases = [
            ('R(a)', [['rewrite', [projection], []]], 'by @3 with a taking 2'),
            ('P(a), R(a)', [['rewrite', [['restate', '[P[a]]'], projection], []]],
             'by @4 and by @3 with a taking 2'),
            (raw, [['argument', [['assume', '[u][P[u]]'], local], None],
                   ['restate', raw]], 'and by @6.1.1#2 in order 1, 3, 2')
        ]
        with runtime(checker) as publication:
            for goal, recipe, phrase in cases:
                with self.subTest(goal=goal):
                    lines = self.context + ['Theorem ' + goal, 'Prove @5']
                    row = self.check(self.editor, lines, recipe)['rows'][-1]
                    self.assertIn(phrase, ' '.join(row['sourceSteps']))
                    self.assertFalse(publication._valid_saved_operations(recipe))
                    self.assertTrue(publication._valid_saved_operations(row['publicationSteps']))
                    abbreviated = self.check(publication, lines, row['publicationSteps'])
                    self.assertEqual(abbreviated['rows'][-1]['value'], row['value'])
                    explicit = self.check(publication, lines[:-1] + row['sourceSteps'])
                    self.assertEqual(explicit['pythonTheory'].count('.rewrite('), 1)
                    exec(explicit['pythonTheory'], {'__name__': 'publication'})

    def test_named_substitution_and_free_slots_round_trip(self):
        rule = '[F[]]:[F[a]]'
        lines = self.context[:2] + ['Axiom ' + rule, 'Axiom P(a)',
                                    'Theorem Q(a), P(a)', 'Prove @5']
        for value in ('Q[]', {'parameters': ['u'], 'body': 'Q[u]'}):
            with self.subTest(value=value):
                steps = [['rewrite', [['apply', rule, [value], [], []],
                                      ['restate', '[P[a]]']], []]]
                row = self.check(self.editor, lines, steps)['rows'][-1]
                self.assertEqual(row['checkedSteps'], steps)
                self.assertEqual(row['freeSlots'], isinstance(value, str))
                self.assertTrue(row['standard'])
                checked = self.check(self.editor, lines[:-1] + row['sourceSteps'])
                env = {'__name__': 'substitution'}
                exec(checked['pythonTheory'], env)
                self.assertEqual(self.editor._proof_recipe(env['proof_6'], 0), steps)

    def test_invalid_recipes_do_not_extend_argument(self):
        e = self.editor
        e.ada.notebook(printing=False, mode='console')
        block = e.ada.argument()
        dependent = '[x][Q[x]]:[R[x]]'
        block.assume('[a][P[]][Q[]][R[]][P[a]][[x][P[x]]:[Q[x]]][' + dependent + ']')
        before = list(block._steps)
        apply = ['apply', '[x][P[x]]:[Q[x]]', ['a'], [], []]
        for bad in (['rewrite', [], []], ['rewrite', [apply], [True]],
                    ['rewrite', [apply], [0]], ['rewrite', [apply[:4]], []],
                    ['rewrite', [apply[:4] + ['conditional']], []],
                    ['rewrite', [apply[:3] + [['a'], []]], []],
                    ['rewrite', [['apply', '[x]:[z][Q[z]]', ['a'], [], []]], []],
                    ['rewrite', [['apply', '[x]:[]', ['a'], [], []]], []],
                    ['rewrite', [['restate', '[]']], []],
                    ['rewrite', [['assume', '[P[a]]']], []],
                    ['rewrite', [['restate', 'P[a]']], []]):
            with self.subTest(operation=bad):
                self.assertFalse(e._valid_saved_operations([bad]))
        for parts, order in (([apply, ['apply', dependent, ['a'], [], []]], []),
                             ([apply, ['restate', '[Q[a]]']], []),
                             ([apply], [2]), ([apply[:4] + [[2]]], [])):
            with self.subTest(parts=parts, order=order):
                with self.assertRaisesRegex(ValueError, 'do not prove this goal'):
                    e._saved_derivation(block, e.ada.exp('[Q[a]]'), [['rewrite', parts, order]], None)
                self.assertEqual(before, block._steps)


if __name__ == '__main__':
    main()
