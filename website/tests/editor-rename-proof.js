// Run with tools/preview_test.py against the web or standalone editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg+'\n'+raw())};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
function manuscript(first='Identity',step='First premise',second='Identity',copy='First premise',last='First premise',rule='Identity'){
 return [
   'Theory 1 (Renaming).',
   'Formulators 1.1. a, P().',
   'Theorem 1.2. If P(a) then P(a).',
   'We prove '+first+'.',
   'Step: '+step+'. Assume P(a). Conclude as in the Step '+step+'.',
   '# Conclude as in Step First premise. This completes the proof of Identity.',
   'Conclude as in Step '+step+'.',
   'This completes the proof of the '+first+'. Conclude as in '+first+'. QED.',
   'Theorem 1.3. If P(a) then P(a).',
   'We prove '+second+'. Step: '+copy+'. Assume P(a). Conclude as in Step '+copy+
     '. This completes the proof of '+second+'. Conclude as in '+second+'. QED.',
   'Theorem 1.4. If P(a) then P(a).',
   'Step: '+last+'. Assume P(a). Conclude P(a).',
   'This completes the proof of Step '+last+'. QED.',
   'Axiom 1.5. P(a).',
   'Theorem 1.6. P(a).',
   'We prove '+rule+'. Let x be such that P(x). Conclude P(x). Next, Conclude by the '+rule+' with a: P(a). QED.'
 ].join('\n')
}
show('source');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([manuscript()],'Renaming.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
check(raw()===manuscript(),'Changed on import');

// Source view. The two repeated names in the other proofs and the literal
// examples in the comment must survive every change to the first proof.
function select(line,name){
 const row=view.state.doc.line(line),at=row.text.indexOf(name);
 check(at>=0,'Missing '+name+' on line '+line);
 view.focus();view.dispatch({selection:{anchor:row.from+at,head:row.from+at+name.length}})
}
function replace(text,userEvent='input.type'){
 view.dispatch({...view.state.replaceSelection(text),userEvent})
}
function type(text){for(const c of text)replace(c)}
const names=[];
function expect(index,value){
 names[index]=value;
 check(raw()===manuscript(...names),'Incorrect references after renaming to '+value)
}
select(4,'Identity');replace('Local result','input.paste');expect(0,'Local result');
q('#undo').click();check(raw()===manuscript(),'Undo left stale references');
q('#redo').click();expect(0,'Local result');
select(5,'First premise');type('Initial reason');expect(1,'Initial reason');
select(12,'First premise');replace('','delete.backward');type('Given fact');expect(4,'Given fact');
select(16,'Identity');type('Local inference');expect(5,'Local inference');

// Notebook. Use the browser's actual contenteditable input events. The
// second and later characters test that the active paragraph is current.
show('notebook');await until(()=>q('.nbHit[data-line="4"]'),30000);
async function edit(line,name){
 const hit=()=>q('.nbHit[data-line="'+line+'"]');
 await until(hit);hit().click();
 await until(()=>field()?.dataset.line===String(line)&&document.activeElement===field());
 const at=field().textContent.indexOf(name);
 check(at>=0,'Missing '+name+' in '+field().textContent);
 const node=field().firstChild;
 getSelection().setBaseAndExtent(node,at,node,at+name.length)
}
function write(text){
 for(const c of text)check(document.execCommand('insertText',false,c),'Lost caret while typing '+text)
}
function active(line,prefix=''){
 const visible=prefix+raw().split('\n')[line-1];
 check(field().textContent===visible,'Stale editable paragraph: '+field().textContent)
}
await edit(4,'Local result');write('Main result');expect(0,'Main result');active(4,'Proof. ');
await edit(5,'Initial reason');write('First observation');expect(1,'First observation');active(5);
await edit(10,'Identity');
const before=raw(),data=new DataTransfer();data.setData('text/plain','Second result');
field().dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
expect(2,'Second result');active(10,'Proof. ');
function key(key,ctrlKey=false){
 field().dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey,bubbles:true,cancelable:true}))
}
key('z',true);check(raw()===before,'Notebook undo left stale names');
key('y',true);expect(2,'Second result');
await edit(10,'First premise');write('Given assumption');expect(3,'Given assumption');active(10,'Proof. ');
await edit(10,'Given assumption');
field().dispatchEvent(new CompositionEvent('compositionstart'));
write('Hypothesis');
expect(3,'Given assumption');
field().dispatchEvent(new CompositionEvent('compositionend'));
expect(3,'Hypothesis');active(10,'Proof. ');
key('Escape');
const saved=raw();
q('#run').click();await until(idle,30000);
const states=()=>all('.nbVerdict').map(n=>n.dataset.state);
await until(()=>states().length===4&&states().every(s=>s==='confirmed'||s==='invalid')||q('.nbWarning[data-severity="error"]'),20000);
check(states().join()==='confirmed,confirmed,confirmed,confirmed',states()+' '+all('.nbWarning').map(n=>n.title));
check(saved===raw(),'Verification changed the manuscript');
return {source:true,notebook:true,undo:true,delete:true,typed:true,paste:true,composition:true,checked:states()}
