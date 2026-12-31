// Run with tests/online_notebook_preview.py. Labels have no following text yet.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const claim='Theory 1 (Steps).\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).';
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
mode.value='source';mode.dispatchEvent(new Event('change'));
for(const notebook of [false,true]){
 const upload=q('#upload'),data=new DataTransfer();
 data.items.add(new File([claim],(notebook?'Notebook':'Source')+'.ada',{type:'text/plain'}));
 upload.files=data.files;await upload.onchange({target:upload});await until(idle);
 function type(s){
   for(const c of s){
     if(notebook)assert(document.execCommand('insertText',false,c),'Notebook lost focus');
     else view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})
   }
 }
 if(notebook){
   mode.value='notebook';mode.dispatchEvent(new Event('change'));
   await until(()=>q('.nbPaper'),30000);q('#nbWrite').click();
   await until(()=>field()&&field()===document.activeElement);
   type('Proof. ')
 }else{
   view.focus();view.dispatch({selection:{anchor:view.state.doc.length}});type('\n')
 }
 const shown=()=>notebook?field().textContent:cm.innerText;
 const caret=()=>notebook?getSelection().focusOffset:view.state.selection.main.head;
 function check(stored,display){
   assert(source()===claim+'\n'+stored,mode.value+' stored '+source());
   assert(notebook?shown()==='Proof. '+display:shown().endsWith(display),
     mode.value+' rendered '+shown());
   assert(caret()===(notebook?shown():source()).length,mode.value+' moved the caret inside a label')
 }
 type('Step.');
 check('[1.2.1] ','(Step 1) ');
 type('assume P(a). Step.');
 const stored='[1.2.1] Assume P(a). [1.2.2] ',display='(Assumption 1) Assume P(a). (Step 2) ';
 check(stored,display);
 const end='Conclude P(a). We have shown that if P(a) then P(a). QED.';
 type(end);
 check(stored+end,display.replace('(Step 2)','(Conclusion 1)')+end);
 q('#run').click();await until(idle,30000);
 await until(()=>q(notebook?'.nbVerdict[data-state="confirmed"]':'#editor .proofBadge[data-state="confirmed"]'),10000);
 assert(source()===claim+'\n'+stored+end,'Confirm changed the proof')
}
// Legacy explicit blocks allocate one address per physical row.
mode.value='source';mode.dispatchEvent(new Event('change'));
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File(['Theory 1 (Steps).\nFormulators 1.1. a, P().\nAxiom 1.2. P(a).\nProof.'],'Explicit.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(idle);
view.focus();view.dispatch({selection:{anchor:view.state.doc.length}});
const enter=s=>{for(const c of s)view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})};
enter('\nStep.');
assert(source().endsWith('[1.3.1] ')&&cm.innerText.endsWith('(Step 1) '),'Pending explicit label '+source());
enter('Conclude P(a).\nStep.Conclude as in Conclusion 1.\nQED.');
assert(source().endsWith('[1.3.2] Conclude as in [1.3.1].\nQED.'),'Explicit reference '+source());
enter('\n# Step.');
assert(source().endsWith('# Step.'),'Converted prose to a proof label');
return {source:true,notebook:true,nested:true,explicit:true,comment:true,caret:true,confirmed:true};
