const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),show=s=>{mode.value=s;mode.dispatchEvent(new Event('change'))};
const rows=['Theory 1 (Proof hints).','Formulators 1.1. a, b, c, P(), Q().','Axiom 1.2. P(a) and P(b) and P(c).',
 'Axiom 1.3 (Implication). For any x, if P(x) then Q(x).','Theorem 1.4. Q(c).',
 '[1.4.1] Conclude as in Implication. We want to show that Q(a) by application of [1.4.1]. Then Q(a).',
 'We will show Q(b) by application of Implication#99. Then Q(b).',
 'Step: (7). Conclude as in Implication. We want to show Q(c) by application of Step (7). Then Q(c). QED.'];
const upload=q('#upload'),files=new DataTransfer();files.items.add(new File([rows.join('\n')],'Notes.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
q('#run').click();await until(idle,30000);await wait(580);
const states=all('#editor .proofBadge').map(b=>b.dataset.state);
const hints=all('#steps .paragraphOutput .step.compute').map(n=>n.querySelector('.proofHints')?.textContent||'');
show('notebook');await until(()=>q('.nbHit[data-line="6"]'));q('.nbHit[data-line="6"]').click();
const text=q('.nbType').textContent;
if(states[0]!=='confirmed'||!text.includes('by application of Conclusion 1.')||!hints[0]?.includes('Conclusion 1')||hints[1]||!hints[2]?.includes('Step (7)'))throw Error(JSON.stringify({states,hints,text,issues:all('.nbWarning').map(b=>b.title)}));
return {states,hints,text};
