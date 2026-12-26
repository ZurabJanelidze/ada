// Run with tools/preview_test.py against the hosted or standalone editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),mode=q('#languageMode'),field=()=>q('.nbType');
const check=(ok,message)=>{if(!ok)throw Error(message+'\n'+source())};
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function verify(name,goal,proof,state){
 show('source');
 const claim=['Theory 1 (Announcements).','Formulators 1.1. a, b, c, d, P(), Q().','Axiom 1.2. P(a) and P(b) and P(c).',
   'Axiom 1.3 (Implication). For any x, if P(x) then Q(x).','Theorem 1.4. '+goal+'.'].join('\n');
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([claim],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 show('notebook');await until(()=>q('.nbHit[data-line="5"]'),30000);
 q('#nbWrite').click();await until(()=>field()&&field()===document.activeElement);
 for(const c of 'Proof. '+proof)check(document.execCommand('insertText',false,c),'Lost Notebook focus');
 const expected=claim+'\n'+proof;
 check(field().textContent==='Proof. '+proof,'Changed the displayed proof '+field().textContent);
 check(source()===expected,'Typing moved or rewrote a hint');
 q('#run').click();await until(idle,30000);
 const verdict=()=>q('.nbVerdict')?.dataset.state;
 await until(()=>['confirmed','invalid'].includes(verdict()),20000);
 check(verdict()===state,'Expected '+state+', got '+verdict()+' '+all('.nbWarning').map(n=>n.title));
 check(source()===expected,'Checking rewrote the proof')
}

// P(d) has no proof. Its announcement must neither start a search nor
// pass a hint to P(b), even though the two goals share a predicate.
const cases=[
 ['We will show P(a) by citation.','Then P(a).','citation'],
 ['We want to show that P(d) by closure of argument.','Then P(b).',''],
 ['We will show that P(c) by application of inference.','Then P(c) by citation.','citation'],
 ['We want to show Q(a) by application of inference.','This yields Q(a).','application of inference']
];
const proof=cases.map(([goal,step])=>goal+' '+step).join(' ')+' QED.';
await verify('Hint scope','Q(a)',proof,'confirmed');
await until(()=>paper().includes('ThisyieldsQ(a).'));
for(const [goal] of cases)check(paper().includes(goal.replace(/\s/g,'')),'Missing '+goal+' on the page '+paper());

// Automatic search could find the same facts unaided. Inspect the actual
// checker hints for each search, including the absence of a hint on P(b).
show('source');
const searches=()=>all('#steps .paragraphOutput .step.compute');
await until(()=>searches().length>=cases.length,15000);
check(searches().length===cases.length,'An announcement added a proof search');
for(const [i,[,step,want]] of cases.entries()){
 const hint=searches()[i].querySelector('.proofHints')?.textContent||'';
 check(hint.split('·').at(-1).trim()===want,'Wrong hint on '+step+' Got "'+hint+'", expected "'+want+'"')
}

// A hint can guide the matching search but cannot make P(d) a premise.
await verify('Missing premise','P(d)','We will show that P(d) by citation. Then P(d). QED.','invalid');
return {then:true,thisYields:true,distinctGoal:true,explicitOverride:true,unsupportedRejected:true};
