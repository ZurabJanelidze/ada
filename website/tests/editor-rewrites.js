// Check simultaneous conclusions and both language views in a clean v63 profile.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const idle=()=>get('stopCompute').disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>get('proofKernel')&&find('.cm-content')&&idle(),30000);
assert(get('proofKernel').value==='63','Expected v63');
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const sample=`Theory 1 (Simultaneous deductions).
Formulators 1.1. a, b, P(), Q(), R().
Axiom 1.2. For any x, if P(x) then Q(x).
Axiom 1.3. For any x, if P(x) then R(x).
Axiom 1.4. P(a).
Axiom 1.5. P(b).
Theorem 1.6. Q(a), R(b), P(a).
Conclude by Axiom 1.2 with a and by Axiom 1.3 with b and by Axiom 1.4: Q(a), R(b), P(a). QED.
Theorem 1.7. [P[a]]:[R[a]], P(b).
Conclude by Axiom 1.3 with a keeping 2 and by Axiom 1.5: [P[a]]:[R[a]], P(b). QED.`;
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
for(const result of ['[Q[a]][R[b]][P[a]]','[[P[a]]:[R[a]]][P[b]]'])
  assert(words.includes(result),'Missing selected result '+result+' in '+words);
change('python');await until(()=>find('#languageView .pythonProofCode'),30000);
const python=find('#languageView .pythonProofCode').textContent;
assert(python.split('.rewrite(').length===3 && python.includes('ada.cite(') &&
  python.includes('ada.use(') && python.includes('keep=(2,)'),'Missing rewrite in '+python);
change('source');
const cm=find('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
assert(view.state.doc.toString()===sample,'Checking changed the manuscript');
return {states,python:python.length}
