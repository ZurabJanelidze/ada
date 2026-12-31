"""v63 syntax, discharge, and empty-output safety. Run with python3 -B."""
from itertools import product
from pathlib import Path
import sys
from unittest import TestCase, main

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src/editor'))
import ada_v63 as ada
import ada_v62 as previous


class EmptyBlocks(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode='console')
        previous.notebook(printing=False, mode='console')

    def context(self):
        t = ada.argument(auto_declare=False)
        t.assume('a', 'P[]', 'Q[]', 'P[a]')
        return t

    def test_all_pure_markers_are_structural(self):
        self.assertTrue(ada.isSta(ada.N))
        self.assertEqual(ada.components(ada.N), [])
        self.assertEqual(ada.components('[]'), [''])
        for n in range(1, 8):
            for chars in product('!:', repeat=n):
                word = ''.join(chars)
                statement = '[' + word + ']'
                self.assertTrue(ada.isArg(word))
                self.assertEqual(ada.argumentBlocks(word), tuple((ch, '') for ch in chars))
                self.assertFalse(ada.isVar(word))
                self.assertFalse(ada.isSVar(statement))
                self.assertFalse(ada._isDeclarationToken(word))
                for collect in (ada.contextVars, ada.contextTokens, ada.reservedVars, ada.reservedTokens):
                    self.assertEqual(collect(statement), [])
                self.assertFalse(ada.semanticEquivalence(statement, '[x]'))
                self.assertFalse(ada.evidenceEquivalence(statement, '[x]'))
                self.assertFalse(ada.semanticEquivalence('P'+statement, 'P[x]'))
                self.assertTrue(ada.isVar(word+'x'))
                self.assertTrue(ada.isVar('x'+word))
        self.assertFalse(ada.evidenceEquivalence('[:]', '[:[x]]'))
        self.assertFalse(ada.evidenceEquivalence('[:[:]]', '[:[x]]'))
        self.assertTrue(previous.semanticEquivalence('[:]', '[x]'))

    def test_finite_arities_and_empty_blocks(self):
        for m, n in product((0, 1, 2, 3, 17), repeat=2):
            left, right = '[]'*m, '[]'*n
            formula = left + ':' + right
            for marker in ('', '!'):
                rule = marker + formula
                self.assertTrue(ada.isInf(rule))
                self.assertEqual(ada._inference_parts(rule), (left, right))
                opening = (('!', left),) if marker or left else ()
                self.assertEqual(ada.argumentBlocks(rule), opening + ((':', right),))
        self.assertNotEqual(ada.argumentBlocks('!:[]'), ada.argumentBlocks(':[]'))
        self.assertNotEqual(ada.argumentBlocks('![]:'), ada.argumentBlocks('!:'))
        self.assertFalse(ada.isArg('@:[]'))
        self.assertFalse(ada.isArg('#![]'))
        self.assertFalse(ada.isInf('::'))

    def test_empty_statement_and_truth_are_mutually_derivable(self):
        truth = ada.exp('[:]')
        self.assertEqual(ada.components(truth), [':'])
        self.assertFalse(ada.semanticEquivalence(ada.N, truth))
        self.assertFalse(ada.evidenceEquivalence(ada.N, truth))
        p = ada.argument(auto_declare=False)
        for rule in ('[:[:]]', '[[:]:]'):
            fresh = ada.argument(auto_declare=False)
            self.assertEqual(fresh.compute(rule), rule)
            self.assertEqual(p.compute(rule), rule)
        self.assertEqual(p.conclude('[:[:]]'), truth)
        self.assertEqual(p.conclude('[[:]:]'), ada.N)
        self.assertEqual(p.end(), ada.N)
        self.assertEqual(ada.note(p), ada.N)
        self.assertIn('Empty statement', ada._notebook[-1])
        self.assertNotIn('No result selected', ada._notebook[-1])

    def test_absence_empty_slot_and_fact(self):
        p = self.context()
        for opening, raw, expected in (
            (None, '', '[P[a]]'), ((), '!', '[:[P[a]]]'), ((ada.N,), '!', '[:[P[a]]]'),
            (('[]',), '![]', '[[]:[P[a]]]'), (('P[a]',), '![P[a]]', '[[P[a]]:[P[a]]]')):
            child = ada.argument(p)
            if opening is not None:
                child.assume(*opening)
            child.restate('P[a]')
            self.assertEqual(child(), '@['+raw+':[P[a]]]')
            self.assertEqual(child.end(), expected)
            self.assertEqual(child.end(), expected)
            self.assertEqual(p.conclude(child), expected)
            if raw == '!':
                self.assertEqual(p.conclude(child, apply=True), '[P[a]]')
            else:
                with self.assertRaises(ValueError):
                    p.conclude(child, apply=True)
        self.assertEqual(ada.N.proposition(statement='[P[a]]'), '[P[a]]')
        self.assertEqual(ada.N.proposition(ada.N, statement='[P[a]]'), '[:[P[a]]]')
        self.assertEqual(ada.N.proposition(ada.N, statement=ada.N), '[:]')
        self.assertEqual(ada.N.proposition(ada.N), ada.N)

    def test_step_out_propagates_empty_conclusion_without_evidence(self):
        p = self.context()
        for mode in ('empty', 'discard', 'missing'):
            outer = ada.argument(p)
            outer.assume()
            outer.restate('P[a]')
            child = ada.argument(outer)
            if mode != 'missing':
                self.assertEqual(child.conclude(ada.N), ada.N)
            child.end(*((ada.N,) if mode == 'discard' else ()))
            before = outer()
            self.assertEqual(outer.conclude(child), ada.N)
            self.assertEqual(outer(), '@[!:[P[a]]@[:]:]' if mode == 'empty' else before)
            self.assertEqual(outer.end(), '[:]' if mode == 'empty' else '[:[P[a]]]')
            outer.proof()
        b = ada.argument(p)
        b.assume()
        b.conclude('')
        b.end()
        self.assertEqual(p.conclude(b, apply=True), ada.N)
        self.assertEqual(p._steps[-1], ('conclusion', ada.N))

    def test_direct_result_is_not_an_implicit_application(self):
        p = self.context()
        b = ada.argument(p)
        b.assume()
        b.restate('P[a]')
        self.assertEqual(b.end(), '[:[P[a]]]')
        p.conclude(b)
        c = ada.argument(p)
        c.restate('[:[P[a]]]')
        self.assertEqual(c.end(), '[:[P[a]]]')
        self.assertEqual(p.conclude(c), '[:[P[a]]]')
        with self.assertRaises(ValueError):
            p.conclude(c, apply=True)

    def test_empty_output_never_introduces_a_fact_or_pin(self):
        p = self.context()
        for premise in ('', '[]', '[][]', '[P[a]]', '[Q[a]]'):
            child = ada.argument(p)
            child.assume(premise)
            child.conclude(ada.N)
            result = '['+premise+':]'
            self.assertEqual(child.end(), result)
            self.assertEqual(p.conclude(child), result)
            self.assertEqual(ada.contextTokens(result), [])
            if premise in ('', '[P[a]]'):
                self.assertEqual(p.conclude(result), ada.N)
            else:
                with self.assertRaises(ValueError):
                    p.rewrite(ada.use(result, full_only=True))
            with self.assertRaises(ValueError):
                p.rewrite(ada.use(result, take=(1,)))
            for goal in ('[]', '[Q[a]]', '[:[]]', '[:[Q[a]]]', '[[R[]][u]:[R[u]]]'):
                with self.assertRaises(ValueError):
                    p.restate(goal)
                self.assertEqual(p.compute(goal), ada.N)
            self.assertEqual(set(p._fixed_tokens.local), {'a', 'P[]', 'Q[]'})
        self.assertEqual(p.restate('P[a]'), '[P[a]]')

    def test_mixed_blocks_and_comments(self):
        parent = self.context()
        child = ada.argument(parent)
        child.comment('Q[a]')
        child.assume()
        child.comment('P[a]')
        child.conclude('')
        child.comment('Q[a]')
        child.restate('P[a]')
        self.assertEqual(child.end(), '[:[P[a]]]')
        self.assertEqual(child.proof_source(), '@[#[Q[a]]!#[P[a]]:#[Q[a]]:[P[a]]]')
        parent.conclude(child)
        self.assertIn(child(), parent())
        self.assertNotIn('#', parent._logical_stat)
        parent.proof()

    def test_no_discharge_of_a_private_witness_with_empty_output(self):
        p = self.context()
        rule = p.assume(':[w][P[w]]')
        child = ada.argument(p)
        w, fact = ada.components(child.conclude(rule))
        child.assume(fact)
        child.conclude(ada.N)
        with self.assertRaises(ValueError):
            child.end()
        child.end(ada.N)
        self.assertEqual(p.conclude(child), ada.N)
        self.assertNotIn(w, p._fixed_tokens)

    def test_zero_output_search_and_prior_kernel_identity_interpretation(self):
        # Replacing a zero-output conclusion by a fresh closed identity
        # gives a derivable rule in v62, even with open premise positions.
        for left in ('', '[]', '[][]', '[P[a]]'):
            p = ada.argument(auto_declare=False)
            self.assertEqual(p.compute('['+left+':]'), '['+left+':]')
            self.assertEqual(p.compute('[Q[a]]'), ada.N)
            q = previous.argument(auto_declare=False)
            if left:
                q.assume(left)
            identity = previous.argument(q)
            identity.assume('z', 'G[]', 'G[z]')
            identity.restate('G[z]')
            identity.end()
            theorem = q.conclude(identity)
            self.assertEqual(previous.order(theorem), 0)
            self.assertEqual(q.end(), '['+left+':'+theorem+']')


if __name__ == '__main__':
    main()
