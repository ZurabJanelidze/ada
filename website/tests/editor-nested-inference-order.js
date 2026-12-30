// Run with tools/preview_test.py. Confirm nested inference permutations in
// both directions. The last proof crosses the inner implication sign.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const initial=['Theory 1 (Nested inferences).',
 'Formulators 1.1. a, P(), Q(), R(), S(), T().',
 'Theorem 1.2. If (if P(a), Q(a) then R(a), S(a)) then (if P(a), Q(a) then R(a), S(a)).',
 '[1.2.1] Assume (if Q(a), P(a) then S(a), R(a)). Conclude as in [1.2.1]. QED.',
 'Theorem 1.3. If (if (if P(a), Q(a) then R(a), S(a)), T(a) then P(a)) then (if T(a), (if P(a), Q(a) then S(a), R(a)) then P(a)).',
 '[1.3.1] Assume (if T(a), (if Q(a), P(a) then R(a), S(a)) then P(a)). Conclude as in [1.3.1]. QED.',
 'Theorem 1.4. If (if P(a), Q(a) then R(a), S(a)) then (if P(a), R(a) then Q(a), S(a)).',
 '[1.4.1] Assume (if Q(a), P(a) then S(a), R(a)). Conclude as in [1.4.1]. QED.'].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([initial],'Order.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="4"]'),20000);
q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===3,20000);
const states=[...document.querySelectorAll('.nbVerdict')].map(e=>e.dataset.state),warn=[...document.querySelectorAll('.nbWarning')].map(n=>n.title);
assert(states.join(',')==='confirmed,confirmed,invalid',states.join(',')+' '+warn.join(' '));
assert(source()===initial,'The manuscript was changed.');
return {states,sourcePreserved:true};
