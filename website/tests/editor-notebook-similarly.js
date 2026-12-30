// Run with tools/preview_test.py on the built editor.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps']){
 const toggle=q('#'+id);
 if(toggle.getAttribute('aria-checked')==='true')toggle.click()
}
// A prior proof-by-cases rule makes the legacy general search revisit
// its own disjunction. The parallel step must reach the selected engine.
const manuscript=['Theory 1 (Logic).',
 'Axiom 1.1. For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y)), (X(x) implies Z(z)), (Y(y) implies Z(z)) then Z(z).',
 'Theorem 1.2. For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y) implies Z(z)) then (X(x) implies Z(z)), (Y(y) implies Z(z)).',''].join('\n');
const proof='Proof. Let x, y, z, X(), Y(), Z() be such that ((X(x) or Y(y)) implies Z(z)). Assume X(x). Let R(), u be such that (X(x) implies R(u)), (Y(y) implies R(u)). Then R(u). We have shown X(x) or Y(y). Then Z(z). We have shown that X(x) implies Z(z). Similarly, Y(y) implies Z(z). Conclude (X(x) implies Z(z)) and (Y(y) implies Z(z)). QED';
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File([manuscript],'Parallel.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const picker=q('#searchEngine');picker.value='anna';picker.dispatchEvent(new Event('change',{bubbles:true}));
const limit=q('#limit');limit.value='2';for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
await until(()=>q('.nbAdd'),15000);q('#nbWrite').click();
await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const clipboardData=new DataTransfer();clipboardData.setData('text/plain',proof);
q('.nbType').dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const before=view.state.doc.toString();
assert(before===manuscript+proof.slice(7),'The notebook changed the pasted proof');
q('#run').click();await until(idle,45000);
await until(()=>q('.nbVerdict[data-state="confirmed"]'),10000);
const explanation=[...document.querySelectorAll('.proofHints')].map(n=>n.textContent).join(' ');
assert(explanation.includes('Anna found a derivation'),'Missing engine attribution. '+explanation);
assert(view.state.doc.toString()===before,'The proof was rewritten during checking');
return {notebook:true,confirmed:true,engine:'anna',unchanged:true};
