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


if __name__ == '__main__':
    main()
