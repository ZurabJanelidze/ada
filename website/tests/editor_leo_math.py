"""Replay compound Leo prose from four mathematical theories, without search.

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

VALID = {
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
                report = engine.run_document(plan['lines'], plan['numbers'], seconds=0, cache=cache,
                                             imports=plan['imports'], expand=True)
                self.assertNotIn('importError', report)
                rows = report['rows']
                self.assertEqual(len(rows), len(plan['lines']))
                claims = [r for r in rows if r['kind'] == 'theorem']
                self.assertEqual(len(claims), source.count('\nTheorem '))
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
