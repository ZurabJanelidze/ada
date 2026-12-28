// Run with tests/online_notebook_preview.py on the built editor.
// Select a rule by name or number. Only the last full stop is a typing event.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const prefix=[
 'Theory 1 (Inputs).',
 'Formulators 1.1. a, b, c, d, P(), Q(), R(,), S(,).',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. P(b).',
 'Axiom 1.4 (lift). For any x, if P(x) then Q(x).',
 'Axiom 1.5. R(a,b).',
 'Axiom 1.6. R(b,a).',
 'Axiom 1.7 (flip). For any x, y, if R(x,y) then S(y,x).',
 'Axiom 1.8 (forget). For any x, if P(x) then Q(c).'
].join('\n')+'\n';
const claim=goal=>prefix+'Theorem 1.9. '+goal+'.';
const manuscript=claim('Q(b)')+'\nConclude by lift: Q(b). QED.';
const transfer=new DataTransfer(),input=q('#upload');
transfer.items.add(new File([manuscript],'Inputs.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});await until(idle);await wait(500);
assert(source()===manuscript,'Loading a file rewrote an existing deduction');

function setTail(text){
 view.dispatch({changes:{from:prefix.length,to:view.state.doc.length,insert:text.slice(prefix.length)},
   selection:{anchor:text.length}});
}
function type(text){
 const from=view.state.selection.main.head;
 view.dispatch({changes:{from,insert:text},selection:{anchor:from+text.length},userEvent:'input.type'});
}
async function expect(text){
 try{await until(()=>source()===text,20000)}
 catch{throw Error('Expected '+text.split('\n').at(-1)+' but got '+source().split('\n').at(-1))}
}
async function finish(goal,step,completed){
 const before=claim(goal)+'\n';
 setTail(before+step);type('.');
 if(completed===undefined){
   await wait(850);
   assert(source()===before+step+'.','Unexpected edit to '+step+' → '+source().split('\n').at(-1));
   return
 }
 const expected=before+completed+'.';
 await expect(expected);
 assert(view.state.selection.main.head===expected.length,'Source cursor moved inside the conclusion');
 type(' QED.');
 await expect(expected+' QED.');
 q('#run').click();await until(idle,30000);
 await until(()=>q('#editor .proofBadge')?.dataset.state==='confirmed',10000);
 assert(source()===expected+' QED.','Rechecking changed the completed application')
}
// Both P(a) and P(b) hold. Only the written result distinguishes the inputs.
await finish('Q(b)','Conclude by lift: Q(b)','Conclude by lift with b: Q(b)');
// The first application gives S(b,a) already. For S(a,b), infer b, a in declaration order.
await finish('S(b,a)','Conclude by Axiom 1.7: S(b,a)');
await finish('S(a,b)','Conclude by Axiom 1.7: S(a,b)','Conclude by Axiom 1.7 with b, a: S(a,b)');
await finish('Q(c)','Conclude by forget: Q(c)');
// Direct evidence resolves b. Automatic completion leaves this sentence alone.
await finish('Q(c)','Conclude by forget from P(b): Q(c)');
await finish('Q(c)','Conclude by lift: Q(c)');
await finish('Q(b)','Conclude by lift with b for x: Q(b)');
await finish('Q(b)','# Conclude by lift: Q(b)');

// The two completion directions must coexist. A bare colon gives the
// author room to state the output, an explicit list asks for that output.
const opening=claim('Q(b)')+'\nConclude by lift';
setTail(opening);type(':');await wait(600);
assert(source()===opening+':','A bare colon inserted a different conclusion');
type(' Q(b)');type('.');type(' QED.');
await expect(opening+' with b: Q(b). QED.');
setTail(opening+' with b');type(':');
await expect(opening+' with b: Q(b)');
setTail(opening+': Q(b)');type('.');await wait(5);
setTail(opening+': Q(c).');
await wait(800);
assert(source()===opening+': Q(c).','A delayed reply changed a different claim');
setTail(opening+': Q(b)');
view.dispatch({changes:{from:view.state.doc.length,insert:'.'},userEvent:'input.paste'});
await wait(450);
assert(source()===opening+': Q(b).','A paste triggered the typing assist');
// A conclusion in the main theory becomes a theorem in the checker.
setTail(prefix+'Conclude by lift: Q(b)');type('.');
await expect(prefix+'Conclude by lift with b: Q(b).');
// A common target of contradiction needs neither a visible map nor an individual.
const cases=prefix+[
  'Axiom 1.9 (alternatives). P(c) or Q(c).',
  'Axiom 1.10. If P(c) then contradiction.',
  'Axiom 1.11. If Q(c) then contradiction.',
  'Theorem 1.12. Contradiction.',
  'Conclude by alternatives'
].join('\n');
setTail(cases+' with contradiction');type(':');
await expect(cases+' with contradiction: contradiction');
setTail(cases+': contradiction');type('.');
await expect(cases+': contradiction.');
type(' QED.');q('#run').click();await until(idle,30000);
await until(()=>q('#editor .proofBadge')?.dataset.state==='confirmed',10000);
assert(source()===cases+': contradiction. QED.','Recheck expanded the shorthand');
// Exercise the live Notebook typing surface. The source stores no Proof. prefix.
const notebook=claim('Q(b)');
setTail(notebook);
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'),30000);
q('#nbWrite').click();
await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const write=s=>assert(document.execCommand('insertText',false,s),'Notebook lost text focus');
write('Proof. Conclude by lift: Q(b)');write('.');
const step='Conclude by lift with b: Q(b).';
await expect(notebook+'\n'+step);
assert(q('.nbType')?.textContent==='Proof. '+step,'Notebook and Source disagree');
write(' QED.');
await expect(notebook+'\n'+step+' QED.');
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state=confirmed]'),10000);
const hit=q('.nbHit[data-line="11"]');
hit.click();await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
// Retyping an earlier full stop renumbers a later label in the same edit.
// The last character changed is then a digit, well past the caret.
const field=q('.nbType'),sel=getSelection();
const tail=' Conclude Q(b). [1.9.3] Conclude Q(b). Conclude as in [1.9.3]. QED.';
const short='Proof. Conclude by lift: Q(b).';
sel.setBaseAndExtent(field.firstChild,0,field.firstChild,field.textContent.length);
write(short+tail);
sel.setBaseAndExtent(field.firstChild,short.length-1,field.firstChild,short.length);
assert(document.execCommand('delete'),'Could not remove the full stop');
assert(source().includes('[1.9.2]'),'Test needs a renumbered step, got '+source().split('\n').at(-1));
write('.');
await expect(notebook+'\n'+step+tail);
assert(field.textContent==='Proof. '+step+tail.replace('[1.9.3]','(Conclusion 3)').replace('[1.9.3]','Conclusion 3'),'Later citations changed after completion');
return {source:true,notebook:true,middle:true,order:true,ambiguous:true,missingPremise:true,explicit:true,load:true}
