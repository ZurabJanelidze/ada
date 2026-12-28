// Run with tools/preview_test.py on the editor. Proof endings are a reading
// aid, so changing writers and editing a line must recover the original text.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const name of ['autoRecheck','insertSteps'])if(q('#'+name).getAttribute('aria-checked')==='true')q('#'+name).click();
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
 'Conclude as in Axiom 1.2.'
].join('\n');
const input=q('#upload'),files=new DataTransfer();
const displays={writer:'leo',enabled:true,templateSyntax:'latex',entries:[]};
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Square.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const squares=()=>all('#editor .cm-line .leoSourceSquare');
const endings=()=>squares().map(s=>view.state.doc.lineAt(view.posAtDOM(s)).number).join();
const original=()=>assert(view.state.doc.toString()===source,'A source decoration changed the proof');
view.focus();view.dispatch({selection:{anchor:0}});
await until(()=>squares().length===5);
assert(endings()==='5,8,12,14,16','Wrong closing lines '+endings());
assert(cm.textContent.includes('On the use of QED.')&&cm.textContent.match(/QED/g)?.length===1,'Wrong handling of a literal QED');
assert(squares()[3].closest('.cm-line').textContent.includes('w₁.'),'The witness disappeared');
const margin=parseFloat(getComputedStyle(q('#editor .cm-line')).paddingRight);
for(const square of squares()){
 const box=square.getBoundingClientRect(),line=square.closest('.cm-line').getBoundingClientRect();
 assert(square.textContent==='□'&&box.width>0&&Math.abs(line.right-box.right-margin)<1&&Math.abs(line.bottom-box.bottom)<1,
   'The hollow square was not at the end of the final line')
}
original();
view.dispatch({selection:{anchor:source.indexOf('QED.')+1}});
await until(()=>endings()==='8,12,14,16');
assert(cm.textContent.match(/QED/g)?.length===2,'Editing did not reveal the original QED');
view.dispatch({selection:{anchor:0}});
await until(()=>squares().length===5);
original();
q('#displaySettings').click();
const writer=q('#dsLogicConvention');
writer.value='';writer.dispatchEvent(new Event('change',{bubbles:true}));q('#dsApply').click();
await until(()=>!squares().length);
assert(cm.textContent.match(/QED/g)?.length===5&&cm.textContent.includes('QED w₁.'),'As written did not recover the original proof endings');
original();
return {proofs:5,editable:true,restored:true};
