// Verify that both spellings reach the checker and survive the language views.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const idle=()=>get('stopCompute').disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>get('proofKernel')&&find('.cm-content')&&idle(),30000);
assert(get('proofKernel').value==='59','Expected v59');
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const sample=`Theory 1 (Arguments).
Formulators 1.1. a, P(), Q(), R().
Axiom 1.2. ![x][P[x]]:[Q[x]].
Axiom 1.3. [x][Q[x]]:[R[x]].
Axiom 1.4. P(a).
Theorem 1.5. Q(a).
Conclude by Axiom 1.2 with a: Q(a). QED.
Theorem 1.6. R(a).
Conclude by Axiom 1.3 with a: R(a). QED.`;
const input=get('upload'),files=new DataTransfer();
files.items.add(new File([sample],'Arguments.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});
await until(()=>idle()&&find('.proofBadge'));
get('run').click();await until(idle,30000);
const states=[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state);
assert(states.join()==='confirmed,confirmed','Checking failed '+states.join()+' '+get('checkStatus').textContent);
const change=lang=>{get('languageMode').value=lang;get('languageMode').dispatchEvent(new Event('change'))};
change('ada');await until(()=>find('.explicitRow .explicitExpression'),30000);
const words=get('languageView').textContent;
for(const rule of ['![x][P[x]]:[Q[x]]','[x][Q[x]]:[R[x]]'])
  assert(words.includes(rule),'Missing rule '+rule+' in '+words);
change('python');await until(()=>find('#languageView .pythonProofCode'),30000);
const python=find('#languageView .pythonProofCode').textContent;
assert(python.includes('![x][P[x]]:[Q[x]]')&&python.includes('[x][Q[x]]:[R[x]]'),'Missing rule in '+python);
change('source');
const cm=find('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
assert(view.state.doc.toString()===sample,'Checking changed the manuscript');
return {states,python:python.length}
