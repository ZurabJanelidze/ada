// The classical chapter resumes the original ferry manuscript. All chapters
// can also be opened independently using the supplied proofs.
(() => {
  'use strict';
  const chapters = [
    ['Proof economy', window.adaFerryLab],
    ['Substitution', window.adaAbstractionLab],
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
      const step=line.match(/^(proof_[\d_]+)\.(?:conclude|_apply)\(['"]/);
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
