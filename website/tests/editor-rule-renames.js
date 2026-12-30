// Integration for mixed hints, rest requests and proof-local references.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
const check=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
function manuscript(name,step){
 return [
   'Theory 1 (Local hints).','Formulators 1.1. a, P(), Q().',
   'Axiom 1.2 (Implication). For any x, if P(x) then Q(x).',
   'Theorem 1.3. If P(a) then Q(a).',
   'We prove '+name+'. Assume P(a). Conclude by Implication with a: Q(a).',
   'This completes the proof of '+name+'.',
   'Step: '+step+'. Assume P(a).',
   'Then Q(a) by application of inference and '+name+' and Step '+step+'. QED.',
   'Theorem 1.4. For any x, if P(x) then P(x).',
   'The proof is easy by closure of argument.',
   'Theorem 1.5. For any y, if P(y) then Q(y).',
   'Let y be such that P(y). The rest is easy by application of inference and Implication.'
 ].join('\n')
}
const input=q('#upload'),data=new DataTransfer(),raw=()=>view.state.doc.toString();
data.items.add(new File([manuscript('Local inference','Initial premise')],'Local.ada',{type:'text/plain'}));
input.files=data.files;await input.onchange({target:input});await until(idle);
for(const [name,insert] of [['Local inference','Special case'],['Initial premise','Start']]){
 const from=raw().indexOf(name);
 view.dispatch({changes:{from,to:from+name.length,insert},userEvent:'input.type'})
}
const expected=manuscript('Special case','Start');
check(raw()===expected,'Stale renamed references '+raw());
q('#run').click();await until(idle,30000);await wait(650);
const states=all('#editor .proofBadge').map(n=>n.dataset.state);
const hints=all('.proofHints').map(n=>n.textContent);
check(states.filter(n=>n==='confirmed').length===3,'Unconfirmed '+states+' '+hints+' '+all('.diagnostic').map(n=>n.textContent));
check(hints.some(s=>s.includes('closure of argument'))&&hints.filter(s=>s.includes('application of inference')).length>=2,'Missed a hint '+hints);
check(hints.some(s=>s.includes('Special case')&&s.includes('Step Start')),'Stale names in Proof output '+hints);
check(raw()===expected,'Checking rewrote the source');
return {mixed:true,renamed:true,whole:true,rest:true,hints}
