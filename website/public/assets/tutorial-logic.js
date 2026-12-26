// Each lesson is a complete, independent manuscript once its proof is supplied.
window.adaLogicLessons = [
  {
    id: 'nested-assumptions',
    title: 'One assumption inside another',
    intro: 'Our star chart lists every bright, nearby star. Suppose we already know that a star is bright. The question “What if it is also near?” opens a second argument inside the first.',
    task: 'Put the star on the chart, then close the two subproofs from the inside out.',
    before: `Theory 1 (A star chart).
Formulators 1.1. Bright(), Near(), Listed().
Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).
Theorem 1.3. For any x, if Bright(x) then (Near(x) implies Listed(x)).`,
    starter: 'Let x be such that Bright(x). Assume Near(x).',
    choices: [
      'We have shown that if Near(x) then Listed(x).',
      'Conclude by Axiom 1.2 with x: Listed(x).',
      'We have shown that if Bright(x) then Listed(x).',
      'We have shown that for any x, if Bright(x) then (Near(x) implies Listed(x)).',
      'QED.'
    ],
    solution: 'Let x be such that Bright(x). Assume Near(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Near(x) then Listed(x). We have shown that for any x, if Bright(x) then (Near(x) implies Listed(x)). QED.',
    hints: [
      'Inside the second subproof both assumptions are available. Which axiom takes exactly those two inputs?',
      'After deriving `Listed(x)`, close the most recent assumption with `We have shown that if Near(x) then Listed(x).` Now close the outer subproof and write `QED.`'
    ],
    why: 'The first closing sentence turns the temporary assumption `Near(x)` into an implication. The next closes the argument about an arbitrary bright star. Each `We have shown` closes one level.'
  },
  {
    id: 'missing-star',
    title: 'Derive a contradiction',
    intro: 'You spot a star missing from the chart. Could it be both bright and near? To prove a statement is false, assume it and derive a contradiction.',
    task: 'Show that both properties together would put the star on the chart. The label `[1.3.1]#2` points to the second part of the opening step, `Listed(x) is false`.',
    before: `Theory 1 (A missing star).
Formulators 1.1. Bright(), Near(), Listed().
Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).
Theorem 1.3. For any x, if Listed(x) is false then (Bright(x) and Near(x)) is false.`,
    starter: '[1.3.1] Let x be such that Listed(x) is false.',
    choices: [
      'Assume Bright(x).',
      'Conclude by [1.3.1]#2: contradiction.',
      'Assume Bright(x) and Near(x).',
      'Conclude by Axiom 1.2 with x: Listed(x).',
      'We have shown (Bright(x) and Near(x)) is false.',
      'We have shown that for any x, if Listed(x) is false then (Bright(x) and Near(x)) is false.',
      'QED.'
    ],
    solution: '[1.3.1] Let x be such that Listed(x) is false. Assume Bright(x) and Near(x). Conclude by Axiom 1.2 with x: Listed(x). Conclude by [1.3.1]#2: contradiction. We have shown (Bright(x) and Near(x)) is false. We have shown that for any x, if Listed(x) is false then (Bright(x) and Near(x)) is false. QED.',
    hints: [
      'Assume the whole expression inside the parentheses. A bright star might be far away, so brightness alone will not activate the rule.',
      'Once you have `Listed(x)`, use `[1.3.1]#2`. The marked step gives two things, first `x` and then `Listed(x) is false`. The second lets you conclude `contradiction`.'
    ],
    why: 'The contradiction rules out both properties holding together. We still cannot tell which property fails. A nearby, faint star and a distant, bright star are both possible.'
  },
  {
    id: 'two-cases',
    title: 'Cover both cases',
    intro: 'A new chart accepts a star if it is bright or if it is near. We know at least one of these conditions holds. The first case is already proved.',
    task: 'Prove the nearby case. Then apply the original “or” to the common conclusion. Give the property and its input separately as `Listed(), x`.',
    before: `Theory 1 (Two ways in).
Formulators 1.1. Bright(), Near(), Listed().
Axiom 1.2. For any x, if Bright(x) then Listed(x).
Axiom 1.3. For any x, if Near(x) then Listed(x).
Theorem 1.4. For any x, if Bright(x) or Near(x) then Listed(x).`,
    starter: '[1.4.1] Let x be such that Bright(x) or Near(x). Assume Bright(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Bright(x) then Listed(x).',
    choices: [
      'Assume Near(x).',
      'Conclude by Axiom 1.2 with x: Listed(x).',
      'Conclude by [1.4.1]#2 with Listed(), x: Listed(x).',
      'Conclude by Axiom 1.3 with x: Listed(x).',
      'We have shown that if Near(x) then Listed(x).',
      'We have shown that for any x, if Bright(x) or Near(x) then Listed(x).',
      'QED.'
    ],
    solution: '[1.4.1] Let x be such that Bright(x) or Near(x). Assume Bright(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Bright(x) then Listed(x). Assume Near(x). Conclude by Axiom 1.3 with x: Listed(x). We have shown that if Near(x) then Listed(x). Conclude by [1.4.1]#2 with Listed(), x: Listed(x). We have shown that for any x, if Bright(x) or Near(x) then Listed(x). QED.',
    hints: [
      'Copy the structure of the bright case. This time assume `Near(x)`, use Axiom 1.3 and close that subproof.',
      'The “or” is component `#2` of `[1.4.1]`. Apply it with `Listed(), x` to specify the conclusion `Listed(x)` shared by both cases.'
    ],
    why: 'You can use a disjunction without deciding which side holds. Both implications lead to the same result, even if the star happens to be both bright and near.'
  },
  {
    id: 'flare-witness',
    title: 'Name a witness',
    intro: 'The observatory raises an alert whenever a star flares. Tonight the detector reports that at least one star flares. A star satisfying that condition is called a witness.',
    task: 'Give a witness the fresh name `w` and use it to trigger tonight’s alert.',
    before: `Theory 1 (A night alert).
Formulators 1.1. Flare(), Alert(), tonight.
Axiom 1.2. For any x, if Flare(x) then Alert(tonight).
Axiom 1.3. There exists x such that Flare(x).
Theorem 1.4. Alert(tonight).`,
    starter: '',
    choices: [
      'Assume Flare(w).',
      'Conclude by Axiom 1.2 with w: Alert(tonight).',
      'Conclude by Axiom 1.3, calling the witness w: w and Flare(w).',
      'QED.'
    ],
    solution: 'Conclude by Axiom 1.3, calling the witness w: w and Flare(w). Conclude by Axiom 1.2 with w: Alert(tonight). QED.',
    hints: [
      'An assumption would leave an extra condition to prove. Use the evidence that a flaring star exists.',
      'Cite Axiom 1.3 with `, calling the witness w` to obtain `w and Flare(w)`. Then apply the alert rule with `w`.'
    ],
    why: 'The name `w` let you apply a rule about individual stars. The alert concerns tonight, so the conclusion is independent of which flaring star supplied the evidence.'
  },
  {
    id: 'substitute-equals',
    title: 'Use two names for one star',
    intro: 'Two catalogues call the same star `a` and `b`. The first lists it as bright. In [ADA], `a = b` lets you carry a property of `a` across to `b`.',
    task: 'Apply the equality to the property `Bright()` to establish `Bright(b)`.',
    before: `Theory 1 (Two names).
Formulators 1.1. Bright().
Theorem 1.2. For any a, b, if a = b, Bright(a) then Bright(b).`,
    starter: '[1.2.1] Let a, b be such that a = b, Bright(a).',
    choices: [
      'Conclude by [1.2.1]#4 with Bright(): Bright(b).',
      'We have shown that for any a, b, if a = b and Bright(a) then Bright(b).',
      'Conclude by [1.2.1]#3 with Bright(): Bright(b).',
      'QED.'
    ],
    solution: '[1.2.1] Let a, b be such that a = b, Bright(a). Conclude by [1.2.1]#3 with Bright(): Bright(b). We have shown that for any a, b, if a = b and Bright(a) then Bright(b). QED.',
    hints: [
      'Count the components in the marked step. The two names come first, followed by their equality and the brightness assertion.',
      'Apply component `#3` with `Bright()`. The empty slot tells [ADA] which property to carry across the equality.'
    ],
    why: 'The equality supplies the rule and `Bright(a)` supplies the fact it needs. The same step works for any property that takes one input.'
  },
  {
    id: 'equality-chain',
    title: 'Prove transitivity of equality',
    intro: 'Three catalogues give us a chain of identifications. To show `x = z`, start with any property `F()` that holds of `x` and show that it holds of `z`. This is how [ADA] reads equality.',
    task: 'Carry the arbitrary property across both equalities, then close the two subproofs.',
    before: `Theory 1 (Three names).
Theorem 1.1. For any x, y, z, if x = y, y = z then x = z.`,
    starter: '[1.1.1] Let x, y, z be such that x = y, y = z. Let F() be such that F(x).',
    choices: [
      'Conclude by [1.1.1]#5 with F(): F(z).',
      'Conclude by [1.1.1]#4 with F(): F(z).',
      'Conclude by [1.1.1]#4 with F(): F(y).',
      'We have shown x = z.',
      'We have shown that for any x, y, z, if x = y and y = z then x = z.',
      'QED.'
    ],
    solution: '[1.1.1] Let x, y, z be such that x = y, y = z. Let F() be such that F(x). Conclude by [1.1.1]#4 with F(): F(y). Conclude by [1.1.1]#5 with F(): F(z). We have shown x = z. We have shown that for any x, y, z, if x = y and y = z then x = z. QED.',
    hints: [
      'The marked step introduces three names. Its fourth component is `x = y` and its fifth is `y = z`.',
      'Use `#4` to obtain `F(y)`, then `#5` to obtain `F(z)`. Since `F()` was arbitrary, close the inner argument with `We have shown x = z.`'
    ],
    why: 'The only assumptions were the two equalities and a temporary property of `x`. You have proved transitivity with no axioms about stars or even about equality itself.'
  }
];
