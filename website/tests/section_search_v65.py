"""Exercise extracted rules in every interactive engine and replay their proofs."""
import os
from pathlib import Path
from unittest import TestCase, main

from search_separation import ROOT, runtime


ENGINES = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris', 'tess')
CHAIN = [
    'Theory !named Links', 'Formulators P(), Q(), R(), S(), a',
    'Axiom For any x, if P(x) then Q(x)',
    'Axiom For any x, if Q(x) then R(x)',
    'Axiom For any x, if R(x) then S(x)',
    'Section Main', 'Subsection Local',
    'Formulators x', 'Axiom P(x)',
    'Theorem Q(x) by @3 with x', 'Theorem R(x) by @4 with x', 'Theorem S(x) by @5 with x',
    'Subsection Applications',
]


class SectionSearch(TestCase):
    @classmethod
    def setUpClass(cls):
        editor = Path(os.environ.get('ADA_TEST_EDITOR', ROOT / 'public/editor/index.html'))
        worker = runtime(editor.read_text(), kernel='65')
        cls.addClassCleanup(worker.__exit__, None, None, None)
        cls.editor = worker.__enter__()

    def check(self, lines, *, engine='leo', seconds=0, valid=True, cache=None, imports=(), numbers=None):
        e = self.editor
        e.ada.notebook(printing=False, mode='console')
        cache = cache or e.DocumentCache()
        cache.search_engine = engine
        cache.strict_insertion = True
        numbers = numbers or [str(i+1) for i in range(len(lines))]
        report = e.run_document(lines, numbers, seconds=seconds, cache=cache, expand=True, imports=imports)
        self.assertNotIn('importError', report)
        issues = [(n, row['status'], row.get('message')) for n, row in zip(numbers, report['rows'])
                  if row['status'] not in ('ok', 'idle') or row.get('pending') or row.get('provisional')]
        if valid:
            self.assertEqual(issues, [])
            self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
            exec(report['pythonTheory'], {'__name__': 'section_replay'})
        else:
            self.assertTrue(issues)
            self.assertNotIn('pythonTheory', report)
        return report['rows']

    def test_all_engines_apply_the_shorter_extracted_rule(self):
        # A correct answer alone could also come from the three global
        # axioms. Require a citation of the checked local theorem itself.
        theory = CHAIN + ['Axiom P(a)', 'Theorem S(a)']
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(theory + ['Prove @15'], engine=engine, seconds=2)
                row = rows[-1]
                self.assertEqual(row['value'], '[S[a]]')
                self.assertEqual(row['economy']['engine'], engine)
                self.assertIn('Conclude @12(a)', row['sourceSteps'])
                self.assertIn('12', rows[-2]['uses'])
                self.assertIn('14', rows[-2]['uses'])
                # The expanded manuscript must stand on its own after search.
                self.check(theory + ['Proof !checking @15', *row['sourceSteps'][1:],
                                     'Proof of @15 by @16'])

    def test_no_engine_borrows_a_closed_subsection_assumption(self):
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(CHAIN + ['Theorem S(a)', 'Prove @14'], engine=engine,
                                  seconds=.35, valid=False)
                self.assertEqual(rows[-1]['status'], 'miss')
                self.assertNotIn('checkedSteps', rows[-1])

    def test_nested_rule_uses_both_section_and_theorem_inputs(self):
        lines = [*CHAIN[:5], 'Section Main', 'Formulators x', 'Axiom U(x)', 'Subsection Local',
                 'Theorem For any y, if P(y) then S(y)', 'Proof !checking @10',
                 'Assume y, P(y)', 'Conclude by @3 with y', 'Conclude by @4 with y',
                 'Conclude by @5 with y', 'QED', 'Proof of @10 by @11',
                 'Section Target', 'Axiom P(a)', 'Axiom U(b)', 'Theorem S(a)']
        lines[1] += ', U(), b'
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(lines + ['Prove @21'], engine=engine, seconds=2)
                row = rows[-1]
                self.assertEqual(row['economy']['selected_count'], 2)
                self.assertTrue({'10', '19', '20'}.issubset(row['uses']))
                steps = row['sourceSteps'][1:]
                self.check(lines + ['Proof !checking @21', *steps, 'Proof of @21 by @22'],
                           numbers=[str(i+1) for i in range(22)] +
                                   ['22.' + str(i+1) for i in range(len(steps))] + ['23'])
                # Without U(b), search must fall back to the original axioms.
                rows = self.check(lines[:19] + ['Theorem S(a)', 'Prove @20'], engine=engine, seconds=2)
                self.assertNotIn('10', rows[-1]['uses'])
                self.assertEqual(rows[-1]['economy']['selected_count'], 3)

    def test_sibling_theories_share_only_the_common_parent(self):
        prefix = CHAIN[:5] + ['Theory !named Source', 'Inherit Theory 1', *CHAIN[7:12],
                              'Theory !named Target', 'Inherit Theory 1']
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(prefix + ['Axiom P(a)', 'Theorem S(a)', 'Prove @16'],
                                  engine=engine, seconds=2)
                self.assertIn('Conclude @12(a)', rows[-1]['sourceSteps'])
                self.assertIn('12', rows[-1]['uses'])
        self.check(prefix + ['Theorem S(a)', 'Prove @15'], valid=False, seconds=.35)

    def test_imported_sibling_rule_keeps_its_qualified_reference(self):
        def module(alias, lines):
            return dict(alias=alias, title=alias, lines=lines, numbers=[str(i+1) for i in range(len(lines))])

        imports = [module('Links', CHAIN[:5]),
                   module('Source', ['Theory !named Source', *CHAIN[7:9],
                                     *(line.replace('@', '@Links.') for line in CHAIN[9:12])])]
        prefix = ['Theory !named Target', 'Extract from Theory Source']
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(prefix + ['Axiom P(a)', 'Theorem S(a)', 'Prove @4'],
                                  engine=engine, seconds=2, imports=imports)
                self.assertIn('Conclude @Source.6(a)', rows[-1]['sourceSteps'])
                self.assertEqual(rows[-1]['inheritedUses'], ['Source.6'])
        self.check(prefix + ['Theorem S(a)', 'Prove @3'], valid=False, seconds=.35, imports=imports)

        # Naming an axiom in both manuscripts does not make it inherited.
        imports[1] = module('Source', ['Theory !named Source', 'Axiom P(a)',
                                      'Theorem Q(a) by @Links.3 with a'])
        rows = self.check(prefix + ['Axiom P(a)', 'Theorem P(a)', 'Conclude by @Source.3: Q(a)'],
                          imports=imports)
        self.assertEqual(rows[-2]['inheritedUses'], [])
        self.assertEqual(rows[-1]['inheritedUses'], ['Source.3'])

    def test_imported_result_retains_both_source_and_section_inputs(self):
        def module(alias, lines):
            return dict(alias=alias, title=alias, lines=lines, numbers=[str(i+1) for i in range(len(lines))])

        base = CHAIN[:5]
        base[1] += ', U(), b'
        left = ['Theory !named Left', 'Formulators x', 'Axiom U(x)', 'Section Facts',
                'Formulators y', 'Axiom P(y)', 'Theorem Q(y) by @Base.3 with y',
                'Theorem R(y) by @Base.4 with y', 'Theorem S(y) by @Base.5 with y']
        imports = [module('Base', base), module('Left', left)]
        right = ['Theory !named Right', 'Extract from Theory Left', 'Axiom U(b)', 'Axiom P(a)']
        self.check(right + ['Theorem S(a) by @Left.9 with b, a'], imports=imports)
        self.check(right[:2] + right[3:] + ['Theorem S(a) by @Left.9 with b, a'],
                   valid=False, imports=imports)
        for engine in ENGINES:
            with self.subTest(engine=engine):
                rows = self.check(right + ['Theorem S(a)', 'Prove @5'], imports=imports,
                                  engine=engine, seconds=2)
                self.assertEqual(rows[-1]['inheritedUses'], ['Left.9'])
                self.assertEqual(rows[-1]['economy']['selected_count'], 2)

    def test_unused_assumption_changes_the_extracted_statement(self):
        prefix = ['Theory !named Context', 'Formulators P(), Q(), a', 'Section First',
                  'Axiom P(a)', 'Axiom Q(a)', 'Theorem P(a)', 'Section Second',
                  'Axiom P(a)']
        cache = self.editor.DocumentCache()
        rows = self.check(prefix + ['Axiom Q(a)', 'Conclude by @6: P(a)'], cache=cache)
        self.assertIn('5', rows[5]['uses'])
        self.assertIn('6', rows[-1]['uses'])
        self.assertIn('9', rows[-1]['uses'])
        self.check(prefix + ['Conclude by @6: P(a)'], cache=cache, valid=False)
        self.check(prefix + ['Axiom Q(a)', 'Conclude by @6: P(a)'], cache=cache)


if __name__ == '__main__':
    main()
