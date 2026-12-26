// A single growing semigroup theory. The only axiom is associativity.
window.adaNamingLab = (() => {
  let manuscript = [
    'Theory 1 (Powers in a semigroup).',
    'Formulators 1.1. M(,).',
    'Axiom 1.2 (associativity). For any x, y, z, we have M(M(x,y),z) = M(x,M(y,z)).'
  ].join('\n');

  function stage({claim, steps, ...lesson}) {
    const before = manuscript + '\n' + claim;
    const solution = steps.join(' ');
    manuscript = before + '\n' + solution;
    return {...lesson, before, solution};
  }

  const name = 'Introduce Square(x) = M(x,x).';
  const reflexivity = [
    'Let x be arbitrary.',
    'Let F() be such that F(Square(x)).',
    'Conclude F(Square(x)).',
    'We have shown Square(x) = Square(x).'
  ];
  const expansion = [
    'Let x be arbitrary.',
    '[1.5.2] Conclude by squaring#2 with x: Square(x) = M(x,x).',
    'Let F() be such that F(M(Square(x),x)).',
    'Conclude by [1.5.2] with F(M(,x)): F(M(M(x,x),x)).',
    '[1.5.5] Conclude by associativity with x, x, x: M(M(x,x),x) = M(x,M(x,x)).',
    'Conclude by [1.5.5] with F(): F(M(x,M(x,x))).',
    'We have shown M(Square(x),x) = M(x,M(x,x)).',
    'We have shown that for any x, we have M(Square(x),x) = M(x,M(x,x)).',
    'QED.'
  ];

  return [
    stage({
      id:'name-square', title:'Name a square',
      intro:'Can an element commute with its own square even when multiplication need not commute? Start with a semigroup, a set with an associative operation `M(,)`. Give the product of an element with itself a name.',
      technique:'A `Definition` enters the theory as an assumption. A `Theorem-Definition` can be proved by naming an expression already available. For example, `Introduce Opp(x,y) = M(y,x).` names the opposite product without imposing a new law on M.',
      task:'Repair the circular naming step. Introduce a fresh one-place formulator that uses its single input twice in the existing product.',
      claim:'Theorem-Definition 1.3 (squaring). Square(x) = M(x,x).',
      starter:'Introduce Square(x) = M(Square(x),x). QED.',
      steps:[name,'QED.'],
      hints:[
        'Read the right side before the new name exists. You have the old binary operation and the parameter x. Can you form the expression using just those?',
        'Each parameter on the left must be a distinct name with no slots. On the right you may repeat it. Put x in both slots of M.'
      ],
      mistakes:[
        ['=\\s*M\\(Square','Square is still being introduced. Use only the earlier vocabulary and the input x on the right.'],
        ['^Introduce Square\\(x,\\s*x\\)','The two occurrences of x belong on the right. Give Square just one parameter.']
      ],
      why:'Every interpretation of M already supplies the value M(x,x) for each x. Giving these values a fresh name preserves all the old possibilities. The checker records the new formulator and its equation as a proved result. The only axiom remains associativity.'
    }),

    stage({
      id:'fold-square', title:'Reverse the naming equation',
      intro:'The naming rule gives an equation in one direction. Later we will want to replace a repeated product by its short name. Prove that reverse equation once so other arguments can cite it.',
      technique:'In `squaring#2`, the number selects the equation. The first component is the new formulator. To use an equality `a = b`, choose a property true of a and transfer it to b. For example, `(t) ↦ (t = a)` takes a proof of a = a to one of b = a.',
      task:'The starter proves that Square(x) equals itself. Specialise the naming equation at x. Use it to change only the left side of the reflexive equality, then close the proof.',
      claim:'Lemma (fold a square) 1.4. For any x, we have M(x,x) = Square(x).',
      starter:reflexivity.join(' '),
      steps:[
        ...reflexivity,
        '[1.4.5] Conclude by squaring#2 with x: Square(x) = M(x,x).',
        'Conclude by [1.4.5] with (t) ↦ (t = Square(x)): M(x,x) = Square(x).',
        'We have shown that for any x, we have M(x,x) = Square(x).',
        'QED.'
      ],
      hints:[
        'The starter has four steps. Mark the fifth with `[1.4.5]` and cite `squaring#2 with x`. Keep this equation in its original direction.',
        'Apply `[1.4.5]` to the property `(t) ↦ (t = Square(x))`. The fixed right side stays in place as the left side changes.',
        'End with `We have shown that for any x, we have M(x,x) = Square(x).` and `QED.`'
      ],
      mistakes:[
        ['squaring#1','Component #1 introduces the symbol. Use the second component for the equation.'],
        ['↦\\s*\\(Square\\(x\\) = t','Changing the right side reproduces the original naming equation. Hold the right side fixed instead.']
      ],
      why:'The reflexive equality supplied the starting fact. The naming equation transported that fact to the repeated product. This gives symmetry for this particular equality without needing a separate symmetry axiom.'
    }),

    stage({
      id:'expand-cube', title:'Find the changing slot',
      intro:'Write the cube first as x² · x. Expanding the square gives (x · x) · x. Associativity then gives x · (x · x). The draft tries to expand the wrong factor.',
      technique:'An empty input tells [ADA] where a substitution belongs. In `F(M(,x))` the first factor varies. In `F(M(x,))` the second varies. Test either pattern by filling its empty slot with the left side of the equality.',
      task:'Repair the pattern in the fourth step. Before checking, trace which equality expands the square and which moves the parentheses.',
      claim:'Lemma (expand a cube) 1.5. For any x, we have M(Square(x),x) = M(x,M(x,x)).',
      starter:expansion.join(' ').replace('with F(M(,x))','with F(M(x,))'),
      steps:expansion,
      hints:[
        'The available fact is F(M(Square(x),x)). The substitution pattern must reproduce exactly that fact when you insert Square(x).',
        'Keep the final x fixed. The pattern should read `F(M(,x))`. Compare the resulting product with the left side of Axiom 1.2 at x, x, x.'
      ],
      mistakes:[['with F\\(M\\(x,\\)\\)','That pattern expects F(M(x,Square(x))). Look at which side of the product contains the square in your assumption.']],
      why:'You moved the parentheses without exchanging a single factor. The proof works even for concatenation of words, where the order of two different words matters.'
    }),

    stage({
      id:'commute-square', title:'Commute without swapping',
      intro:'You can now answer the opening question. Your two lemmas describe the same cube at different levels of detail. Use them to get from x² · x to x · x².',
      technique:'To rewrite inside an equality, make the entire equality a property of one variable. In `(t) ↦ (u = M(x,t))`, both u and x stay fixed. Decide what expression must take the place of u in this proof.',
      task:'Prove the theorem from an empty proof paragraph. Use the expansion lemma to expose a repeated product, then fold that product back into a square.',
      claim:'Theorem (commuting powers) 1.6. For any x, we have M(Square(x),x) = M(x,Square(x)).',
      starter:'',
      steps:[
        'Let x be arbitrary.',
        'Conclude by Lemma 1.5 with x: M(Square(x),x) = M(x,M(x,x)).',
        '[1.6.3] Conclude by Lemma 1.4 with x: M(x,x) = Square(x).',
        'Conclude by [1.6.3] with (t) ↦ (M(Square(x),x) = M(x,t)): M(Square(x),x) = M(x,Square(x)).',
        'We have shown that for any x, we have M(Square(x),x) = M(x,Square(x)).',
        'QED.'
      ],
      hints:[
        'Let x be arbitrary. Apply Lemma 1.5 with x. Its left side already matches the target.',
        'Mark the next step `[1.6.3]`. Lemma 1.4 gives `M(x,x) = Square(x)`, exactly the direction needed for the innermost product on the right.',
        'Apply that marked equality with `(t) ↦ (M(Square(x),x) = M(x,t))`. State the resulting equality, close the argument for arbitrary x and end with QED.'
      ],
      mistakes:[['by squaring#2','Check the direction you need for the last substitution. The fold lemma reverses the naming equation.']],
      why:'Associativity alone forces every element to commute with its own square. Try adding a fresh name for the cube and proving that each element commutes with its cube as well. Which of your earlier lemmas can you reuse?'
    })
  ];
})();
