// A name and its linked references must share the same undo event.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const check=(ok,why)=>{if(!ok)throw Error(why+'\n'+source())};
function manuscript(name){
 return ['Theory 1 (Editing goals).','Formulators 1.1. a, P(), Q().','Axiom 1.2. P(a).',
  'Axiom 1.3 (Implication). For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).',
  'Step: Local '+name+'. Conclude as in Implication.',
  'We want to show that Q(a) by application of Step Local '+name+'.',
  'Then Q(a). QED.'].join('\n')
}
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([manuscript('rule')],'Editing goals.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=()=>q('.nbHit[data-line="6"]');
await until(hit,30000);hit().click();await until(()=>field()===document.activeElement);
const node=field().firstChild,at=node.textContent.indexOf('rule');
getSelection().setBaseAndExtent(node,at,node,at+4);
for(const c of 'argument'){
 if(c==='u')await wait(700); // A pause in a word must not split it.
 check(document.execCommand('insertText',false,c),'Typing failed')
}
check(source()===manuscript('argument'),'Linked rename failed');
function historyKey(shiftKey){
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'z',metaKey:true,shiftKey,bubbles:true,cancelable:true}))
}
historyKey(false);
check(source()===manuscript('rule'),'Partial undo of a linked name');
historyKey(true);
check(source()===manuscript('argument'),'Partial redo of a linked name');
q('#run').click();await until(idle,30000);
const state=()=>q('.nbVerdict')?.dataset.state;
await until(()=>['confirmed','invalid'].includes(state()),20000);
check(state()==='confirmed','Renamed proof did not check');
return {name:true,announcement:true,pause:true,undo:true,redo:true,confirmed:true}
