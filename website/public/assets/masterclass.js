// The classical chapter resumes the original ferry manuscript. All chapters
// can also be opened independently using the supplied proofs.
(() => {
  'use strict';
  // The station log is a separate manuscript. Each exercise checks all the
  // preceding results, including a learner's own substitutions.
  function stationLog(){
    let manuscript=`Theory 1 (Station log).
Formulators 1.1. a, b, Seen(), Lit(), Heard(), Logged(), Relay(,,).
Axiom 1.2. For any x, if Seen(x) then Lit(x), Heard(x).
Axiom 1.3. Seen(a).
Axiom 1.4. Seen(b).`;
    function exercise({claim,solution,...lesson}){
      const before=manuscript+'\n'+claim;
      manuscript=before+'\n'+solution;
      return {...lesson,before,solution};
    }
    const select=exercise({
      id:'select-results',title:'Arrange a station report',
      intro:'Two stations report sightings. Each sighting triggers a light and a sound. The report lists the two sounds first, then the light at station a. The draft has the right observations in the wrong order.',
      technique:'After a rule, `taking 2, 1` picks its second result and then its first. After all selections, `in order` numbers the combined list from 1. Join independent applications with `and by`.',
      task:'Keep the two selections. Add a final ordering before the colon so that the report matches the theorem.',
      claim:'Theorem 1.5. Heard(a), Heard(b), Lit(a).',
      starter:'Conclude by Axiom 1.2 with a taking 2, 1 and by Axiom 1.2 with b taking 2: Heard(a), Heard(b), Lit(a). QED.',
      solution:'Conclude by Axiom 1.2 with a taking 2, 1 and by Axiom 1.2 with b taking 2 in order 1, 3, 2: Heard(a), Heard(b), Lit(a). QED.',
      hints:['Write out the list before reordering. The first selection contributes Heard(a), Lit(a). Which position does Heard(b) occupy?', 'Move the third item ahead of the second with `in order 1, 3, 2`.'],
      why:'Each `taking` clause numbers the results of one application. The final `in order` works across both. Both applications use evidence already available when the single deduction begins.'
    });
    const keep=exercise({
      id:'keep-premise',title:'Keep a condition',
      intro:'The log records a sighting at b. For the training manual, recover the rule that connects a sighting there to the light. Leave the condition visible even though it is satisfied.',
      technique:'Read `[Seen[b]]:[Lit[b]]` as “if Seen(b) then Lit(b)”. Count every premise in Axiom 1.2. The declaration of x is first and Seen(x) is second. The light is the first result.',
      task:'Select the light and use `keeping` to retain the sighting as a premise. Keep the input b fixed.',
      claim:'Theorem 1.6. [Seen[b]]:[Lit[b]].',
      focus:['1.2','1.4'],
      starter:'Conclude by Axiom 1.2 with b taking 1: [Seen[b]]:[Lit[b]]. QED.',
      solution:'Conclude by Axiom 1.2 with b taking 1 keeping 2: [Seen[b]]:[Lit[b]]. QED.',
      hints:['By default, the available sighting lets the checker discharge the condition. Which premise would you like to preserve?', 'Place `keeping 2` after `taking 1`. A retained parameter would take no input, so keep the condition at position 2.'],
      why:'Taking and keeping refer to opposite sides of the rule. Taking selects results. Keeping preserves premises that the checker could otherwise discharge.'
    });
    manuscript+='\nAxiom 1.7. [u][G[]][G[u]]:[Logged[G[u]]].';
    const replacements=exercise({
      id:'deduce-replacements',title:'Name each replacement',
      intro:'Axiom 1.7 logs an observation G(u) once there is evidence for it. Use `Deduce` to specify the observation and station by name. The draft names only the station.',
      technique:'`[u]%[a]` supplies a name. In `[t][G[t]]%[Seen[t]]`, t stands for the argument of G. To make a replacement statement, wrap each instruction in one more pair of brackets and place them side by side.',
      task:'Replace G with Seen and u with a. Put the replacement for G first to test whether declaration order matters.',
      claim:'Theorem 1.8. Logged(Seen(a)).',
      focus:['1.3','1.7'],
      starter:'Deduce by Axiom 1.7 with [u]%[a]: Logged(Seen(a)). QED.',
      solution:'Deduce by Axiom 1.7 with [[t][G[t]]%[Seen[t]]][[u]%[a]]: Logged(Seen(a)). QED.',
      hints:['Name each target declared by the rule exactly once here. The expected result after the colon cannot fill in G.', 'Combine `[[t][G[t]]%[Seen[t]]]` and `[[u]%[a]]` with no comma. Which axiom supplies the resulting premise?'],
      mistakes:[['with \\[u\\]%\\[a\\]:','The station is fixed but G is still open. Supply a replacement for the one-input formulator too.']],
      why:'Both replacements act on the original rule, so their order can be reversed. Axiom 1.3 supplies Seen(a). Replacements describe a specialisation and supply no evidence.'
    });
    manuscript+='\nAxiom 1.9. [F[][]][F[a][b]]:[Logged[F[a][b]]].\nAxiom 1.10. Relay(a,b,a).';
    const repeat=exercise({
      id:'repeat-input',title:'Log a return signal',
      intro:'A signal went from a to b and back to a. Axiom 1.9 has two inputs to F, while Relay has three positions. Can you use the starting station twice?',
      technique:'A two-input replacement begins `[x][y][F[x][y]]%`. Give distinct names in the order shown on the left. You may reorder or repeat them on the right.',
      task:'Repair the replacement to match the recorded trip. Also include the original sighting at b in the same deduction.',
      claim:'Theorem 1.11. Logged(Relay(a,b,a)), Seen(b).',
      focus:['1.4','1.9','1.10'],
      starter:'Deduce by Axiom 1.9 with [x][y][F[x][y]]%[Relay[x][y][y]] and by Axiom 1.4: Logged(Relay(a,b,a)), Seen(b). QED.',
      solution:'Deduce by Axiom 1.9 with [x][y][F[x][y]]%[Relay[x][y][x]] and by Axiom 1.4: Logged(Relay(a,b,a)), Seen(b). QED.',
      hints:['Substitute a for x and b for y in the draft. Where does the signal end?', 'Use x in the first and third positions of Relay. Axiom 1.10 now supplies the premise. Keep the citation of Axiom 1.4.'],
      why:'The replacement passes three argument occurrences, x, y and x. The repeated x rules out every I qualifier even though the deduction is valid. The separate citation of Seen(b) adds no application. Save the theory and try `Proof → Assign badges` in the v60 editor.'
    });
    return [select,keep,replacements,repeat];
  }
  const chapters = [
    ['Proof economy', window.adaFerryLab],
    ['Substitution', window.adaAbstractionLab],
    ['Rewriting in v60', stationLog()],
    ['Witnesses and scope', window.adaWitnessLab],
    ['Naming by equality', window.adaNamingLab],
    ['Classical reasoning', window.adaClassicalLab, window.adaFerryLab],
    ['Galois connections', window.adaAdjunctionLab]
  ];
  const focus={
    'quarter-point':['1.4'],
    'witness-hide':['1.4','1.5','1.6'],
    'witness-order':['1.4'],
    'witness-hub':['1.4','1.7','1.8'],
    'fold-square':['1.3'],
    'expand-cube':['1.2','1.3'],
    'commute-square':['1.3','1.4','1.5'],
    'adj-unit':['1.2','1.5'],
    'adj-counit':['1.2','1.5'],
    'adj-left':['1.3','1.5','1.6'],
    'adj-right':['1.3','1.5','1.7'],
    'adj-composite':['1.8','1.9'],
    'adj-idempotent':['1.4','1.6','1.7','1.9'],
    'adj-least':['1.3','1.6','1.10','1.11'],
    'adj-extension':['1.4','1.6','1.7','1.9']
  };
  window.adaTutorialChapters=chapters.map(([title,list,previous])=>({
    title,sequence:true,previous,lessons:list.map(l=>({focus:focus[l.id],...l}))
  }));

  // Read the successful checker's generated replay as text. Only applied
  // rules incur the search engine's cost (src/search/ada_search.py).
  // A subargument name need not encode its depth, so follow parent links.
  function measure(report){
    const body=report.python?.bodies.at(-1);
    if(!body)return null;
    const levels=new Map(),depths=[];
    for(const line of body.split('\n')){
      const block=line.match(/^(proof_[\d_]+) = ada\.argument\((theory|proof_[\d_]+),/);
      if(block){
        const [,id,parent]=block;
        if(parent==='theory'){
          levels.clear();depths.length=0;levels.set(id,0);
        }else if(levels.has(parent))levels.set(id,levels.get(parent)+1);
        continue;
      }
      // Count a simultaneous deduction once if any selection applies a
      // rule. Ignore quoted text so a citation cannot imitate ada.use().
      const call=line.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g,"''");
      const step=call.match(/^(proof_[\d_]+)\.(?:(?:conclude|_apply)\((?:'|ada\.abstract\()|(?:rewrite|deduce)\(.*ada\.use\()/);
      if(step && levels.has(step[1]))depths.push(Math.max(1,levels.get(step[1])));
    }
    if(!levels.size)return null;
    return {count:depths.length,depth:depths.reduce((a,b)=>a+b,0),depths};
  }

  const dot=(x,y,label)=>'<circle cx="'+x+'" cy="'+y+'" r="14" fill="#ffe1ed"/><text x="'+x+'" y="'+(y+6)+'">'+label+'</text>';
  const pictures=[
    '<path class="construction" d="M24 68 77 19 130 68Z"/>'+dot(24,68,'x')+dot(130,68,'y')+dot(77,19,'z')+
    '<path class="rose" d="M47 83q6 6 12 0t12 0 12 0 12 0 12 0M47 93q6 6 12 0t12 0 12 0 12 0 12 0"/>',
    '<path d="M13 64h128M13 56v16m128-16v16M77 56v16"/><path class="construction" d="M13 64a64 51 0 0 1 128 0M13 64a32 24 0 0 1 64 0"/><circle cx="45" cy="64" r="5" fill="#ffe1ed" class="rose"/><text x="13" y="96">a</text><text x="141" y="96">c</text>',
    '<path d="M28 64V24h98v40M28 24l10 7m-10-7 10-7M126 24l-10 7m10-7-10-7"/><path class="rose" d="M28 83h98M48 75l-8 8 8 8M106 75l8 8-8 8"/>'+dot(28,54,'a')+dot(126,54,'b'),
    '<path d="M30 76 67 38m-10 2 10-2-2 10M87 38l37 38m-10-2 10 2-2-10"/><path class="construction" d="M26 85h101"/>'+dot(22,82,'x')+dot(77,26,'p')+dot(132,82,'z'),
    '<path d="M16 79 44 51 71 79M44 51 77 18 135 79"/><path class="rose" d="M16 79 77 18 108 51 71 79M108 51 135 79"/>'+dot(16,80,'x')+dot(71,80,'x')+dot(135,80,'x')+'<circle cx="77" cy="18" r="5" fill="white"/>',
    '<circle cx="41" cy="54" r="25" fill="#ffe1ed"/><circle cx="41" cy="54" r="32" stroke-dasharray="4 4"/><circle cx="113" cy="36" r="15"/><circle cx="113" cy="74" r="15"/><text x="41" y="60">=</text><text x="113" y="42">x</text><text x="113" y="80">y</text>',
    '<path d="M19 21v71M135 21v71M28 79 126 35m-10-2 10 2-4 9M126 63 28 26m10-2-10 2 5 9"/><path class="construction" d="M19 62h116"/><text x="84" y="23">G</text><text x="75" y="87">F</text><g class="rose" fill="#ffe1ed"><circle cx="19" cy="80" r="5"/><circle cx="19" cy="22" r="5"/><circle cx="135" cy="32" r="5"/><circle cx="135" cy="65" r="5"/></g>'
  ];
  // The two ferry chapters can carry forward locally completed variations
  // from the introductory course. Never use an unfinished draft.
  const tutorialProofs=[];
  try{
    const saved=JSON.parse(localStorage.getItem('ada-tutorial-v1'));
    for(const task of window.adaProjectLessons){
      const proof=saved?.passed?.[task.id];
      if(typeof proof==='string'&&proof.length<=16000&&proof!==task.solution&&
          !/^\s*\/\/\s*@/m.test(proof)&&/\bQED\.$/i.test(proof))
        tutorialProofs.push({original:task.solution,proof});
    }
  }catch{} // The standalone notebook also works without browser storage.
  window.adaMasterclass = {measure,pictures,tutorialProofs};
})();
