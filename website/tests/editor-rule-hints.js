// Run with tools/preview_test.py on the built editor.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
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
 const names=['citation','application of inference','closure of argument','introduction via equality'];
 type('Then P(a) by ');
 await wait(450);
 assert(names.every(name=>labels().includes(name))&&!labels().includes('closure'),mode.value+' rule list '+labels());
 await choose('citation');
 type('. This yields Q(a) by app');
 await choose('application of inference');
 type(' and Implication. Then if P(a) then P(a) by closure of ');
 await choose('closure of argument');
 type('. We can let b be such that b = a by intro');
 await choose('introduction via equality');
 type('. Conclude Q(a). QED.');
 const expected=claim+'\nThen P(a) by citation. This yields Q(a) by application of inference and Implication. Then if P(a) then P(a) by closure of argument. We can let b be such that b = a by introduction via equality. Conclude Q(a). QED.';
 assert(source()===expected,mode.value+' changed the hint text '+source());
 q('#run').click();await until(idle,30000);await wait(500);
 const errors=qa('.diagnostic,.nbWarning').map(n=>n.textContent||n.title);
 assert(q(notebook?'.nbVerdict[data-state="confirmed"]':'#editor .proofBadge[data-state="confirmed"]'),mode.value+' failed '+errors);
 if(!notebook){
   const hints=qa('.proofHints').map(n=>n.textContent);
   assert(names.every(name=>hints.some(h=>h.includes(name)))&&hints.some(h=>h.includes('Axiom 1.3')),'Missing hints '+hints)
 }
 assert(source()===expected,mode.value+' checker rewrote the proof')
}
return {source:true,notebook:true,hints:4,confirmed:true};
