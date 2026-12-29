"""Check # entries using the v61 kernel or the matching standalone ada.py."""

from pathlib import Path
import sys
import unittest
from unittest.mock import patch


HERE = Path(__file__).resolve().parent
if (HERE / 'ada.py').is_file():
    import ada
else:
    sys.path.insert(0, str(HERE.parent / 'src' / 'editor'))
    try:
        import ada_v61 as ada
    finally:
        sys.path.pop(0)


class GoalEntries(unittest.TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode='console')
        self.theory = ada.argument()
        self.theory.assume('a', 'P[]', 'Q[]', 'R[]')

    def test_syntax_and_ordinary_hashes(self):
        self.assertEqual(ada.__version__, '61')
        body = '#[P[a]][Q[a]]![a]#[[x]:[Q[x]]]@[#[R[a]]:[P[a]]]:[R[a]]'
        self.assertTrue(ada.isArg(body))
        self.assertFalse(ada.isInf(body))
        self.assertEqual(ada.argumentBlocks(body), (
            ('#', '[P[a]][Q[a]]'), ('!', '[a]'), ('#', '[[x]:[Q[x]]]'),
            ('@', '[#[R[a]]:[P[a]]]'), (':', '[R[a]]')))
        for text in ('#', '##[]', '#[]!', '![]#', 'value#[]', '[]#[]'):
            self.assertFalse(ada.isArg(text))
        self.assertEqual(ada.argumentBlocks('#[value#[a]]'), (('#', '[value#[a]]'),))
        self.assertEqual(ada.contextTokens('#[x][P[]]![y]#[z]'), ['y'])
        self.assertEqual(ada.contextTokens('literal#[x]'), ['x'])
        self.assertEqual(ada.order('literal#[]'), 1)
        self.assertEqual(ada.order('![a]#[P[]][Q[]][]'), 0)
        self.assertEqual(ada.complexityUnits('literal#[x]'), 2)

    def test_reference_is_data_only(self):
        proof = ada.argument(self.theory)
        note = proof.comment('P[a]', 'Q[a]', name='Goal 1')
        self.assertEqual(note, '[P[a]][Q[a]]')
        self.assertEqual(proof(1), note)
        self.assertEqual(ada.select(proof(1), 2), '[Q[a]]')
        self.assertEqual(proof(), '@[#[P[a]][Q[a]]]')
        self.assertEqual(proof._logical_stat, '@[]')
        self.assertEqual(proof._steps, [])
        self.assertNotIn('P[a]', proof._available())
        for operation in (proof.restate, proof.conclude, proof.deduce, proof.end):
            with self.subTest(operation=operation.__name__):
                with self.assertRaises(ValueError):
                    operation(proof(1))
        self.assertEqual(proof.compute(proof(1)), ada.N)
        child = ada.argument(proof)
        with self.assertRaises(ValueError):
            child.restate(note)
        self.assertEqual(child.compute(note), ada.N)
        self.assertEqual(proof.end(), ada.N)
        with self.assertRaises(ValueError):
            self.theory.rewrite(ada.cite(proof))
        with self.assertRaises(ValueError):
            proof.comment('R[a]')

    def test_a_commented_rule_cannot_be_applied(self):
        proof = ada.argument(self.theory)
        proof.assume('P[a]')
        proof.comment('[P[a]]:[Q[a]]')
        with self.assertRaises(ValueError):
            proof.conclude(proof(2))
        self.assertEqual(proof.compute('Q[a]'), ada.N)
        self.assertEqual(proof.end(), ada.N)

    def test_a_goal_is_usable_only_after_a_real_derivation(self):
        self.theory.assume('[P[a]]:[Q[a]]')
        proof = ada.argument(self.theory)
        proof.assume('P[a]')
        proof.comment('Q[a]', 'R[a]')
        self.assertEqual(proof.compute(proof(2)), ada.N)
        self.assertEqual(proof(), '@[![P[a]]#[Q[a]][R[a]]]')
        target = ada.select(proof(2), 1)
        self.assertEqual(proof.compute(target), target)
        self.assertEqual(proof(3), target)
        self.assertEqual(proof.restate(target), target)
        proof.comment('R[a]')
        self.assertEqual(proof.end(), '[[P[a]]:[Q[a]]]')
        self.assertEqual(proof._steps, [('assumption', '[P[a]]'),
                                        ('conclusion', '[Q[a]]'), ('conclusion', '[Q[a]]')])
        self.assertEqual(proof(), '@[![P[a]]#[Q[a]][R[a]]:[Q[a]]:[Q[a]]#[R[a]]]')
        proof.proof()
        self.assertIn('Apply [P[a]]:[Q[a]]', ada._notebook[-1])
        self.assertIn('# [Q[a]][R[a]]', ada._notebook[-1])
        self.assertNotIn('R[a]', self.theory.conclude(proof))

    def test_comments_do_not_reserve_or_bind_names_or_change_badges(self):
        def build(with_comments):
            p = ada.argument(self.theory, auto_declare=True)
            if with_comments:
                p.comment('x', 'F[]', 'P[]', '[u]:[u]', '[]')
                self.assertFalse(p._fixed_tokens.local)
            p.assume('x', 'F[]', 'F[x]')
            p.restate('F[x]')
            if with_comments:
                p.comment('z', 'R[z]')
            return (p.end(), p._logical_stat, p.isSaturated(), p.replacementBadge(),
                    p.freeSlotsOnly(), p.complexity(), p().complexity(), ada.isSaturated(p()))
        self.assertEqual(build(True), build(False))

    def test_nested_renaming_and_replay(self):
        root = self.theory
        sub = ada.argument(root)
        sub.assume('y', 'P[y]')
        sub.comment('P[y]')
        inner = ada.argument(sub)
        inner.comment('P[y]')
        inner.restate(inner(1))
        inner.end()
        sub.conclude(inner)
        sub.end()
        root.assume('y')  # The exported child must freshen its local y.
        root.conclude(sub)
        self.assertEqual(root().count('#'), 2)
        self.assertEqual(root.proof_source().count('#'), 2)
        self.assertEqual(root.complexity(), root().complexity())
        block = ada.argumentBlocks(root()[2:-1])[-2]
        steps = ada.argumentBlocks(block[1][1:-1])
        renamed = ada.select(steps[0][1], 2)
        self.assertNotEqual(renamed, '[P[y]]')
        self.assertEqual(steps[1], ('#', renamed))
        self.assertEqual(steps[2], ('@', '[#' + renamed + ':' + renamed + ']'))
        root.proof('narrative')
        self.assertEqual(ada._notebook[-1].count('Comment'), 2)
        self.assertNotIn('#', root._logical_stat)

    def test_simultaneous_child_selections(self):
        self.theory.assume('P[a]')
        sub = ada.argument(self.theory)
        sub.assume('P[a]')
        sub.comment('P[a]')
        sub.restate(sub(2))
        sub.end()
        result = self.theory.rewrite(ada.cite(sub), ada.use(sub), ada.close(sub))
        self.assertEqual(result, '[![P[a]]:[P[a]]][P[a]][[P[a]]:[P[a]]]')
        self.assertEqual(self.theory().count('#[P[a]]'), 3)
        self.theory.proof()
        self.assertEqual(ada._notebook[-1].count('# [P[a]]'), 3)
        self.assertEqual(ada._notebook[-1].count('Citation'), 3)
        self.assertNotIn('#', self.theory._logical_stat)

    def test_bad_syntax_and_failed_output_are_atomic(self):
        proof = ada.argument(self.theory)
        self.assertEqual(proof.comment(), ada.N)
        self.assertEqual(proof.comment(''), ada.N)
        with self.assertRaises(ValueError):
            proof.comment('P[')
        with patch.object(ada, '_write_notebook', side_effect=OSError('offline')):
            with self.assertRaises(OSError):
                proof.comment('Q[a]')
        self.assertEqual(proof(), '@[]')
        proof.comment('P[a]')
        proof.comment('Q[a]')
        self.assertEqual(proof(1), '[P[a]]')
        self.assertEqual(proof(2), '[Q[a]]')
        self.assertEqual(proof(), '@[#[P[a]]#[Q[a]]]')


if __name__ == '__main__':
    unittest.main()
