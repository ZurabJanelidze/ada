"""Closure uses the completed argument in its actual opening scope."""
from pathlib import Path
import sys
from unittest import TestCase, main

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src/editor'))
import ada_v64 as ada
import ada_v63 as previous


class AccessibleClosure(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode='console')
        self.parent = ada.argument(auto_declare=False)
        self.parent.assume('a', 'P[]', 'Q[]')

    @staticmethod
    def identity(parent):
        a = ada.argument(parent)
        a.assume('P[a]')
        a.restate('P[a]')
        a.end()
        return a

    def test_closure_does_not_require_publishing_or_stating_a_theorem(self):
        source = self.identity(self.parent)
        a = ada.argument(self.parent)
        result = '[[P[a]]:[P[a]]]'
        with self.assertRaises(ValueError):
            a.restate(result)
        self.assertEqual(a.conclude(source), result)
        self.assertIn('Closure of Argument', ada._notebook[-1])
        self.assertEqual(a.deduce(ada.close(source)), result)
        self.assertEqual(a.rewrite(ada.close(source)), result)
        self.assertIn(source(), a.proof_source())
        self.assertEqual(a.end(), result)
        a.proof()
        self.assertEqual(self.parent._steps, [('assumption', '[a][P[]][Q[]]')])

    def test_nested_closure_reuses_export_and_can_apply_only_with_evidence(self):
        source = self.identity(self.parent)
        rule = self.parent.rewrite(ada.close(source))
        a = ada.argument(ada.argument(self.parent))
        with self.assertRaises(ValueError):
            a.rewrite(ada.use(source, full_only=True))
        self.assertEqual(a(), '@[]')
        a.assume('P[a]')
        self.assertEqual(a.rewrite(ada.close(source), ada.cite('P[a]')), rule + '[P[a]]')
        self.assertEqual(a.rewrite(ada.use(source, full_only=True)), '[P[a]]')
        self.assertNotIn(source(), a.proof_source())
        call = a._display_notes[2][0]
        self.assertEqual(call.python('a', {id(source._steps): 'earlier'}),
                         'a.rewrite(ada.use(earlier, full_only=True))')
        with self.assertRaises(ValueError):
            call.python('a')

    def test_later_closure_cannot_change_the_selection_or_leak_private_lines(self):
        s = ada.argument(self.parent)
        s.assume('P[a]', 'Q[a]')
        s.restate('Q[a]')
        s.restate('P[a]')
        result = s.end()
        a = ada.argument(self.parent)
        for request in (ada.cite(s), ada.close(s, 'Q[a]'), ada.use(ada.close(s, 'Q[a]')),
                        ada.cite('P[a]'), ada.cite('Q[a]')):
            with self.assertRaises(ValueError):
                a.rewrite(request)
            self.assertEqual(a(), '@[]')
        self.assertEqual(a.conclude(s), result)
        self.assertEqual(self.parent.rewrite(ada.close(s, 'Q[a]')), '[[P[a]][Q[a]]:[Q[a]]]')

    def test_visibility_is_frozen_even_when_no_parent_line_was_added(self):
        p = self.parent
        unfinished = ada.argument(p)
        unfinished.assume('P[a]')
        early = ada.argument(p)
        with self.assertRaises(ValueError):
            early.conclude(unfinished)
        unfinished.end('P[a]')
        before = p._completed
        unfinished.end()
        self.assertEqual(p._completed, before)
        late = ada.argument(p)
        private = self.identity(early)
        for receiver, source in [(early, unfinished), (ada.argument(early), unfinished),
                                 (late, private), (p, private), (late, late),
                                 (ada.argument(auto_declare=False), unfinished)]:
            with self.assertRaises(ValueError):
                receiver.conclude(source)
        self.assertEqual(late.conclude(unfinished), '[[P[a]]:[P[a]]]')

    def test_branch_children_keep_their_relative_opening_boundaries(self):
        p = self.parent
        self.identity(p)
        branch = p._branch()
        first = self.identity(branch)
        branch.conclude(first)
        second = ada.argument(branch)
        second.conclude(first)
        second.end()
        branch.conclude(second)
        prior = ada.argument(p)
        p._accept_branch(branch)
        with self.assertRaises(ValueError):
            prior.conclude(second)
        late = ada.argument(p)
        self.assertEqual(late.conclude(first), late.conclude(second))
        self.assertEqual(late.proof_source().count('@'), 1)

    def test_local_pins_and_specialisation_remain_hygienic(self):
        p = self.parent
        p.assume('P[a]')
        s = ada.argument(p)
        s.assume('x', 'P[x]')
        s.restate('P[x]')
        rule = s.end()
        a = ada.argument(p)
        a.assume('x')
        result = a.conclude(s)
        self.assertNotEqual(rule, result)
        self.assertNotIn('[x]', result)
        self.assertEqual(a.rewrite(ada.use(s, 'a', full_only=True)), '[P[a]]')
        self.assertEqual(s.end(), rule)

    def test_public_output_declaration_is_fresh_on_each_closure(self):
        p = self.parent
        rule = p.assume(':[w][P[w]]')
        s = ada.argument(p)
        s.conclude(rule)
        s.end()
        original = p.conclude(s)
        a = ada.argument(p)
        results = [original, a.conclude(s), a.rewrite(ada.close(s))]
        self.assertEqual(len(set(results)), 3)
        for result in results:
            w, fact = ada.components(result)
            self.assertEqual(fact, 'P[' + w + ']')

    def test_nothing_is_an_explicit_citation_and_not_an_open_slot(self):
        for conclude in (lambda a: a.conclude(ada.N), lambda a: a.rewrite(ada.cite(ada.N)),
                         lambda a: a.deduce(ada.cite())):
            a = ada.argument(self.parent)
            a.assume()
            a.restate()
            self.assertEqual(a(), '@[!]')
            self.assertEqual(conclude(a), ada.N)
            self.assertIn('Citation', ada._notebook[-1])
            self.assertEqual(a(), '@[!:]')
            with self.assertRaises(ValueError):
                a.restate('[]')
            self.assertEqual(a.end(), '[:]')
            b = ada.argument(self.parent)
            self.assertEqual(b.conclude(a), '[:]')
            self.assertEqual(b.conclude(a, apply=True), ada.N)
            self.assertEqual(b._steps[-1], ('conclusion', ada.N))

    def test_explicit_empty_result_differs_from_discard_or_no_line(self):
        p = self.parent
        for action in ('explicit', 'discard', 'missing'):
            a = ada.argument(p)
            if action != 'missing':
                a.conclude('')
            a.end(*((ada.N,) if action == 'discard' else ()))
            b = ada.argument(p)
            if action == 'explicit':
                self.assertEqual(b.rewrite(ada.close(a)), ada.N)
                self.assertEqual(b._steps, [('conclusion', ada.N)])
            else:
                with self.assertRaises(ValueError):
                    b.conclude(a)
                self.assertEqual(b._steps, [])
                before = p()
                self.assertEqual(p.rewrite(ada.close(a)), ada.N)
                self.assertEqual(p(), before)

    def test_v63_keeps_its_original_scope(self):
        previous.notebook(printing=False, mode='console')
        root = previous.argument(auto_declare=False)
        a = previous.argument(root)
        a.assume()
        a.conclude(previous.N)
        a.end()
        with self.assertRaises(ValueError):
            previous.argument(root).conclude(a)


if __name__ == '__main__':
    main()
