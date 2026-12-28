// Run with tools/preview_test.py against either editor. Require both the
// application hint and its selected target, since ordinary search can also win.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const check=(ok,message)=>{if(!ok)throw Error(mode.value+' '+message+'\n'+raw())};
const claim=['Theory 1 (Applications).','Formulators 1.1. a, b, c, d, P(), Q().',
 'Axiom 1.2. P(a) and P(b) and P(c) and P(d).','Axiom 1.3 (Implication). For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(d).'].join('\n');
function proof(name,n){
 const extra=n===5?'Conclude P(a). ':'';
 return claim+'\nThen Q(a) by application of Implication. Step: '+name+'. Conclude as in Implication. '+
   'This yields Q(b) by application of Step '+name+'. '+extra+'[1.4.'+n+'] Conclude as in Implication. '+
   'Then Q(c) by application of [1.4.'+n+']. '+
   'Step: ('+(n+3)+'). Conclude as in Implication. Then Q(d) by application of Step ('+(n+3)+'). QED.'
}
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
 function select(token,empty=false){
   const text=notebook?field().textContent:raw(),start=text.indexOf(token);
   check(start>=0,'missing '+token+' in '+text);
   const end=empty?start:start+token.length;
   if(notebook)getSelection().setBaseAndExtent(field().firstChild,start,field().firstChild,end);
   else view.dispatch({selection:{anchor:start,head:end}})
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
 async function choice(...labels){
   const match=()=>options().find(node=>labels.includes(node.textContent.trim()));
   try{await until(match,5000)}
   catch{check(false,'missing '+labels+' among '+options().map(n=>n.textContent))}
   return match()
 }
 async function choose(label){
   const item=await choice(label);
   if(notebook)item.click();
   else item.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,view:window}));
   await wait(120)
 }
 type('Then Q(a) by application of ');
 await choice('Axiom 1.3','Implication');
 type('Imp');await choose('Implication');
 type('. Step: Local rule. Conclude as in Implication. This yields Q(b) by application of Step ');
 await choose('Step Local rule');
 type('. Step.Conclude as in Implication. Then Q(c) by application of Conclusion ');
 await choose('Conclusion 4');type('. Step: (7). Conclude as in Implication. Then Q(d) by application of Step (');
 await choose('Step (7)');type('. QED.');
 check(raw()===proof('Local rule',4),'a menu changed the hint or its target');
 select('Local rule');type('Renamed inference');
 check(raw()===proof('Renamed inference',4),'a named target was left behind');
 select(notebook?'(Conclusion 4)':'[1.4.4]',true);type('Conclude P(a). ');
 const expected=proof('Renamed inference',5);
 check(raw()===expected,'the numbered target did not follow its step');
 if(notebook)check(field().textContent.includes('by application of Conclusion 5.'),'stale visible step');
 q('#run').click();await until(idle,30000);
 const verdict=notebook?'.nbVerdict':'#editor .proofBadge';
 await until(()=>q(verdict+'[data-state="confirmed"],'+verdict+'[data-state="invalid"]'),20000);
 check(q(verdict+'[data-state="confirmed"]'),all('.diagnostic,.nbWarning').map(n=>n.title||n.textContent));
 if(!notebook){
   const hints=all('.proofHints').map(n=>n.textContent);
   for(const label of ['Axiom 1.3','Step Renamed inference','Conclusion 5','Step (8)'])
     check(hints.some(h=>h.includes('application of')&&h.includes(label)),'missing '+label+' in '+hints)
 }
 check(raw()===expected,'checking modified the manuscript')
}
return {source:true,notebook:true,byName:true,byStep:true,renamed:true,renumbered:true,confirmed:true};
