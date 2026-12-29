"""Replay compound Leo prose from mathematical theories, without search.

Keep only the declarations needed by these proofs and renumber locally so
the tests do not depend on private manuscript files or their edit history.
"""
import json
import subprocess
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, build_checker, runtime


# Subset_Transitivity.ada, theorem 1.3
SETS = r"""Theory 1 (Set Theory).
Notation 1.1. () ∈ (), () ⊆ ().
Definition 1.2 (subset inclusion). For any x, y, x ⊆ y iff for any u, if u ∈ x then u ∈ y.
Theorem 1.3 (Transitivity of inclusion). For any x, y, z, if x ⊆ y and y ⊆ z then x ⊆ z.
Proof. Let x, y, z be such that x ⊆ y and y ⊆ z.
    (Conclusion 1) Conclude by the forward direction of subset inclusion with x, y.
    (Conclusion 2) Conclude by the forward direction of subset inclusion with y, z.
    \+ Assuming u ∈ x, we get u ∈ y by Conclusion 1.
    From u ∈ y, we get u ∈ z by Conclusion 2.
    \- By the reverse direction of subset inclusion, we obtain x ⊆ z.
    QED.""".replace("\n    ", " ")

# Relations_v5_ADA.ada, theorem 3.10. Congruence does not use Op's definition.
PAIRS = r"""Theory 1 (Relations).
Formulators 1.1. Op(,).
Theorem (ordered pair congruence) 1.2. For any a, b, c, d, if a = c, b = d then Op(a,b) = Op(c,d).
Proof. Let u, v, w, a be such that u = w, v = a.
    \+ Suppose B(Op(u,v)).
    Since B(Op(u,v)), by substitution we get B(Op(w,v)).
    From B(Op(w,v)), by substitution we get B(Op(w,a)).
    \- Therefore, Op(u,v) = Op(w,a).
    QED.""".replace("\n    ", " ")
IMPLICIT = PAIRS.replace('\\+ ', '').replace('\\- ', '')

# Abstract_Ordinals_Anna_v4.ada, theorem 2.23. Apply the two hypotheses directly.
ORDINALS = r"""Theory 1 (Ordinals).
Formulators 1.1. O().
Theorem 1.2 (transitive inclusion). For any P(), Q(), R(), if (for any i, if O(i), P(i) then Q(i)), (for any i, if O(i), Q(i) then R(i)) then (for any i, if O(i), P(i) then R(i)).
Proof. (Assumption 1) Let P(), Q(), R() be such that (for any i, if O(i), P(i) then Q(i)), (for any i, if O(i), Q(i) then R(i)).
    \+ Assuming O(i), P(i), we get Q(i) by applying Assumption 1#4 with i.
    We conclude R(i) by applying Assumption 1#5 with i.
    \- Therefore, for any i, if O(i), P(i) then R(i).
    QED.""".replace("\n    ", " ")

# Peano_Arithmetic_Predicate_Induction_v3.ada, items 2.26 and 2.53–55
ARITHMETIC = r"""Theory 1 (Peano Arithmetic).
Formulators 1.1 (the arithmetic language). N(), Zero, Succ(), Plus(,), Times(,).
Axiom 1.2 (zero is natural). N(Zero).
Axiom 1.3 (successor is natural). For any n, if N(n) then N(Succ(n)).
Axiom 1.4 (adding zero). For any a, if N(a) then Plus(a,Zero) = a.
Axiom 1.5 (adding a successor). For any a, b, if N(a), N(b) then Plus(a,Succ(b)) = Succ(Plus(a,b)).
Axiom 1.6 (multiplying by zero). For any a, if N(a) then Times(a,Zero) = Zero.
Axiom 1.7 (multiplying by a successor). For any a, b, if N(a), N(b) then Times(a,Succ(b)) = Plus(Times(a,b),a).
Axiom 1.8 (mathematical induction). For any P(), if P(Zero), (for any n, if N(n), P(n) then P(Succ(n))) then (for any n, if N(n) then P(n)).
Theorem (zero plus) 1.9. For any b, if N(b) then Plus(Zero,b) = b.
Proof. Assume N(b).
    By adding zero we get Plus(Zero,Zero) = Zero.
    \+ Assuming N(x), Plus(Zero,x) = x, we have Plus(Zero,Succ(x)) = Succ(Plus(Zero,x)) by adding a successor.
    By substitution in Plus(Zero,Succ(x)) = Succ(Plus(Zero,x)) we have Plus(Zero,Succ(x)) = Succ(x).
    \- (Conclusion 1) Conclude by mathematical induction with (t) ↦ (Plus(Zero,t) = t): for any x, if N(x) then Plus(Zero,x) = x.
    We therefore conclude Plus(Zero,b) = b by applying Conclusion 1.
    QED.
Theorem (adding the successor of zero) 1.10. For any x, if N(x) then Plus(x,Succ(Zero)) = Succ(x).
Proof. Assuming N(x), we get Plus(x,Zero) = x by adding zero.
    By adding a successor we get Plus(x,Succ(Zero)) = Succ(Plus(x,Zero)).
    From Plus(x,Succ(Zero)) = Succ(Plus(x,Zero)), by substitution we get Plus(x,Succ(Zero)) = Succ(x).
    QED.
Theorem (multiplying by the successor of zero) 1.11. For any x, if N(x) then Times(x,Succ(Zero)) = x.
Proof. We get Times(x,Zero) = Zero by assuming N(x) and using multiplying by zero.
    By multiplying by a successor, we have Times(x,Succ(Zero)) = Plus(Times(x,Zero),x).
    By substitution, we get Times(x,Succ(Zero)) = Plus(Zero,x).
    Hence Plus(Zero,x) = x by zero plus.
    Since Times(x,Succ(Zero)) = Plus(Zero,x), by substitution we get Times(x,Succ(Zero)) = x.
    QED.
Theorem (multiplying by two) 1.12. For any x, if N(x) then Times(x,Succ(Succ(Zero))) = Plus(x,x).
Proof. Given N(x), we have N(Succ(Zero)) by Axiom 1.3.
    By Theorem 1.11 we get Times(x,Succ(Zero)) = x.
    By multiplying by a successor, we get Times(x,Succ(Succ(Zero))) = Plus(Times(x,Succ(Zero)),x).
    By substitution we get Times(x,Succ(Succ(Zero))) = Plus(x,x).
    QED.""".replace("\n    ", " ")
EXPLICIT = ARITHMETIC.replace(
    'By substitution, we get Times(x,Succ(Zero))',
    'By substitution in Times(x,Succ(Zero)) = Plus(Times(x,Zero),x), we get Times(x,Succ(Zero))'
).replace(
    'By substitution we get Times(x,Succ(Succ(Zero)))',
    'By substitution in Times(x,Succ(Succ(Zero))) = Plus(Times(x,Succ(Zero)),x), we get Times(x,Succ(Succ(Zero)))'
)


def transfer(first, second, *, split=False, evidence=''):
    """A minimal equality rewrite, with or without a second assumption step."""
    separator = '. Suppose ' if split else ', '
    reason = f'From {evidence}, by substitution' if evidence else 'By substitution,'
    return f"""Theory 1 (Equality transfer).
Formulators 1.1. F().
Theorem 1.2. For any x, y, if {first}, {second} then F(y).
Proof. Assume {first}{separator}{second}. {reason} we get F(y). QED."""


LOCAL = """Theory 1 (Local citations).
Formulators 1.1. a, P(), Q(), R().
Axiom 1.2. If P(a) then Q(a).
Theorem 1.3. If P(a) and R(a) then Q(a).
Proof. Suppose P(a) and R(a). (Conclusion 1) Conclude by Axiom 1.2. Therefore Q(a) by Conclusion 1. QED."""

# Principles 1.1–1.2. Prove reflexivity before citing it. An intervening
# proved result supplies a valid but unsuitable address for the negative case.
SYMMETRY = r"""Theory 1 (Principles).
Theorem 1.1 (reflexivity of equality). For any x, x=x.
Proof. Let x be any. \+ Assuming F(x), we get F(x). \- Then x=x. QED.
Theorem 1.2. For any a, P(), if P(a) then P(a).
Proof. Suppose P(a). Thus P(a). QED.
Theorem 1.3 (symmetry of equality). For any x, y, if x=y then y=x.
Proof. Suppose x=y. By Theorem 1.1, y=y. By substitution we get y=x. QED."""

SINCE_EQUALITY = SYMMETRY.replace('By Theorem 1.1, y=y. By substitution we get y=x.',
                                  'By reflexivity of equality, x=x. Since x=y, we get y=x.')
UNRELATED_EQUALITY = SINCE_EQUALITY.replace('For any x, y, if x=y', 'For any x, y, a, b, if x=y and a=b').replace(
    'Suppose x=y.', 'Suppose x=y and a=b.').replace('Since x=y,', 'Since a=b,')
EARLIER_FACT = transfer('F(x)', 'x=y').replace('By substitution,', 'We have x=x by reflexivity. Since x=y,')
CLOSED_FACT = r"""Theory 1 (Equality transfer).
Formulators 1.1. F().
Theorem 1.2. For any x, y, if x=y then F(y).
Proof. Suppose x=y. \+ Suppose F(x). Conclude F(x). \- Since x=y, we get F(y). QED."""
CLOSED_EQUALITY = CLOSED_FACT.replace('if x=y then', 'if F(x) then').replace(
    r'Suppose x=y. \+ Suppose F(x). Conclude F(x).',
    r'Let x, y be such that F(x). \+ Suppose x=y. Conclude x=y.')

FIRST = """Theory 1 (First occurrence).
Theorem 1.1. For any x, y, if x=y then y=x.
Proof. Suppose x=y. Then y=x by substituting y in the place of the first x in x=x. QED."""

POSITION = SYMMETRY.replace('By Theorem 1.1, y=y. By substitution we get y=x.',
                            'Applying Theorem 1.1, we get y=y. '
                            'Now, substitute x in the place of the second y in y=y to obtain y=x.')
WRONG_POSITION = {
    'wrong occurrence': POSITION.replace('second y', 'first y'),
    'missing occurrence': POSITION.replace('second y', 'third y'),
    'wrong direction': POSITION.replace('x in the place of the second y', 'y in the place of the first x'),
    'two changes for one position': POSITION.replace('to obtain y=x.', 'to obtain x=x.'),
}


VALID = {
    'first occurrence without reflexivity line': FIRST,
    'first occurrence with reflexivity line': FIRST.replace('Then y=x', 'We have x=x by reflexivity. Then y=x'),
    'directed substitution': POSITION,
    **{f'spoken {phrase}': POSITION.split('Now, substitute')[0]+phrase+' QED.'
       for phrase in ('In y=y, replace the second y with x to obtain y=x.',
                      'We obtain y=x by substitution of x for the second y in y=y.',
                      'Replace the second y in y=y by x to obtain y=x.',
                      'We obtain y=x by replacing the second occurrence of y in y=y with x.',
                      'Substituting x for the second y in y=y yields y=x.',
                      'Substituting x for y in y=y, we obtain y=x.')},

    'directed replacement': POSITION.replace('Now, substitute x in the place of the second y',
                                               'Replace the second occurrence of y with x'),
    'numbered substitution': POSITION.replace('x in the place of the second y', 'x for the 2nd y'),
    'bare numbered citation': SYMMETRY,
    'since a stated equality': SINCE_EQUALITY,
    'since an equality with an earlier fact': EARLIER_FACT,
    'bare named citation': SYMMETRY.replace('By Theorem 1.1,', 'By reflexivity of equality,'),
    'explicit numbered citation': SYMMETRY.replace('1.1, y=y.', '1.1, we have y=y.'),
    'alternative numbered citation': SYMMETRY.replace('1.1, y=y.', '1.1, we get y=y.'),
    **{f'citation {phrase}': SYMMETRY.replace('By Theorem 1.1, y=y.', phrase+'.')
       for phrase in ('From Theorem 1.1, y=y', 'y=y from Theorem 1.1', 'y=y by Theorem 1.1',
                      'From reflexivity of equality, y=y', 'y=y from reflexivity of equality',
                      'We have y=y by Theorem 1.1', 'We have y=y from Theorem 1.1',
                      'From Theorem 1.1, we have y=y')},
    'unannotated fact': LOCAL,
    'explicit restatement': LOCAL.replace('by Conclusion 1', 'by restating Conclusion 1'),
    'fact before equality': transfer('F(x)', 'x=y'),
    'fact before separate equality': transfer('F(x)', 'x=y', split=True),
    'equality before fact': transfer('x=y', 'F(x)'),
    'equality before separate fact': transfer('x=y', 'F(x)', split=True),
    'right to left substitution': transfer('F(x)', 'y=x'),
    'explicit source before equality': transfer('F(x)', 'x=y', evidence='F(x)'),
    'explicit fact and equality': transfer('F(x)', 'x=y', evidence='F(x) and x=y'),
    'explicit equality and fact': transfer('F(x)', 'x=y', evidence='x=y and F(x)'),
    'subset transitivity': SETS,
    'explicit application': SETS.replace('by Conclusion 1', 'by applying Conclusion 1'),
    'ordered pair congruence': PAIRS,
    'indexed assumption components': ORDINALS,
    'implicit Leibniz argument': IMPLICIT,
    'induction and arithmetic': ARITHMETIC,
    'explicit substitution sources': EXPLICIT,
}
INVALID = {
    **WRONG_POSITION,
    'opposite occurrence in reflexivity': FIRST.replace('first x', 'second x'),
    'false conclusion before citation': SYMMETRY.replace('By Theorem 1.1, y=y.', 'y≠y from Theorem 1.1.'),
    'unrelated theorem after claim': SYMMETRY.replace('By Theorem 1.1, y=y.', 'y=y from Theorem 1.2.'),
    'false conclusion after citation': SYMMETRY.replace('1.1, y=y.', '1.1, y≠y.'),
    'unrelated theorem after By': SYMMETRY.replace('By Theorem 1.1,', 'By Theorem 1.2,'),
    'given premise attributed to reflexivity': SYMMETRY.replace('1.1, y=y.', '1.1, x=y.'),
    'since an unrelated equality': UNRELATED_EQUALITY,
    'source was local to a closed subproof': CLOSED_FACT,
    'equality was local to a closed subproof': CLOSED_EQUALITY,
    'applying a fact': LOCAL.replace('by Conclusion 1', 'by applying Conclusion 1'),
    'wrong explicit source': transfer('F(x)', 'x=y', evidence='x=y'),
    'unstated fact': transfer('F(x)', 'x=y', evidence='x=y and F(y)'),
    'unstated equality': transfer('F(x)', 'F(F(y))', evidence='F(x) and x=y'),
    'irrelevant equality': transfer('F(x)', 'x=y, x=x', evidence='F(x) and x=x'),
    'declaration as inference': ORDINALS.replace('Assumption 1#4', 'Assumption 1#1'),
    'wrong inference': VALID['explicit application'].replace('applying Conclusion 1', 'applying Conclusion 2'),
    'unsupported substitution': PAIRS.replace('we get B(Op(w,v))', 'we get B(Op(v,w))'),
    'escaped predicate': PAIRS.replace('Therefore, Op', 'Therefore, B(Op(w,a)). Therefore, Op'),
    'wrong theorem citation': EXPLICIT.replace('By Theorem 1.11', 'By Theorem 1.10'),
}


class LeoMathematics(TestCase):
    @classmethod
    def setUpClass(cls):
        header = '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
        sources = {**VALID, **INVALID}
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *(header+s for s in sources.values())],
            cwd=ROOT, text=True))
        cls.cases = list(zip(sources.items(), plans, strict=True))

    def check_corpus(self, engine):
        for (name, source), plan in self.cases:
            with self.subTest(name=name):
                self.assertFalse(plan['unfinished'])
                self.assertEqual(plan['exportItem']['source'], source)
                engine.ada.notebook(printing=False, mode='console')
                cache = engine.DocumentCache()
                cache.strict_insertion = True
                if source in (SINCE_EQUALITY, UNRELATED_EQUALITY):
                    cache.leo_observations = frozenset({'2'})
                report = engine.run_document(plan['lines'], plan['numbers'], seconds=0, cache=cache,
                                             imports=plan['imports'], expand=True)
                self.assertNotIn('importError', report)
                rows = report['rows']
                self.assertEqual(len(rows), len(plan['lines']))
                claims = [r for r in rows if r['kind'] == 'theorem']
                self.assertEqual(len(claims), source.count('\nTheorem '))
                if source.startswith('Theory 1 (First occurrence).'):
                    self.assertEqual(rows[-3]['kind'], 'conclude')
                    if name in INVALID:
                        self.assertEqual(rows[-3]['status'], 'error')
                    else:
                        rewrite = rows[-3]['substitution']
                        self.assertEqual(rewrite['source'].replace(' ', ''), 'x=x')
                        self.assertEqual((rewrite['from'], rewrite['to'], rewrite['occurrence']), ('x', 'y', 1))
                        self.assertFalse(rewrite['reverse'])
                        self.assertEqual(rewrite['reflexive'], source == FIRST)
                if source in (CLOSED_FACT, CLOSED_EQUALITY):
                    self.assertEqual((rows[-4]['kind'], rows[-4]['status']), ('qed', 'ok'))
                    self.assertEqual((rows[-3]['kind'], rows[-3]['status']), ('conclude', 'error'))
                    self.assertNotIn('substitution', rows[-3])
                if source in (SINCE_EQUALITY, UNRELATED_EQUALITY):
                    self.assertEqual(plan['lines'][-4].removesuffix('\ufe01'), 'conclude by @2: x=x')
                    self.assertEqual(rows[-4]['status'], 'ok')
                    self.assertEqual(rows[-3]['kind'], 'conclude')
                    if source == SINCE_EQUALITY:
                        rewrite = rows[-3]['substitution']
                        self.assertEqual(rewrite['source'].replace(' ', ''), 'x=x')
                        self.assertEqual(rewrite['equality'].replace(' ', ''), 'x=y')
                        self.assertEqual((rewrite['from'], rewrite['to'], rewrite['occurrences']), ('x', 'y', 1))
                    else:
                        # The usable x=y is still in scope. The reader must
                        # bind the named a=b and never switch to x=y instead.
                        self.assertEqual(rows[-3]['status'], 'error')
                        self.assertNotIn('substitution', rows[-3])
                elif source.startswith('Theory 1 (Principles).'):
                    # The middle sentence must itself be a checked deduction.
                    # An unrelated failure on the later substitution cannot
                    # establish that the cited claim was rejected.
                    address = '@4' if name.startswith('unrelated theorem') else '@2'
                    assertion = ('y≠y' if name.startswith('false conclusion') else
                                 'x=y' if name == 'given premise attributed to reflexivity' else 'y=y')
                    self.assertEqual(plan['lines'][-4].removesuffix('\ufe01'),
                                     f'conclude by {address}: {assertion}')
                    self.assertEqual(rows[-4]['kind'], 'conclude')
                    if name in WRONG_POSITION:
                        self.assertEqual(rows[-4]['status'], 'ok')
                        self.assertEqual(rows[-3]['kind'], 'conclude')
                        self.assertEqual(rows[-3]['status'], 'error')
                    elif name in INVALID:
                        self.assertEqual(rows[-4]['status'], 'error')
                    else:
                        rewrite = rows[-3]['substitution']
                        self.assertEqual(rewrite['source'].replace(' ', ''), 'y=y')
                        self.assertTrue(rewrite['reverse'])
                        if 'to obtain y=x' in source:
                            self.assertEqual((rewrite['from'], rewrite['to'], rewrite['occurrence']), ('y', 'x', 2))
                failed = [(cmd, r.get('message')) for cmd, r in zip(plan['lines'], rows)
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')]
                if name in INVALID:
                    # A malformed header or a missing proof command alone
                    # must never count as rejection of the disputed step.
                    self.assertTrue(any(r['kind'] in ('conclude', 'compute')
                                        and r['status'] in ('error', 'miss') for r in rows), failed)
                    self.assertTrue(all(r.get('provedBy') for r in claims[:-1]))
                    self.assertFalse(claims[-1].get('provedBy'))
                    continue
                self.assertEqual(failed, [])
                self.assertTrue(all(r.get('provedBy') for r in claims))
                if source.startswith('Theory 1 (Equality transfer).'):
                    # The Fitch reason must distinguish the fact being
                    # rewritten from the equality, in either input order.
                    step, = [r['substitution'] for r in rows if r.get('substitution')]
                    self.assertEqual((step['source'], step['from'], step['to']), ('F(x)', 'x', 'y'))
                    self.assertEqual(step['reverse'], 'y=x' in source)
                inferred = [b['kind'] for r in rows for b in r.get('leoBoundaries', ())]
                self.assertEqual(inferred, ['proof', 'qed'] if source == IMPLICIT else [])
                self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
                namespace = {'__name__': 'math_replay'}
                exec(report['pythonTheory'], namespace)
                theory, = namespace['theories']
                for row in claims:
                    parts = engine.ada.components(row['value'])
                    self.assertFalse(engine.ada._missing_components(
                        parts, (), theory._fixed_tokens, known=theory._evidence()))

    def test_editor(self):
        with runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61') as engine:
            self.check_corpus(engine)

    def test_publication(self):
        files = build_checker.engine_parts(build_checker.EDITOR, '61')[1]['sources']
        checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                          for tag, name in [('ada-source', 'ada.py'),
                                            ('language-source', 'ada_editor_engine.py')])
        with runtime(checker) as engine:
            self.check_corpus(engine)


if __name__ == '__main__':
    main()
