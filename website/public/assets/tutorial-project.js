// Every stage is a complete, independently checkable manuscript. Keep a
// single copy of each proof so the next stage builds on exactly that text.
window.adaProjectLessons = (() => {
  let theory = [
    'Theory 1 (Island ferries).',
    'Formulators 1.1. Route(,).',
    'Axiom 1.2 (reverse a trip). For any x, y, if Route(x,y) then Route(y,x).',
    'Axiom 1.3 (join two trips). For any x, y, z, if Route(x,y), Route(y,z) then Route(x,z).'
  ].join('\n');

  function stage({claim, starter, steps, choices, ...lesson}) {
    const before = theory + '\n' + claim;
    const solution = [starter, ...steps].join(' ');
    theory = before + '\n' + solution;
    return {
      ...lesson, before, starter, solution,
      choices: choices.map(item => typeof item === 'number' ? steps[item] : item)
    };
  }

  return [
    stage({
      id: 'ferries-return',
      title: 'Can you get home?',
      intro: 'When can you reach every destination on another island’s ferry list? Let `Route(x,y)` mean that one or more ferry crossings take you from `x` to `y`. You can reverse any trip and join trips end to end.',
      task: 'You can sail from `x` to `y`. Prove that you can make a round trip from `x` back to `x`.',
      claim: 'Lemma 1.4 (round trip). For any x, y, if Route(x,y) then Route(x,x).',
      starter: 'Let x, y be such that Route(x,y).',
      steps: [
        'Conclude by Axiom 1.2 with x, y: Route(y,x).',
        'Conclude by Axiom 1.3 with x, y, x: Route(x,x).',
        'We have shown that for any x, y, if Route(x,y) then Route(x,x).',
        'QED.'
      ],
      choices: [1, 'Conclude by Axiom 1.2 with x, y: Route(x,x).', 0, 2, 3],
      hints: [
        'Imagine sailing out and back. Which axiom supplies the return leg?',
        'First reverse the trip with Axiom 1.2. Then give Axiom 1.3 the starting point, stop and endpoint in order, `x, y, x`.'
      ],
      why: 'The two axioms give a round trip wherever a trip starts. An isolated island could have no ferries at all. We will need that distinction in the final theorem.'
    }),

    stage({
      id: 'ferries-meet',
      title: 'Meet at the same harbour',
      intro: 'Two friends set out from different islands and meet at `z`. Both trips end there. One friend wants to visit the other’s home island.',
      task: 'Build a trip from `x` to `y` via `z`. Choose which of the two trips to reverse.',
      claim: 'Lemma 1.5 (shared destination). For any x, y, z, if Route(x,z), Route(y,z) then Route(x,y).',
      starter: 'Let x, y, z be such that Route(x,z), Route(y,z).',
      steps: [
        'Conclude by Axiom 1.2 with y, z: Route(z,y).',
        'Conclude by Axiom 1.3 with x, z, y: Route(x,y).',
        'We have shown that for any x, y, z, if Route(x,z) and Route(y,z) then Route(x,y).',
        'QED.'
      ],
      choices: ['Conclude by Axiom 1.2 with x, z: Route(z,x).', 1, 0, 2, 3],
      hints: [
        'Keep the first leg from `x` to `z`. What must start at `z`?',
        'Reverse `Route(y,z)` to obtain `Route(z,y)`. The three islands in your trip are `x, z, y`, in that order.'
      ],
      why: 'One shared destination already connects the two starting islands. You can now cite Lemma 1.5 every time two trips end at the same place.'
    }),

    stage({
      id: 'ferries-transfer',
      title: 'Transfer an entire list',
      intro: 'Suppose `x` and `y` are connected. Pick any destination of `x` and call it `z`. A traveller from `y` can reach it by changing ferries at `x`.',
      task: 'Prove that every destination of `x` is also a destination of `y`. Open a subproof for the arbitrary destination `z`.',
      claim: 'Lemma 1.6 (transfer). For any x, y, if Route(x,y) then (for any z, if Route(x,z) then Route(y,z)).',
      starter: 'Let x, y be such that Route(x,y).',
      steps: [
        'Conclude by Axiom 1.2 with x, y: Route(y,x).',
        'Let z be such that Route(x,z).',
        'Conclude by Axiom 1.3 with y, x, z: Route(y,z).',
        'We have shown that for any z, if Route(x,z) then Route(y,z).',
        'We have shown that for any x, y, if Route(x,y) then (for any z, if Route(x,z) then Route(y,z)).',
        'QED.'
      ],
      choices: [1, 0, 'Let z be such that Route(y,z).', 2, 4, 3, 5],
      hints: [
        'The traveller needs to get from `y` to `x` first. Axiom 1.2 gives that leg. Then let `z` be any destination of `x`.',
        'Join the trips using `y, x, z`. Close the subproof about `z` with the shorter “We have shown” sentence, then close the one about `x, y`.'
      ],
      why: 'One proof covers every possible destination because you made no special choice of `z`. Reverse the original trip and the same lemma transfers the list in the other direction.'
    }),

    stage({
      id: 'ferries-converse',
      title: 'Read the list backwards',
      intro: 'Now suppose `y` reaches every destination of `x`. We also know that `x` has at least one destination, `w`. Can we recover a route between the islands?',
      task: 'Use the rule in the marked opening step to find a shared destination. Then apply your earlier lemma.',
      claim: 'Lemma 1.7 (converse). For any x, y, w, if Route(x,w), (for any z, if Route(x,z) then Route(y,z)) then Route(x,y).',
      starter: '[1.7.1] Let x, y, w be such that Route(x,w), (for any z, if Route(x,z) then Route(y,z)).',
      steps: [
        'Conclude by [1.7.1]#5 with w: Route(y,w).',
        'Conclude by Lemma 1.5 with x, y, w: Route(x,y).',
        'We have shown that for any x, y, w, if Route(x,w) and (for any z, if Route(x,z) then Route(y,z)) then Route(x,y).',
        'QED.'
      ],
      choices: [1, 'Conclude by [1.7.1]#4 with w: Route(y,w).', 0, 2, 3],
      hints: [
        'Count the parts of the marked step. The names `x`, `y`, `w` count as three. The trip to `w` is fourth. The rule about every destination is fifth.',
        'Use `[1.7.1]#5 with w` to deduce `Route(y,w)`. The two trips to `w` now fit Lemma 1.5.'
      ],
      why: 'A single destination was enough. If the list for `x` were empty, every island would reach every destination on that list, even an island with no ferries.'
    }),

    stage({
      id: 'ferries-test',
      title: 'Prove the route test',
      intro: 'Your last two lemmas are the two directions of one theorem. Whenever `x` has a destination, it can reach `y` exactly when `y` reaches every destination of `x`.',
      task: 'The forward implication is in place. Prove the reverse implication, join the two with `iff`, then close the theorem.',
      claim: 'Theorem 1.8 (route test). For any x, y, w, if Route(x,w) then (Route(x,y) iff (for any z, if Route(x,z) then Route(y,z))).',
      starter: 'Let x, y, w be such that Route(x,w). Assume Route(x,y). Conclude by Lemma 1.6 with x, y: for any z, if Route(x,z) then Route(y,z). We have shown that if Route(x,y) then (for any z, if Route(x,z) then Route(y,z)).',
      steps: [
        'Assume for any z, if Route(x,z) then Route(y,z).',
        'Conclude by Lemma 1.7 with x, y, w: Route(x,y).',
        'We have shown that if (for any z, if Route(x,z) then Route(y,z)) then Route(x,y).',
        'Conclude Route(x,y) iff (for any z, if Route(x,z) then Route(y,z)).',
        'We have shown that for any x, y, w, if Route(x,w) then (Route(x,y) iff (for any z, if Route(x,z) then Route(y,z))).',
        'QED.'
      ],
      choices: [1, 0, 'Assume Route(x,y).', 3, 2, 4, 5],
      hints: [
        'Start a fresh subproof with the right side of the `iff`. The trip from `x` to `w` is still available from the outer proof.',
        'Apply Lemma 1.7 with `x, y, w`. Close that implication first. Now conclude the `iff` and close the outer proof about all three islands.'
      ],
      why: 'You now have a test for when one list contains another. A surprise follows. If two lists overlap, Lemma 1.5 connects the islands. Axiom 1.2 reverses the trip, so Lemma 1.6 transfers destinations both ways. Any two lists are identical or disjoint. Try stating this as your next theorem.'
    })
  ];
})();
