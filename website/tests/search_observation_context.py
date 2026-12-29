"""An observation preference can only select earlier, checked facts."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


class ObservationContext(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT / 'public/editor/index.html').read_text(), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def setUp(self):
        self.engine.ada.notebook(printing=False, mode='console')
        self.cache = self.engine.DocumentCache()
        self.cache.strict_insertion = True
        self.numbers = ['1', '2', '3', '4', '5', '6', '7', '7.1']

    def read(self, *, inherited=True):
        parent = ['Theory Parent', 'Formulators P(), Q(), R(), a']
        if inherited:
            parent += ['Axiom For any x, if P(x) then Q(x)', 'Theorem For any x, if P(x) then Q(x)']
        base = dict(alias='Base', title='Parent', numbers=list('1234')[:len(parent)], lines=parent)
        lines = ['Theory Child', 'Axiom P(a)', 'Theorem P(a)', 'Theorem R(a)', 'Conjecture Q(a)',
                 'Theorem Q(a)', 'Proof !checking @6', 'Assume P(a)']
        check = self.engine.run_document(lines, self.numbers, seconds=0, cache=self.cache, imports=[base])
        self.assertFalse(check.get('importError'))

    def resolve(self, *keys):
        run = self.cache.run
        return self.engine._observation_results(run.frame, run.rows, self.numbers, len(run.rows), keys)

    def test_qualified_addresses_follow_the_checked_parent(self):
        self.read()
        self.assertEqual(self.resolve('Base.4', '3'), ('P[a]', '[x][P[x]]:[Q[x]]'))
        self.read(inherited=False)
        self.assertEqual(self.resolve('Base.4', '3'), ('P[a]',))

    def test_stale_preferences_never_promote_a_gap_or_a_note(self):
        self.read()
        self.assertEqual(self.resolve('2', '4', '5', '6', '7.1', 'Other.4'), ())
        # P(a) remains in evidence through its axiom. A stale label on a
        # provisional result still must not make that row a preferred fact.
        row = self.cache.run.rows[2]
        for flag in ('pending', 'provisional', 'borrowed', 'dependencies', 'deferred', 'searchDeferred'):
            with self.subTest(flag=flag):
                row[flag] = True
                self.assertEqual(self.resolve('3'), ())
                del row[flag]


if __name__ == '__main__':
    main()
