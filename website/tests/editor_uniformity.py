"""Uniformity is a search constraint and a separate advisory line diagnostic."""

from contextlib import ExitStack
from unittest import TestCase, main

from search_separation import ROOT, runtime


class Uniformity(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada

    def rows(self, lines, cache=None, seconds=0):
        self.ada.notebook(printing=False, mode='console')
        cache = cache or self.editor.DocumentCache()
        return self.editor.run_document(lines, [str(i+1) for i in range(len(lines))],
                                        cache=cache, seconds=seconds)['rows']

    def test_masks_are_compared_per_binding_and_not_by_slot_count(self):
        uniform = self.ada.uniform_expression
        self.assertTrue(uniform('[P[][]][P[][x]]:[P[][y]]'))
        expr = '[P[][]][P[][x]]:[P[y][]]'
        self.assertFalse(uniform(expr))
        message = self.editor._uniform_message('statement', self.editor._uniform_issues(expr)[0])
        self.assertIn('Places 1, 2 of P(,)', message)
        self.assertTrue(uniform('[[P[]]:[P[x]]][[P[]]:[Q[P[]]]]'))
        self.assertFalse(uniform('[P[]][[P[]]:[Q]]:[P[x]]'))
        self.assertFalse(uniform('[T[P[]]][P[x]]', {'P[]'}))

    def test_check_only_and_explicit_parameter(self):
        prefix = ['Theory R', 'Formulators a, V(), d',
                  'Axiom For any F(), if F(d) then F(a)', 'Axiom V(d) implies V(d)',
                  'Theorem V(a) implies V(d)', 'Proof']
        for form, mixed in [('(V() implies V(d))', True), ('(u) ↦ (V(u) implies V(d))', False)]:
            with self.subTest(form=form):
                rows = self.rows(prefix + ['Conclude by @3 with '+form+': V(a) implies V(d)', 'QED'])
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                self.assertEqual([i for i,r in enumerate(rows) if r.get('uniformity')], [6] if mixed else [])
                if mixed:
                    self.assertIn('Non-uniform template. Place 1 of V()', rows[6]['uniformity'][0])

    def test_check_complete_instance_before_discharging_premises(self):
        rows = self.rows(['Theory Example', 'Formulators T(), N(), c',
                          'Axiom For any P(), Q(), if P(c) then T(Q())', 'Axiom N(c)',
                          'Theorem T(N())', 'Proof', 'Conclude by @3 with N(), N(): T(N())', 'QED'])
        self.assertTrue(all(r['status'] == 'ok' for r in rows))
        self.assertEqual([i for i,r in enumerate(rows) if r.get('uniformity')], [6])
        self.assertIn('Non-uniform specialisation. Place 1 of N()', rows[6]['uniformity'][0])
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for item in ('T[]', 'N[]', 'c', 'N[c]', '[P[]][Q[]][P[c]]:[T[Q[]]]'):
            theory.assume(item)
        arg = self.ada.argument(theory, theme='fitch', dialect='original')
        goal = self.ada.exp('[T[N[]]]')
        recipe = [['apply', str(arg._available()[-1]), ['N[]','N[]'], []]]
        with self.editor._uniform_scope(True):
            self.assertFalse(self.editor._reuse_proof(arg, goal, recipe))
            self.assertFalse(arg._steps)
        self.assertTrue(self.editor._reuse_proof(arg, goal, recipe))

    def test_discharged_block_and_ambient_declaration(self):
        rows = self.rows(['Theory Example', 'Formulators T(), N(), c', 'Axiom T(N())',
                          'Proof', 'Assume N(c)', 'Conclude T(N())', 'QED'])
        self.assertTrue(all(r['status'] == 'ok' for r in rows))
        self.assertEqual([i for i,r in enumerate(rows) if r.get('uniformity')], [6])
        self.assertIn('N()', rows[6]['uniformity'][0])

    def test_reconsider_direct_citation_when_switch_changes(self):
        cache = self.editor.DocumentCache()
        lines = ['Theory R', 'Formulators T(), c', 'Axiom For any X(), if X(c) then T(X())',
                 'Theorem For any X(), if X(c) then T(X())', 'Prove @4']
        for enabled in (False, True, False):
            cache.uniform_search = enabled
            row = self.rows(lines, cache, .2)[-1]
            self.assertEqual(row['status'], 'miss' if enabled else 'ok')
            if enabled:
                self.assertIn('Non-uniform goal', row['message'])

    def test_exit_after_exception_restores_ordinary_checking(self):
        def hooks():
            return (self.ada._instantiate_inference, self.ada._prepare_specialisation,
                    self.ada.argument._record)
        before = hooks()
        with self.assertRaises(RuntimeError):
            with self.editor._uniform_scope(True), self.editor._uniform_scope(True):
                self.assertTrue(self.ada.uniform_search_active())
                raise RuntimeError('stop')
        self.assertEqual(hooks(), before)
        self.assertFalse(self.ada.uniform_search_active())


if __name__ == '__main__':
    main()
