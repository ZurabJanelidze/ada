// Type into both editing surfaces, including the stop that triggers a
// shortcut and a separate full stop that finishes the actual sentence.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const claim='Theory 1 (Roles).\nFormulators 1.1. a, P(), Q().\nTheorem 1.2. If P(a) then P(a).';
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
 let raw=claim+'\n',rendered=notebook?'Proof. ':'';
 function sentence(typed,stored,visible){
   type(typed);raw+=stored;rendered+=visible;
   assert(source()===raw,mode.value+' stored '+source()+' after '+typed);
   assert(shown().endsWith(rendered),mode.value+' rendered '+shown()+' after '+typed);
   assert((notebook?getSelection().focusOffset:view.state.selection.main.head)===(notebook?shown():source()).length,
     'Caret moved while typing '+typed)
 }
 sentence('Step.assume P(a). ','[1.2.1] Assume P(a). ','(Assumption 1) Assume P(a). ');
 sentence('Assume Q(a) Step.. ','Assume Q(a) [1.2.2]. ','Assume Q(a) (Assumption 2). ');
 sentence('Step.conclude as in Assumption 1. ','[1.2.3] Conclude as in [1.2.1]. ','(Conclusion 1) Conclude as in Assumption 1. ');
 sentence('Conclude as in Conclusion 1. ','Conclude as in [1.2.3]. ','Conclude as in Conclusion 1. ');
 sentence('We have shown that if Q(a) then P(a) Step.. ','We have shown that if Q(a) then P(a) [1.2.5]. ','We have shown that if Q(a) then P(a) (Conclusion 2). ');
 sentence('Step.conclude as in Conclusion 2. ','[1.2.6] Conclude as in [1.2.5]. ','(Conclusion 3) Conclude as in Conclusion 2. ');
 sentence('Conclude as in Assumption 1 Step.. ','Conclude as in [1.2.1] [1.2.7]. ','Conclude as in Assumption 1 (Conclusion 4). ');
 sentence('Step.we have shown that if P(a) then P(a). QED.','[1.2.8] We have shown that if P(a) then P(a). QED.','(Conclusion 5) We have shown that if P(a) then P(a). QED.');
 q('#run').click();await until(idle,30000);
 await until(()=>q(notebook?'.nbVerdict[data-state="confirmed"]':'#editor .proofBadge[data-state="confirmed"]'),10000);
 assert(source()===raw,'Checking changed the proof')
}
return {nested:true,roleCounts:true,capitalization:true,leading:true,trailing:true,citations:true,confirmed:true}
