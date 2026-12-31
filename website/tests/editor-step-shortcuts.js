// Run with tests/online_notebook_preview.py after building the editor.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),mode=q('#languageMode');
mode.value='source';mode.dispatchEvent(new Event('change'));
const initial=['Theory 1 (Steps).','Formulators 1.1. P(), Q(), a.','Axiom 1.2. P(a).',
 'Theorem 1.3. If (P(a) implies Q(a)) then Q(a).',
 '[1.3.1] Assume (P(a) implies Q(a)). Conclude (P(a) implies Q(a)). Conclude by [1.3.1]. [1.3.4] Then Q(a). We have shown that if (P(a) implies Q(a)) then Q(a). QED.'].join('\n');
const labelled=initial.replace('Conclude (P(a) implies Q(a)).','[1.3.2] Conclude (P(a) implies Q(a)).');
const cited=labelled.replace('by [1.3.1]','by [1.3.2]');
const finished=cited.replace('then Q(a). QED.','then Q(a) [1.3.5]. QED.');
for(const notebook of [false,true]){
 const input=q('#upload'),data=new DataTransfer();
 data.items.add(new File([initial],(notebook?'Notebook':'Source')+'.ada',{type:'text/plain'}));
 input.files=data.files;await input.onchange({target:input});await until(idle);
 const field=()=>q('.nbType');
 if(notebook){
   mode.value='notebook';mode.dispatchEvent(new Event('change'));
   const hit=()=>q('.nbHit[data-line="5"]');
   await until(()=>hit(),30000);hit().click();
   await until(()=>field()&&field()===document.activeElement);
   if(q('#nbSuggest').getAttribute('aria-checked')!=='true')q('#nbSuggest').click()
 }else view.focus();
 const text=()=>notebook?field().textContent:raw();
 const caret=()=>notebook?getSelection().focusOffset:view.state.selection.main.head;
 function select(start,length=0){
   assert(start>=0,'Unexpected manuscript '+text());
   if(notebook)getSelection().setBaseAndExtent(field().firstChild,start,field().firstChild,start+length);
   else view.dispatch({selection:{anchor:start,head:start+length}})
 }
 function type(value){
   for(const c of value){
     if(notebook)assert(document.execCommand('insertText',false,c),'Notebook lost focus');
     else view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})
   }
 }
 select(text().indexOf('Conclude (P(a) implies Q(a)).'));
 type('Step.');
 assert(raw()===labelled,mode.value+' did not insert the internal label. Got '+raw());
 assert(caret()===text().indexOf('Conclude (P(a) implies Q(a)).'),mode.value+' caret missed the command after Step.');
 const visible=notebook?text():cm.innerText;
 assert(visible.replace(/\s+/g,'').includes('(Conclusion1)Conclude(P(a)impliesQ(a)).'),'Wrong local label '+visible);
 // Replacing just the citation should leave the full stop and later step intact.
 const old=notebook?'Assumption 1':'[1.3.1]';
 const options=()=>notebook?qa('#nbSuggestions:not([hidden]) #nbOptions [role=option] span:first-child'):
                          qa('.cm-completionLabel');
 const labels=()=>options().map(n=>n.textContent.trim());
 async function choose(label){
   await until(()=>labels().includes(label),5000);
   const item=options().find(n=>n.textContent.trim()===label);
   if(notebook)item.click();
   else item.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,view:window}));
   await wait(150)
 }
 select(text().indexOf('Conclude by '+old),'Conclude by '.length+old.length);
 type('Step ');
 await wait(400);
 assert(!labels().some(s=>/^(?:Assumption|Conclusion|Argument) \d/.test(s)),mode.value+' opened the picker without “by”');
 select(caret()-5,5);
 type('Conclude by Conclusion ');
 await until(()=>labels().includes('Conclusion 1'),5000);
 assert(!labels().includes('Assumption 1')&&!labels().includes('Conclusion 2'),'Incorrect step scope '+labels());
 await choose('Conclusion 1');
 assert(raw()===cited,mode.value+' inserted the wrong citation. Got '+raw());
 const chosen=notebook?'Conclusion 1':'[1.3.2]';
 assert(caret()===text().indexOf('by '+chosen)+3+chosen.length,mode.value+' citation moved the caret');
 select(text().lastIndexOf('. QED.'));
 type(' (Con');
 await choose('(Conclusion)');
 assert(raw()===finished,mode.value+' did not insert the end label. Got '+raw());
 const shown=notebook?text():cm.innerText;
 assert(shown.replace(/\s+/g,'').includes('thenQ(a)(Conclusion3).QED.'),'Incorrect closing conclusion '+shown)
}
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state="confirmed"]'),10000);
assert(!q('.nbWarning')&&raw()===finished,'Checking changed the shortcut proof');
return {source:true,notebook:true,nested:true,scope:true,caret:true,trailing:true,confirmed:true};
