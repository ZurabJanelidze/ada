// A complete theory, one claim at a time. Keep the unit and counit separate
// so learners can use them independently or cite their own previous proofs.
window.adaAdjunctionLab = (() => {
  let theory = [
    'Theory 1 (Closure from a Galois connection).',
    'Formulators 1.1. () ≤ (), F(), G().',
    'Axiom 1.2 (reflexivity). For any x we have x ≤ x.',
    'Axiom 1.3 (transitivity). For any x, y, z, if x ≤ y, y ≤ z then x ≤ z.',
    'Axiom 1.4 (antisymmetry). For any x, y, if x ≤ y, y ≤ x then x = y.',
    'Axiom 1.5 (adjunction). For any x, y, F(x) ≤ y iff x ≤ G(y).'
  ].join('\n');

  function stage({claim, steps, ...lesson}) {
    const before = theory + '\n' + claim;
    const solution = steps.join(' ');
    theory = before + '\n' + solution;
    return {...lesson, before, solution};
  }

  return [
    stage({
      id: 'adj-unit',
      title: 'Start with the unit',
      intro: 'On the rationals, let F round up to an integer and G round down, leaving integers fixed. Then `F(x) ≤ y` exactly when `x ≤ G(y)`. This equivalence defines a Galois connection on a partially ordered set. What does it force in every such example?',
      task: 'Prove that applying F then G can only move x upwards or leave it fixed. Finish the argument from the reflexive inequality in the draft.',
      technique: 'Read Axiom 1.5 as two rules. For instance, `the forward direction of adjunction with u, v` takes `F(u) ≤ v` to `u ≤ G(v)`. Either input can be a compound expression.',
      starter: 'Let x be arbitrary. Conclude by reflexivity with F(x): F(x) ≤ F(x).',
      claim: 'Lemma 1.6 (unit). For any x we have x ≤ G(F(x)).',
      steps: [
        'Let x be arbitrary.',
        'Conclude by reflexivity with F(x): F(x) ≤ F(x).',
        'Conclude by the forward direction of adjunction with x, F(x): x ≤ G(F(x)).',
        'We have shown that for any x, we have x ≤ G(F(x)).',
        'QED.'
      ],
      hints: [
        'Match the left side of the adjunction against the inequality already proved. What expression fills the second slot?',
        'Use `with x, F(x)` in that order. Close the argument with the full statement beginning `We have shown that for any x`.'
      ],
      mistakes: [['reverse direction', 'Start from the side that has F on the left. The forward direction moves the comparison across the adjunction.']],
      why: 'This inequality is called the unit. A carefully chosen instance of reflexivity can supply a surprisingly useful premise. For x = 2.3 the example gives 2.3 ≤ 3.'
    }),

    stage({
      id: 'adj-counit',
      title: 'Repair the counit',
      intro: 'Now reverse the order of the two operations. Rounding 2.3 down and then up gives 2. Can you derive the corresponding inequality in the abstract theory?',
      task: 'The draft has the right starting fact and the right conclusion. Repair the direction of the citation and the order of its inputs.',
      technique: 'The words `reverse direction` swap premise and conclusion. The order of the arguments after `with` still follows the declaration’s `For any x, y`.',
      starter: 'Let y be arbitrary. Conclude by reflexivity with G(y): G(y) ≤ G(y). Conclude by the forward direction of adjunction with y, G(y): F(G(y)) ≤ y. We have shown that for any y, we have F(G(y)) ≤ y. QED.',
      claim: 'Lemma 1.7 (counit). For any y we have F(G(y)) ≤ y.',
      steps: [
        'Let y be arbitrary.',
        'Conclude by reflexivity with G(y): G(y) ≤ G(y).',
        'Conclude by the reverse direction of adjunction with G(y), y: F(G(y)) ≤ y.',
        'We have shown that for any y, we have F(G(y)) ≤ y.',
        'QED.'
      ],
      hints: [
        'You need the side with F on the left as your conclusion. The inequality you have is an instance of the side with G on the right.',
        'In the pattern `x ≤ G(y)`, replace x by `G(y)` and leave y alone. Use those inputs in the reverse direction.'
      ],
      mistakes: [
        ['forward direction', 'The forward direction ends with an inequality of the form x ≤ G(y). Which direction ends with F(x) ≤ y?'],
        ['with y, G', 'The first input goes inside F in the conclusion. Which expression belongs there?']
      ],
      why: 'This second inequality is the counit. The unit bounds a point from above, while the counit bounds it from below. Together they will let you prove that both maps preserve order.'
    }),

    stage({
      id: 'adj-left',
      title: 'Show that F preserves order',
      intro: 'In the rounding example, increasing the input cannot decrease its ceiling. A map that preserves order this way is called monotone. We can derive this from the adjunction alone on our poset.',
      task: 'Starting with x ≤ y, prove F(x) ≤ F(y). Plan the last rule first, then construct its premise.',
      technique: 'In `Conclude by transitivity with u, v, w: u ≤ w.` the middle input v disappears from the conclusion. Pick it by looking at the two inequalities you want to join.',
      starter: 'Let x, y be such that x ≤ y.',
      claim: 'Lemma 1.8 (left monotonicity). For any x, y, if x ≤ y then F(x) ≤ F(y).',
      steps: [
        'Let x, y be such that x ≤ y.',
        'Conclude by unit with y: y ≤ G(F(y)).',
        'Conclude by transitivity with x, y, G(F(y)): x ≤ G(F(y)).',
        'Conclude by the reverse direction of adjunction with x, F(y): F(x) ≤ F(y).',
        'We have shown that for any x, y, if x ≤ y then F(x) ≤ F(y).',
        'QED.'
      ],
      hints: [
        'Transpose the goal across the adjunction. What inequality would give you F(x) ≤ F(y) in one step?',
        'Aim for `x ≤ G(F(y))`. The unit at y provides the missing link from y to G(F(y)).',
        'Cite unit with y, use transitivity with `x, y, G(F(y))`, then apply the reverse direction of adjunction with `x, F(y)`.'
      ],
      mistakes: [['unit with x:', 'The unit at x starts at the same point as your assumption. Try the unit at y to extend the chain.']],
      why: 'Working backwards exposed a useful intermediate inequality. The entire argument needed the unit and transitivity before the final application of adjunction.'
    }),

    stage({
      id: 'adj-right',
      title: 'Find the dual argument',
      intro: 'The right adjoint G should preserve order too. Simply replacing F by G in the last proof would put the new inequality on the wrong side of the adjunction.',
      task: 'Prove the corresponding lemma for G from a blank page. Decide whether to lengthen the chain x ≤ y at its start or its end.',
      technique: 'You can cite a result by name or by its numbered heading. For example, `Conclude by Lemma 1.7 with u: F(G(u)) ≤ u.` uses the counit.',
      starter: '',
      claim: 'Lemma 1.9 (right monotonicity). For any x, y, if x ≤ y then G(x) ≤ G(y).',
      steps: [
        'Let x, y be such that x ≤ y.',
        'Conclude by counit with x: F(G(x)) ≤ x.',
        'Conclude by transitivity with F(G(x)), x, y: F(G(x)) ≤ y.',
        'Conclude by the forward direction of adjunction with G(x), y: G(x) ≤ G(y).',
        'We have shown that for any x, y, if x ≤ y then G(x) ≤ G(y).',
        'QED.'
      ],
      hints: [
        'In the goal `G(x) ≤ G(y)`, the outer G on the right suggests using the forward direction of adjunction.',
        'First prove `F(G(x)) ≤ y`. The counit at x fits just before your assumption x ≤ y.',
        'Apply transitivity to `F(G(x)), x, y`. The last application of adjunction needs the two inputs `G(x), y`.'
      ],
      why: 'The proof for F extended the chain at y. Its dual extends it at x. Reversing the order and exchanging F with G turns each of these proofs into the other.'
    }),

    stage({
      id: 'adj-composite',
      title: 'Compose the lemmas',
      intro: 'Write C(x) on paper for G(F(x)). We already have x ≤ C(x) from the unit. To show that C is a closure operator, we still need monotonicity and idempotence.',
      task: 'The draft gives only the opening and closing sentences. Insert two conclusions between them, using the two monotonicity lemmas. Keep C expanded in [ADA].',
      technique: 'A citation such as `with F(x), F(y)` passes two expressions as inputs. It can consume a comparison established by the preceding line.',
      starter: 'Let x, y be such that x ≤ y.\n\nWe have shown that for any x, y, if x ≤ y then G(F(x)) ≤ G(F(y)). QED.',
      claim: 'Lemma 1.10 (composite monotonicity). For any x, y, if x ≤ y then G(F(x)) ≤ G(F(y)).',
      steps: [
        'Let x, y be such that x ≤ y.',
        'Conclude by left monotonicity with x, y: F(x) ≤ F(y).',
        'Conclude by right monotonicity with F(x), F(y): G(F(x)) ≤ G(F(y)).',
        'We have shown that for any x, y, if x ≤ y then G(F(x)) ≤ G(F(y)).',
        'QED.'
      ],
      hints: [
        'Which operation acts first in G(F(x))? Apply the lemma for that operation to x ≤ y.',
        'First obtain `F(x) ≤ F(y)` using Lemma 1.8. Treat F(x) and F(y) as the two inputs to Lemma 1.9.'
      ],
      why: 'You have just proved that the composite of these two monotone maps is monotone. The proof uses only their monotonicity, so it works for any two composable monotone maps.'
    }),

    stage({
      id: 'adj-idempotent',
      title: 'Why once is enough',
      intro: 'Rounding up a second time leaves an integer fixed. Writing C(x) for G(F(x)), the general claim is C(C(x)) = C(x). This is idempotence, the last of the three closure laws.',
      task: 'Prove equality by obtaining both inequalities. Find where the partial order’s antisymmetry enters for the first time.',
      technique: 'For a goal `u = v`, establish `u ≤ v` and `v ≤ u`. Then use `Conclude by antisymmetry with u, v: u = v.` in the desired order.',
      starter: '',
      claim: 'Theorem 1.11 (idempotence). For any x we have G(F(G(F(x)))) = G(F(x)).',
      steps: [
        'Let x be arbitrary.',
        'Conclude by counit with F(x): F(G(F(x))) ≤ F(x).',
        'Conclude by right monotonicity with F(G(F(x))), F(x): G(F(G(F(x)))) ≤ G(F(x)).',
        'Conclude by unit with G(F(x)): G(F(x)) ≤ G(F(G(F(x)))).',
        'Conclude by antisymmetry with G(F(G(F(x)))), G(F(x)): G(F(G(F(x)))) = G(F(x)).',
        'We have shown that for any x, we have G(F(G(F(x)))) = G(F(x)).',
        'QED.'
      ],
      hints: [
        'The unit is available at any point, including C(x). That gives one of the two inequalities.',
        'For the other inequality, apply the counit to F(x). It gives `F(G(F(x))) ≤ F(x)`. Which monotonicity lemma can put G around both sides?',
        'Use Lemma 1.9 with `F(G(F(x))), F(x)`, and Lemma 1.6 with `G(F(x))`. Use the two results in Axiom 1.4, taking C(C(x)) as its first argument.'
      ],
      why: 'The unit, composite monotonicity and idempotence show that G after F is a closure operator. In a preorder lacking antisymmetry, the same proof still gives both inequalities. The final equality need not follow.'
    }),

    stage({
      id: 'adj-least',
      title: 'The least closed point',
      intro: 'Call y closed when C(y) = G(F(y)) = y. For rounding, the closed points are precisely the integers. The ceiling of x is the least integer greater than or equal to x. Does our construction always give the least closed point above x?',
      task: 'For any closed y prove that x ≤ y exactly when C(x) ≤ y. Write both directions and join them. Your earlier theorems already show that C(x) is closed and lies above x.',
      technique: 'To replace a right endpoint using `a = b`, apply that equality with the one-slot property `u ≤ ()`. Given `u ≤ a`, this yields `u ≤ b`. Mark the opening step so you can cite the equality inside a subproof.',
      starter: '',
      claim: 'Theorem 1.12 (universal property). For any x, y, if G(F(y)) = y then (x ≤ y iff G(F(x)) ≤ y).',
      steps: [
        '[1.12.1] Let x, y be such that G(F(y)) = y.',
        'Assume x ≤ y.',
        'Conclude by composite monotonicity with x, y: G(F(x)) ≤ G(F(y)).',
        'Conclude by [1.12.1]#3 with G(F(x)) ≤ (): G(F(x)) ≤ y.',
        'We have shown that if x ≤ y then G(F(x)) ≤ y.',
        'Assume G(F(x)) ≤ y.',
        'Conclude by unit with x: x ≤ G(F(x)).',
        'Conclude by transitivity with x, G(F(x)), y: x ≤ y.',
        'We have shown that if G(F(x)) ≤ y then x ≤ y.',
        'Conclude x ≤ y iff G(F(x)) ≤ y.',
        'We have shown that for any x, y, if G(F(y)) = y then (x ≤ y iff G(F(x)) ≤ y).',
        'QED.'
      ],
      hints: [
        'Start with `[1.12.1] Let x, y be such that G(F(y)) = y.` The equation is component #3. Keep it available while opening and closing two separate assumptions.',
        'Assume x ≤ y. Apply composite monotonicity, then use `[1.12.1]#3 with G(F(x)) ≤ ()` to replace the right endpoint. Close that implication.',
        'Assume G(F(x)) ≤ y. Join the unit at x to that inequality by transitivity. Close the implication, conclude the iff, then close the outer argument.'
      ],
      mistakes: [['#3 with \\(\\) ≤', 'Keep the left endpoint G(F(x)) fixed. The empty slot belongs to the right of ≤.']],
      why: 'Idempotence says C(x) is closed. The unit puts it above x. The forward implication puts it below every closed y above x, proving leastness. Try the dual project next. What extremal property does F(G(x)) satisfy below x?'
    }),

    {
      id: 'adj-extension',
      kind: 'extension',
      title: 'Propose your own theorem',
      intro: 'What else follows from this Galois connection? For instance, every floor is an integer, so taking its ceiling leaves it fixed. Could every value of the right adjoint G be closed, even in a poset that has nothing to do with numbers?',
      task: 'State and prove one new result as item 1.13. Choose your own claim or investigate the question above. Use the existing theory without adding any axioms.',
      technique: 'Start with a heading such as `Theorem 1.13 (closed values).` and put your statement on that same line. Begin the proof on the next line. You can cite the earlier results by name or number.',
      before: theory,
      starter: '',
      solution: 'Theorem 1.13 (closed values). For any y we have G(F(G(y))) = G(y).\n' + [
        'Let y be arbitrary.',
        'Conclude by unit with G(y): G(y) ≤ G(F(G(y))).',
        'Conclude by counit with y: F(G(y)) ≤ y.',
        'Conclude by right monotonicity with F(G(y)), y: G(F(G(y))) ≤ G(y).',
        'Conclude by antisymmetry with G(F(G(y))), G(y): G(F(G(y))) = G(y).',
        'We have shown that for any y, we have G(F(G(y))) = G(y).',
        'QED.'
      ].join(' '),
      hints: [
        'To explore the suggested question, take the equation C(x) = x that defines closedness. Replace x by G(y), then expand C.',
        'Try `For any y we have G(F(G(y))) = G(y).` The unit at G(y) gives one inequality. Where could the opposite one come from?',
        'Apply G to the counit inequality F(G(y)) ≤ y using Lemma 1.9. Join the two inequalities by antisymmetry and close the argument.'
      ],
      why: 'Your new result is available for future proofs. The example identifies all closed points. Every value G(y) is closed, and every closed x already has the form G(F(x)). What would the corresponding statement for F say?'
    }
  ];
})();
