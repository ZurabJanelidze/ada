// The first three statements are constructive. Only the last theorem takes
// the Law of Excluded Middle as a premise. The ferry axioms remain unchanged.
window.adaClassicalLab = (() => {
  const prior=window.adaFerryLab.at(-1);
  let manuscript=prior.before+'\n'+prior.solution;
  function stage({claim,solution,...lesson}){
    const before=manuscript+'\n'+claim;
    manuscript=before+'\n'+solution;
    return {...lesson,before,solution};
  }

  const agree='(for any t, we have (Route(x,t) iff Route(y,t)))';
  const disjoint='(for any t, (Route(x,t) and Route(y,t)) is false)';
  const first='('+agree+' implies R(u))';
  const second='('+disjoint+' implies R(u))';
  const denied='(R(u) is false) is false';
  const split=agree+' or '+disjoint;
  const premise='[1.15.1] Let x, y, R(), u be such that '+first+', '+second+'.';
  const deny='[1.15.2] Assume R(u) is false.';
  const outer='We have shown that for any x, y, R(), u, if '+first+' and '+second+' then '+denied+'.';
  const classical='[1.16.1] Let x, y be such that Law of Excluded Middle.';
  const cases='Let R(), u be such that '+first+', '+second+'.';
  return [
    stage({
      id:'travel-agreement',title:'Find a common destination',
      intro:'Back on the islands, suppose x can reach y. Theorem 1.12 gives agreement of their destination lists if they have a common destination. Must there be a third island?',
      technique:'Different variables in a lemma can receive the same input. In `Theorem 1.12 with x, y, x`, the first island also plays the role of the meeting point.',
      task:'Give two trips ending at x. Then use the overlap theorem to prove agreement for every destination at once.',
      claim:'Lemma 1.13 (agreement from travel). For any x, y, if Route(x,y) then '+agree+'.',
      focus:['1.2','1.4','1.12'],
      starter:'Let x, y be such that Route(x,y).',
      solution:`Let x, y be such that Route(x,y).
Conclude by Lemma 1.4 with x, y: Route(x,x).
Conclude by Axiom 1.2 with x, y: Route(y,x).
Conclude by Theorem 1.12 with x, y, x: ${agree}.
We have shown that for any x, y, if Route(x,y) then ${agree}.
QED.`,
      hints:[
        'Use the trip that you already have. Lemma 1.4 gives the round trip, while Axiom 1.2 gives the reverse trip.',
        'Once x and y both reach x, cite Theorem 1.12 with x, y, x. Its conclusion includes the quantifier over t. Copy that entire conclusion after the citation.'
      ],
      mistakes:[['^Let [^\\n]+\\nConclude by Theorem 1\\.12','One trip alone supplies only one premise of the overlap theorem. Establish both trips to a common destination before citing it.']],
      why:'Even a route between just two islands supplies a meeting point. Try the proof again using y as the destination. Which trip supplies the round trip from y?'
    }),
    stage({
      id:'disagreement',title:'What if agreement is impossible?',
      intro:'Someone has refuted the claim that the two lists agree everywhere. You have no particular destination where they differ. Can you still show that they are disjoint?',
      technique:'Negate the entire universal statement by putting `is false` outside its parentheses. You may use this negative premise to refute any hypothesis that would give agreement.',
      task:'Assume temporarily that x reaches y, derive a contradiction and close that assumption. Use Lemma 1.11 to finish.',
      claim:'Lemma 1.14 (disagreement). For any x, y, if '+agree+' is false then '+disjoint+'.',
      focus:['1.11','1.13'],
      starter:'',
      solution:`[1.14.1] Let x, y be such that ${agree} is false.
Assume Route(x,y).
Conclude by Lemma 1.13 with x, y: ${agree}.
Conclude by [1.14.1]#3: contradiction.
We have shown Route(x,y) is false.
Conclude by Lemma 1.11 with x, y: ${disjoint}.
We have shown that for any x, y, if ${agree} is false then ${disjoint}.
QED.`,
      hints:[
        'Mark the first step `[1.14.1]`. The refutation of agreement is its third component. Assume `Route(x,y)` and apply Lemma 1.13.',
        'Once you have agreement, cite `[1.14.1]#3` to conclude contradiction. Close with `We have shown Route(x,y) is false.` This is exactly the premise of Lemma 1.11.'
      ],
      mistakes:[['^.*\\nConclude by Lemma 1\\.11','The no-meeting lemma requires a refutation of Route(x,y). First prove that a route would contradict the given refutation of agreement.']],
      why:'You obtained disjointness without locating a destination where the lists differ. The proof remains constructive. We still have to justify a single disjunction that covers both possibilities.'
    }),
    stage({
      id:'double-refutation',title:'How far can we get constructively?',
      intro:'Imagine a conclusion R(u) that follows from either agreement or disjointness. If R(u) were false, agreement would be impossible. What would that tell you about disjointness?',
      technique:'The opening step lists four parameters followed by two implications. `[1.15.1]#5` uses agreement to derive R(u). `[1.15.1]#6` uses disjointness. The marked assumption `[1.15.2]` can refute R(u) in both subproofs.',
      task:'Fill the gap. Derive a contradiction under agreement, close that assumption, then derive a second contradiction using Lemma 1.14. Close the assumption that R(u) is false.',
      claim:'Lemma 1.15 (double negation). For any x, y, R(), u, if '+first+', '+second+' then '+denied+'.',
      focus:['1.14'],
      starter:[premise,deny,'',outer,'QED.'].join('\n'),
      solution:`${premise}
${deny}
Assume ${agree}.
Conclude by [1.15.1]#5: R(u).
Conclude by [1.15.2]: contradiction.
We have shown ${agree} is false.
Conclude by Lemma 1.14 with x, y: ${disjoint}.
Conclude by [1.15.1]#6: R(u).
Conclude by [1.15.2]: contradiction.
We have shown ${denied}.
${outer}
QED.`,
      hints:[
        'After the two opening lines, assume the complete agreement statement in parentheses. Use component #5 and the marked denial of R(u) to contradict this assumption.',
        'Close the innermost argument by stating that agreement is false. Lemma 1.14 then gives the whole disjointness statement. Apply component #6 and use the marked denial again.',
        'Close the second argument with `We have shown (R(u) is false) is false.` Keep the supplied final two lines.'
      ],
      why:'The two contradictions have different jobs. The first refutes agreement. The second refutes the denial of R(u). This proves double negation using just the ferry axioms, leaving a precise place to introduce a classical hypothesis.'
    }),
    stage({
      id:'ferry-dichotomy',title:'Equal or disjoint',
      intro:'We can now settle the question left open in the tutorial. In [ADA], to prove a disjunction you may derive an arbitrary common consequence of its two alternatives. The last lemma brings us to the double negation of that consequence.',
      technique:'Here `Law of Excluded Middle` supplies double-negation elimination. Apply it to an object first and a property second. For R(u) the order is `with u, R()`. The law occurs only in the hypothesis of this theorem.',
      task:'Use the two implications in the starter to prove R(u). Close their local argument as the required disjunction, then close the conditional theorem.',
      claim:'Theorem 1.16 (equal or disjoint). For any x, y, if Law of Excluded Middle then ('+split+').',
      focus:['1.14','1.15'],
      starter:classical+'\n'+cases,
      solution:`${classical}
${cases}
Conclude by Lemma 1.15 with x, y, R(), u: ${denied}.
Conclude by [1.16.1]#3 with u, R(): R(u).
We have shown ${split}.
We have shown that for any x, y, if Law of Excluded Middle then (${split}).
QED.`,
      hints:[
        'First apply Lemma 1.15 with `x, y, R(), u`. Its two premises are exactly the implications supplied in the second line.',
        'The third component of the first step is the classical law. Cite `[1.16.1]#3 with u, R()` to derive R(u).',
        'Close the arbitrary common consequence with `We have shown` followed by the whole disjunction. Keep each universally quantified alternative in parentheses. The final closing sentence must retain the classical hypothesis.'
      ],
      mistakes:[
        ['#3 with R\\(\\), u','This rule expects the object first. Apply the classical hypothesis with u, R().'],
        ['Conclude by Lemma 1\\.15 with x, y, R\\(\\), u: R\\(u\\)','The constructive lemma gives the double negation of R(u). State that result before invoking the classical hypothesis.']
      ],
      why:'Only the step from double negation to R(u) used the classical hypothesis. The theorem allows both alternatives to hold. Two islands with no ferries have identical empty lists and no shared destination. What fails if you replace “or” by “exactly one”?'
    })
  ];
})();
