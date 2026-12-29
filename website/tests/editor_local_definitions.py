"""Exercise proof-local naming against the public v61 checker, with search off."""
from unittest import TestCase, main

from search_separation import build_checker, runtime


class LocalDefinitions(TestCase):
    @classmethod
    def setUpClass(cls):
        files = build_checker.engine_parts(build_checker.EDITOR, '61')[1]['sources']
        html = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                       for tag, name in [('ada-source', 'ada.py'),
                                         ('language-source', 'ada_editor_engine.py')])
        worker = runtime(html)
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, *commands):
        self.engine.ada.notebook(printing=False, mode='console')
        cache = self.engine.DocumentCache()
        cache.strict_insertion = True
        lines = ['Theory Transitivity', 'Theorem For any x, y, z, if x=y and y=z then x=z',
                 'Proof !checking @2', 'Assume x=y and y=z', *commands, 'QED', 'Proof of @2 by @3']
        numbers = ['1', '2', '3', *(f'3.{i+1}' for i in range(len(commands)+2)), '3.0']
        return self.engine.run_document(lines, numbers, seconds=0, cache=cache)

    def test_checked_conversions_and_replay(self):
        report = self.check('Introduce F(u) = x=u', 'Conclude that F(y) by definition',
                            'Conclude that F(z) by substitution with y=z',
                            'Conclude that x=z by definition', 'Conclude that x=z by definition')
        rows = report['rows']
        self.assertEqual([r.get('message') for r in rows if r['status'] != 'ok'], [])
        self.assertEqual(rows[1].get('provedBy'), '@3')
        self.assertEqual([r['definitionUse']['direction'] for r in rows if r.get('definitionUse')],
                         ['fold', 'unfold', 'restate'])
        self.assertEqual(rows[5]['definitionUse']['formulator'], 'F()')
        self.assertEqual(rows[5]['value'], '[F[y]]')
        self.assertEqual(rows[6]['value'], '[F[z]]')
        self.assertEqual(rows[7]['definitionUse']['source'], 'F(z)')
        self.assertIn('.introduce(', report['pythonTheory'])
        replay = {'__name__': 'local_definition_replay'}
        exec(report['pythonTheory'], replay)
        theory, = replay['theories']
        self.assertNotIn('F[]', theory._fixed_tokens)
        ada = self.engine.ada
        self.assertFalse(ada._missing_components(ada.components(rows[1]['value']), (),
                                                 theory._fixed_tokens, known=theory._evidence()))

    def test_wrong_instance_and_missing_premise(self):
        for commands in [
            ('Introduce F(u) = x=u', 'Conclude that F(z) by definition'),
            ('Introduce F(u) = x=u', 'Conclude that F(y) by definition',
             'Conclude that F(z) by substitution with x=y'),
            ('Introduce F(u) = x=u', 'Conclude that F(y) by definition',
             'Conclude that x=z by definition'),
            ('Introduce F(u) = x=u', 'Introduce F(v) = y=v'),
            ('Introduce F(u) = w=u',),
            ('Introduce F(u) = F(u)',),
            # Even if the target happens to be available, the stated
            # conversion and the cited fact must match the definition.
            ('Introduce F(t) = t=z', 'Conclude that F(y) by definition',
             'Conclude that x=y from F(y) by definition'),
            ('Introduce F(t) = t=z', 'Conclude that F(y) by definition',
             'Conclude that y=z from F(x) by definition'),
            ('Introduce F(t) = x=t', 'Conclude that F(x) from F(z) by substitution with y=z'),
            ('Introduce F(t) = t=z', 'Conclude that F(x) from F(y) by substitution with y=z'),
        ]:
            with self.subTest(commands=commands):
                report = self.check(*commands)
                last = report['rows'][-3]
                self.assertEqual(last['status'], 'error')
                self.assertNotIn('definitionUse', last)
                self.assertNotIn('provedBy', report['rows'][1])


if __name__ == '__main__':
    main()
