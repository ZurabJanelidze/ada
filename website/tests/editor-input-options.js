// Run with tools/preview_test.py. A result-first step requests inputs
// with a final colon or displays them on demand via Proof.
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

async function inspect(words){
 const before=source(),menu=q('#proofOptions');
 menu.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));
 menu.click();
 q('#showInferredInputs').click();
 await until(()=>q('#dialog')?.open,3000);
 await until(()=>!q('#body').textContent.includes('Checking the deduction'),10000);
 const seen=q('#body').textContent;
 assert(seen.includes(words),'Inspection returned '+seen);
 assert(source()===before,'Inspection rewrote the proof');
 q('#dialog').close();await wait(80)
}
const target=claim('Q(b)')+'\n';
setTail(target+'Conclude that Q(b) by lift');type('.');
await wait(550);assert(source()===target+'Conclude that Q(b) by lift.','Full stop inserted inputs');
await inspect('with b');
setTail(target+'Conclude that Q(b) by lift');type(':');
await expect(target+'Conclude that Q(b) by lift with b.');
type(' QED.');
q('#run').click();await until(idle,30000);
await until(()=>q('#editor .proofBadge')?.dataset.state==='confirmed',10000);
setTail(claim('Q(a)'));
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'),30000);
q('#nbWrite').click();
await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const write=s=>assert(document.execCommand('insertText',false,s),'Notebook lost text focus');
write('Proof. Conclude Q(a) by Axiom 1.4');write(':');
await expect(claim('Q(a)')+'\nConclude Q(a) by Axiom 1.4 with a.');
assert(q('.nbType').textContent.endsWith('with a.'),'Notebook did not show the inserted inputs');
write(' QED.');
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state=confirmed]'),10000);
q('.nbHit[data-line="11"]').click();await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const node=q('.nbType');
getSelection().setBaseAndExtent(node.firstChild,0,node.firstChild,node.textContent.length);
write('Proof. Conclude Q(a) by lift. QED.');
getSelection().setBaseAndExtent(node.firstChild,19,node.firstChild,19);
await inspect('with a');
// Replacing an earlier full stop with a colon temporarily joins two
// sentences. References further on must keep their original numbers.
q('.nbHit[data-line="11"]').click();await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const field=q('.nbType'),selection=getSelection(),first='Proof. Conclude Q(a) by lift';
const tail=' Conclude Q(a). [1.9.3] Conclude Q(a). Conclude as in [1.9.3]. QED.';
selection.setBaseAndExtent(field.firstChild,0,field.firstChild,field.textContent.length);
write(first+'.'+tail);
selection.setBaseAndExtent(field.firstChild,first.length,field.firstChild,first.length+1);
write(':');
const displayedTail=' Conclude Q(a). (Conclusion 3) Conclude Q(a). Conclude as in Conclusion 3. QED.';
await until(()=>field.textContent===first+' with a.'+displayedTail,10000);
assert(source().endsWith('Conclude Q(a) by lift with a.'+tail),'Inspection changed internal proof references');
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state=confirmed]'),10000);
return {source:true,notebook:true,inspect:true,colon:true,middle:true}
