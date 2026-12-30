"""Publication checks for handwritten variants of Principles and Basic Logic proofs.

Run with /opt/anaconda3/bin/python -B tests/editor_leo_rewrites.py.
Each test starts a fresh theory with no imports, saved certificates or axioms.
"""
import json
import subprocess
from typing import NamedTuple
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, build_checker, runtime


class Example(NamedTuple):
    name: str
    claim: str
    proof: str
    # Each nested tuple is one checked subargument in the exported Python.
    operations: tuple
    # Check a rule, premise or result in the actual derivation, not the source.
    evidence: str
    goal: str = ''


class Invalid(NamedTuple):
    name: str
    claim: str
    proof: str


# Rephrased from Principles_before_publication_check_2026-12-26.ada.
# Keep the fixtures here so a future edit to the notebook cannot change both
# the input and the expected result of these tests at the same time.
SUBSTITUTION = 'For any x, y, F(), if x=y, F(x) then F(y)'
MODUS_PONENS = 'For any R(), S(), a, if R(a) ⇒ S(a), R(a) then S(a)'
IMPLICATION = 'For any p, q, P(), Q(), we have P(p) ⇒ (Q(q) ⇒ P(p))'
EQUIVALENCE = 'For any R(), S(), a, if R(a) ⇔ S(a), R(a) then S(a)'
EXAMPLES = [
    Example('1.1 repeated discharges', 'For any x, x=x',
            'Let x be arbitrary. Supposing v(x), we can conclude v(x). '
            'This proves x=x. We have shown that for any x, we have x=x.',
            (('assume', ('assume', 'restate'), 'restate'), 'restate'), '[v[]][v[x]]'),
    Example('1.2 symmetry', 'For any x, y, if x=y then y=x',
            'Suppose x=y. Since x=x, by substitution we get y=x.',
            ('assume', ('assume', 'restate'), 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]'),
    Example('1.3 transitivity', 'For any x, y, z, if x=y, y=z then x=z',
            'Suppose x=y and y=z. Since x=y, by substitution we get x=z.',
            ('assume', 'apply'), '[F₀[]][F₀[y]]:[F₀[z]]'),
    Example('1.4 substitution from a compound premise', SUBSTITUTION,
            'Let x, y, F() be arbitrary. Assuming x=y and F(x), we obtain F(y) by substitution.',
            ('assume', 'assume', 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]'),
    Example('1.4 two explicit operands', SUBSTITUTION,
            'Let x, y, F() be arbitrary. Suppose x=y and F(x). '
            'Since F(x) and x=y, by substitution we get F(y).',
            ('assume', 'assume', 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]'),
    Example('1.4 two labeled operands', SUBSTITUTION,
            'Let x, y, F() be arbitrary. (Assumption 1) Suppose x=y. (Assumption 2) Assume F(x). '
            'By substitution using Assumption 1 in Assumption 2, we conclude F(y).',
            ('assume', 'assume', 'assume', 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]'),
    Example('1.4 selected component', SUBSTITUTION,
            '(Assumption 1) Let x, y, F() be such that x=y, F(x). '
            'By applying Assumption 1#4 with F(), we get F(y).',
            ('assume', 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]'),
    Example('1.4 intermediate goal', SUBSTITUTION,
            'Let x, y, F() be arbitrary. Assuming x=y and F(x), our goal is to prove F(y) (Goal 1). '
            'Since F(x), by substitution we conclude F(y).',
            ('assume', 'assume', 'apply'), '[F₀[]][F₀[x]]:[F₀[y]]', goal='[F[y]]'),
    Example('1.5 disjunction introduction',
            'For any x, y, z, X(), Y(), Z() if (X(x) implies Z(z)), '
            '(Y(y) implies Z(z)) then (X(x) or Y(y) implies Z(z))',
            'Let x, y, z, X(), Y(), Z() be arbitrary. Assume X(x) implies Z(z). '
            'Assume Y(y) implies Z(z). \\+ (Assumption 1) Suppose X(x) or Y(y). '
            'By applying Assumption 1 with Z() and z, we get Z(z). \\-',
            ('assume', 'assume', 'assume', ('assume', 'apply')), '[[Y[y]]:[Z[z]]]'),
    Example('1.6 proof by cases',
            'For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y)), '
            '(X(x) implies Z(z)), (Y(y) implies Z(z)) then Z(z)',
            'Let x, y, z, X(), Y(), Z() be arbitrary. (Assumption 1) Suppose X(x) or Y(y). '
            'Suppose X(x) implies Z(z). Suppose Y(y) implies Z(z). '
            'Hence we obtain Z(z) by applying Assumption 1 with Z() and z.',
            ('assume', 'assume', 'assume', 'assume', 'apply'), '[[X[x]]:[Z[z]]]'),
    Example('1.9 truth with the goal first', 'true',
            'Our goal is to prove R(u) based on an assumption R(u). This shows that R(u).',
            ('assume', 'restate'), '[R[]][u][R[u]]', goal='[R[u]]'),
    Example('1.10 explosion', 'For any x, X(), if contradiction then X(x)',
            'Let x, X() be arbitrary. (Assumption 1) Suppose contradiction. '
            'By applying Assumption 1 with X() and x, we obtain X(x).',
            ('assume', 'assume', 'apply'), '[R₀[]][u₀]:[R₀[u₀]]'),
    Example('1.18 congruence inside a compound term', 'For any a, b, F(), if a=b then F(a)=F(b)',
            'Let a, b, F() be arbitrary. Suppose a=b. '
            'Since F(a)=F(a), by substitution we get F(a)=F(b).',
            ('assume', 'assume', ('assume', 'restate'), 'apply'), '[F₁[F[a]]]'),
    Example('1.19 predicate transport in both directions',
            'For any a, b, X(), if a=b then X(a) iff X(b)',
            'Let a, b, X() be arbitrary. Assume a=b. '
            '\\+ Suppose X(a). Since X(a), by substitution we get X(b). \\- '
            '\\+ Suppose X(b). Since X(b), by substitution we get X(a). \\- This proves X(a) iff X(b).',
            ('assume', 'assume', ('assume', 'apply'),
             ('assume', ('assume', 'restate'), 'apply', 'apply'), 'restate'),
            '[[X[a]]:[X[b]]][[X[b]]:[X[a]]]'),
    Example('1.26 contraposition',
            'For any x, y, X(), Y(), if (X(x) implies Y(y)) then (Y(y) is false implies X(x) is false)',
            'Let x, y, X(), Y() be arbitrary. (Assumption 1) Suppose X(x) implies Y(y). '
            '\\+ (Assumption 2) Assume Y(y) is false. \\+ Suppose X(x). '
            'By applying Assumption 1, we get Y(y). By applying Assumption 2, we get contradiction. \\- \\-',
            ('assume', 'assume', ('assume', ('assume', 'apply', 'apply'))), '[X[x]]:[Y[y]]'),
    Example('1.28 pointwise transitivity',
            'For any X(), Y(), Z(), if (for any t, X(t) implies Y(t)), '
            '(for any t, Y(t) implies Z(t)) then (for any t, X(t) implies Z(t))',
            '(Assumption 1) Let X(), Y(), Z() be such that (for any t, X(t) implies Y(t)), '
            '(for any t, Y(t) implies Z(t)). \\+ Let t be such that X(t). '
            'Applying Assumption 1#4 with t, we get Y(t). By applying Assumption 1#5 with t, we conclude Z(t). \\-',
            ('assume', ('assume', 'apply', 'apply')), '[t][Y[t]]:[Z[t]]'),
    Example('1.32 fresh witness', 'For any a, X(), if X(a) then for some x we have X(x)',
            'Let a, X() be such that X(a). Introduce x = a. Since X(a), by substitution we get X(x).',
            ('assume', 'introduce', ('assume', 'restate'), 'apply', 'apply'), '[a][X[]][X[a]]'),
    Example('1.37 universal instantiation',
            'For any R(), a, we have ∀(x)(R(x)) ⇒ R(a)',
            'Let R(), a be arbitrary. (Assumption 1) Suppose ∀(x)(R(x)). '
            'We obtain R(a) by substituting a for x in Assumption 1.',
            ('assume', ('assume', 'apply')), '[x]:[R[x]]'),
    Example('1.38 universal modus ponens',
            'For any R(), S(), if ∀(x)(R(x) ⇒ S(x)), ∀(x)(R(x)) then ∀(x)(S(x))',
            'Let R(), S() be arbitrary. (Assumption 1) Suppose ∀(x)(R(x) ⇒ S(x)). '
            '(Assumption 2) Suppose ∀(x)(R(x)). \\+ Let a be arbitrary. '
            'Applying Assumption 2 with a, we have R(a). '
            '(Conclusion 1) By applying Assumption 1 with a, we get R(a) ⇒ S(a). '
            'Applying Conclusion 1, we get S(a). \\-',
            ('assume', 'assume', 'assume', ('assume', 'apply', 'apply', 'apply')), '[R[a]]:[S[a]]'),
    Example('1.42 choosing an argument without choosing its witness',
            'For any R(,), a, we have ∀(x)(∃(y)(R(x,y))) ⇒ ∃(y)(R(a,y))',
            'Let R(,), a be arbitrary. (Assumption 1) Assume ∀(x)(∃(y)(R(x,y))). '
            'We immediately infer ∃(y)(R(a,y)) by applying Assumption 1 with a.',
            ('assume', ('assume', 'apply')), '[x]:[:[y][R[x][y]]]'),
    Example('1.43 exchange of quantifiers',
            'For any R(,), if ∀(x)(∀(y)(R(x,y))) then ∀(y)(∀(x)(R(x,y)))',
            '(Assumption 1) Let R(,) be such that ∀(x)(∀(y)(R(x,y))). '
            '\\+ Let y be arbitrary. \\+ Let x be arbitrary. '
            '(Conclusion 1) Conclude by Assumption 1#2 with x: ∀(t)(R(x,t)). '
            'Conclude by Conclusion 1 with y: R(x,y). \\- \\-',
            ('assume', ('assume', ('assume', 'apply', 'apply'))), '[x]:[[y]:[R[x][y]]]'),
    Example('1.47 multiple components', 'For any R(), S(), a, if R(a), S(a) then R(a) and S(a)',
            'Let R(), S(), a be arbitrary. Assuming R(a) and S(a), we conclude R(a) and S(a).',
            ('assume', 'assume', 'restate'), '[R[a]][S[a]]'),
    Example('1.48 first projection, result before assumption',
            'For any R(), S(), a, we have (R(a) and S(a)) ⇒ R(a)',
            'Let R(), S(), a be arbitrary. We obtain R(a) by assuming R(a) and S(a).',
            ('assume', ('assume', 'restate')), '[R[a]]'),
    Example('1.49 second projection from a list',
            'For any R(), S(), a, we have (R(a) and S(a)) ⇒ S(a)',
            'Let R(), S(), a be arbitrary. Suppose:\n- R(a),\n- S(a).\nThus S(a).',
            ('assume', ('assume', 'restate')), '[S[a]]'),
    Example('1.53 assumption, conclusion, reason', MODUS_PONENS,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) ⇒ S(a). '
            'Assuming R(a), we then get S(a) by Assumption 1.',
            ('assume', 'assume', 'assume', 'apply'), '[R[a]]:[S[a]]'),
    Example('1.53 reason, conclusion, assumption', MODUS_PONENS,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) ⇒ S(a). '
            'By applying Assumption 1, we obtain S(a) assuming R(a).',
            ('assume', 'assume', 'assume', 'apply'), '[R[a]]:[S[a]]'),
    Example('1.53 leading citation followed by a compound', MODUS_PONENS,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) ⇒ S(a). '
            'By Assumption 1, we obtain S(a) assuming R(a).',
            ('assume', 'assume', 'assume', 'apply'), '[R[a]]:[S[a]]'),
    Example('1.53 conclusion, assumption, reason', MODUS_PONENS,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) ⇒ S(a). '
            'We get S(a) by assuming R(a) since Assumption 1.',
            ('assume', 'assume', 'assume', 'apply'), '[R[a]]:[S[a]]'),
    Example('1.54 one direction of an equivalence', EQUIVALENCE,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) iff S(a). Assume R(a). '
            'Applying the forward direction of Assumption 1, we have S(a).',
            ('assume', 'assume', 'assume', 'apply'), '[R[a]]:[S[a]]'),
    Example('1.55 forming an equivalence',
            'For any R(), S(), a, if R(a) ⇒ S(a), S(a) ⇒ R(a) then R(a) ⇔ S(a)',
            'Let R(), S(), a be arbitrary. From (R(a) ⇒ S(a)) and (S(a) ⇒ R(a)) we can conclude R(a) ⇔ S(a).',
            ('assume', 'assume', 'restate'), '[[R[a]]:[S[a]]][[S[a]]:[R[a]]]'),
    Example('1.59 instantiation at a compound term',
            'For any R(), f(), a, we have ∀(x)(R(x)) ⇒ R(f(a))',
            'Let R(), f(), a be arbitrary. (Assumption 1) Suppose ∀(x)(R(x)). '
            'Applying Assumption 1 with f(a), we get R(f(a)).',
            ('assume', ('assume', 'apply')), '[x]:[R[x]]'),
    Example('1.149 explicit weakening', IMPLICATION,
            'Let p, q, P(), Q() be arbitrary. \\+ (Assumption 1) Suppose P(p). '
            '\\+ Assuming Q(q), we conclude P(p) by Assumption 1. \\- \\-',
            ('assume', ('assume', ('assume', 'restate'))), '[P[p]]'),
    # Basic_Logic_Search_v14.ada uses a shared Atom() predicate. Give each
    # atomic statement its own predicate so these stand alone without imports.
    Example('Basic Logic 1.129 commuting conjuncts',
            'For any p, q, P(), Q(), we have ((P(p) and Q(q)) iff (Q(q) and P(p)))',
            'Let p, q, P(), Q() be arbitrary. \\+ Assuming P(p) and Q(q), we can conclude Q(q) and P(p). '
            '\\- \\+ From Q(q) and P(p) we can conclude P(p) and Q(q). \\- '
            'This shows that (P(p) and Q(q)) iff (Q(q) and P(p)).',
            ('assume', ('assume', 'restate'), ('assume', 'restate'), 'restate'), '[Q[q]][P[p]]'),
    Example('Basic Logic 1.149 hypothetical syllogism',
            'For any x, y, z, X(), Y(), Z(), if (X(x) implies Y(y)) and (Y(y) implies Z(z)) '
            'then (X(x) implies Z(z))',
            'Let x, y, z, X(), Y(), Z() be arbitrary. (Assumption 1) Suppose X(x) implies Y(y). '
            '(Assumption 2) Suppose Y(y) implies Z(z). \\+ Assume X(x). '
            'By applying Assumption 1, we have Y(y). By applying Assumption 2, we conclude Z(z). \\-',
            ('assume', 'assume', 'assume', ('assume', 'apply', 'apply')), '[Y[y]]:[Z[z]]'),
    Example('Basic Logic 1.150 implicit weakening', IMPLICATION,
            'Let p, q, P(), Q() be arbitrary. We may first assume that P(p). '
            'Supposing Q(q), we then conclude P(p).',
            ('assume', ('assume', ('assume', 'restate'))), '[P[p]]'),
    Example('Basic Logic 1.152 contraction',
            'For any a, P(), Q(), if (P(a) implies (P(a) implies Q(a))) then P(a) implies Q(a)',
            'Let a, P(), Q() be arbitrary. (Assumption 1) Suppose P(a) implies (P(a) implies Q(a)). '
            '\\+ Suppose P(a). (Conclusion 1) Conclude by Assumption 1: P(a) implies Q(a). '
            'Applying Conclusion 1, we deduce Q(a). \\-',
            ('assume', 'assume', ('assume', 'apply', 'apply')), '[P[a]]:[Q[a]]'),
]


# Include valid theorems with invalid proofs. Silently discarding a bad reason
# and finding a different proof would make those cases appear to succeed.
INVALID = [
    Invalid('assumption from a closed scope', 'For any p, q, P(), Q(), if P(p) then Q(q)',
            'Let p, q, P(), Q() be arbitrary. Suppose P(p). \\+ Suppose Q(q). '
            'Thus Q(q). \\- Thus Q(q).'),
    Invalid('a goal used as evidence', 'For any p, q, P(), Q(), if P(p) then Q(q)',
            'Let p, q, P(), Q() be arbitrary. Assuming P(p), our goal is to prove Q(q) (Goal 1). '
            'Thus Q(q).'),
    Invalid('substitution without its premise', 'For any x, y, F(), if x=y then F(y)',
            'Let x, y, F() be arbitrary. Suppose x=y. Since F(x), by substitution we get F(y).'),
    Invalid('substitution with a false citation despite a valid alternative', SUBSTITUTION,
            'Let x, y, F() be arbitrary. Suppose x=y and F(x). '
            'Since x=y and F(y), by substitution we get F(y).'),
    Invalid('wrong instantiation', 'For any R(), a, b, we have ∀(x)(R(x)) ⇒ R(b)',
            'Let R(), a, b be arbitrary. (Assumption 1) Assume ∀(x)(R(x)). '
            'Applying Assumption 1 with a, we get R(b).'),
    Invalid('wrong direction of equivalence', EQUIVALENCE,
            'Let R(), S(), a be arbitrary. (Assumption 1) Suppose R(a) iff S(a). Assume R(a). '
            'Applying the reverse direction of Assumption 1, we have S(a).'),
    Invalid('wrong label for a true result', 'For any p, q, P(), Q(), if P(p) and Q(q) then P(p)',
            'Let p, q, P(), Q() be arbitrary. (Assumption 1) Suppose P(p). '
            '(Assumption 2) Suppose Q(q). Thus P(p) by Assumption 2.'),
    Invalid('a label from a closed scope', 'For any p, q, P(), Q(), if P(p) then P(p)',
            'Let p, q, P(), Q() be arbitrary. Suppose P(p). \\+ (Assumption 1) Assume P(p). '
            'Thus P(p). \\- Thus P(p) by Assumption 1.'),
    Invalid('missing case', 'For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y)), '
            '(X(x) implies Z(z)) then Z(z)',
            'Let x, y, z, X(), Y(), Z() be arbitrary. (Assumption 1) Suppose X(x) or Y(y). '
            'Suppose X(x) implies Z(z). Applying Assumption 1 with Z() and z, we obtain Z(z).'),
]


def operations(steps):
    return tuple(operations(step[1]) if step[0] == 'argument' else step[0] for step in steps)


def evidence(steps):
    for step in steps:
        if step[0] == 'argument':
            yield from evidence(step[1])
        else:
            yield step[1]


def plans(examples):
    header = '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
    sources = ['Theory 1 (Reading proofs).\nTheorem 1.1. '+case.claim+'.\nProof. '+case.proof+' QED.'
               for case in examples]
    results = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '--eval', READER, *(header+s for s in sources)],
        cwd=ROOT, text=True))
    return zip(examples, sources, results, strict=True)


class LeoRewrites(TestCase):
    @classmethod
    def setUpClass(cls):
        files = build_checker.engine_parts(build_checker.EDITOR, '61')[1]['sources']
        checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                          for tag, name in [('ada-source', 'ada.py'),
                                            ('language-source', 'ada_editor_engine.py')])
        worker = runtime(checker)
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, plan):
        self.engine.ada.notebook(printing=False, mode='console')
        cache = self.engine.DocumentCache()
        cache.strict_insertion = True
        self.assertEqual(plan['imports'], [])
        self.assertFalse(any(line.startswith('Axiom') for line in plan['lines']))
        result = self.engine.run_document(plan['lines'], plan['numbers'], seconds=0, cache=cache)
        self.assertEqual(len(result['rows']), len(plan['lines']))
        return result

    def test_rewrites(self):
        for case, source, plan in plans(EXAMPLES):
            with self.subTest(proof=case.name):
                self.assertFalse(plan['unfinished'], plan['lines'])
                self.assertEqual(plan['exportItem']['source'], source)
                report = self.check(plan)
                rows = report['rows']
                failures = [(line, r.get('message')) for line, r in zip(plan['lines'], rows)
                            if (r['status'] != 'ok' and (r['kind'], r['status']) != ('goal', 'note'))
                            or r.get('pending') or r.get('provisional')]
                self.assertEqual(failures, [], str(failures))
                self.assertEqual([r['value'] for r in rows if r['kind'] == 'goal'],
                                 [case.goal] if case.goal else [])
                self.assertEqual(rows[1].get('provedBy'), '@3')
                self.assertEqual(rows[-1]['kind'], 'prooflink')
                self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
                namespace = {'__name__': 'leo_rewrites'}
                exec(report['pythonTheory'], namespace)
                theory, = namespace['theories']
                ada = self.engine.ada
                self.assertFalse(ada._missing_components(ada.components(rows[1]['value']), (),
                                                         theory._fixed_tokens, known=theory._evidence()))
                recipe = self.engine._proof_recipe(namespace['proof_3'], 0)
                self.assertEqual(operations(recipe), case.operations)
                self.assertIn(case.evidence, list(evidence(recipe)))

    def test_theorem_and_proof_share_the_same_reading(self):
        proof = 'Assume P(x). Conclude P(x).'
        examples = [Invalid('identity', text, proof) for text in (
            'Supposing P(x), we can conclude P(x)',
            'We obtain P(x) by assuming P(x)',
            'From P(x) we can conclude P(x)',
            'Given clearly P(x), we infer obviously P(x) is true',
        )]
        examples += [Invalid('different claim', text, proof) for text in (
            'Given P(x), we can conclude Q(x)',
            'Assuming P(x), we infer P(x) is false',
            'Given P(x), we cannot conclude P(x)',
            'Given P(x), we can conclude P(x) is not true',
        )]
        for case, source, plan in plans(examples):
            with self.subTest(claim=case.claim):
                self.assertEqual(plan['exportItem']['source'], source)
                rows = self.check(plan)['rows']
                if case.name == 'identity':
                    self.assertEqual(rows[1].get('provedBy'), '@3', rows[-1])
                    self.assertEqual(rows[1]['value'], '[[P[]][x][P[x]]:[P[x]]]')
                else:
                    self.assertFalse(rows[1].get('provedBy'))
                    self.assertEqual(rows[-1]['status'], 'error')

    def test_disjunction_as_local_rule(self):
        # Prove the inference itself. The two branches are assumptions,
        # so neither an imported fact nor a proof search is necessary.
        claim = ('For any x, y, z, X(), Y(), Z() if (X(x) implies Z(z)), '
                 '(Y(y) implies Z(z)) then ((X(x) or Y(y)) implies Z(z))')
        body = ('Assume we are given (X(x) implies Z(z)), (Y(y) implies Z(z)). '
                'If we assume X(x) ∨ Y(y), then we get Z(z) by X(x) ∨ Y(y).')
        examples = [Invalid('symbol', claim, body), Invalid('word', claim, body.replace('∨', 'or')),
                    Invalid('missing second branch', claim, body.replace('(Y(y) implies', '(X(x) implies'))]
        for case, _, plan in plans(examples):
            with self.subTest(case=case.name):
                result = self.check(plan)
                rows = result['rows']
                if case.name == 'missing second branch':
                    self.assertFalse(rows[1].get('provedBy'))
                    continue
                self.assertEqual(rows[1].get('provedBy'), '@3', rows[1])
                self.assertTrue(all(r['status'] == 'ok' and not r.get('pending') and
                                    not r.get('provisional') for r in rows))
                self.assertIn('Conclude by @3.2: Z(z)', plan['lines'])
                self.assertIn('pythonTheory', result)

    def test_invalid_derivations(self):
        for case, _, plan in plans(INVALID):
            with self.subTest(proof=case.name):
                rows = self.check(plan)['rows']
                self.assertEqual(rows[1]['kind'], 'theorem')
                self.assertFalse(rows[1].get('provedBy'))
                self.assertTrue(all(r['status'] in ('ok', 'note') for r in rows[3:-3]), plan['lines'])
                self.assertIn(rows[-3]['kind'], ('conclude', 'citation-error'), plan['lines'])
                self.assertEqual(rows[-3]['status'], 'error', plan['lines'])
                self.assertEqual(rows[-1]['kind'], 'prooflink')
                self.assertNotEqual(rows[-1]['status'], 'ok')


if __name__ == '__main__':
    main()
