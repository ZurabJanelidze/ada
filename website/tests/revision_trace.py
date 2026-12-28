"""Private measurement-worker trials for whole-manuscript proof revision."""

from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class RevisionTrace(TestCase):
    chain = [
        'Theory Links', 'Formulators P(), Q(), R(), a, b',
        'Axiom For any x, if P(x) then Q(x)', 'Axiom For any x, if Q(x) then R(x)',
        'Axiom P(a)', 'Theorem Q(a) by @3 with a', 'Theorem R(a) by @4 with a',
        'Theorem R(a)', 'Theorem P(b)',
    ]

    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        bundled = runtime(html, kernel='60')
        engine = bundled.__enter__()
        cls.addClassCleanup(bundled.__exit__, None, None, None)
        engine.ada.complexityUnits = engine._proof_units
        import argument_measure
        cls.worker = argument_measure

    @staticmethod
    def plan(lines, **options):
        return dict(lines=lines, numbers=[str(i+1) for i in range(len(lines))], **options)

    @staticmethod
    def trial(claim, goal, *commands):
        header = str(int(claim) + 1)
        lines = ['Theorem ' + goal, 'Proof !checking @' + claim, *commands, 'QED',
                 'Proof of @' + claim + ' by @' + header]
        numbers = [claim, header, *(header + '.' + str(i+1) for i in range(len(commands)+1)),
                   header + '.0']
        return dict(trial=claim, lines=lines, numbers=numbers)

    def test_inline_replacement_matches_full_score_with_unfinished_sibling(self):
        read = self.worker.measure
        original = self.plan(self.chain)
        baseline = read(dict(original, revision=True))
        self.assertEqual(baseline, read(original))
        self.assertIsNone(baseline['theoryUnits'])
        trial = self.trial('7', 'R(a)', 'Conclude as in @6', 'Conclude as in @6',
                           'Conclude by @4 with a')
        # Interleaving independently measured books cannot change draft evidence.
        expected = read(dict(lines=original['lines'][:6]+trial['lines'],
                             numbers=original['numbers'][:6]+trial['numbers']))
        actual = read(trial)
        self.assertEqual(actual['citations'], {'7': ['6', '6']})
        self.assertEqual(actual['values']['7'], expected['values']['7'])
        self.assertEqual(actual['citations']['7'], expected['citations']['7'])
        self.assertNotIn('6', actual['values'])

    def test_later_trials_resume_at_claim_without_rechecking_prefix(self):
        read = self.worker.measure
        read(self.plan(self.chain, revision=True))
        implicit = self.trial('7', 'R(a)', 'Conclude by @4 with a')
        redundant = self.trial('7', 'R(a)', 'Conclude as in @6', 'Conclude by @4 with a')
        previous = self.trial('8', 'R(a)', 'Conclude as in @7')
        # The reader must only send the replacement segment through the
        # kernel. Earlier proofs, even after rewinding, retain their records.
        run = self.worker.engine._run_lines
        visits = []

        def checked(lines, numbers, **kwargs):
            visits.append(numbers[len(kwargs['resume'].rows):])
            return run(lines, numbers, **kwargs)

        trials = [implicit, redundant, previous, implicit, previous]
        with patch.object(self.worker.engine, '_run_lines', checked):
            answers = [read(trial) for trial in trials]
        self.assertEqual(visits, [trial['numbers'] for trial in trials])
        self.assertEqual(answers[0], answers[3])
        self.assertEqual(answers[2], answers[4])
        self.assertEqual(answers[0]['citations'], {'7': ['6']})
        self.assertEqual(answers[2]['citations'], {'8': ['7']})
        self.assertLess(answers[0]['values']['7'][1], answers[1]['values']['7'][1])

    def test_broken_or_forward_referencing_trial_cannot_affect_the_next_one(self):
        read = self.worker.measure
        read(self.plan(self.chain, revision=True))
        valid = self.trial('7', 'R(a)', 'Conclude by @4 with a')
        before = read(valid)
        for bad in [self.trial('7', 'R(a)', 'Conclude as in @8'),
                    self.trial('7', 'R(a)', 'Conclude P(b)'),
                    dict(valid, trial='6'), dict(valid, numbers=[])]:
            with self.assertRaises(ValueError):
                read(bad)
            self.assertEqual(read(valid), before)

    def test_imported_implicit_and_named_uses_and_local_shadowing(self):
        read = self.worker.measure
        base = self.plan(self.chain[:6], alias='Base', title='Earlier', theorems=['6'],
                         names={'lemma': '6'})
        lines = ['Theory Child', 'Theorem R(a) by @Base.4 with a',
                 'Theorem if Q(a) then R(a)', 'Proof !checking @3', 'Assume Q(a)',
                 'Conclude by @Base.4 with a', 'QED', 'Proof of @3 by @4']
        read(self.plan(lines, imports=[base], revision=True))
        first = self.trial('2', 'R(a)', 'Conclude by @Base.4 with a')
        second = self.trial('2', 'R(a)', 'Conclude as in $Base.lemma',
                            'Conclude by @Base.4 with a')
        third = self.trial('3', 'if Q(a) then R(a)', 'Assume Q(a)', 'Conclude by @Base.4 with a')
        self.assertEqual(read(first)['citations'], {'2': ['Base.6']})
        self.assertEqual(read(second)['citations'], {'2': ['Base.6']})
        self.assertEqual(read(third)['citations'], {'3': []})

    def test_final_verification_releases_the_reference_context(self):
        read = self.worker.measure
        plan = self.plan(self.chain)
        expected = read(dict(plan, revision=True))
        trial = self.trial('7', 'R(a)', 'Conclude by @4 with a')
        read(trial)
        self.assertEqual(expected, read(dict(plan, endRevision=True)))
        with self.assertRaises(ValueError):
            read(trial)

    def test_replacing_the_reference_draft_drops_stale_state(self):
        read = self.worker.measure
        read(self.plan(self.chain, revision=True))
        valid = self.trial('7', 'R(a)', 'Conclude by @4 with a')
        self.assertTrue(read(valid)['values']['7'][1])
        with self.assertRaises(ValueError):
            read(dict(revision=True, lines=['Theory Bad'], numbers=[]))
        with self.assertRaises(ValueError):
            read(valid)


if __name__ == '__main__':
    main()
