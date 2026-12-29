// Parallelism belongs to this device, independently of the manuscript.
function parallelSearchCount(){
 return $('#parallelSearches')?.valueAsNumber||1
}
function sameProofSearchCount(){
 return $('#sameProofSearches')?.valueAsNumber||1
}
// A blank choice follows the default captured for this request. An assignment
// stays with its numbered stream when the batch split moves.
function streamEngine(lane,fallback=selectedSearchEngine()){
 return $('#streamEngine'+lane)?.value||fallback
}
function streamEngineControl(){
 const key='ada-proof-editor-stream-engines',box=el('div'),title=el('div','','Engines by stream');
 box.id='streamEngines';box.setAttribute('role','group');
 title.id='streamEngineTitle';box.setAttribute('aria-labelledby',title.id);
 const note=el('small');note.id='streamEngineHelp';
 box.append(title,note);
 let saved=[];
 try{
   const values=JSON.parse(localStorage.getItem(key));
   if(Array.isArray(values))saved=values
 }catch{}
 for(let i=1;i<=8;i++){
   const row=el('label'),number=el('b','',String(i)),picker=el('select');
   picker.id=row.htmlFor='streamEngine'+i;
   picker.setAttribute('aria-label','Engine for stream '+i);
   picker.setAttribute('aria-describedby',note.id);picker.autocomplete='off';
   picker.add(new Option('Default',''));
   for(const engine of $('#searchEngine').options)picker.add(engine.cloneNode(true));
   const preferred=Array.from(picker.options).some(o=>o.value===saved[i-1])?saved[i-1]:'';
   picker.dataset.preference=preferred;
   fitEngineToKernel(picker,preferred,'');
   picker.onchange=()=>{
     if(!picker.selectedOptions[0]||picker.selectedOptions[0].disabled){
       fitEngineToKernel(picker,picker.dataset.preference,'');return
     }
     picker.dataset.preference=picker.value;
     const choices=Array.from(box.querySelectorAll('select'),item=>item.dataset.preference);
     try{localStorage.setItem(key,JSON.stringify(choices))}catch{}
     refreshStreamEngines()
   };
   row.append(number,picker);box.append(row)
 }
 return box
}
function refreshStreamEngines(){
 const box=$('#streamEngines');
 if(!box)return;
 const count=parallelSearchCount(),main=$('#searchEngine'),choices=box.querySelectorAll('select');
 let custom=false;
 choices.forEach((picker,index)=>{
   picker.parentElement.hidden=index>=count;
   picker.disabled=main.disabled;
   if(index<count&&picker.value)custom=true
 });
 box.hidden=count===1&&!custom;
 $('#streamEngineHelp').textContent=main.disabled?'Change a running stream in the visualizer.':
   'Default follows '+main.selectedOptions[0].text+'.';
 $('label[for=searchEngine]').textContent=custom?'Default':'Engine';
 main.setAttribute('aria-label',custom?'Default proof search engine':'Proof search engine');
 const options=$('#proofOptions');
 options.title=custom?'Proof · Engines by stream':'Proof'
}
// Keep the native range semantics for keys and assistive technology.
// Both dials feed the existing live sliders, including the batch budget.
function attachSearchDial(input){
 const knob=input.closest('.lensKnob'),face=input.closest('.lensDialFace');
 const less=knob.querySelector('.lensLess'),more=knob.querySelector('.lensMore');
 const scale=knob.querySelector('.lensScale');
 const angle=135;
 let gesture;
 function paint(){
   const n=input.valueAsNumber,max=+input.max;
   const fraction=max>1?(n-1)/(max-1):0;
   knob.style.setProperty('--turn',2*angle*fraction+'deg');
   if(scale.childElementCount!==max){
     scale.replaceChildren();
     for(let i=0;i<max;i++){
       const tick=document.createElement('i');
       tick.style.transform='rotate('+(max===1?-angle:angle*(2*i/(max-1)-1))+'deg)';
       scale.append(tick)
     }
   }
   for(let i=0;i<max;i++)scale.children[i].classList.toggle('lit',i<n);
   less.disabled=input.disabled||n<=1;
   more.disabled=input.disabled||n>=max;
   input.title=input.disabled?'Increase Parallel searches to assign more workers':
     'Drag up or down, or click the arc to set the number of searches'
 }
 function set(value){
   if(input.disabled)return;
   const n=Math.min(+input.max,Math.max(+input.min,Math.round(value)));
   if(n===input.valueAsNumber)return;
   input.valueAsNumber=n;
   input.dispatchEvent(new Event('input',{bubbles:true}))
 }
 function step(delta){
   set(input.valueAsNumber+delta);
   input.dispatchEvent(new Event('change',{bubbles:true}))
 }
 less.onclick=()=>step(-1);
 more.onclick=()=>step(1);
 function move(e){
   const g=gesture;
   if(!g||e.pointerId!==g.id)return;
   if(g.arc){
     const dx=e.clientX-g.x,dy=e.clientY-g.y;
     if(Math.hypot(dx,dy)<g.size*.16)return;
     let a=Math.atan2(dx,-dy)*180/Math.PI;
     // Stay at the nearest endpoint when dragging across the bottom gap.
     if(Math.abs(a-g.last)>180)a=g.last>0?angle:-angle;
     g.last=a;
     set(1+(+input.max-1)*(angle+a)/(2*angle))
   }else{
     const dx=e.clientX-g.x,dy=g.y-e.clientY;
     set(g.start+(Math.abs(dx)>Math.abs(dy)?dx:dy)/Math.max(11,g.size*.16))
   }
 }
 input.addEventListener('pointerdown',e=>{
   if(input.disabled||e.button!==0||e.isPrimary===false||gesture)return;
   e.preventDefault();
   input.focus({preventScroll:true});
   const r=face.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const arc=Math.hypot(e.clientX-x,e.clientY-y)>r.width*.31;
   gesture={id:e.pointerId,arc,x:arc?x:e.clientX,y:arc?y:e.clientY,
     size:r.width,start:input.valueAsNumber,last:0};
   if(e.isTrusted)input.setPointerCapture(e.pointerId);
   knob.classList.add('turning');
   move(e)
 });
 input.addEventListener('pointermove',move);
 function end(e){
   if(!gesture||gesture.id!==e.pointerId)return;
   gesture=null;knob.classList.remove('turning');
   input.dispatchEvent(new Event('change',{bubbles:true}))
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])input.addEventListener(event,end);
 return paint
}
function parallelSearchControl(){
 const key='ada-proof-editor-parallel-searches',sameKey='ada-proof-editor-same-proof-searches';
 const group=el('div','parallelSearchControl'),part=el('div','sameProofControl');
 const split=el('small'),help=el('small','',
   'All streams share the batch time limit. Find proof uses every stream.');
 split.id='searchAllocation';help.id='parallelSearchHelp';
 function control(parent,title,id,output){
   const label=el('label','',title),slider=el('input'),value=el('output');
   slider.id=label.htmlFor=id;
   slider.type='range';slider.min='1';slider.max='8';slider.step='1';
   slider.setAttribute('aria-describedby',help.id);
   value.id=output;value.setAttribute('for',id);
   parent.append(label,value,slider);
   return [slider,value]
 }
 const [total,totalValue]=control(group,'Parallel searches','parallelSearches','parallelSearchValue');
 const [same,sameValue]=control(part,'On the same proof','sameProofSearches','sameProofSearchValue');
 group.append(part,split,help,streamEngineControl());
 const live=$('#lensSearches'),liveSame=$('#lensSameProof');
 const paintTotal=attachSearchDial(live),paintSame=attachSearchDial(liveSame);
 function reflect(count,focus){
   const ahead=count-focus;
   total.value=live.value=totalValue.value=$('#lensSearchValue').value=count;
   for(const slider of [same,liveSame]){
     slider.max=count;
     slider.value=focus;
     slider.disabled=count===1;
     slider.setAttribute('aria-valuetext',focus+' of '+count+' on this proof, '+ahead+' searching ahead')
   }
   sameValue.value=$('#lensSameProofValue').value=focus;
   paintTotal();paintSame();
   split.textContent=count===1?'Raise the total to split the work.':
     ahead?(focus===1?'Stream 1':'Streams 1–'+focus)+' on this proof · '+ahead+' ahead':'All '+count+' on this proof';
   refreshStreamEngines()
 }
 let count=1,focus=1;
 try{
   const saved=localStorage.getItem(key),savedFocus=localStorage.getItem(sameKey);
   if(/^[1-8]$/.test(saved))count=+saved;
   if(/^[1-8]$/.test(savedFocus))focus=Math.min(+savedFocus,count);
   else if(localStorage.getItem('ada-parallel-one-proof')==='true')focus=count
 }catch{}
 reflect(count,focus);
 function adjust({target}){
   const n=target===total||target===live?target.valueAsNumber:count;
   const k=target===same||target===liveSame?target.valueAsNumber:Math.min(focus,n);
   if(n===count&&k===focus)return;
   count=n;focus=k;
   reflect(count,focus);
   try{localStorage.setItem(key,count);localStorage.setItem(sameKey,focus)}catch{}
   changeParallelSearchCount(count,focus)
 }
 for(const slider of [total,same,live,liveSame])slider.oninput=slider.onchange=adjust;
 return group
}
// The preference applies across streams. Training is a separate Lab page.
function miloEnabled(){
 return store.miloAdvice===true&&typeof miloReady==='function'&&miloReady()
}
function refreshMiloPicker(){
 const toggle=$('#miloAdvice');
 if(!toggle)return;
 const picker=$('#searchEngine'),ready=miloReady(),enabled=miloEnabled();
 toggle.disabled=picker.disabled||!ready;
 toggle.setAttribute('aria-checked',String(enabled));
 $('#miloAdviceHelp').textContent=!ready?(
   miloState==='loading'?'Loading your Milo model…':
   miloState==='unavailable'?'Milo could not load your model. Reopen the training page to check your account.':
   miloState==='account'?'Train Milo to save a model to your ADA account.':'Train Milo here or sign in to use your saved model.'):

   picker.disabled?'You can change this setting when the current check or search finishes.':
   miloModel?.theorems?(miloModel.proofs?'Milo suggests earlier theorems and strategies.':'Milo suggests earlier theorems.')+' Tess works independently.':
   'Milo suggests strategies. Retrain Milo to add theorem suggestions. Tess works independently.';
 $('#miloTraining').textContent=ready?'Milo training ↗':'Train Milo ↗';
 const guided=enabled&&picker.value!=='tess';
 picker.classList.toggle('miloActive',guided);
 picker.title=$('#searchEngineHelp').textContent+(guided?' Milo suggestions are on.':'')
}
function miloControls(){
 if(typeof miloReady!=='function')return [];
 const toggle=button('Milo suggestions',null,()=>{
   if(toggle.disabled||!miloReady())return;
   store.miloAdvice=!miloEnabled();
   refreshMiloPicker();
   save()
 });
 toggle.id='miloAdvice';toggle.type='button';
 toggle.setAttribute('role','switch');
 toggle.setAttribute('aria-describedby','miloAdviceHelp');
 toggle.prepend(el('span','switch'));
 const note=el('div','miloOptions'),help=el('small'),link=el('a');
 help.id='miloAdviceHelp';
 link.id='miloTraining';link.href='/milo';link.target='_blank';link.rel='noopener';
 const team=el('a','','Meet the team ↗');
 team.id='proofTeam';team.href='../team.html';team.target='_blank';team.rel='noopener';
 note.append(help,link,team);
 return [toggle,note]
}

// Regroup the live controls, preserving their original listeners, keyboard
// shortcuts, checked/disabled states, and the editor's current selection.
function arrangeEditorTools(){
 const head=$('header'),source=$('#source .toolbar'),proof=$('#computeBar');
 head.id='editorHeader';
 const strip=$('.strip'),file=$('#file');
 const proofStatus=el('div','proofStatus');
 $('#openOutput').setAttribute('aria-label','Proof output');
 $('#openOutput').setAttribute('aria-describedby','checkStatus');
 proofStatus.append($('#proofTimes'),$('#openOutput'),$('#proofNavigation'));
 $('#run svg').replaceWith(icon('list-checks'));
 $('#checkEdit').setAttribute('aria-label','Check edit');
 const tools=el('div','proofActions');
 tools.append($('#computeAllProofs'),$('#run'),$('#checkEdit'),$('#stopCompute'));
 proof.append(tools,proofStatus);
 const menus=el('div','documentMenus');
 menus.append(file);
 head.querySelector('.grow').before(menus);
 const saves=el('div','documentActions');
 for(const id of ['saveTheory','workspaceSave','workspacePublish']){
   const action=$('#'+id);
   if(action)saves.append(action)
 }
 head.append(saves);
 const local=$('#saveTheory span');
 if(local)local.textContent='Save .ada';

 let opened;
 function closeGroup(focus=false){
   if(!opened)return;
   const {trigger,panel}=opened;
   opened=null;panel.hidden=true;
   trigger.setAttribute('aria-expanded','false');
   if(focus)trigger.focus({preventScroll:true})
 }
 function group(host,id,label,items,glyph){
   const panel=el('div','editorMenu'),trigger=button(label,glyph,()=>{},'toolsTrigger');
   trigger.type='button';trigger.id=id;trigger.title=label;trigger.setAttribute('aria-label',label);
   trigger.append(icon('chevron-down'));
   panel.id=id+'Panel';panel.hidden=true;
   panel.setAttribute('role','group');panel.setAttribute('aria-label',label);
   trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');
   for(const item of items){
     const node=typeof item==='string'?$('#'+item):item;
     if(node)panel.append(node)
   }
   host.append(trigger,panel);
   function toggle(keyboard){
     const same=opened?.trigger===trigger;
     closeGroup();pop.hidden=true;
     if(same)return;
     panel.hidden=false;opened={panel,trigger};
     trigger.setAttribute('aria-expanded','true');
     const rect=trigger.getBoundingClientRect();
     panel.style.left=Math.max(6,Math.min(rect.left,innerWidth-panel.offsetWidth-6))+'px';
     // Keep the menu bar available while long lists scroll below it.
     const top=rect.bottom+5;
     panel.style.top=top+'px';
     panel.style.maxHeight=(innerHeight-top-6)+'px';
     panel.scrollTop=0;
     if(keyboard)panel.querySelector('button:enabled,select:enabled')?.focus({preventScroll:true})
   }
   trigger.onclick=e=>toggle(!e.detail);
   trigger.onkeydown=e=>{
     if(e.key==='ArrowDown'){e.preventDefault();toggle(true)}
   };
   panel.onkeydown=e=>{
     // Preserve native slider and select keys, including Home and End.
     if(e.target.matches('input,select')||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
     const entries=Array.from(panel.querySelectorAll('button:enabled,input[type=range]:enabled,select:enabled,a[href]'))
       .filter(entry=>!entry.closest('[hidden]'));
     const i=entries.indexOf(document.activeElement),n=entries.length;
     e.preventDefault();
     entries[e.key==='Home'?0:e.key==='End'?n-1:(i+n+(e.key==='ArrowUp'?-1:1))%n]?.focus()
   };
   panel.addEventListener('click',e=>{
     const b=e.target.closest('button');
     if(b?.id==='axiomsFirst'){setLanguage('source');closeGroup(true)}
     else if(b?.id==='leoNotebookInk'||b&&b.getAttribute('role')!=='switch'&&!b.closest('#badgeStops'))closeGroup()
   });
   return trigger
 }
 function outside(e){
   if(opened&&!opened.trigger.contains(e.target)&&!opened.panel.contains(e.target))closeGroup()
 }
 document.addEventListener('pointerdown',outside,true);
 document.addEventListener('focusin',outside,true);
 document.addEventListener('keydown',e=>{
   if(opened&&e.key==='Escape'){e.preventDefault();e.stopPropagation();closeGroup(true)}
 },true);
 window.addEventListener('resize',()=>closeGroup());
 // The filter is available even when the current count is zero. Changing
 // the selection leaves the cursor alone until the count is clicked.
 const filters=Object.entries(proofFilters);
 function selectProofFilter(scope){
   const {caption,detail}=proofFilters[scope];
   filterMenu.querySelector('span').textContent=caption;
   filterMenu.title='Choose proof filter · '+detail;
   filterMenu.setAttribute('aria-label','Choose proof filter · '+caption+' · '+detail);
   for(const [key,{button,option}] of filters){
     button.hidden=key!==scope;
     option.setAttribute('aria-pressed',String(key===scope))
   }
 }
 const choices=filters.map(([scope,filter])=>{
   const option=button('',null,()=>{
     selectProofFilter(scope);
     closeGroup(true)
   });
   option.type='button';
   option.dataset.scope=scope;
   const label=el('span','filterCaption',filter.caption);
   label.append(el('small','',filter.detail));
   option.append(icon('check'),label,filter.button.querySelector('.badgeCount').cloneNode(true));
   filter.option=option;
   return option
 });
 const filterMenu=group(proofStatus,'proofFilterMenu','Choose proof filter',choices);
 // Keep the menu panel outside the compact navigation row.
 const picker=el('div','proofPicker');
 proofFilters.unbadged.button.before(picker);
 picker.append(filterMenu,...filters.map(([,filter])=>filter.button));
 selectProofFilter('unbadged');
 const mapper=typeof argumentMapperButton==='function'?argumentMapperButton():null;
 group(menus,'theoryMenu','Theory',['editCover',theoryComplexityControl(),'importFolder',mapper,'depGraph'],'layers');
 const strategies=button('Proof strategies…','history',openProofStrategies);
 let selectedInputs;
 const inspect=button('Show inferred inputs…','braces',()=>showInferredInputs(selectedInputs?.doc===editor.state.doc?selectedInputs.request:selectedInputRequest()));
 inspect.id='showInferredInputs';
 const proofOptions=group(menus,'proofOptions','Proof',[improveProofControl(),reviseAllProofsControl(),shorterControl(false),shorterControl(true),'deleteProofs','checkAfterSearch','autoRecheck','insertSteps',inspect,parallelSearchControl(),...miloControls(),strategies],'list-checks');
 proofOptions.addEventListener('pointerdown',()=>{
   selectedInputs={doc:editor.state.doc,request:selectedInputRequest()}
 });
 refreshMiloPicker();refreshStreamEngines();
 const language=languageControls(source);
 const reference=manuscriptAids();
 const tree=button('Expression tree…',null,()=>etOpen());
 tree.prepend(etIcon('tree'));tree.id='expressionTree';tree.type='button';
 tree.title='Edit the expression at the cursor as a tree';tree.setAttribute('aria-haspopup','dialog');
 const transcript=button('Show [ADA] transcript','braces',()=>notebook?.showSentence());
 transcript.id='nbSentenceAda';transcript.type='button';transcript.hidden=true;
 transcript.title='Show the [ADA] expression for the sentence at the Notebook cursor';
 const writer=button('Writer…','square-pen',()=>{
   openDisplaySettings();
   const picker=$('#dsLogicConvention');
   picker.focus({preventScroll:true});
   picker.scrollIntoView({block:'nearest'})
 });
 writer.id='chooseWriter';writer.type='button';writer.setAttribute('aria-haspopup','dialog');
 const rewrite=button('Rewrite with Leo','square-pen',()=>{
   if(leoArgumentInput()&&!rewrite.hidden)rewriteWithLeo()
 });
 rewrite.id='rewriteWithLeo';rewrite.type='button';
 rewrite.setAttribute('aria-keyshortcuts',leoRewriteMac?'Meta+Alt+L':'Control+Alt+L');
 rewrite.title='Apply Leo’s writing style ('+leoRewriteKeys+')';
 rewrite.append(el('kbd','',leoRewriteKeys));
 const viewMenu=group(menus,'viewMenu','View',[...language,tree,transcript,nbLeoInkControl(),labPerformanceControl(),reference.view,writer,rewrite,'displaySettings','headings',...theoryDepthControls(),axiomControl(),...badgeControls()],'settings-2');
 syncLeoRewrite();
 document.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.isComposing||rewrite.hidden||e.shiftKey||!e.altKey||
      !(leoRewriteMac?e.metaKey:e.ctrlKey)||e.getModifierState('AltGraph')||
      !(e.code==='KeyL'||e.key.toLowerCase()==='l')||
      !e.target.closest?.('#editor .cm-content,#languageView .nbType:not([data-field])'))return;
   e.preventDefault();e.stopPropagation();
   if(!e.repeat)rewrite.click()
 },true);
 // A mouse press normally ends the paragraph before the click is delivered.
 viewMenu.onmousedown=tree.onmousedown=transcript.onmousedown=rewrite.onmousedown=e=>{if(notebook?.edit)e.preventDefault()};
 const manual=button('Documentation ↗','book-open',()=>window.open(document.getElementById('library-editions')?'../manual.html':'https://ada-library.pages.dev/manual','_blank','noopener'));
 manual.id='openManual';
 group(menus,'helpMenu','Help',[reference.help,manual,'guide','examples'],'circle-help');
 const toggle=button('Symbols',null,()=>{
   strip.hidden=!strip.hidden;
   toggle.setAttribute('aria-expanded',String(!strip.hidden));
   editor?.requestMeasure()
 },'symbolToggle');
 toggle.prepend(el('b','','Ω'));toggle.id='showSymbols';toggle.title='Math symbols';
 toggle.setAttribute('aria-label','Math symbols');toggle.setAttribute('aria-expanded','false');
 strip.id='symbolBar';strip.hidden=true;toggle.setAttribute('aria-controls',strip.id);
 const grow=source.querySelector('.grow');
 grow.before(toggle,$('#formulators'),$('#expression'),$('#tokens'),$('#renderAll'));
 strip.querySelector('.sep:last-child')?.remove();
 source.after(strip);
 group(source,'exportMenu','Export',['exportPDF','exportLatex',nbNativeExportButton()],'download');
 editor?.requestMeasure()
}
queueMicrotask(arrangeEditorTools);
