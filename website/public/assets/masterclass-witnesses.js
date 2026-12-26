// The message network is arbitrary. Its routing assumptions belong to the
// individual theorems, so the question of a common destination stays open.
window.adaWitnessLab = (() => {
  let manuscript = 'Theory 1 (Message routes).\nFormulators 1.1. Hop(,), Via(,,), Two(,).';
  function stage({claim, proof, ...lesson}) {
    const before = manuscript + '\n' + claim;
    const solution = proof.join(' ');
    manuscript = before + '\n' + solution;
    return {...lesson, before, solution};
  }

  const chain = stage({
    id: 'witness-chain',
    title: 'Follow a witness',
    intro: 'Every station can send a message to some station. Can you guarantee two successive transmissions? Write `Hop(x,y)` for a direct link from x to y. A station may link to itself.',
    technique: 'In `For any x, there exists y such that Hop(x,y)`, the output y can depend on the input x. After `calling the witness p`, you may feed p into the same rule.',
    task: 'Continue from p. Name the next station q, return both links together and close the two arguments.',
    claim: 'Lemma 1.2 (two links). If (for any x, there exists y such that Hop(x,y)) then (for any x, there exists y, z such that Hop(x,y) and Hop(y,z)).',
    starter: '[1.2.1] Assume for any x, there exists y such that Hop(x,y). Let x be arbitrary. Conclude by [1.2.1] with x, calling the witness p: p and Hop(x,p).',
    proof: [
      '[1.2.1] Assume for any x, there exists y such that Hop(x,y).',
      'Let x be arbitrary.',
      'Conclude by [1.2.1] with x, calling the witness p: p and Hop(x,p).',
      'Conclude by [1.2.1] with p, calling the witness q: q and Hop(p,q).',
      'Conclude Hop(x,p) and Hop(p,q).',
      'We have shown that for any x, there exists y, z such that Hop(x,y) and Hop(y,z).',
      'We have shown that if (for any x, there exists y such that Hop(x,y)) then (for any x, there exists y, z such that Hop(x,y) and Hop(y,z)).',
      'QED.'
    ],
    hints: [
      'The second transmission starts at the end of the first. Which name should follow `with` on your second use of the rule?',
      'Use `[1.2.1] with p, calling the witness q`. Then write `Conclude Hop(x,p) and Hop(p,q).` so that both facts survive when you close the argument.',
      'Close the argument about x with the clause beginning “for any x, there exists y, z”. Then close the original assumption by stating the whole conditional.'
    ],
    mistakes: [
      ['with x, calling the witness q', 'Taking two outputs from x gives two departures from x. The journey needs a departure from p.'],
      ['q and Hop\\(p,\\s*q\\)\\.\\s*We have shown', 'Make both links explicit together before you close the argument about x. A conclusion giving only the second link loses the first.']
    ],
    why: 'A witness may serve as the next input. Fresh names make the dependencies visible. They carry no promise that the stations are distinct. Try the claim on a network with just one station and a loop.'
  });

  // Basic Logic, fresh witness and existential introduction. Include their
  // checked derivations so the exported theory is usable without imports.
  manuscript += `
Lemma (fresh witness) 1.3. For any a, X(), if X(a) then for some x we have X(x).
Let a, X() be such that X(a). [1.3.2] Theorem-Definition w = a. Assume X(w). Conclude X(w). We have shown that if X(w) then X(w). [1.3.6] Conclude by [1.3.2]#2 with (z) ↦ (X(z) implies X(w)): if X(a) then X(w). Conclude by [1.3.6]: X(w). We have shown that for any a, X(), if X(a) then for some w we have X(w). Conclude for any a, X(), if X(a) then for some x we have X(x). QED.
Lemma (existential introduction) 1.4. For any a, X(), if X(a) then (there exists x such that X(x)).
Let a, X() be such that X(a). Let u be arbitrary. Conclude by Lemma 1.3 with a, X(), calling the witness w: w and X(w). We have shown that for any u, there is some w such that X(w). Conclude there is some x such that X(x). We have shown that for any a, X(), if X(a) then (there is some x such that X(x)). QED.
Definition 1.5 (via). For any x, y, z, Via(x,y,z) iff (Hop(x,y) and Hop(y,z)).
Definition 1.6 (two hops). For any x, z, Two(x,z) iff (there exists y such that Via(x,y,z)).`;

  const hide = stage({
    id: 'witness-hide',
    title: 'Hide the relay',
    intro: 'A route planner knows the intermediate station y. Its customer only asks whether x can reach z in two hops. Two lemmas from Basic Logic are supplied for this step.',
    technique: 'Lemma 1.4 takes a witness a and a one-input property X. From `X(a)` it derives the whole statement `there exists t such that X(t)`. For the abstraction arrow `↦` you can also type `|->`.',
    task: 'Turn the two given links into a Via fact. Use y as the witness in Lemma 1.4, then apply the definition of Two.',
    claim: 'Lemma 1.7 (compose). For any x, y, z, if Hop(x,y), Hop(y,z) then Two(x,z).',
    starter: 'Let x, y, z be such that Hop(x,y), Hop(y,z).',
    proof: [
      'Let x, y, z be such that Hop(x,y), Hop(y,z).',
      'Conclude by the reverse direction of via with x, y, z: Via(x,y,z).',
      'Conclude by Lemma 1.4 with y, (t) ↦ (Via(x,t,z)): there exists t such that Via(x,t,z).',
      'Conclude by the reverse direction of two hops with x, z: Two(x,z).',
      'We have shown that for any x, y, z, if Hop(x,y), Hop(y,z) then Two(x,z).',
      'QED.'
    ],
    hints: [
      'Use Definition 1.5 backwards. Once you have Via(x,y,z), keep the endpoints fixed and let only the middle station vary.',
      'The two inputs to Lemma 1.4 are `y, (t) ↦ (Via(x,t,z))`. Check your choice by putting y back in the slot.',
      'The resulting existence statement is the right side of Definition 1.6. Use `the reverse direction of two hops with x, z`, then close the proof.'
    ],
    mistakes: [
      ['by Lemma 1\\.4 with [xz],', 'The endpoints must stay fixed. Which station disappears from the conclusion Two(x,z)?'],
      ['by the forward direction of via', 'The forward direction needs Via as input. You have its two constituent links.']
    ],
    why: 'Existential introduction lets you forget a name while keeping the evidence that something works. The relation Two now hides the intermediate station, just as composition of relations does.'
  });

  const orderProof = [
    '[1.8.1] Assume there exists h such that (for any x, we have Hop(x,h)).',
    '[1.8.2] Conclude by [1.8.1], calling the witness k: k and (for any x, we have Hop(x,k)).',
    'Let x be arbitrary.',
    'Conclude by [1.8.2]#2 with x: Hop(x,k).',
    'Conclude by Lemma 1.4 with k, (t) ↦ (Hop(x,t)): there exists y such that Hop(x,y).',
    'We have shown that for any x, we have (there exists y such that Hop(x,y)).',
    'We have shown that if (there exists h such that (for any x, we have Hop(x,h))) then (for any x, we have (there exists y such that Hop(x,y))).',
    'QED.'
  ];
  const order = stage({
    id: 'witness-order',
    title: 'One hub or one per station?',
    intro: 'One station receives a message directly from every station. It follows that every station has some destination. The draft closes the argument about x too soon.',
    technique: 'In `for any x, we have (there exists y such that Hop(x,y))` the parentheses make the existence statement the conclusion of the argument about x. Derive it while x is still available.',
    task: 'Repair the proof by moving one sentence. Keep the common hub k in scope and discharge x only after obtaining its existence statement.',
    claim: 'Lemma 1.8 (a common hub). If (there exists h such that (for any x, we have Hop(x,h))) then (for any x, we have (there exists y such that Hop(x,y))).',
    starter: [0,1,2,3,5,4,6,7].map(i=>orderProof[i]).join('\n'),
    proof: orderProof,
    hints: [
      'The marked step [1.8.2] produces the hub and a rule. Its second component lets you deduce Hop(x,k) for any starting station.',
      'Which sentence uses x to build a property of the possible destination? It belongs inside the argument started by `Let x be arbitrary.`',
      'Move the application of Lemma 1.4 immediately after the line yielding `Hop(x,k)`. The two closing sentences should then be adjacent.'
    ],
    mistakes: [
      ['We have shown that for any x,[^.]*(?:\\.\\s*)Conclude by Lemma', 'You are trying to use x after the close. Move the use of Lemma 1.4 inside the argument about x.']
    ],
    why: 'A single hub works for each starting station. The converse fails. Picture two stations, each linked only to itself. Both have a destination, but no destination serves both.'
  });

  const hub = stage({
    id: 'witness-hub',
    title: 'Choose once for everyone',
    intro: 'Suppose a single hub receives a direct transmission from every station. Is there a single destination reachable from every station in exactly two hops? This time the destination must work for all starts at once.',
    technique: 'You can pass a universally quantified property to Lemma 1.4. For example, `(t) ↦ (for any x, we have Hop(x,t))` expresses the property of being a common one-hop destination.',
    task: 'Prove the theorem from scratch. Choose a candidate, establish its two-hop property for arbitrary x and only then introduce the outer existential.',
    claim: 'Theorem 1.9 (a common destination). If (there exists h such that (for any x, we have Hop(x,h))) then (there exists z such that (for any x, we have Two(x,z))).',
    starter: '',
    proof: [
      '[1.9.1] Assume there exists h such that (for any x, we have Hop(x,h)).',
      '[1.9.2] Conclude by [1.9.1], calling the witness k: k and (for any x, we have Hop(x,k)).',
      'Conclude by [1.9.2]#2 with k: Hop(k,k).',
      'Let x be arbitrary.',
      'Conclude by [1.9.2]#2 with x: Hop(x,k).',
      'Conclude by Lemma 1.7 with x, k, k: Two(x,k).',
      'We have shown that for any x, we have Two(x,k).',
      'Conclude by Lemma 1.4 with k, (t) ↦ (for any x, we have Two(x,t)): there exists z such that (for any x, we have Two(x,z)).',
      'We have shown that if (there exists h such that (for any x, we have Hop(x,h))) then (there exists z such that (for any x, we have Two(x,z))).',
      'QED.'
    ],
    hints: [
      'Call the common hub k. Every station can send to k. What happens when the sender is k itself?',
      'Use the hub rule with k to get `Hop(k,k)`. Then let x be arbitrary. Apply Lemma 1.7 with `x, k, k` to the two links.',
      'Close the argument establishing `for any x, we have Two(x,k)`. Give Lemma 1.4 the inputs `k, (t) ↦ (for any x, we have Two(x,t))`. Close the original assumption.'
    ],
    mistakes: [
      ['with k, \\(t\\) (?:↦|\\|->) \\(Two\\(x,t\\)\\)', 'This would establish a destination for one starting station. First prove a statement about all starting stations, then use that whole statement as your property.']
    ],
    why: 'Every common hub has a loop because it is itself a station. That loop supplies a second hop independently of the starting point. Try proving the same theorem for three hops by defining a new relation and reusing this argument.'
  });

  return [chain, hide, order, hub];
})();
