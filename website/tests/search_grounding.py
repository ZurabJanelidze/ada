"""Regression checks for term discovery under nested quantifiers."""

from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class Grounding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.search = importlib.import_module('ada_search')

    def check_goal(self, laws, goal, succeeds):
        ada = self.editor.ada
        ada.notebook(printing=False, mode='console')
        theory = ada.argument(name='Example', theme='theory', dialect='original', auto_declare=True)
        for token in ('P[]', 'Q[]', 'R[]', 'h[]', 'K[][]', 'c'):
            theory.assume(token)
        for law in laws:
            theory.assume(ada.exp(law))
        proof = ada.argument(theory, theme='fitch', dialect='original')
        goal = ada.exp(goal)
        scope = self.search._AnonymousScope(proof, goal)
        proposals = self.search._ground_proposals(scope.trial, scope.request, monotonic() + 2)
        if not succeeds:
            self.assertFalse(proposals)
            return
        self.assertTrue(proposals)
        recipe = proposals[0][1]
        self.assertTrue(self.editor._reuse_proof(scope.trial, scope.request, recipe))
        self.assertTrue(self.editor._reuse_proof(proof, goal, scope.translate(recipe)))

    def test_nested_formulator_cannot_receive_compound_object(self):
        # Matching Q[h[c]] fixes y, but leaves the local F unassigned.
        # Substituting h[c] for F used to construct a term with a tuple
        # where the head symbol should be, crashing the next application.
        for form in ('[F[]][P[F[y]]]', '[F[][]][P[F[y][y]]]'):
            with self.subTest(form=form):
                laws = ('[[y]:[' + form + ':[Q[y]]]]', '[[x][R[x]]:[Q[x]]]')
                self.check_goal(laws, '[Q[h[c]]]', False)
                self.check_goal(laws, '[[a][R[h[a]]]:[Q[h[a]]]]', True)

    def test_object_parameter_still_supplies_compound_terms(self):
        # The inner x may be instantiated with a term. That supplies the
        # composite K expression required by the other rule.
        self.check_goal(('[[y]:[[x][P[K[x][y]]]:[Q[y]]]]', '[[u][v]:[P[K[u][v]]]]'),
                        '[Q[h[c]]]', True)

    def test_only_closed_subterms_escape_a_nested_binder(self):
        s = self.search
        for binder in (s._R_ALL, s._R_EXISTS):
            with self.subTest(binder=binder):
                atom = ('P[]', ('h[]', ('F[]', ('k[]', 'a'))))
                rule = (binder, ('F[]',), (atom,))
                if binder == s._R_ALL:
                    rule += ((),)
                self.assertEqual(s._h_roots((rule,)), (('k[]', 'a'), 'a'))


if __name__ == '__main__':
    unittest.main()
