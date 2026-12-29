"""Exercise explicit equality deductions without a browser or proof search."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


class CheckedEquality(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, *body, claim="For any x, y, if x=y then y=x"):
        self.engine.ada.notebook(printing=False, mode='console')
        commands = ['Theory Test', 'Theorem '+claim,
                    'Proof !checking @2', 'Assume x=y',
                    *(s+'\ufe01' for s in body), 'QED', 'Proof of @2 by @3']
        numbers = ['1', '2', '3', '3.1', *(f'3.{i+2}' for i in range(len(body)+1)), '3.0']
        return self.engine.run_document(commands, numbers, seconds=0, expand=True,
                                        cache=self.engine.DocumentCache())

    def test_symmetry_and_checked_reverse(self):
        for body, reverse in [
            (['Conclude that y=x from x=x by substitution'], False),
            (['Conclude that y=y by reflexivity', 'Conclude that y=x by substitution'], True),
        ]:
            with self.subTest(body=body):
                result = self.check(*body)
                rows = result['rows']
                self.assertEqual(rows[1].get('provedBy'), '@3')
                info = rows[-3]['substitution']
                self.assertEqual(info['reverse'], reverse)
                self.assertEqual(info['reflexive'], not reverse)
                self.assertEqual(info['occurrences'], 1)
                self.assertEqual(info['from'] + info['to'], 'yx' if reverse else 'xy')
                self.assertIn('ada.abstract(', result['pythonTheory'])
                exec(result['pythonTheory'], {'__name__': 'test_replay'})

    def test_selection(self):
        for target, count in [('P(y,x)', 1), ('P(y,y)', 2)]:
            with self.subTest(target=target):
                result = self.check('Assume P(x,x)',
                                    'Conclude that '+target+' from @3.2 by substitution with @3.1',
                                    'Conclude that y=x from x=x by substitution of y',
                                    claim='For any x, y, P(,), if x=y and P(x,x) then y=x')
                self.assertEqual(result['rows'][1].get('provedBy'), '@3')
                self.assertEqual(result['rows'][5]['substitution']['occurrences'], count)
                self.assertEqual(result['rows'][6]['substitution']['to'], 'y')

    def test_numbered_occurrence_uses_subterms_in_source_order(self):
        source = 'P(P(x,x),P(x,x))'
        for position in (3, 1, 2, 4, 0, 5):
            with self.subTest(position=position):
                result = self.check('Assume '+source,
                                    'Conclude that P(P(x,x),P(y,x)) from @3.2 by substitution '
                                    f'of x with y at occurrence {position}',
                                    'Conclude that y=x from x=x by substitution of y',
                                    claim=f'For any x, y, P(,), if x=y and {source} then y=x')
                row = result['rows'][5]
                if position == 3:
                    self.assertEqual(row['substitution']['occurrence'], 3)
                    self.assertEqual(result['rows'][1].get('provedBy'), '@3')
                    exec(result['pythonTheory'], {'__name__': 'test_replay'})
                else:
                    self.assertEqual(row['status'], 'error')
                    self.assertNotIn('substitution', row)

    def test_false_reasons(self):
        for step in ('y=x by reflexivity', 'y=x from z=x by substitution',
                     'y=x from x=x by substitution with x=z', 'y=x from x=x by substitution of z',
                     'x=x from x=x by substitution', 'P(y) from P(x) by substitution'):
            with self.subTest(step=step):
                row = self.check('Conclude that '+step)['rows'][4]
                self.assertEqual(row['status'], 'error')
                self.assertNotIn('substitution', row)

    def test_instruction_alone_derives_a_citable_checked_conclusion(self):
        for instruction, reverse in [
            ('from x=x by substitution of x with y at occurrence 1', False),
            ('from y=y by substitution of y with x at occurrence 2', True),
        ]:
            with self.subTest(instruction=instruction):
                result = self.check('Conclude '+instruction, 'Conclude as in @3.2')
                row = result['rows'][4]
                self.assertEqual(result['rows'][1].get('provedBy'), '@3')
                self.assertEqual(row['implicitConclusion'].replace(' ', ''), 'y=x')
                self.assertEqual(row['substitution']['reverse'], reverse)
                self.assertEqual(row['value'], result['rows'][5]['value'])
                self.assertNotIn('implicitConclusion', result['rows'][5])
                exec(result['pythonTheory'], {'__name__': 'test_replay'})

    def test_instruction_uses_actual_subexpressions_of_a_cited_source(self):
        for source, position, expected in [
            ('P(xx,x)', '', 'P(xx,y)'),
            ('P(P(x,x),P(x,x))', ' at occurrence 3', 'P(P(x,x),P(y,x))'),
        ]:
            with self.subTest(source=source):
                variables = 'x, y, xx' if 'xx' in source else 'x, y'
                result = self.check('Assume '+source,
                                    'Conclude from @3.2 by substitution of x with y'+position,
                                    'Conclude that y=x from x=x by substitution of y',
                                    claim=f'For any {variables}, P(,), if x=y and {source} then y=x')
                self.assertEqual(result['rows'][1].get('provedBy'), '@3')
                self.assertEqual(result['rows'][5]['implicitConclusion'].replace(' ', ''), expected)
                self.assertNotIn('implicitConclusion', result['rows'][6])
                exec(result['pythonTheory'], {'__name__': 'test_replay'})

    def test_instruction_does_not_guess_evidence_occurrence_or_goal(self):
        for instruction, message in [
            ('from x=x by substitution of x with y', '2 occurrences'),
            ('from x=x by substitution of x with y at occurrence 0', 'from 1'),
            ('from x=x by substitution of x with y at occurrence 3', 'no occurrence 3'),
            ('from x=x by substitution of y with x', 'no occurrence of y'),
            ('from x=x by substitution of x with z at occurrence 1', 'establish an equality'),
            ('from P(x) by substitution of x with y', 'establish the statement'),
            ('from x=x by substitution of y', 'term to replace'),
            ('that y=x from x=x by substitution of x with y at occurrence 2', 'occurrence 2'),
        ]:
            with self.subTest(instruction=instruction):
                row = self.check('Conclude '+instruction)['rows'][4]
                self.assertEqual(row['status'], 'error')
                self.assertIn(message, row['message'])
                self.assertNotIn('implicitConclusion', row)
                self.assertNotIn('substitution', row)
        # A valid operation can give a result different from the theorem.
        result = self.check('Conclude from x=x by substitution of x with y at occurrence 2')
        self.assertEqual(result['rows'][4]['implicitConclusion'].replace(' ', ''), 'x=y')
        self.assertNotIn('provedBy', result['rows'][1])

    def test_named_support_and_short_substitution_are_binding(self):
        claim = 'For any x, y, z, if x=y and y=z then x=z'
        for support in ('y=z', '@3.2', 'x=y'):
            with self.subTest(support=support):
                r = self.check('Assume y=z', 'Conclude from x=y by substitution exchanging y with z using '+support,
                               claim=claim)
                self.assertEqual(r['rows'][1].get('provedBy'), '@3')
                self.assertEqual(r['rows'][5]['implicitConclusion'].replace(' ', ''), 'x=z')
        for step in ('Conclude that x=z from x=y by substitution exchanging y with z using z=y',
                     'Conclude that x=z from x=y by substitution exchanging y with z using x=x',
                     'Conclude that y=z from x=y by substitution exchanging y with z using y=z',
                     'Conclude from x=y by substitution exchanging x with y'):
            row = self.check('Assume y=z', step, claim=claim)['rows'][5]
            self.assertEqual(row['status'], 'error', step)
            self.assertNotIn('implicitConclusion', row)
        missing = self.check('Conclude from x=y by substitution exchanging y with z using x=y')
        self.assertEqual(missing['rows'][4]['status'], 'error')


if __name__ == '__main__':
    main()
