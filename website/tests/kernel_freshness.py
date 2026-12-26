"""Compare actual kernel records. Run with python3 -B tests/kernel_freshness.py."""
import sys
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src/editor"))
import ada_v54 as previous
import ada_v55 as current


class StoredProofFreshness(TestCase):
    def setUp(self):
        for ada in (previous, current):
            ada.notebook(printing=False, mode="console")

    def same(self, old, new, fixed=()):
        # Use the previous kernel for both operands. The pin vector alone
        # would miss merging two different parameters of the same inference.
        old, new = str(old), str(new)
        self.assertTrue(previous.semanticEquivalence(old, new, tuple(map(str, fixed))), (old, new))
        self.assertEqual(previous._pinBindings(old), previous._pinBindings(new))

    def compare(self, build):
        old, new = build(previous), build(current)
        self.same(old(), new())
        self.same(old._replay_transcript(), new._replay_transcript())
        self.assertEqual([k for k, _ in old._steps], [k for k, _ in new._steps])
        # The compact source must remain a faithful copy. Reading it must
        # neither manufacture the improvement nor change the next deduction.
        raw = new()
        self.same(new._replay_transcript(), new.proof_source())
        self.assertEqual(raw, new())
        return old, new

    def rejected(self, block, operation, *args, **kwargs):
        before = block(), block._steps[:], list(block._witness_tokens)
        with self.assertRaises(ValueError):
            operation(*args, **kwargs)
        self.assertEqual(before, (block(), block._steps, block._witness_tokens))

    def test_computed_identity_is_clean_in_storage(self):
        goal = '[[x]:[[F[]][F[x]]:[F[x]]]]'

        def build(ada):
            a = ada.argument(auto_declare=True)
            self.assertEqual(a.compute(goal), goal)
            self.assertEqual(a._steps[-1], ('conclusion', goal))
            return a

        # Different internal spellings can make a final restatement
        # unnecessary in a subproof. Compare the checked results it exports.
        old, new = build(previous), build(current)
        self.assertEqual(len(old._steps), len(new._steps))
        for (kind, before), (other, after) in zip(old._steps, new._steps):
            self.assertEqual(kind, other)
            self.same(before, after)
        self.assertIn("''", old())
        self.assertNotIn("'", new())
        self.assertEqual(new(), new.proof_source())
        pending = [(new._display_notes, new._steps)]
        while pending:
            notes, steps = pending.pop()
            for _, statement in steps:
                self.assertNotIn("'", statement)
            pending.extend(child for _, child in notes.values() if child)
        self.assertEqual(new.restate(goal), goal)

    def test_late_parent_declaration_cannot_capture_a_child(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('P[]', 'a', 'P[a]')
            child = ada.argument(a)
            child.assume('x', 'P[x]')
            child.restate('P[x]')
            child.end()
            original = child()
            a.assume('x')
            rule = a.conclude(child)
            self.assertEqual(child(), original)
            self.same(rule, '[[u][P[u]]:[P[u]]]', ('P[]', 'a', 'x'))
            self.rejected(a, a.restate, 'P[x]')
            self.assertEqual(a.conclude(rule, 'a'), '[P[a]]')
            return a

        self.compare(build)

    def test_private_spelling_does_not_become_evidence_or_a_parent_witness(self):
        def build(ada):
            a = ada.argument()
            a.assume('P[]', 'a', 'P[a]')
            rule, = ada.components(a.assume(':[x][P[x]]'))
            child = ada.argument(a)
            child.conclude(rule)
            child.end('P[a]')
            self.assertEqual(a.conclude(child), '[P[a]]')
            # This witness appears only inside the completed subargument.
            private, = (t for t in a._private_tokens if t not in a._reserved_tokens)
            self.rejected(a, a.restate, f'P[{private}]')
            self.rejected(a, a._apply, rule, full_only=True, outputs=(private,))
            # A sibling sees the public steps at its opening, not the
            # private transcript. Its declaration must not leak back.
            sibling = ada.argument(a)
            self.assertEqual(sibling.assume(private), private)
            fresh = a.assume(private)
            self.assertNotEqual(fresh, private)
            self.rejected(a, a.restate, f'P[{fresh}]')
            return a

        self.compare(build)

    def test_two_children_and_a_snapshot_between_their_exports(self):
        def build(ada):
            a = ada.argument()
            a.assume('P[]', 'Q[]')
            rule = a.assume(':[x][P[x]]')
            left, right = ada.argument(a), ada.argument(a)
            self.assertEqual(left.conclude(rule), right.conclude(rule))
            left.end()
            right.end()
            x, first = ada.components(a.conclude(left))
            earlier = ada.argument(a)
            y, second = ada.components(a.conclude(right))
            self.assertNotEqual(x, y)
            self.assertEqual(earlier.restate(first), f'[{first}]')
            self.rejected(earlier, earlier.restate, second)
            a.assume(x, f'Q[{x}]')
            self.rejected(a, a.restate, f'Q[{y}]')
            # Mentioning x again in an assumption cannot make this
            # selected witness into a freely dischargeable parameter.
            self.rejected(a, a.end, second)
            return a

        self.compare(build)

    def test_separate_rules_can_reuse_names_but_an_exported_witness_cannot(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('P[]', 'Q[]')
            give, = ada.components(a.assume(':[w][P[w]]'))
            witness = ada.argument(a)
            witness._apply(give, full_only=True, outputs=('x',))
            witness.end()
            for predicate in ('P', 'Q'):
                child = ada.argument(a)
                child.assume('x', f'{predicate}[x]')
                child.restate(f'{predicate}[x]')
                child.end()
                a.conclude(child)
            used = (a._private_tokens | set(a._reserved_tokens.local)) - {'P[]', 'Q[]', 'w'}
            if ada is current:
                self.assertEqual(used, {'x₁', 'x₂'})
            for name in used:
                self.rejected(a, a._apply, give, full_only=True, outputs=(name,))
                self.rejected(a, a.restate, f'P[{name}]')
            exported, fact = ada.components(a.conclude(witness))
            self.assertNotIn(exported, used)
            self.assertEqual(a.restate(fact), f'[P[{exported}]]')
            self.rejected(a, a.restate, f'Q[{exported}]')
            return a

        self.compare(build)

    def test_nested_siblings_reuse_only_names_outside_the_active_path(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('P[]', 'Q[]')
            parent = ada.argument(a)
            parent.assume('x', 'P[x]')
            for predicate in ('P', 'Q', 'P'):
                sub = ada.argument(parent)
                sub.assume("x'", f"{predicate}[x']")
                sub.restate(f"{predicate}[x']")
                sub.end()
                parent.conclude(sub)
            parent.restate('P[x]')
            parent.end()
            a.assume('x₁[]', 'x₂', 'x₂[]')
            a.conclude(parent)
            self.rejected(a, a.restate, 'P[x₂]')
            return a

        _, new = self.compare(build)
        self.assertEqual(new._private_tokens, {'P[]', 'Q[]', 'x₃', 'x₄'})
        self.assertEqual(new._steps[-1][1], '[[x₅][P[x₅]]:[P[x₅]]]')

    def test_disjoint_transfers_skip_a_large_fixed_prefix_once(self):
        a = current.argument(auto_declare=True)
        a.assume('P[]')
        child = current.argument(a)
        child.assume('x', 'P[x]')
        child.restate('P[x]')
        child.end()
        digits = str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')
        a.assume(*(f'x{i}[]'.translate(digits) for i in range(1, 101)))
        # Count candidate inspections so this test is independent of CPU speed.
        history = a._fixed_tokens.history
        with patch.object(history, 'blocked', wraps=history.blocked) as probes:
            for _ in range(100):
                self.assertEqual(a.conclude(child), '[[x₁₀₂][P[x₁₀₂]]:[P[x₁₀₂]]]')
            self.assertLessEqual(probes.call_count, 100 + 4 * 100)
        self.assertEqual(a._private_tokens, {'P[]', 'x₁₀₁'})
        self.assertEqual(len(a._reserved_tokens.local), 102)

    def test_one_long_transfer_skips_its_original_names_once(self):
        a = current.argument(auto_declare=True)
        a.assume('a', 'P[]', 'P[a]')
        child = current.argument(a)
        digits = str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')
        for i in range(1, 101):
            x = f'x{i}'.translate(digits)
            child.assume(f'[{x}][P[{x}]]:[P[{x}]]')
        child.restate('P[a]')
        original = child.end()
        # All 100 source names exclude candidates for the entire transfer.
        # Unwinding each local pin must not cause another 100-name scan.
        with patch.object(current._NameHistory, 'blocked', autospec=True,
                          side_effect=current._NameHistory.blocked) as probes:
            result = a.conclude(child)
            self.assertLessEqual(probes.call_count, 6 * 100)
        self.same(original, result, ('a', 'P[]'))
        self.assertEqual(a._private_tokens, {'a', 'P[]', 'x₁₀₁'})
        self.assertEqual(a().count('[x₁₀₁]'), 300)

    def test_projection_keeps_each_witness_in_the_requested_order(self):
        def build(ada):
            a = ada.argument()
            a.assume('P[]', 'R[][]')
            give = a.assume(':[x][P[x]]')
            extend = a.assume('[x][P[x]]:[z][R[x][z]]')
            b = ada.argument(a)
            x, _ = ada.components(b.conclude(give))
            z, relation = ada.components(b.conclude(extend, x))
            b.conclude(give)  # The last step is not the selected result.
            self.assertEqual(b.end(z, x, relation), f'[{z}][{x}][R[{x}][{z}]]')
            second, first, fact = ada.components(a.conclude(b))
            self.assertNotEqual(first, second)
            self.assertEqual(fact, f'R[{first}][{second}]')
            self.assertEqual(a.restate(fact), f'[{fact}]')
            self.rejected(a, a.restate, f'R[{second}][{first}]')
            self.rejected(a, a.restate, f'P[{first}]')
            return a

        self.compare(build)

    def test_unpinned_heads_and_an_explicit_parameter_stay_distinct(self):
        def build(ada):
            a = ada.argument(auto_declare=False)
            a.assume('a', 'b')
            row = a.assume('F[a]', 'F[b]')
            self.same(row, '[G[a]][K[b]]', ('a', 'b'))
            used = ada.components(row)[0].rootToken()
            active = a.assume(used)
            self.assertNotEqual(active, used)
            self.rejected(a, a.restate, active('a'))
            a.assume(active('b'))
            self.assertEqual(a.restate(active('b')), f'[{active("b")}]')
            return a

        self.compare(build)

    def test_unpinned_heads_stay_distinct_from_a_private_rule_parameter(self):
        def build(ada):
            a = ada.argument(auto_declare=False)
            a.assume('a', 'b', 'P[]', 'P[a]')
            child = ada.argument(a)
            child.assume('F[a]', 'F[b]', '[F₂[]][F₂[a]]:[F₂[a]]')
            child.restate('P[a]')
            child.end()
            a.conclude(child)
            heads = a._private_tokens - {'a', 'b', 'P[]'}
            self.assertEqual(len(heads), 3)
            self.assertFalse(heads & a._reserved_tokens)
            return a

        self.compare(build)

    def test_automatic_declarations_for_independent_heads_cannot_be_swapped(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('a', 'b')
            row = a.assume('P[a]', 'P[b]')
            left, right, first, second = ada.components(row)
            self.assertNotEqual(left, right)
            self.assertEqual((first, second), (left('a'), right('b')))
            self.rejected(a, a.restate, left('b'))
            self.rejected(a, a.restate, right('a'))
            self.assertEqual(a.restate(second, first), f'[{second}][{first}]')
            return a

        _, new = self.compare(build)
        self.assertNotIn("'", new())

    def test_partial_application_preserves_input_order_and_outstanding_premises(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            fixed = ('a', 'b', 'P[]', 'Q[]', 'R[][]')
            a.assume(*fixed)
            rule = a.assume('[F[]][u][v][v][Q[v]][Q[v]]:[w][R[F[a]][w]]')
            pending = a.conclude(rule, 'P[]')
            self.same(pending, '[[v][Q[v]][Q[v]]:[w][R[P[a]][w]]]', fixed)
            note = a._display_notes[len(a._steps)-1][0]
            self.assertEqual([unused for _, unused in note.positions], [False, True, False])
            self.assertFalse(ada.contextTokens(pending))
            self.rejected(a, a.restate, 'Q[b]')
            a.assume('Q[b]')
            w, fact = ada.components(a.conclude(pending, 'b'))
            self.assertEqual(fact, f'R[P[a]][{w}]')
            return a

        self.compare(build)

    def test_shared_pin_repeats_one_parameter_but_keeps_a_different_arity(self):
        def build(ada):
            a = ada.argument(auto_declare=False)
            a.assume('a', 'T[]', 'T[a]', 'P[]')
            rule, = ada.components(a.assume('[x][x][x[]][x[x]]:[P[x]]'))
            parameters = ada._inference_parameters(rule, a._fixed_tokens)
            self.assertEqual([ada.order(t) for t in parameters], [0, 1])
            self.assertNotEqual(parameters[0], parameters[1].replace('[]', ''))
            self.rejected(a, a.conclude, rule, 'T[]', 'a')
            self.assertEqual(a.conclude(rule, 'a', 'T[]'), '[P[a]]')
            return a

        self.compare(build)

    def test_mixfix_outputs_keep_every_slot_and_their_literal_tail(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('a', 'b')
            for token in ('[] ⊕ []', 'F[] of []', '[] is a set', '[]!', '⊙[][]'):
                args = ('a', 'b')[:token.count('[]')]
                use = ada.exp(token)(*args)
                rule = a.assume(f':[{token}][{use}]')
                witness, fact = ada.components(a.conclude(rule))
                self.assertEqual(witness.partition('[')[2], token.partition('[')[2])
                self.assertEqual(fact, witness(*args))
                self.assertEqual(a.restate(fact), f'[{fact}]')
            return a

        _, new = self.compare(build)
        self.assertNotIn("'", new())

    def test_prefixless_witness_gets_one_index_even_after_repeated_discharge(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('a', 'b')
            rule = a.assume(':[[] ⊕ []][[a] ⊕ [b]]')
            chain = [a]
            for _ in range(8):
                chain.append(ada.argument(chain[-1]))
            chain[-1].conclude(rule)
            for parent, child in reversed(list(zip(chain, chain[1:]))):
                child.end()
                name, fact = ada.components(parent.conclude(child))
                self.assertEqual(fact, name('a', 'b'))
            return a

        _, new = self.compare(build)
        # Only nine witnesses need names. Reusing the original stem keeps
        # the index bounded instead of appending a new digit at each level.
        for name in current.reservedTokens(new()):
            if name.endswith('[] ⊕ []'):
                self.assertLessEqual(len(name.partition('[')[0]), 2, name)

    def test_explicit_outputs_must_be_fresh_distinct_and_of_the_correct_arity(self):
        def build(ada):
            a = ada.argument()
            a.assume('a', 'R[][]', 'P[]')
            rule, = ada.components(a.assume(':[F[]][w][F[a]][R[w][a]]'))
            for names in [('Q', 'z'), ('Q[]', 'a'), ('Q[]', 'Q[]'), ('P[]', 'z')]:
                self.rejected(a, a._apply, rule, full_only=True, outputs=names)
            self.assertEqual(a._apply(rule, full_only=True, outputs=("N'[]", "z'")),
                             "[N'[]][z'][N'[a]][R[z'][a]]")
            self.assertEqual(a.restate("N'[a]"), "[N'[a]]")
            self.rejected(a, a.assume, ":[z'][R[z'][a]]")
            self.rejected(a, a.assume, '[x]:[x]')
            self.rejected(a, a.assume, '[P[y]]:[y]')
            return a

        self.compare(build)

    def test_earlier_bound_name_blocks_an_explicit_output_only_in_its_history(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            a.assume('P[]', 'a')
            give, = ada.components(a.assume(':[w][P[w]]'))
            early = ada.argument(a)
            a.assume('[x][P[x]]:[P[x]]')
            self.rejected(a, a._apply, give, full_only=True, outputs=('x',))
            self.assertEqual(early._apply(give, full_only=True, outputs=('x',)), '[x][P[x]]')
            early.end()
            out, fact = ada.components(a.conclude(early))
            self.assertNotEqual(out, 'x')
            self.assertEqual(fact, f'P[{out}]')
            self.assertEqual(a._apply(give, full_only=True, outputs=('chosen',)),
                             '[chosen][P[chosen]]')
            return a

        self.compare(build)

    def test_automatic_outputs_skip_other_arities_and_reuse_a_failed_choice(self):
        def build(ada):
            a = ada.argument(auto_declare=True)
            names = ("N'[]", 'x[]', 'x₁[][]', 'x₂[]', 'F', 'F₁[][]', 'a', 'P[]')
            self.assertEqual(a.assume(*names), ''.join(f'[{name}]' for name in names))
            rules = (a.assume(':[x][P[x]]'), a.assume(':[F[]][F[a]]'))
            reserved = {t.replace('[]', '') for t in names}
            for _ in range(40):
                for arity, rule in enumerate(rules):
                    witness, fact = ada.components(a.conclude(rule))
                    self.assertEqual(ada.order(witness), arity)
                    self.assertEqual(fact, witness('a') if arity else f'P[{witness}]')
                    literal = witness.replace('[]', '')
                    self.assertNotIn(literal, reserved)
                    reserved.add(literal)
            early = ada.argument(a)
            before = a()
            with patch.object(a, '_addLine', side_effect=OSError('Interrupted')):
                with self.assertRaises(OSError):
                    a.conclude(rules[0])
            self.assertEqual(a(), before)
            self.assertEqual(a.conclude(rules[0]), early.conclude(rules[0]))
            return a

        old, new = self.compare(build)
        self.assertGreater(old().count("'"), new().count("'"))
        self.assertNotIn("'", new().replace("N'[]", ''))

    def test_definition_keeps_the_authored_name_and_shadows_only_its_parameter(self):
        def build(ada):
            a = ada.argument()
            a.assume('P[]', 'a', 'x', 'H[]')
            name, rule = ada.components(a.introduce("N'[]", ('x',), 'P[x]'))
            self.assertEqual(name, "N'[]")
            fixed = ('P[]', 'a', 'x', 'H[]', name)
            self.same(rule, "[u]:[[K[]][K[N'[u]]]:[K[P[u]]]]", fixed)
            self.same(a.conclude(rule, 'a'), "[[K[]][K[N'[a]]]:[K[P[a]]]]", fixed)
            self.rejected(a, a.restate, "N'[a]")
            return a

        self.compare(build)


if __name__ == '__main__':
    main()
