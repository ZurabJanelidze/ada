// Run with tools/preview_test.py. Check each permutation in Notebook
// and retain a negative example that changes the role of each variable.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const initial=['Theory 1 (Checking an inference).',
 'Formulators 1.1. P(), Q().',
 'Theorem 1.2. For any x, y, if P(x), Q(y) then P(x), Q(y).',
 'Let y, x be such that Q(y), P(x). Conclude Q(y) and P(x). QED.',
 'Theorem 1.3. For any x, y, if P(x), Q(y) then P(x), Q(y).',
 'Let x, y be such that P(x), Q(y). Conclude Q(y) and P(x). QED.',
 'Theorem 1.4. For any x, y, if P(x), Q(y) then P(x), Q(y).',
 'Let x, y be such that Q(y), P(x). Conclude P(x) and Q(y). QED.',
 'Theorem 1.5. For any x, y, if P(x), Q(y) then P(y), Q(x).',
 'Let y, x be such that Q(y), P(x). Conclude Q(y) and P(x). QED.'].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([initial],'Order.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="4"]'),20000);
q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===4,20000);
const states=[...document.querySelectorAll('.nbVerdict')].map(e=>e.dataset.state),warn=[...document.querySelectorAll('.nbWarning')].map(n=>n.title);
assert(states.join(',')==='confirmed,confirmed,confirmed,invalid',states.join(',')+' '+warn.join(' '));
assert(source()===initial,'The manuscript was changed.');
return {states,sourcePreserved:true};
