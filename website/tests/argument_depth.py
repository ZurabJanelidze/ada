"""Checked theorem occurrences for the mapper and editor complexity workers."""

from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class ProofDepth(TestCase):
    chain = [
        'Theory Links', 'Formulators P(), Q(), R(), a, b',
        'Axiom For any x, if P(x) then Q(x)', 'Axiom For any x, if Q(x) then R(x)',
        'Axiom P(a)', 'Theorem Q(a) by @3 with a',
    ]

    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        bundled = runtime(html, kernel='61')
        engine = bundled.__enter__()
        cls.addClassCleanup(bundled.__exit__, None, None, None)
        engine.ada.complexityUnits = engine._proof_units
        import argument_measure
        cls.worker = argument_measure

    @staticmethod
    def plan(lines, **options):
        return dict(lines=lines, numbers=[str(i+1) for i in range(len(lines))], **options)

    def read(self, lines, **options):
        result = self.worker.measure(self.plan(lines, **options))
        self.assertIsNotNone(result['theoryUnits'])
        return result['citations']

    def test_implicit_and_explicit_leo_trees_have_identical_costs(self):
        from editor_leo_structure import examples, implicit, plans
        cases = list(examples())
        readings = plans((claim, text) for claim, body in cases for text in (body, implicit(body)))
        for i, (claim, body) in enumerate(cases):
            with self.subTest(claim=claim, body=body):
                written, inferred = [self.worker.measure(dict(plan, incremental=True))
                                     for plan in readings[2*i:2*i+2]]
                self.assertIsNotNone(written['theoryUnits'])
                self.assertIsNotNone(written['values']['3'][1])
                self.assertEqual(inferred['theoryUnits'], written['theoryUnits'])
                self.assertEqual(inferred['values']['3'], written['values']['3'])
                self.assertEqual(inferred['citations'], written['citations'])

    def test_leo_scores_replay_inferred_subproofs_without_exposing_virtual_lines(self):
        # The statement and citation addresses must survive an inserted proof
        # inside the proof of reflexivity, including after changing that proof.
        lines = ['Theory: Principles', 'Theorem For any x, x=x', 'Proof !checking @2\ufe02',
                 'Let x be arbitrary', 'Assume F(x)', 'Conclude F(x)', 'Prove x=x', 'QED',
                 'Proof of @2 by @3', 'Theorem For any x, y, if x=y then y=x',
                 'Proof !checking @4\ufe02', 'Assume x=y', 'conclude by @2: x=x',
                 'Conclude that y=x by substitution with x=y\ufe01', 'QED', 'Proof of @4 by @5']
        numbers = '1 2 3 3.1 3.2 3.3 3.4 3.5 3.0 4 5 5.1 5.2 5.3 5.4 5.0'.split()
        measure = self.worker.measure
        def score(commands, addresses=numbers, **options):
            return measure(dict(lines=commands, numbers=addresses, stepUses=True, **options))
        original = score(lines)
        self.assertEqual(original['values']['2'][1], 24)
        self.assertEqual(original['values']['4'][1], 26)
        self.assertEqual(original['citations'], {'2': [], '4': ['2']})
        self.assertEqual(original['stepUses'], {'5.2': ['2']})
        self.assertFalse(set(original['values']).difference(numbers))
        explicit = score(lines[:4]+['Proof']+lines[4:6]+['QED']+lines[6:],
                         numbers[:4]+['3.11']+numbers[4:6]+['3.12']+numbers[6:])
        self.assertEqual(original['theoryUnits'], explicit['theoryUnits'])
        self.assertEqual(original['values']['2'], explicit['values']['2'])
        self.assertEqual(score(lines, incremental=True), original)
        later = lines[:13]+['Conclude x=x']+lines[13:]
        addresses = numbers[:13]+['5.9']+numbers[13:]
        self.assertEqual(score(later, addresses, incremental=True), score(later, addresses))
        self.assertEqual(score(lines, incremental=True), original)
        broken = lines[:5]+['Conclude G(x)']+lines[6:]
        self.assertIsNone(score(broken, incremental=True)['values']['2'][1])
        self.assertEqual(score(lines, incremental=True), original)
        self.assertEqual(score(lines, revision=True), original)
        trial = score(lines[9:], numbers[9:], trial='4')
        self.assertEqual(trial['values']['4'], original['values']['4'])
        self.assertEqual(trial['citations']['4'], ['2'])
        self.assertEqual(score(lines, endRevision=True), original)

    def test_goal_comments_do_not_inflate_argument_or_theory_costs(self):
        beginning = ['Theory Units', 'Formulators P(), Q(), a',
                     'Theorem If P(a) then P(a)', 'Proof', 'Assume P(a)']
        ending = ['Conclude P(a)', 'QED']
        measure = lambda lines: self.worker.measure(self.plan(lines, stepUses=True))
        plain = measure(beginning + ending)
        annotated = measure(beginning + ['Goal P(a), Q(a)'] + ending)
        self.assertEqual(plain['theoryUnits'], 19)
        self.assertEqual(annotated['theoryUnits'], plain['theoryUnits'])
        self.assertEqual(annotated['values']['4'], plain['values']['4'])
        self.assertEqual(annotated['citations'], plain['citations'])
        self.assertEqual(annotated['stepUses'], plain['stepUses'])
        self.assertEqual(annotated['values']['6'][2], [2, 2])

    def check_edits(self, plans, starts):
        """Compare all outputs with cold reads and record the actual replay boundary."""
        read = self.worker.measure
        plans = [dict(plan, stepUses=True) for plan in plans]
        expected = [read(plan) for plan in plans]
        run = self.worker.engine._run_lines
        visited = []

        def inspect(lines, numbers, *args, **kwargs):
            if not kwargs.get('prefix'):
                visited.append(len(kwargs['resume'].rows))
            return run(lines, numbers, *args, **kwargs)

        with patch.object(self.worker.engine, '_run_lines', inspect):
            for i, plan in enumerate(plans):
                with self.subTest(edit=i):
                    self.assertEqual(read(dict(plan, incremental=True)), expected[i])
        self.assertEqual(visited, starts)
        return expected

    def test_live_edits_rewind_proof_closure_and_implicit_premises(self):
        lines = self.chain + ['Theorem R(a)', 'Proof !checking @7', 'Conclude by @4 with a',
                              'QED', 'Proof of @7 by @8', 'Theorem @7']
        broken = lines[:8] + ['Conclude by @4 with b'] + lines[9:]
        earlier = lines[:4] + ['Axiom P(b)'] + lines[5:]
        edits = [lines, lines[:9], lines, broken, lines, earlier, lines, lines]
        results = self.check_edits([self.plan(edit) for edit in edits], [0, 9, 9, 8, 8, 4, 4, 12])
        self.assertEqual(results[0]['stepUses'], {'9': ['6']})
        self.assertIsNone(results[1]['values']['7'][1])
        self.assertEqual(results[3]['stepUses'], {})

    def test_live_scores_follow_replay_and_address_changes(self):
        lines = self.chain + ['Theorem R(a)', 'Proof !checking @7', 'Prove @7',
                              'QED', 'Proof of @7 by @8']
        replay = [['apply', '[c][Q[c]]:[R[c]]', ['a'], []], ['restate', '[R[a]]']]
        plain = self.plan(lines)
        checked = self.plan(lines, replayLines={'9': replay})
        renamed = self.plan(lines, replayLines={'9.1': replay})
        renamed['numbers'][8] = '9.1'
        results = self.check_edits([plain, checked, plain, checked, renamed], [0, 8, 8, 8, 8])
        self.assertIsNone(results[0]['theoryUnits'])
        self.assertIsNotNone(results[1]['theoryUnits'])
        self.assertEqual(results[-1]['stepUses'], {'9.1': ['6']})

    def test_explicit_citation_requires_evidence_and_respects_existing_replay(self):
        lines = self.chain + ['Theorem Q(a)', 'Proof !checking @7', 'Prove Q(a) by using citation',
                              'QED', 'Proof of @7 by @8']
        plain = self.plan(lines)
        missing = self.plan(lines[:8] + ['Prove Q(b) by using citation'] + lines[9:])
        unrelated = self.plan(lines[:8] + ['Prove Q(a)'] + lines[9:])
        valid = self.plan(lines, replayLines={'9': [['restate', '[Q[a]]']]})
        broken = self.plan(lines, replayLines={'9': [['restate', '[R[b]]']]})
        malformed = self.plan(lines, replayLines={'9': None})
        results = self.check_edits([plain, malformed, plain, valid, broken, missing, unrelated],
                                   [0, 8, 8, 8, 8, 8, 8])
        self.assertEqual(results[0], results[3])
        self.assertEqual(results[0]['stepUses'], {'9': ['6']})
        for i in (1, 4, 5, 6):
            self.assertIsNone(results[i]['theoryUnits'])

    def test_live_scores_reuse_only_identical_imports_and_protected_names(self):
        base = self.plan(self.chain, alias='Base', title='Earlier', theorems=['6'])
        lines = ['Theory Child', 'Theorem R(a) by @Base.4 with a']
        first = self.plan(lines, imports=[base])
        more = self.plan(lines + ['Theorem @2'], imports=[base])
        renamed = self.plan(lines + ['Introduce U₁ = a'], imports=[base])
        other = self.plan(lines, imports=[dict(base, theorems=[])])
        prepare = self.worker.engine._prepare_document
        with patch.object(self.worker.engine, '_prepare_document', wraps=prepare) as catalogue:
            plans = [first, more, renamed, more, other]
            results = self.check_edits(plans, [0, 2, 0, 0, 0])
            self.assertEqual(catalogue.call_count, len(plans) + 2)
        self.assertEqual(results[0]['citations']['2'], ['Base.6'])
        self.assertEqual(results[-1]['citations']['2'], [])

    def test_live_scores_do_not_replace_revision_or_retain_a_failed_cursor(self):
        read = self.worker.measure
        lines = self.chain + ['Theorem R(a) by @4 with a']
        frozen = read(self.plan(lines, revision=True))
        live = self.plan(self.chain, incremental=True)
        read(live)
        with self.assertRaises(ValueError):
            read(dict(live, lines=[]))
        self.assertIsNone(self.worker._live)
        read(live)
        trial = dict(trial='7', lines=lines[-1:], numbers=['7'])
        self.assertEqual(read(trial)['citations']['7'], frozen['citations']['7'])
        self.assertIsNone(self.worker._live)
        self.assertEqual(read(self.plan(lines, endRevision=True)), frozen)

    def test_repeated_references_inline_and_across_subproofs(self):
        lines = self.chain + [
            'Theorem R(a)', 'Proof !checking @7', 'Proof',
            'Conclude as in @6', 'Conclude as in @6', 'Conclude by @4 with a',
            'QED', 'QED', 'Proof of @7 by @8',
            'Theorem @8 and @7', 'Theorem @6, @6',
        ]
        self.assertEqual(self.read(lines),
                         {'6': [], '7': ['6', '6'], '16': ['7', '7'], '17': ['6', '6']})

    def test_implicit_premise_and_local_shadow(self):
        self.assertEqual(self.read(self.chain + ['Theorem R(a) by @4 with a']),
                         {'6': [], '7': ['6']})
        lines = self.chain + [
            'Theorem if Q(a) then R(a)', 'Proof !checking @7',
            'Assume Q(a)', 'Conclude by @4 with a', 'QED', 'Proof of @7 by @8',
        ]
        self.assertEqual(self.read(lines), {'6': [], '7': []})

    def test_editor_records_step_evidence_without_affecting_depth(self):
        lines = self.chain + ['Theorem R(a)', 'Proof !checking @7', 'Conclude by @4 with a',
                              'QED', 'Proof of @7 by @8']
        plain = self.worker.measure(self.plan(lines))
        detailed = self.worker.measure(self.plan(lines, stepUses=True))
        self.assertEqual(detailed.pop('stepUses'), {'9': ['6']})
        self.assertEqual(plain, detailed)

    def test_equivalent_public_sources_and_explicit_choices(self):
        lines = self.chain + [
            'Theorem Q(a)', 'Theorem R(a) by @4 with a',
            'Theorem @7', 'Theorem @7 and @7', 'Axiom Q(a)', 'Theorem @11',
        ]
        self.assertEqual(self.read(lines), {
            '6': [], '7': ['6'], '8': ['6'], '9': ['7'], '10': ['7', '7'], '12': [],
        })

    def test_exact_spelling_precedes_earliest_equivalent_rule(self):
        lines = self.chain + [
            'Theorem For any x, if P(x) then R(x)', 'Proof !checking @7',
            'Assume x, P(x)', 'Conclude by @3 with x', 'Conclude by @4 with x',
            'QED', 'Proof of @7 by @8',
            'Theorem For any y, if P(y) then R(y)',
            'Theorem For any y, if P(y) then R(y)',
            'Theorem For any z, if P(z) then R(z)',
        ]
        self.assertEqual(self.read(lines),
                         {'6': [], '7': [], '14': ['7'], '15': ['14'], '16': ['7']})

    def test_unknown_step_leaves_other_depths_and_complexities_available(self):
        lines = self.chain + ['Theorem R(a) by @4 with a', 'Theorem @6']
        normal = self.worker.measure(self.plan(lines))
        trace = self.worker._TheoremTrace
        inspect = trace._step

        def unsupported(self, scope, kind, value, note):
            if str(value) == '[R[a]]':
                raise NotImplementedError
            return inspect(self, scope, kind, value, note)

        with patch.object(trace, '_step', unsupported):
            partial = self.worker.measure(self.plan(lines))
        self.assertEqual(partial['values'], normal['values'])
        self.assertEqual(partial['theoryUnits'], normal['theoryUnits'])
        self.assertEqual(partial['citations'], {'6': [], '8': ['6']})

    def test_detached_proof_selection_and_missing_proof(self):
        lines = self.chain + ['Theorem Q(a)', 'Proof', 'QED @6', 'Proof of @7 by @8']
        self.assertEqual(self.read(lines), {'6': [], '7': ['6']})
        result = self.worker.measure(self.plan(self.chain + ['Theorem R(b)']))
        self.assertEqual(result['citations'], {'6': [], '7': []})
        self.assertTrue(result['values']['7'][3])

    def test_compact_proof_reads_checked_operations_and_ignores_prove_target(self):
        replay = [['apply', '[c][Q[c]]:[R[c]]', ['a'], []], ['restate', '[R[a]]']]
        lines = self.chain + ['Theorem R(a)', 'Proof !checking @7', 'Prove @7',
                              'QED', 'Proof of @7 by @8']
        self.assertEqual(self.read(lines, replayLines={'9': replay}), {'6': [], '7': ['6']})
        lines = self.chain + ['Theorem R(a)', 'Prove @7', 'Theorem @8']
        self.assertEqual(self.read(lines, replayLines={'8': replay}),
                         {'6': [], '7': ['6'], '9': ['7']})

    def test_theorem_definition_requires_a_rule_use(self):
        lines = self.chain[:-1] + [
            'Introduce !claim U(x) = P(x)', 'Proof !checking @6',
            'Introduce U(x) = P(x)', 'QED', 'Proof of @6 by @7',
            'Axiom U(a)', 'Theorem U(a)', 'Theorem by @6 with a',
        ]
        self.assertEqual(self.read(lines), {'6': [], '12': [], '13': ['6']})

    def test_inheritance_within_one_file_keeps_only_same_theory_uses(self):
        lines = self.chain + ['Theory Child', 'Inherit @1', 'Theorem R(a) by @4 with a',
                              'Theorem @9 and @6']
        self.assertEqual(self.read(lines, revision=True), {'6': [], '9': [], '10': ['9']})
        trial = dict(trial='10', numbers=['10'], lines=['Theorem @9 and @6 and @9'])
        self.assertEqual(self.worker.measure(trial)['citations'], {'10': ['9', '9']})
        self.assertEqual(self.read(lines, endRevision=True), {'6': [], '9': [], '10': ['9']})

    def test_imported_premise_and_named_reference(self):
        base = self.plan(self.chain, alias='Base', title='Base', names={'lemma': '6'},
                         theorems=['6'])
        lines = ['Theory Child', 'Theorem R(a) by @Base.4 with a',
                 'Theorem $Base.lemma', 'Theorem @Base.6 and @Base.6']
        self.assertEqual(self.read(lines, imports=[base]),
                         {'2': ['Base.6'], '3': ['Base.6'], '4': ['Base.6', 'Base.6']})


if __name__ == '__main__':
    main()
