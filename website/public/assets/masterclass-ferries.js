// Resume with the five verified results in the introductory project.
window.adaFerryLab = (() => {
  const prior=window.adaProjectLessons.at(-1);
  let manuscript=prior.before+'\n'+prior.solution;
  function stage({claim,solution,...lesson}){
    const before=manuscript+'\n'+claim;
    manuscript=before+'\n'+solution;
    return {...lesson,before,solution};
  }
  const start='Let x, y, z be such that Route(x,z), Route(y,z).';
  const transfer='Conclude by Lemma 1.6 with x, y: for any t, if Route(x,t) then Route(y,t).';
  const finish='We have shown that for any x, y, z, if Route(x,z) and Route(y,z) then (for any t, if Route(x,t) then Route(y,t)).';
  const extend='Let x, y, z be such that Route(x,y), Route(y,z).';
  const across='Conclude by Axiom 1.3 with x, y, z: Route(x,z).';
  const arbitrary='Let w be such that Route(z,w).';
  const end=`Conclude by Axiom 1.3 with x, z, w: Route(x,w).
We have shown that for any w, if Route(z,w) then Route(x,w).
We have shown that for any x, y, z, if Route(x,y) and Route(y,z) then (for any w, if Route(z,w) then Route(x,w)).
QED.`;
  return [
    stage({
      id:'shorter-crossing',title:'Can you save a deduction?',
      intro:'Two islands share a destination. Every trip from one can start from the other. The proof works. Which two steps have you already proved as a lemma?',
      technique:'Compare the first two conclusions with Lemma 1.5. A single citation can replace a whole argument. Use `with` to give the islands in the order the lemma expects.',
      task:'Check the draft to measure it. Then prove the same result in at most two deductions, counting only the new proof.',
      claim:'Lemma 1.9 (transfer from overlap). For any x, y, z, if Route(x,z), Route(y,z) then (for any t, if Route(x,t) then Route(y,t)).',
      starter:[start,'Conclude by Axiom 1.2 with y, z: Route(z,y).','Conclude by Axiom 1.3 with x, z, y: Route(x,y).',transfer,finish,'QED.'].join('\n'),
      solution:[start,'Conclude by Lemma 1.5 with x, y, z: Route(x,y).',transfer,finish,'QED.'].join('\n'),
      limit:{count:2},baseline:'3 deductions · Depth sum 3',focus:['1.5','1.6'],
      hints:['The last deduction already applies the right general result. Keep it. Look for a lemma whose conclusion is the premise it needs.', 'Replace both axiom applications by one use of `Lemma 1.5 with x, y, z`. This gives `Route(x,y)`.'],
      why:'Lemma 1.5 hides the reversal and the join. Lemma 1.6 then moves an entire list of destinations in one application. The length of this proof depends on what you have already built.'
    }),
    stage({
      id:'shallow-crossing',title:'Move a step out of scope',
      intro:'Suppose you can travel from x to y and then to z. You want to extend that trip to any destination w of z. One step in the draft knows more than it needs.',
      technique:'A rule inside two nested arguments contributes 2 to the depth sum. An application in the first argument contributes 1. Read the indentation with `See steps`.',
      task:'Keep at most two applications and bring their depth sum down to 3 or less. Move a sentence without changing its conclusion.',
      claim:'Lemma 1.10 (longer trips). For any x, y, z, if Route(x,y), Route(y,z) then (for any w, if Route(z,w) then Route(x,w)).',
      starter:[extend,arbitrary,across,end].join('\n'),
      solution:[extend,across,arbitrary,end].join('\n'),
      limit:{count:2,depth:3},baseline:'2 deductions · Depth sum 4',focus:['1.3'],
      hints:['Which conclusion would remain true if you knew nothing about w?','Establish `Route(x,z)` before the line starting `Let w`. Then use w only in the final join.'],
      why:'The number of deductions can stay fixed while the depth sum falls. Moving a statement outward also makes it available to any subsequent argument at that level.'
    }),
    stage({
      id:'no-meeting',title:'Rule out a meeting',
      intro:'Now suppose x cannot reach y. If their lists had even one destination in common, you could join their routes. Formalise the obstruction without deciding which list contains a particular island.',
      technique:'A negative premise is a rule that gives a contradiction. In `[1.11.1] Let x, y be such that Route(x,y) is false.` the two names take the first two positions.',
      task:'Take an arbitrary z. Refute the conjunction that both islands reach z. Close each assumption at its own level.',
      claim:'Lemma 1.11 (no meeting). For any x, y, if Route(x,y) is false then (for any z, (Route(x,z) and Route(y,z)) is false).',
      starter:'[1.11.1] Let x, y be such that Route(x,y) is false.\nLet z be arbitrary.',
      solution:`[1.11.1] Let x, y be such that Route(x,y) is false.
Let z be arbitrary.
Assume Route(x,z) and Route(y,z).
Conclude by Lemma 1.5 with x, y, z: Route(x,y).
Conclude by [1.11.1]#3: contradiction.
We have shown (Route(x,z) and Route(y,z)) is false.
We have shown that for any z, (Route(x,z) and Route(y,z)) is false.
We have shown that for any x, y, if Route(x,y) is false then (for any z, (Route(x,z) and Route(y,z)) is false).
QED.`,
      focus:['1.5','1.9'],
      hints:['Assume both routes together. Use the shared destination lemma with the meeting point last.','Apply `[1.11.1]#3` to conclude contradiction. Close the assumption of both routes, the choice of z and the outer argument, in that order.'],
      why:'This direction is constructive. An alleged meeting supplies the very evidence that would contradict the hypothesis. No decision procedure for travel is needed.'
    }),
    stage({
      id:'same-harbours',title:'Compare two entire lists',
      intro:'Return to the question at the end of the tutorial. Why does a single shared destination force complete agreement of the two lists? Express agreement one island at a time.',
      technique:'A citation can yield a rule. Mark the result with a label such as `[1.12.2]`, then apply the result to a new input with `Conclude by [1.12.2] with t: …`.',
      task:'Use Lemma 1.9 in both orders. For an arbitrary t, establish each implication and combine the two into an equivalence.',
      claim:'Theorem 1.12 (agreement on overlap). For any x, y, z, if Route(x,z), Route(y,z) then (for any t, we have (Route(x,t) iff Route(y,t))).',
      focus:['1.5','1.9','1.11'],starter:start,
      solution:`${start}
[1.12.2] Conclude by Lemma 1.9 with x, y, z: for any t, if Route(x,t) then Route(y,t).
[1.12.3] Conclude by Lemma 1.9 with y, x, z: for any t, if Route(y,t) then Route(x,t).
Let t be arbitrary.
Assume Route(x,t).
Conclude by [1.12.2] with t: Route(y,t).
We have shown that if Route(x,t) then Route(y,t).
Assume Route(y,t).
Conclude by [1.12.3] with t: Route(x,t).
We have shown that if Route(y,t) then Route(x,t).
Conclude Route(x,t) iff Route(y,t).
We have shown that for any t, we have (Route(x,t) iff Route(y,t)).
We have shown that for any x, y, z, if Route(x,z) and Route(y,z) then (for any t, we have (Route(x,t) iff Route(y,t))).
QED.`,
      hints:['The two applications of Lemma 1.9 use the same z. Swap x and y in the second one. Use the two resulting rules later inside the argument about t.','After `Let t be arbitrary.`, assume one route, use the first marked rule and close the implication. Do the same in reverse.','Conclude the `iff` from the two implications. Now close the arbitrary t and then the assumptions about x, y and z.'],
      why:'Every destination transfers in both directions. This proves agreement given overlap. How can we prove that the lists are equal or disjoint without first being given a shared destination? We return to this question in the chapter on classical reasoning.'
    })
  ];
})();
