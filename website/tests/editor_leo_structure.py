"""Compare Leo's inferred argument trees with their explicitly delimited originals.

Run against the publication reader and the built kernel with search disabled.
Every positive example has a reference proof with known subargument spans.
"""
import json
import subprocess
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, runtime


HEADER = '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
BOTH = '(P(a) implies P(a)) and (Q(a) implies Q(a))'
SIBLING = '(R(a) implies R(a))'
BRANCH = r'\+ Assuming R(a), we get R(a). \- Therefore R(a) implies R(a).'
LABELED = (
    r'\+ (Assumption 1) Assuming P(a), we obtain P(a) by Assumption 1. \- Hence P(a) implies P(a). '
    r'\+ (Assumption 2) Assuming Q(a), we obtain Q(a) by Assumption 2. \- Hence Q(a) implies Q(a). '
    f'Then {BOTH}.')
# These two have the same words once the depth changes are omitted.
NESTED = '(P(a) implies (Q(a) implies Q(a)))'
JOINT = '((P(a) and Q(a)) implies Q(a))'
SAME_WORDS = r'\+ Suppose P(a). Assuming Q(a), we obtain Q(a). \-'


def implicit(body):
    return body.replace('\\+ ', '').replace('\\- ', '')


def examples():
    # Every subset of the three branches can be followed by a restatement.
    # The final conjunction still requires all three discharged inferences.
    all_three = BOTH + ' and ' + SIBLING
    for mask in range(8):
        steps = []
        for i, name in enumerate('PQR'):
            term = name + '(a)'
            steps.append(fr'\+ Assuming {term}, we obtain {term}. \-')
            if mask & (1 << i):
                steps.append(f'Therefore {term} implies {term}.')
        yield all_three, ' '.join(steps + [f'Then {all_three}.'])

    for left, body in ((JOINT, SAME_WORDS), (NESTED, SAME_WORDS.replace('Assuming', r'\+ Assuming') + r' \-')):
        both = f'{left} and {SIBLING}'
        for recap in ('', f'This shows that {left}. '):
            yield both, f'{body} {recap}{BRANCH} Then {both}.'

    # Siblings under an outer assumption, with premises in both orders.
    yield 'R(a) implies (' + BOTH + ')', (
        r'Suppose R(a). \+ From P(a) we can infer P(a). \- This shows that P(a) implies P(a). '
        r'\+ We derive Q(a) by supposing Q(a). \- It follows that Q(a) implies Q(a). '
        f'Then {BOTH}.')
    # A reason must refer to the assumption in its own branch.
    yield BOTH, LABELED
    # A label inside a sentence precedes the comma. Dense numbering
    # would incorrectly cite the outer unnumbered premise.
    yield NESTED, (
        r'Suppose P(a). \+ Assuming Q(a) (Assumption 1), we get Q(a) by Assumption 1. '
        r'\- Then (Q(a) implies Q(a)).')
    # Goal labels have source addresses without contributing evidence.
    yield BOTH, (
        r'\+ (Goal 1) Our goal is to prove P(a) assuming P(a). Then P(a). \- Therefore P(a) implies P(a). '
        r'\+ Assuming Q(a), our goal is to show Q(a) (Goal 2). Thus Q(a). \- Therefore Q(a) implies Q(a). '
        f'Then {BOTH}.')
    # Each equality expands with its own locally bound predicate.
    for binder in ('G', 'F'):
        yield 'For any x, y, we have x=x and y=y', (
            r'Let x, y be arbitrary. \+ Assuming F(x), we have F(x). \- Therefore x=x. '
            fr'\+ Assuming {binder}(y), we have {binder}(y). \- Therefore y=y. Then x=x and y=y.')


def plans(examples):
    sources = [HEADER + 'Theory 1 (Structures).\nFormulators 1.1. a, P(), Q(), R().\n'
               f'Theorem 1.2. {claim}.\nProof. {body} QED.' for claim, body in examples]
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '--eval', READER, *sources], cwd=ROOT, text=True))


class LeoStructure(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, plan, cache=None):
        self.assertFalse(plan['unfinished'])
        cache = cache or self.engine.DocumentCache()
        cache.strict_insertion = True
        self.engine.ada.notebook(printing=False, mode='console')
        return self.engine.run_document(plan['lines'], plan['numbers'], seconds=0,
                                        cache=cache, expand=True)

    def replay(self, report):
        rows = report['rows']
        self.assertEqual([(r['kind'], r.get('message')) for r in rows
                          if r['status'] != ('note' if r['kind'] == 'goal' else 'ok')
                          or r.get('pending') or r.get('provisional') or r.get('borrowed')], [])
        self.assertEqual(rows[2]['provedBy'], '@4')
        self.assertFalse(any(r.get('economy') for r in rows))
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        namespace = {'__name__': 'leo_structure_replay'}
        exec(report['pythonTheory'], namespace)
        theory, = namespace['theories']
        ada = self.engine.ada
        self.assertFalse(ada._missing_components(ada.components(rows[2]['value']), (),
                                                 theory._fixed_tokens, known=theory._evidence()))
        return rows

    def test_all_inferred_trees_match_explicit_proofs(self):
        cases = list(examples())
        pairs = [(claim, words) for claim, body in cases for words in (body, implicit(body))]
        readings = plans(pairs)
        self.assertEqual(len(readings), len(pairs))
        for n, (claim, body) in enumerate(cases):
            with self.subTest(claim=claim, body=body):
                explicit, inferred = readings[2*n:2*n+2]
                reference = self.replay(self.check(explicit))
                self.assertFalse(any(row.get('leoBoundaries') for row in reference))
                actual = self.replay(self.check(inferred))
                self.assertIn(implicit(body), inferred['exportItem']['source'])
                # Include the actual steps, not just the number of delimiters.
                # This catches a boundary on the wrong side of a restatement.
                flat = [step for row in actual for step in [*row.get('leoBoundaries', ()), row]]
                for key in ('kind', 'value', 'status'):
                    self.assertEqual([r.get(key) for r in flat], [r.get(key) for r in reference])

    def test_closed_scope_cannot_be_cited_or_reused_after_an_edit(self):
        claim, valid = BOTH, LABELED
        before, after = implicit(valid).split('Then ' + claim)
        invalid = [before + extra + ' Then ' + claim + after for extra in (
            'Then P(a).', 'Then Q(a) by Assumption 2.', 'Then R(a).')]
        invalid += [implicit(valid).replace('by Assumption 2', 'by Assumption 1'),
                    implicit(valid).replace('we obtain Q(a)', 'we obtain R(a)')]
        source, *mutations = plans([(claim, body) for body in [implicit(valid), *invalid]])
        cache = self.engine.DocumentCache()
        for body, changed in zip(invalid, mutations):
            with self.subTest(body=body):
                self.replay(self.check(source, cache))
                rows = self.check(changed, cache)['rows']
                self.assertFalse(rows[2].get('provedBy'))
                self.assertNotEqual(rows[-1]['status'], 'ok')
                self.assertFalse(any(r.get('leoBoundaries') for r in rows))


if __name__ == '__main__':
    main()
