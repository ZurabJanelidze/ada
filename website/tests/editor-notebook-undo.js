// Run with tools/preview_test.py against the hosted or standalone editor.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const check=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType');
const comment=insert=>'Keep this '+insert+'sentence.';
const manuscript=insert=>['Theory 1 (Undo).','# '+comment(insert),'Formulators 1.1. a, P().','Axiom 1.2. P(a).'].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([manuscript('')],'Undo.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=()=>q('.nbHit[data-line="2"]');
await until(hit,30000);hit().click();
await until(()=>field()&&field()===document.activeElement);
function expect(insert,action){
 check(source()===manuscript(insert),action+' expected "'+comment(insert)+'", got\n'+source());
 if(field())check(field().textContent===comment(insert),action+' left stale text: '+field().textContent)
}
function shortcut(redo,insert){
 const event=new KeyboardEvent('keydown',{key:'z',ctrlKey:true,shiftKey:redo,bubbles:true,cancelable:true});
 field().dispatchEvent(event);
 check(event.defaultPrevented,'Notebook did not handle the shortcut');
 expect(insert,redo?'Shortcut redo':'Shortcut undo');
 check(field()&&field()===document.activeElement,'Lost Notebook focus after shortcut')
}
function toolbar(action,insert){
 const button=q('#'+action);
 check(!button.disabled,action+' button disabled');
 button.click();expect(insert,'Toolbar '+action)
}
expect('','Opening');
getSelection().collapse(field().firstChild,field().textContent.indexOf('sentence.'));
for(const c of 'one two three ')check(document.execCommand('insertText',false,c),'Typing failed');
expect('one two three ','Typing');
shortcut(false,'one two ');
shortcut(true,'one two three ');
// Redo must also restore the insertion point, and a multiword paste is one edit.
const clipboardData=new DataTransfer();
clipboardData.setData('text/plain','four five ');
field().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
expect('one two three four five ','Pasting');
shortcut(false,'one two three ');
shortcut(false,'one two ');
toolbar('undo','one ');
toolbar('undo','');
for(const text of ['one ','one two ','one two three ','one two three four five '])toolbar('redo',text);
await until(()=>hit()?.closest('.nbPaper').querySelector('svg').textContent.replace(/\s/g,'').includes('Keepthisonetwothreefourfivesentence.'));
mode.value='source';mode.dispatchEvent(new Event('change'));
await until(()=>!field());view.focus();
view.dispatch({selection:{anchor:source().indexOf('sentence.')}});
for(const c of 'abc βeta! ')view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'});
expect('one two three four five abc βeta! ','Source typing');
toolbar('undo','one two three four five abc ');
toolbar('undo','one two three four five ');
return {words:3,trailingSpace:true,shortcut:true,toolbar:true,paste:true,source:true};
