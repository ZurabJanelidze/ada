"""Check deduce directly against the v60 kernel, including a standalone export."""
from itertools import permutations
from pathlib import Path
import sys
import unittest


HERE = Path(__file__).resolve().parent
if (HERE / 'ada.py').is_file():
    import ada
else:
    sys.path.insert(0, str(HERE.parent / 'src' / 'editor'))
    try:
        import ada_v60 as ada
    finally:
        sys.path.pop(0)


class ReplacementDeductions(unittest.TestCase):
    vocabulary = ('a', 'b', 'c', 'd', 'P[]', 'Q[]', 'E[][]', 'R[][][][]')

    def setUp(self):
        ada.notebook(printing=False, mode='console')
        self.g = self.context()

    def context(self):
        g = ada.argument(auto_declare=False)
        g.assume(*self.vocabulary)
        g.assume('P[a]', 'P[b]', 'E[a][b]')
        return g

    def reject(self, *args, **kwargs):
        g = self.g
        before = (g(), len(g._steps), g._lineNo, len(g._display_notes))
        with self.assertRaises(ValueError):
            g.deduce(*args, **kwargs)
        self.assertEqual((g(), len(g._steps), g._lineNo, len(g._display_notes)), before)

    def test_three_places_repeated_argument_and_old_rewrite(self):
        g = self.g
        rule = g.assume('[F[][][]]:[F[a][b][c]]')
        spec = ada.exp('[x][y][z][F[x][y][z]]%[R[x][y][y][z]]')
        before = len(g._steps)
        self.assertEqual(g.deduce(rule, spec), '[R[a][b][b][c]]')
        self.assertEqual(len(g._steps), before+1)
        self.assertFalse(g.freeSlotsOnly())
        old = self.context()
        old.assume(rule)
        value = ada.abstract(('x','y','z'), 'R[x][y][y][z]')
        self.assertEqual(old.rewrite(ada.use(rule, value)), '[R[a][b][b][c]]')
        self.assertEqual(old(), g())

    def test_nullary_name_formula_and_local_declaration(self):
        g = self.g
        rule = g.assume('[x]:[Q[x]]')
        self.assertEqual(g.deduce(rule, '[x]%[b]'), '[Q[b]]')
        self.assertEqual(g.deduce(rule, replacements='[x]%[c]'), '[Q[c]]')
        self.assertEqual(g.deduce(rule, '[[x]%[E[a][b]]]'), '[Q[E[a][b]]]')
        result = g.deduce(rule, '[x]%[[V[]]:[V[a]]]')
        self.assertTrue(ada.semanticEquivalence(result, '[Q[[W[]]:[W[a]]]]', self.vocabulary))
        self.assertTrue(g.freeSlotsOnly())
        self.reject(rule, '[x]%[P[]]')
        self.reject(rule, '[x]%[missing]')

    def test_replacements_use_the_declared_names_not_input_order(self):
        g = self.g
        rule = '[u][F[]][G[]]:[E[F[u]][G[u]]]'
        established = g.assume(rule)
        blocks = ('[[t][G[t]]%[P[t]]]', '[[u]%[a]]', '[[t][F[t]]%[Q[t]]]')
        for source in (rule, established):
            self.assertEqual(g.deduce(source, ''.join(blocks)), '[E[Q[a]][P[a]]]')
            self.assertEqual(g.deduce(''.join(reversed(blocks)), source), '[E[Q[a]][P[a]]]')
        self.assertFalse(g.freeSlotsOnly())

    def test_separate_replacements_and_rule_in_any_order(self):
        g = self.g
        rule = g.assume('[x][y]:[E[x][y]]')
        for order in permutations(('[x]%[a]', rule, '[y]%[b]')):
            with self.subTest(order=order):
                self.assertEqual(g.deduce(*order), '[E[a][b]]')
        self.reject('[x]%[a]', rule, '[x]%[b]')
        self.reject(rule, '[x]%[a]', '[y]%[b]', '[z]%[c]')

    def test_replacements_must_be_separate_from_the_inference(self):
        g = self.g
        rule = '[x][F[]]:[F[x]]'
        g.assume(rule)
        replacements = '[[x]%[a]][[t][F[t]]%[Q[t]]]'
        for source in (rule, '!' + rule):
            self.reject(replacements + source)
            self.reject(ada.use(replacements + source))
            self.assertEqual(g.deduce(source, replacements), '[Q[a]]')
            self.assertEqual(g.deduce(replacements, source), '[Q[a]]')

    def test_unsupplied_parameter_can_disappear_from_all_uses(self):
        g = self.g
        rule = g.assume('[x][F[]]:[F[x]]')
        self.assertEqual(g.deduce(rule, '[t][F[t]]%[P[a]]'), '[P[a]]')
        self.reject(ada.use(rule, '[t][F[t]]%[Q[t]]', full_only=True))

    def test_empty_replacement_statement_and_citation(self):
        g = self.g
        rule = g.assume('[P[a]]:[Q[a]]')
        self.assertEqual(g.deduce(ada.cite(rule)), rule)
        self.assertEqual(g.deduce(rule, ''), '[Q[a]]')
        self.assertEqual(g.deduce(ada.N, rule), '[Q[a]]')
        self.assertEqual(g.deduce(ada.use(rule)), '[Q[a]]')
        before = g()
        self.assertEqual(g.deduce(), ada.N)
        self.assertEqual(g(), before)

    def test_explicit_empty_statement_replays_as_a_string(self):
        g = self.g
        rule = g.assume('[P[a]]:[Q[a]]')
        start = len(g._steps)
        self.assertEqual(g.deduce(ada.use(rule, '')), '[Q[a]]')
        source = g._display_notes[start][0].python('proof')
        self.assertIn("''", source)
        self.assertNotIn('ada.N', source)
        proof = self.context()
        proof.assume(rule)
        exec(source, {'ada': ada, 'proof': proof})
        self.assertEqual(proof(), g())

    def test_nonleading_declarations_disappear_only_if_all_uses_do(self):
        g = self.g
        rule = g.assume('[x][F[]][G[]]:[E[F[x]][G[x]]]')
        first = '[[t][F[t]]%[P[c]]]'
        second = '[[u][G[u]]%[Q[u]]]'
        result = g.deduce(rule, first + second)
        self.assertTrue(ada.semanticEquivalence(
            result, '[[w]:[E[P[c]][Q[w]]]]', self.vocabulary))
        self.assertEqual(g.deduce(ada.use(rule, '[[u][G[u]]%[Q[a]]]' + first, full_only=True)),
                         '[E[P[c]][Q[a]]]')
        other = self.context()
        nested = other.assume('[F[]][x][G[]]:[v][E[v][G[F[x]]]]')
        request = ada.use(nested, '[t][G[t]]%[P[c]]', outputs=('z',), full_only=True)
        self.assertEqual(other.deduce(request), '[z][E[z][P[c]]]')

    def test_recognise_replacement_and_replacement_statement(self):
        single = '[u][v][F[u][v]]%[E[v][u]]'
        variable = '[x]%[a]'
        local = '[x][K[x]]%[[y]:[E[x][y]]]'
        self.assertTrue(ada.isReplacementStatement(''))
        for item in (single, variable, local):
            self.assertTrue(ada.isReplacement(item))
            self.assertFalse(ada.isInf(item))
            self.assertFalse(ada.isReplacementStatement(item))
            self.assertTrue(ada.isReplacementStatement('[' + item + ']'))
        many = '[' + single + '][' + variable + ']'
        self.assertTrue(ada.isReplacementStatement(many))
        self.assertFalse(ada.isReplacement(many))
        for bad in ('[u]:[P[u]]', 'P[a]', '[P[a]]', '[x]%[a][b]', '[x]%[]',
                    '[x][y][F[y][x]]%[E[x][y]]', single[:-1], many + '[Q[b]]'):
            with self.subTest(bad=bad):
                self.assertFalse(ada.isReplacement(bad))
                self.assertFalse(ada.isReplacementStatement(bad))

    def test_semicolons_and_mapping_arrows_remain_ordinary_vocabulary(self):
        g = self.g
        g.assume('[]↦[]', '[];[]')
        g.assume('[a]↦[b]', '[a];[b]')
        for fact in ('[a]↦[b]', '[a];[b]'):
            self.assertFalse(ada.isReplacement(fact))
            self.assertEqual(g.deduce(ada.cite(fact)), '[' + fact + ']')
        rule = g.assume('[u][[u];[b]]:[[u]↦[c]]')
        self.reject(ada.use(rule, '[u]%[d]', full_only=True))
        self.assertEqual(g.deduce(rule, '[u]%[a]'), '[[a]↦[c]]')
        source = g.assume('[F[][]]:[F[a][b]]')
        self.assertEqual(g.deduce(source, '[v][w][F[v][w]]%[[w]↦[v]]'), '[[b]↦[a]]')

    def test_replacements_cannot_serve_as_evidence(self):
        g = self.g
        before = g()
        for item in ('[]%[]', '[][]%[]', '[x]%[y]', 'P[[x]%[y]]', '[[x]%[y]]:[P[a]]'):
            with self.subTest(item=item):
                with self.assertRaises(ValueError):
                    g.assume(item)
                self.assertEqual(g(), before)
        self.reject('[x]%[a]')
        rule = g.assume('[x]:[Q[x]]')
        with self.assertRaises(ValueError):
            g.rewrite(ada.use(rule, '[x]%[a]'))
        self.assertEqual(g.deduce(rule, '[x]%[a]'), '[Q[a]]')

    def test_punctuation_inside_a_name_is_literal(self):
        g = self.g
        g.assume('has;tag[]', 'mod%of[]')
        other = g.assume('[X[]]:[X[c]]')
        for token in ('has;tag', 'mod%of'):
            self.assertFalse(ada.isReplacement(token + '[a]'))
            request = '[s][X[s]]%[' + token + '[s]]'
            self.assertEqual(g.deduce(other, request), '[' + token + '[c]]')
        for token in ('[]%[][]', '%[]', '[]%%[]'):
            g.assume(token)
            fact = token.replace('[]', '[a]')
            g.assume(fact)
            self.assertEqual(g.deduce(ada.cite(fact)), '[' + fact + ']')

    def test_repeated_declarations_need_only_one_replacement_per_pin(self):
        g = self.g
        rule = g.assume('[u][u][F[]][F[]]:[F[u]]')
        spec = '[[x][F[x]]%[Q[x]]][[u]%[b]]'
        self.reject(rule, spec + '[[z][F[z]]%[P[z]]]')
        self.assertEqual(g.deduce(rule, spec), '[Q[b]]')

    def test_all_ordered_subsets_of_four_inputs_agree_with_rewrite(self):
        rule = '[x][F[]][G[][]][y]:[G[F[x]][y]]'
        inputs = (('[x]%[a]', 'a'),
                  ('[t][F[t]]%[P[t]]', ada.abstract(('t',), 'P[t]')),
                  ('[s][t][G[s][t]]%[E[t][s]]', ada.abstract(('s','t'), 'E[t][s]')),
                  ('[y]%[b]', 'b'))
        for n in range(len(inputs)+1):
            for order in permutations(range(len(inputs)), n):
                with self.subTest(order=order):
                    old, new = self.context(), self.context()
                    old.assume(rule)
                    new.assume(rule)
                    keep = tuple(i+1 for i in range(len(inputs)) if i not in order)
                    values = [inputs[i][1] for i in sorted(order)]
                    expected = old.rewrite(ada.use(rule, *values, keep=keep))
                    replacements = ''.join('[' + inputs[i][0] + ']' for i in order)
                    result = new.deduce(rule, replacements)
                    self.assertTrue(ada.evidenceEquivalence(result, expected, self.vocabulary))
                    self.assertEqual(new.freeSlotsOnly(), old.freeSlotsOnly())

    def test_original_children_are_replaced_but_inserted_material_is_not(self):
        g = self.g
        rule = g.assume('[F[]][G[]]:[F[G[a]]]')
        # The G in the body replacing F is declared inside that body.
        spec = '[[x][F[x]]%[[G[]]:[G[x]]]][[y][G[y]]%[P[y]]]'
        result = g.deduce(rule, spec)
        self.assertTrue(ada.semanticEquivalence(
            result, '[[W[]]:[W[P[a]]]]', self.vocabulary))

    def test_outer_names_and_local_names_remain_distinct(self):
        g = self.g
        rule = g.assume('[F[]]:[F[a]][F[b]]')
        # The temporary name b is independent of the ambient b. The two
        # local declarations of t in the two copies are independent too.
        result = g.deduce(rule, '[b][F[b]]%[[t]:[E[b][t]]]')
        self.assertTrue(ada.semanticEquivalence(
            result, '[[v]:[E[a][v]]][[w]:[E[b][w]]]', self.vocabulary))
        self.assertFalse(ada.semanticEquivalence(
            result, '[[v]:[E[a][v]]][[w]:[E[w][w]]]', self.vocabulary))

    def test_omission_inside_named_formula_and_bare_body_rejection(self):
        g = self.g
        rule = g.assume('[F[][]]:[F[a][b]]')
        self.assertEqual(g.deduce(rule, '[x][y][F[x][y]]%[Q[y]]'), '[Q[b]]')
        self.assertEqual(g.deduce(rule, '[x][y][F[x][y]]%[P[c]]'), '[P[c]]')
        for body in ('x', 'a', 'P[]', 'U[x]', '[x][y]', '![P[x]]:[Q[y]]:[P[x]]'):
            with self.subTest(body=body):
                self.reject(rule, '[x][y][F[x][y]]%[' + body + ']')

    def test_malformed_duplicate_or_unavailable_replacements(self):
        g = self.g
        rule = g.assume('[F[][]]:[F[a][b]]')
        spec = '[x][y][F[x][y]]%[E[y][x]]'
        for bad in ('[x][y][F[x][y]]:[E[y][x]]', '[x][y][F[x][y]]%[]',
                    spec[:-1], spec + '[P[a]]', spec + '%[Q[b]]',
                    '[' + spec + '][' + spec + ']', '[' + spec + '][P[a]]',
                    '[x][x][F[x][x]]%[E[x][x]]', '[x][y][F[y][x]]%[E[x][y]]',
                    '[x][F[x]]%[Q[x]]', '[F[][]]%[E[b][a]]',
                    '[x][y][G[x][y]]%[E[y][x]]', '[a]%[b]',
                    '[x][P[x]]%[Q[x]]', '[x][y][F[x][c]]%[E[y][x]]'):
            with self.subTest(bad=bad):
                self.reject(rule, bad)
        self.reject('[F[][]]:[F[b][a]]', spec)
        self.assertEqual(g.deduce(rule, spec), '[E[b][a]]')

    def test_scope_checks_apply_even_to_unselected_occurrences(self):
        spec = '[u][v][F[u][v]]%[Q[v]]'
        for use in ('F[][b]', 'F[z][P[z]]'):
            with self.subTest(use=use):
                self.g = self.context()
                rule = self.g.assume('[F[][]]:[F[a][b]][' + use + ']')
                self.reject(ada.use(rule, spec, take=1))
        g = self.context()
        rule = g.assume('[z][F[][]]:[F[z][P[z]]]')
        self.assertEqual(g.deduce(rule, '[' + spec + '][[z]%[a]]'), '[Q[P[a]]]')

    def test_nonleading_selection_and_retained_input(self):
        g = self.g
        rule = g.assume('[x][y][P[y]]:[E[x][y]][E[y][x]]')
        result = g.deduce(rule, '[y]%[b]')
        self.assertTrue(ada.semanticEquivalence(
            result, '[[u]:[E[u][b]][E[b][u]]]', self.vocabulary))
        part = ada.use(rule, '[y]%[a]', keep=(1,3), rename={'x':'w'}, take=2)
        self.assertEqual(g.deduce(part), '[[w][P[a]]:[E[a][w]]]')
        self.reject(ada.use(rule, '[y]%[a]', keep=2))
        self.reject(ada.use(rule, '[y]%[a]', full_only=True))
        self.assertTrue(g.freeSlotsOnly())

    def test_mixed_selections_one_commit_and_python_replay(self):
        g = self.g
        r = g.assume('[x][P[x]]:[Q[x]][E[x][b]]')
        s = g.assume('[F[][]]:[F[a][b]]')
        start = len(g._steps)
        result = g.deduce(ada.use(r, '[x]%[a]', take=(2,1)),
                          ada.use(s, '[u][v][F[u][v]]%[E[v][u]]'),
                          ada.cite('P[b]'), order=(3,1,2,4,2), name='combined')
        self.assertEqual(result, '[E[b][a]][E[a][b]][Q[a]][P[b]][Q[a]]')
        self.assertEqual(g._steps[start:], [('conclusion', result)])
        note = g._display_notes[start][0]
        source = note.python('proof')
        self.assertIn('.deduce(', source)
        replay = self.context()
        replay.assume(r)
        replay.assume(s)
        exec(source, {'ada':ada, 'proof':replay})
        self.assertEqual(replay(), g())
        self.assertFalse(replay.freeSlotsOnly())
        g.proof()
        g.proof('narrative')

    def test_bad_later_selection_cannot_commit_or_borrow_evidence(self):
        g = self.g
        r = g.assume('[x][P[x]]:[Q[x]]')
        s = g.assume('[y][Q[y]]:[Q[P[y]]]')
        first = ada.use(r, '[x]%[a]')
        for bad in (ada.cite('Q[a]'), ada.use(s, '[y]%[a]', full_only=True),
                    ada.use(s, '[t]%[a]'), ada.use(s, '[y]%[c]', take=2)):
            with self.subTest(selection=bad):
                self.reject(first, bad)
        self.reject(first, ada.cite('P[a]'), order=(2,3))
        self.assertEqual(g.deduce(first, ada.use(s,'[y]%[a]')),
                         '[Q[a]][[Q[a]]:[Q[P[a]]]]')
        self.assertEqual(g.deduce(s, '[y]%[a]'), '[Q[P[a]]]')

    def test_witnesses_remain_independent_and_fresh(self):
        g = self.g
        r = g.assume('[x]:[w][E[w][x]]')
        part = ada.use(r, '[x]%[a]', take=2, outputs=('u',))
        self.reject(part, ada.use(r, '[x]%[b]', outputs=('u',)))
        self.reject(ada.use(r, '[x]%[a]', outputs=('a',)))
        self.assertEqual(g.deduce(part, ada.use(r, '[x]%[b]', outputs=('v',))),
                         '[u][E[u][a]][v][E[v][b]]')

    def test_child_targets_are_resolved_before_freshening(self):
        g = self.g
        child = ada.argument(g)
        child.assume('x','P[x]')
        earlier = child.restate('P[x]')
        child.restate('P[b]')
        closed = child.end()
        count = len(g._steps)
        result = g.deduce(ada.use(ada.close(child, earlier), '[x]%[a]'),
                          ada.close(child), ada.cite('P[b]'))
        self.assertTrue(ada.semanticEquivalence(
            result, '[P[a]][[u][P[u]]:[P[b]]][P[b]]', self.vocabulary))
        self.assertEqual(len(g._steps), count+1)
        self.assertEqual(child.end(), closed)
        self.assertEqual(g.deduce(ada.use(child, '[x]%[b]')), '[P[b]]')
        self.reject(ada.close(ada.argument(g)))
        g.proof()


if __name__ == '__main__':
    unittest.main(verbosity=2)
