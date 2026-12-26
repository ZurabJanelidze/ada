// Run with tools/preview_test.py against the hosted or standalone editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),mode=q('#languageMode'),field=()=>q('.nbType');
const check=(ok,message)=>{if(!ok)throw Error(mode.value+' '+message+'\n'+source())};
const claim=['Theory 1 (Conclusions).','Formulators 1.1. a, P(), Q().','Axiom 1.2. P(a).',
 'Axiom 1.3 (Implication). For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).'].join('\n');
const cases=[
 ['P(a)','','citation'],
 ['if P(a) then P(a)','closure of ','closure of argument'],
 ['b and b = a','intro','introduction via equality'],
 ['Q(a)','app','application of inference']
];
const expected=claim+'\n'+cases.map(([goal,,rule])=>'Conclude '+goal+' by '+rule+'.').join(' ')+' QED.';
for(const notebook of [false,true]){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([claim],(notebook?'Notebook':'Source')+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 function type(text){
   for(const c of text){
     if(notebook)check(document.execCommand('insertText',false,c),'lost the Notebook caret');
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
 const options=()=>notebook?all('#nbSuggestions:not([hidden]) #nbOptions [role=option] span:first-child'):all('.cm-completionLabel');
 const find=rule=>options().find(n=>n.textContent.trim()===rule);
 for(const [goal,prefix,rule] of cases){
   type('Conclude '+goal+' by '+prefix);
   try{await until(()=>prefix?find(rule):cases.every(([,,name])=>find(name)),5000)}
   catch{check(false,'missing rule suggestions for '+goal+' among '+options().map(n=>n.textContent))}
   check(!find('closure'),'obsolete closure suggestion');
   if(notebook)find(rule).click();
   else find(rule).dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,view:window}));
   await until(()=>source().trimEnd().endsWith(' by '+rule),5000);
   type('. ')
 }
 type('QED.');
 check(source()===expected,'typing or completion rewrote a conclusion');
 q('#run').click();await until(idle,30000);
 const verdict=notebook?'.nbVerdict':'#editor .proofBadge';
 await until(()=>q(verdict+'[data-state="confirmed"],'+verdict+'[data-state="invalid"]'),20000);
 check(q(verdict+'[data-state="confirmed"]'),'proof failed '+all('.diagnostic,.nbWarning').map(n=>n.title||n.textContent));
 if(!notebook){
   const hints=all('.proofHints').map(n=>n.textContent);
   for(const [,,rule] of cases)check(hints.some(h=>h.includes(rule)),'missing checked hint '+rule+' in '+hints)
 }
 check(source()===expected,'checking changed the proof')
}
return {source:true,notebook:true,conclusionHints:cases.length,confirmed:true};
