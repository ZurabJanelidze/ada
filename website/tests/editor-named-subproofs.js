// Run with tools/preview_test.py against the web and standalone editors.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
const states=()=>all('.nbVerdict').map(n=>n.dataset.state);
const warnings=()=>all('.nbWarning').map(n=>n.title).join('\n');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function open(name,text){
 show('source');
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 check(raw()===text,name+' changed on import: '+raw())
}
async function notebook(){
 show('notebook');await until(()=>q('.nbHit[data-line="3"]'),30000)
}
async function confirm(expected){
 const saved=raw();
 q('#run').click();await until(idle,30000);
 const final=()=>states().length===expected.length&&states().every(s=>s==='confirmed'||s==='invalid');
 try{await until(final,20000)}
 catch{throw Error('No final verdict: '+states()+' '+warnings()+'\n'+raw())}
 check(states().join()===expected.join(),states()+' '+warnings()+'\n'+raw());
 check(saved===raw(),'Confirm rewrote the manuscript: '+raw())
}

const claim=['Theory 1 (Subproofs).','Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).'].join('\n');
const nested=[
 claim,
 'We prove Outer identity.',
 '# Part: Preparation',
 'We prove Inner identity. Suppose P(a).',
 '',
 '# Subpart: Repetition',
 'Conclude P(a).',
 'Next, Conclude as in Inner identity.',
 '',
 'Next, Conclude as in Outer identity. QED.',
 'Theorem 1.3. If P(a) then P(a).',
 'Assume P(a).',
 '# A paragraph break does not close an assumption.',
 'Conclude P(a). QED.',
 'Axiom 1.4. P(a).',
 'Theorem 1.5. P(a).',
 'We prove Identity. Let x be such that P(x). Conclude P(x). Next, Conclude by Identity with a: P(a). QED.',
 // End two levels at once. The final citation must refer to the outer result.
 'Theorem 1.6. If P(a) then P(a).',
 'We prove Main result. We prove Local result. Assume P(a). Conclude P(a).',
 'This completes the proof of Main result. Conclude as in Main result. QED.',
 'Theorem 1.7. If P(a) then P(a).',
 '[1.7.1] We prove Claim. We prove Repetition. Assume P(a). Conclude P(a).',
 'This completes the proof of [1.7.1]. Conclude as in Claim. QED.'
].join('\n');
await open('Nested',nested);await notebook();await confirm(Array(5).fill('confirmed'));
const ink=paper();
for(const text of ['Preparation','Repetition','WeproveOuteridentity.','WeproveInneridentity.',
                   'Next,ConcludeasinInneridentity.','Next,ConcludeasinOuteridentity.',
                   'ThiscompletestheproofofMainresult.','ThiscompletestheproofofConclusion1.'])
 check(ink.includes(text),'Missing '+text+' on the page: '+ink);
check((ink.match(/Proof\./g)||[]).length===5,'Repeated Proof heading: '+ink);
show('ada');await until(()=>q('.explicitRow .explicitExpression'),30000);
const formulas=all('.explicitRow .explicitExpression').map(n=>n.textContent);
check(!formulas.some(s=>/Outer identity|Inner identity|Preparation|Repetition|Next,/i.test(s)),
      'Proof prose became a formula: '+formulas);
check(raw()===nested,'Changing views rewrote the proof');

// A name denotes a discharged rule, so it cannot give access to a local premise.
await open('Scope',[
 claim.replace('If P(a) then P(a).','P(a).'),
 'We prove Identity. Suppose P(a). Conclude P(a). Next, Conclude P(a). QED.'
].join('\n'));
await notebook();await confirm(['invalid']);

// Type a pending label at the end of an otherwise empty parent paragraph.
// It must stay at the parent level, and point to the sentence after Next.
for(const nb of [false,true]){
 await open(nb?'Notebook':'Source',claim);
 const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 function type(text){
   for(const c of text){
     if(!nb)view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'});
     else if(c==='\n')key('Enter');
     else check(document.execCommand('insertText',false,c),'Notebook lost focus while typing '+text)
   }
 }
 if(nb){
   await notebook();q('#nbWrite').click();
   await until(()=>field()&&field()===document.activeElement);
   type('Proof. ')
 }else{
   view.focus();view.dispatch({selection:{anchor:view.state.doc.length}});
   type('\n')
 }
 type('We prove Identity.\n# Part: Repetition\nAssume P(a). Conclude P(a).\nNext, Conclusion.');
 const shown=nb?field().textContent:cm.innerText;
 const label=/Next,\s*\(Conclusion(?: 3)?\)\s*$/.exec(shown);
 check(label,mode.value+' pending label was not in the parent: '+shown+'\n'+raw());
 type('Conclude as in Identity. ');
 check((nb?field().textContent:cm.innerText).includes('Next, (Conclusion 3) Conclude as in Identity.'),
       mode.value+' restarted the conclusion counter after Next: '+raw());
 const target=raw().match(/Next,\s*(\[\d+\.\d+\.\d+\])\s+Conclude as in Identity\.\s*$/)?.[1];
 check(target,mode.value+' lost the step after Next: '+raw());
 type('Conclude as in Conclusion 3. QED.');
 const expected='Next, '+target+' Conclude as in Identity. Conclude as in '+target+'. QED.';
 check(raw().endsWith(expected),mode.value+' labelled the wrong sentence: '+raw());
 check(raw().includes('We prove Identity.\n# Part: Repetition\nAssume P(a). Conclude P(a).\n'),
       mode.value+' lost proof paragraphs: '+raw());
 if(nb)key('Escape');else await notebook();
 await confirm(['confirmed'])
}
return {nested:true,namedEnd:true,stepEnd:true,scope:true,paragraphs:true,source:true,notebook:true,nextStep:true};
