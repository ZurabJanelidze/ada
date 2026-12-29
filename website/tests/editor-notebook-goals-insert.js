// Run with tools/preview_test.py. A compact request is replaced only when
// the new argument has been read back and checked against the same goal.
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const header='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
const source=[
 'Theory 1 (Targets).','Formulators 1.1. a, P(), Q(), R().','Axiom 1.2. If P(a) then Q(a).',
 'Theorem 1.3. If P(a) then Q(a).',
 'Proof. Assume P(a). (Goal 1) Our goal is to prove that Q(a). Prove Goal 1. QED.',
 'Theorem 1.4. If P(a) then P(a).',
 'Proof. Assume P(a). We want to prove P(a) (Goal 1). Prove Goal 1. QED.',
 'Theorem 1.5. If P(a) then Q(a).','Proof. Assume P(a).','(Goal 1) Let us try to show Q(a).',
 '(Conclusion 1) Prove Goal 1. Conclude as in Conclusion 1. QED.',
 'Theorem 1.6. If R(a) then R(a).',
 'Proof. We wish to prove that if R(a) then R(a) (Goal 1). Prove Goal 1. QED.',
 'Theorem 1.7. If R(a) then Q(a).',
 'Proof. Assume R(a). We would like to prove Q(a) (Goal 1). Prove Goal 1. QED.',
 // Both labels are given without numbers or goal-starter phrases. The
 // two requests for Q(a) must use the formal reading without its prose.
 'Theorem 1.8. If P(a) then Q(a).',
 'Proof. Assume P(a). (Goal) clearly Q(a) indeed. R(a) (Goal). Prove Goal 1. QED.',
 'Theorem 1.9. If P(a) then Q(a).',
 'Proof. Assume P(a). (Goal) R(a). clearly Q(a) indeed (Goal). Prove Goal 2. QED.',
 // The theorem and the nearer goal are both provable. The actual
 // request still fails because it targets R(a), which is unavailable.
 'Theorem 1.10. If P(a) then Q(a).',
 'Proof. Assume P(a). (Goal) R(a). clearly Q(a) indeed (Goal). Prove Goal 1. QED.'
].join('\n');
files.items.add(new File([header+source],'Targets.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const text=()=>view.state.doc.toString();
const badges=()=>all('.nbVerdict').map(v=>v.dataset.state).join();
const expected='confirmed,confirmed,confirmed,confirmed,invalid,confirmed,confirmed,invalid';
const run=async()=>{
 q('#run').click();await until(()=>idle()&&badges()===expected,45000);
 await wait(250)
};
await until(()=>q('.nbHit[data-line="4"]'));
await run();
assert(text()===source,'With insertion off, a goal or request changed');
q('#insertSteps').click();
await run();
await until(()=>text().includes('\\subproof'));
const inserted=text(),lines=inserted.split('\n');
assert(mode.value==='notebook'&&lines.length===source.split('\n').length,'Insertion moved the user to a different view or changed paragraph boundaries');
for(const i of [4,6,10,12,16,18]){
 const old=source.split('\n')[i],prefix=old.split(/(?:\(Conclusion 1\) )?Prove Goal \d+\./)[0];
 assert(lines[i].startsWith(prefix+'\\subproof ')&&!lines[i].includes('Prove Goal ')&&lines[i].endsWith(' QED.'),lines[i])
}
assert(lines[10].includes('(Conclusion 1) This shows that Q(a). Conclude as in Conclusion 1.'),lines[10]);
assert(lines[12].includes('\\subproof \\subproof'),lines[12]);
for(const i of [14,20])
 assert(lines[i]===source.split('\n')[i],'An unsuccessful request was replaced '+lines[i]);
await run();
assert(text()===inserted,'Rechecking duplicated or changed an inserted proof');
return {compact:true,expanded:true,nested:true,labels:true,selectedGoal:true,preservedMiss:true,verified:true}
