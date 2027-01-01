// Run with tools/preview_test.py on the editor. Proof endings are a reading
// aid, so changing writers and editing a line must recover the original text.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const name of ['autoRecheck','insertSteps'])if(q('#'+name).getAttribute('aria-checked')==='true')q('#'+name).click();
q('#languageMode').value='source';q('#languageMode').dispatchEvent(new Event('change'));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (A reading).',
 'Formulators 1.1. P(), a.',
 'Axiom 1.2. P(a).',
 'Theorem 1.3. P(a).',
 'Conclude as in Axiom 1.2. QED.',
 'Theorem 1.4. P(a).',
 'Conclude as in Axiom 1.2.',
 'QED.',
 '// On the use of QED.',
 'Proof 1.5.',
 'Conclude 1.5.1. P(a).',
 'QED.',
 'Theorem 1.6. Truth.',
 'Suppose u. Introduce w₁ = u. QED w₁.',
 'Theorem 1.7. P(a).',
 'The proof is easy.',
 'Theorem 1.8. P(a).',
 'Conclude as in Axiom 1.2.',
 'Theorem 1.9. P(a).',
 '# Literal Proof. in commentary.',
 'Proof. Conclude as in Axiom 1.2. QED.',
 'Theorem 1.10. P(a).',
 'Proof.',
 'Conclude as in Axiom 1.2. QED.'
].join('\n');
const input=q('#upload'),files=new DataTransfer();
const displays={writer:'leo',enabled:true,templateSyntax:'latex',entries:[]};
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Square.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const squares=()=>all('#editor .cm-line .leoSourceSquare');
const starts=()=>all('#editor .cm-line .leoSourceStart');
const openings=()=>starts().map(s=>view.state.doc.lineAt(view.posAtDOM(s)).number).join();
const endings=()=>squares().map(s=>view.state.doc.lineAt(view.posAtDOM(s)).number).join();
const original=()=>assert(view.state.doc.toString()===source,'A source decoration changed the proof');
view.focus();view.dispatch({selection:{anchor:0}});
await until(()=>squares().length===7);
assert(endings()==='5,8,12,14,16,21,24','Wrong closing lines '+endings());
assert(cm.textContent.includes('On the use of QED.')&&cm.textContent.match(/QED/g)?.length===1,'Wrong handling of a literal QED');
assert(squares()[3].closest('.cm-line').textContent.includes('w₁.'),'The witness disappeared');
const margin=parseFloat(getComputedStyle(q('#editor .cm-line')).paddingRight);
assert(openings()==='5,7,10,14,16,18,21,23','Wrong opening lines '+openings());
assert(cm.textContent.includes('Literal Proof. in commentary.')&&cm.textContent.match(/Proof\./g)?.length===starts().length+1,'Duplicate header or literal text changed');
assert(starts()[2].closest('.cm-line').textContent.includes('5.'),'Lost a numbered proof label');
for(const start of starts()){
 const opening=start.closest('.leoProofOpening'),box=opening.getBoundingClientRect(),line=start.closest('.cm-line').getBoundingClientRect();
 assert(opening.textContent==='Proof. ■'&&start.getBoundingClientRect().left>opening.querySelector('i').getBoundingClientRect().right&&
   Math.abs(box.left-line.left-margin)<1&&Math.abs(box.top-line.top)<1,'Expected Proof. and a filled square at the start of the line')
}
for(const square of squares()){
 const box=square.getBoundingClientRect(),line=square.closest('.cm-line').getBoundingClientRect();
 assert(square.textContent==='□'&&box.width>0&&Math.abs(line.right-box.right-margin)<1&&Math.abs(line.bottom-box.bottom)<1,
   'The hollow square was not at the end of the final line')
}
original();
// The added label must leave the black square as the Fitch shortcut.
const mark=starts()[0],bounds=mark.getBoundingClientRect();
const clientX=bounds.left+bounds.width/2,clientY=bounds.top+bounds.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',{clientX,clientY,detail:2,bubbles:true,cancelable:true}));
await until(()=>q('.leoFitchDialog[open] .leoFitchClose'));
q('.leoFitchDialog .leoFitchClose').click();
await until(()=>!q('.leoFitchDialog'));
original();
view.dispatch({selection:{anchor:source.indexOf('QED.')+1}});
await until(()=>endings()==='8,12,14,16,21,24');
assert(cm.textContent.match(/QED/g)?.length===2,'Editing did not reveal the original QED');
view.dispatch({selection:{anchor:0}});
await until(()=>squares().length===7);
view.dispatch({selection:{anchor:view.state.doc.line(21).from+1}});
await until(()=>starts().length===7);
assert(cm.textContent.includes('Proof. Conclude'),'Editing did not recover the typed Proof.');
view.dispatch({selection:{anchor:0}});
await until(()=>starts().length===8);
original();
q('#displaySettings').click();
const writer=q('#dsLogicConvention');
writer.value='';writer.dispatchEvent(new Event('change',{bubbles:true}));q('#dsApply').click();
await until(()=>!squares().length&&!starts().length);
assert(cm.textContent.match(/QED/g)?.length===7&&cm.textContent.includes('QED w₁.'),'As written did not recover the original proof endings');
original();
return {starts:8,ends:7,editable:true,restored:true};
