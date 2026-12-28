// Run with tests/online_notebook_preview.py on the built editor.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const claim='Theory 1 (Yields).\nFormulators 1.1. a, P(), Q().\nAxiom 1.2. P(a).\nAxiom 1.3 (Implication). For any x, if P(x) then Q(x).\nTheorem 1.4. Q(a).';
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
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
   if(q('#nbSuggest').getAttribute('aria-checked')!=='true')q('#nbSuggest').click();
   type('Proof. ')
 }else{
   view.focus();view.dispatch({selection:{anchor:view.state.doc.length}});type('\n')
 }
 const options=()=>notebook?qa('#nbSuggestions:not([hidden]) #nbOptions [role=option] span:first-child'):qa('.cm-completionLabel');
 const labels=()=>options().map(n=>n.textContent.trim());
 async function choose(label){
   const match=()=>options().find(node=>node.textContent.trim()===label);
   await until(match,5000);
   if(notebook)match().click();
   else match().dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,view:window}));
   await wait(120)
 }
 type(notebook?'Step.This y':'Step.This ');
 await choose(notebook?'This yields …':'This yields');
 assert(source()===claim+'\n[1.4.1] This yields ',mode.value+' lost the label or command '+source());
 type('Q(a) b');
 await choose('by');
 await choose('Axiom 1.3');
 type('. Then Q(a) by Step');
 await wait(300);
 assert(!labels().includes('Conclusion 1'),mode.value+' opened the Step picker before the space');
 type(' ');
 await choose('Conclusion 1');
 type(' ');
 await choose('and');
 await until(()=>labels().includes('Axiom 1.3'),5000);
 assert(!labels().includes('Conclusion 1'),mode.value+' offered the same hint twice');
 type('Implication. QED.');
 const proof=n=>'[1.4.'+n+'] This yields Q(a) by Axiom 1.3. Then Q(a) by [1.4.'+n+'] and Implication. QED.';
 assert(source()===claim+'\n'+proof(1),mode.value+' changed a hint '+source());
 if(notebook){
   const at=field().textContent.indexOf('(Conclusion 1)');
   getSelection().collapse(field().firstChild,at)
 }else view.dispatch({selection:{anchor:claim.length+1}});
 type('Then P(a). ');
 const expected=claim+'\nThen P(a). '+proof(2);
 assert(source()===expected,mode.value+' failed to move a step and its hint '+source());
 q('#run').click();await until(idle,30000);
 await until(()=>q(notebook?'.nbVerdict[data-state="confirmed"]':'#editor .proofBadge[data-state="confirmed"]'),10000);
 assert(source()===expected,mode.value+' checker rewrote the proof')
}
return {source:true,notebook:true,hints:true,renumbered:true,confirmed:true};
