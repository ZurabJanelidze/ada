const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=['Theory 1 (Hints).','Formulators 1.1. P(), Q(), R(), a.',
 'Axiom 1.2 (Start). P(a).',
 'Axiom 1.3 (Implication). For any x, if P(x) then Q(x).',
 'Axiom 1.4 (Finish). For any x, if Q(x) then R(x).',
 'Theorem 1.5. R(a).',
 '[1.5.1] Then Q(a) by Implication. This yields R(a) by [1.5.1] and Axiom 1.4. QED.'].join('\n');
const input=q('#upload'),data=new DataTransfer();
data.items.add(new File([raw],'Hints.ada',{type:'text/plain'}));
input.files=data.files;await input.onchange({target:input});await until(idle);
q('#run').click();await until(idle,30000);await wait(550);
const hints=qa('.proofHints').map(n=>n.textContent);
assert(hints.length===2&&hints[0].includes('Axiom 1.3')&&hints[1].includes('Conclusion 1, Axiom 1.4'),
  'Did not forward named, numbered and step hints to proof search '+hints);
assert(q('.proofBadge[data-state="confirmed"]')&&!q('#steps .diagnostic'),'Proof did not check with hints');
assert(view.state.doc.toString()===raw,'Search rewrote the author’s wording');
return {confirmed:true,hints};
