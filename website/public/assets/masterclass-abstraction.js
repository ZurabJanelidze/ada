// One proof sequence. The previously learned transitivity argument is supplied
// in the middle so that the learner can concentrate on specialisation.
window.adaAbstractionLab = (() => {
  let manuscript = 'Theory 1 (Congruence).';
  function activity({claim, solution, ...lesson}) {
    const before = manuscript + '\n' + claim;
    manuscript = before + '\n' + solution;
    return {...lesson, before, solution};
  }
  const one = activity({
    id:'unary-congruence',
    title:'Pass a whole expression',
    intro:'If two names denote the same point, their images under any construction should agree. Prove this once for an arbitrary one-input formulator F. This is the congruence property of equality.',
    technique:'Read `P(F())` from the inside out. Filling its one empty slot with `a` gives `P(F(a))`. The whole pattern can serve as the property to which you apply an equality.',
    task:'Take the arbitrary property P in the starter from F(a) to F(b). Close the inner argument as an equality, then close the general lemma.',
    claim:'Lemma (one input) 1.1. For any a, b, F(), if a = b then F(a) = F(b).',
    starter:'[1.1.1] Let a, b, F() be such that a = b. Let P() be such that P(F(a)).',
    solution:'[1.1.1] Let a, b, F() be such that a = b. Let P() be such that P(F(a)). Conclude by [1.1.1]#4 with P(F()): P(F(b)). We have shown F(a) = F(b). We have shown that for any a, b, F(), if a = b then F(a) = F(b). QED.',
    hints:[
      'The first step supplies three formulators and an equality. Its fourth component can transport any property that holds of a.',
      'Use `[1.1.1]#4 with P(F())` to obtain `P(F(b))`. Since P was arbitrary, write `We have shown F(a) = F(b).` before returning to the outer claim.'
    ],
    mistakes:[
      ['#4 with P\\(\\)\\s*:','Applying the equality to P alone requires P(a). Look at the extra layer in the available premise P(F(a)).'],
      ['#4 with F\\(\\)\\s*:','Which statement do you actually have about a? Keep the outer P as well as the inner F.']
    ],
    why:'You quantified over the construction itself. The proof therefore works for every one-input construction. Try applying the lemma with `F(F())` to see what happens to a twice-transformed point.'
  });
  const leftProof = 'Let M(,), a, b, c be such that a = b. Conclude by Lemma 1.1 with a, b, M(,c): M(a,c) = M(b,c). We have shown that for any M(,), a, b, c, if a = b then M(a,c) = M(b,c). QED.';
  const left = activity({
    id:'fixed-slot',
    title:'Which input moves?',
    intro:'A construction M now takes two points. You want to replace the first point while keeping the second fixed. The draft calls the right lemma, but its pattern describes a different operation.',
    technique:'In `M(c,)` the right slot is open. Supplying `a` gives `M(c,a)`. The position of the comma determines where the input goes.',
    task:'Repair just the pattern in the citation. Preserve both the premise and the conclusion. No symmetry of M is available.',
    claim:'Lemma (left input) 1.2. For any M(,), a, b, c, if a = b then M(a,c) = M(b,c).',
    starter:leftProof.replace('M(,c)', 'M(c,)'),
    solution:leftProof,
    hints:[
      'Compare the two terms in the goal. Which argument is identical on both sides?',
      'Leave a gap for the changing argument. Fill the second slot with c in the citation, so that inserting b gives `M(b,c)`.'
    ],
    mistakes:[
      ['with a, b, M\\(c,\\)','This pattern proves that M(c,a) equals M(c,b). The fixed input c belongs on the other side of the comma.'],
      ['with a, b, M\\(,\\)','The fixed c has disappeared. In v60 the pattern M(,) can repeat the same input in both positions. Put c in the second slot to keep it fixed.']
    ],
    why:'Fixing a single input made the general one-input lemma applicable. In a copy, swap the roles of the two slots throughout the statement and proof. The original draft’s pattern now has a use.'
  });
  manuscript += '\nLemma (transitivity) 1.3. For any x, y, z, if x = y, y = z then x = z.\n[1.3.1] Let x, y, z be such that x = y, y = z. Let P() be such that P(x). Conclude by [1.3.1]#4 with P(): P(y). Conclude by [1.3.1]#5 with P(): P(z). We have shown x = z. We have shown that for any x, y, z, if x = y and y = z then x = z. QED.';
  const both = activity({
    id:'binary-congruence',
    title:'Change both inputs',
    intro:'Two pairs of equal inputs should give equal outputs. You already know how to move one input at a time. The transitivity lemma from the tutorial is available to join the results.',
    technique:'With positional inputs, follow the order of the lemma’s parameters. In `Lemma 1.2 with M(,), a, b, c` the entire two-input pattern comes first. Lemma 1.1 instead takes two objects followed by a one-input pattern.',
    task:'Write the full proof of binary congruence. Choose an intermediate expression, obtain each equality and use transitivity to finish.',
    claim:'Lemma (two inputs) 1.4. For any M(,), a, b, c, d, if a = b, c = d then M(a,c) = M(b,d).',
    starter:'',
    solution:'Let M(,), a, b, c, d be such that a = b, c = d. Conclude by Lemma 1.2 with M(,), a, b, c: M(a,c) = M(b,c). Conclude by Lemma 1.1 with c, d, M(b,): M(b,c) = M(b,d). Conclude by Lemma 1.3 with M(a,c), M(b,c), M(b,d): M(a,c) = M(b,d). We have shown that for any M(,), a, b, c, d, if a = b and c = d then M(a,c) = M(b,d). QED.',
    hints:[
      'Start by letting M(,), a, b, c, d satisfy the two equalities. To change the first input first, pass through `M(b,c)`.',
      'Apply Lemma 1.2 with `M(,), a, b, c`. Then apply Lemma 1.1 with `c, d, M(b,)`. Transitivity takes the start, intermediate and end expressions in that order.'
    ],
    mistakes:[
      ['with c, d, M\\(,b\\)','For the second replacement, b should stay in the first slot. Leave the other slot open for c and d.']
    ],
    why:'Both equalities follow from the original premises. Try joining them with `and by` in one step. Transitivity must wait for the next step because it needs both results.'
  });
  manuscript += '\nFormulators 1.5. Mid(,).';
  const quarter = activity({
    id:'quarter-point',
    title:'A quarter without arithmetic',
    intro:'Imagine that Mid takes the midpoint of a segment. Halving again from its first endpoint gives a quarter point. Can you show that renaming both endpoints leaves this construction unchanged, without any axioms about geometry?',
    technique:'An explicit abstraction gives names to the inputs. In `(u,v) ↦ (Mid(v,u))` they appear in reverse order. A name may also appear twice. The arrow here introduces a positional input pattern. The next chapter will use `%` to name a replacement target.',
    task:'Write the proof from scratch. Aim for one application of Lemma 1.4 by passing it the entire quarter-point construction as a single binary pattern.',
    claim:'Theorem (quarter points) 1.6. For any a, b, c, d, if a = b, c = d then Mid(a,Mid(a,c)) = Mid(b,Mid(b,d)).',
    starter:'',
    solution:'Let a, b, c, d be such that a = b, c = d. Conclude by Lemma 1.4 with (u,v) ↦ (Mid(u,Mid(u,v))), a, b, c, d: Mid(a,Mid(a,c)) = Mid(b,Mid(b,d)). We have shown that for any a, b, c, d, if a = b and c = d then Mid(a,Mid(a,c)) = Mid(b,Mid(b,d)). QED.',
    hints:[
      'Study the left side of the target. Replace both occurrences of a by the same input u. Replace c by v.',
      'The first argument of the lemma is `(u,v) ↦ (Mid(u,Mid(u,v)))`. Follow it with `a, b, c, d` in the order of the two equalities.'
    ],
    mistakes:[
      ['1\\.4 with Mid\\(,\\),','That application relates the inner midpoints only. Include the outer Mid in the pattern to reach the target in a single application.']
    ],
    why:'The geometry suggested the construction. Its invariance under substitution follows from congruence alone. In a copy, try the three-quarter point Mid(Mid(a,c),c). Which input must now occur twice?'
  });
  return [one,left,both,quarter];
})();
