// Run with tests/online_notebook_preview.py on the built editor.
// Keep the preceding results as axioms so the checks isolate the two proofs.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const key of ['autoRecheck','insertSteps']){
 const toggle=q('#'+key);
 if(toggle.getAttribute('aria-checked')==='true')toggle.click()
}
const manuscript=[
 'Theory 1 (Principles).',
 'Axiom 1.1. For any x, x = x.',
 'Axiom 1.2. For any x, y, if x = y then y = x.',
 'Axiom 1.3. For any x, y, z, if x = y, y = z then x = z.',
 'Axiom 1.4. For any x, y, F(), if x = y, F(x) then F(y).',
 'Axiom 1.5. If we are given (X(x) implies Z(z)), (Y(y) implies Z(z)) then (X(x) or Y(y) implies Z(z)).',
 'Axiom 1.6. If we are given (X(x) or Y(y)), (X(x) implies Z(z)), (Y(y) implies Z(z)) then Z(z).',
 'Axiom 1.7. If we are given (X(x) or Y(y) implies Z(z)) then (X(x) implies Z(z)), (Y(y) implies Z(z)).',
 'Theorem 1.8 (associativity of disjunction). For any x, y, z, X(), Y(), Z(), ((X(x) or Y(y)) or Z(z)) iff (X(x) or (Y(y) or Z(z))).',
 '[1.8.1] Assume we are given ((X(x) or Y(y)) or Z(z)). '+
 'Assume we are given (X(x) implies R(u)), ((Y(y) or Z(z)) implies R(u)). '+
 'Conclude that ((Y(y) implies R(u)) and (Z(z) implies R(u))) by Axiom 1.7. '+
 'Conclude that (if X(x) or Y(y) then R(u)) by Axiom 1.5. '+
 'Conclude R(u) by [1.8.1]. We have shown X(x) or (Y(y) or Z(z)). '+
 '[1.8.7] Now assume we are given (X(x) or (Y(y) or Z(z))). '+
 'Assume we are given ((X(x) or Y(y)) implies R(u)), (Z(z) implies R(u)). '+
 'Conclude that ((X(x) implies R(u)) and (Y(y) implies R(u))) by Axiom 1.7. '+
 'Conclude that (if Y(y) or Z(z) then R(u)) by Axiom 1.5. '+
 'Conclude R(u) by [1.8.7]. QED.',
 'Axiom 1.9. true.',
 'Axiom 1.10. For any x, X(), if contradiction then X(x).',
 'Theorem 1.11 (de Morgan 1). If we are given X(x) is false or Y(y) is false then (X(x) and Y(y)) is false.',
 '[1.11.1] Assume we are given (X(x) is false or Y(y) is false). Assume X(x) and Y(y). '+
 'Let R(), u be arbitrary. Assume X(x) is false. Then contradiction. Then R(u). '+
 'We have shown that if X(x) is false then R(u). Similarly, if Y(y) is false then R(u). '+
 'Conclude by [1.11.1]: R(u). We have shown contradiction. QED.'
].join('\n');
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File([manuscript],'Implicit.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const picker=q('#proofKernel');
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbVerdict'),20000);
const verdicts=()=>[...document.querySelectorAll('.nbVerdict')].map(b=>b.dataset.state);
// v55 is the baseline. Reuse exactly the same document in v57, where
// dropping a slot can produce a second way to match the same application.
const runs=[];
for(const version of ['55','57','58','59','60','61','62','63','64','65']){
 if(picker.value!==version){
  picker.value=version;picker.dispatchEvent(new Event('change',{bubbles:true}));
  await until(()=>idle()&&q('.nbVerdict'),20000)
 }
 assert(picker.value===version,'Wrong kernel');
 q('#run').click();await until(idle,60000);
 await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===2,20000);
 const states=verdicts();
 const warnings=[...document.querySelectorAll('.nbWarning')].map(n=>n.title);
 assert(states.join()==='confirmed,confirmed'&&!warnings.length,
   'v'+version+' expected confirmed Principles 1.8 and 1.11, got '+states.join()+' '+warnings.join(' '));
 assert(view.state.doc.toString()===manuscript,'Checking must preserve the implicit proof text');
 runs.push({version,states})
}
return runs;
