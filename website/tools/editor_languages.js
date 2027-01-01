// Read-only translations run separately from the editor. They never post
// verdicts or start a proof search.
const languageChoices=[
 ['source','Source','Source','square-pen'],
 ['notebook','Notebook','Notebook','book-open'],
 ['latex','LaTeX','LaTeX','file-text'],
 ['ada','[ADA]','Explicit [ADA] · Fitch','braces'],
 ['python','Python','Python commands','file']
];
let languageMode='source',languageJob=null,languageCache=null;
// Remember the writer's editing surface in this tab. A temporary trip to
// a translation or a source-only tool does not change that choice.
const initialView=new URLSearchParams(location.search).get('view');
let manuscriptView=['source','latex'].includes(initialView)?initialView:'notebook';
function selectLanguage(mode){
 if(mode==='source'||mode==='notebook'||mode==='latex')manuscriptView=mode;
 setLanguage(mode)
}
function openManuscriptView(){
 if(output.open)output.close();
 // A synchronous first load precedes the toolbar's setup microtask. Later
 // loads must replace the old notebook even when its mode is unchanged.
 function show(){
   try{
     if(!$('#languageMode'))throw Error('The editor toolbar did not load.');
     setLanguage(manuscriptView,true)
   }catch(error){
     document.getElementById('editorSplash')?.reveal();
     throw error
   }
 }
 if(!$('#languageMode'))queueMicrotask(show);
 else show()
}
// Both the website and local notebook start new manuscripts with
// the same on-demand writing controls. Opening a file retains its writer.
function newNotebookSettings(){
 return {enabled:true,entries:[],templateSyntax:'latex',groupedConjunction:true,writer:'leo'}
}
function newEditorDocument(){
 load({displays:newNotebookSettings()});
 if(notebook){notebook.go(0);return}
 if(latexView){latexView.code.focus();return}
 editor.focus();
 if(store.hints!==false)startCompletion(editor)
}
function badgeControls(){
 function toggle(id,label,detail){
   const b=button(label,null,null);
   b.type='button';b.id=id;b.setAttribute('role','switch');
   b.title=detail;b.append(el('span','switch'));
   return b
 }
 // The editor can suppress the marks without changing the structure report,
 // proof status, or the independent checks and warnings in the margin.
 const structure=toggle('hideStructureBadges','Hide badges',
   'Hide all badges in the editor. Checks, warnings and saved certificates stay active.');
 const key='ada-editor-hide-structure-badges';
 function showPreference(hidden){
   document.body.classList.toggle('hideStructureBadges',hidden);
   structure.setAttribute('aria-checked',String(hidden));
   editor?.requestMeasure()
 }
 let hidden=false;
 try{hidden=localStorage.getItem(key)==='true'}catch{}
 showPreference(hidden);
 structure.onclick=()=>{
   const value=structure.getAttribute('aria-checked')!=='true';
   showPreference(value);
   try{localStorage.setItem(key,String(value))}catch{}
 };
 window.addEventListener('storage',event=>{
   if(event.key===key||event.key===null)showPreference(event.newValue==='true')
 });
 return [structure]
}
function languageControls(toolbar){
 const title=toolbar.querySelector('h1'),select=el('select');
 select.id='languageMode';select.setAttribute('aria-label','Manuscript language');
 select.title='Choose Source, Notebook, LaTeX, explicit [ADA] or Python commands';
 const pane=el('section');pane.id='languageView';pane.hidden=true;pane.tabIndex=0;
 if(typeof nbOnlineTeX==='function'&&nbOnlineTeX()){
   const split=el('div');split.id='nbSplit';split.append(pane);$('#editor').after(split)
 }else $('#editor').after(pane);
 const copy=button('Copy','copy',()=>copySourceProof(languageCache?.copy||'',
   languageMode==='python'?'Copy Python proof':'Copy statement'));
 copy.id='copyLanguage';copy.disabled=true;
 const back=button('Edit source','square-pen',()=>selectLanguage('source'));
 back.id='editLanguage';back.title='Return to editable source';
 title.replaceChildren(select);
 title.after(notebookTools());
 title.after(el('span','languageReadOnly','Read only'),copy,back);
 select.onchange=()=>selectLanguage(select.value);
 return languageChoices.map(([mode,short,long,glyph])=>{
   select.add(new Option(short,mode));
   const b=button(long,glyph,()=>selectLanguage(mode),'languageOption');
   b.dataset.language=mode;b.setAttribute('aria-pressed',String(mode==='source'));
   return b
 })
}
function setLanguage(mode,refresh=false){
 const pane=$('#languageView');
 if(!pane||!editor||mode===languageMode&&!refresh)return;
 const splash=document.getElementById('editorSplash');
 if(mode==='notebook')splash?.waitForNotebook();
 else splash?.reveal();
 if(languageMode==='notebook')closeNotebook();
 if(languageMode==='latex')closeLatexView();
 resetLanguagePaint();
 languageMode=mode;
 syncLeoRewrite();
 manuscriptZoom?.sync();
 $('#languageMode').value=mode;
 for(const b of $$('.languageOption'))b.setAttribute('aria-pressed',String(b.dataset.language===mode));
 const source=$('#source');
 if(mode==='source'){
   languageJob?.terminate();languageJob=null;
   delete source.dataset.language;
   pane.hidden=true;pane.replaceChildren();
   // Source decorations were suspended while the Notebook held focus.
   editor.dispatch({effects:visualRefresh.of(visualRevision)});
   editor.requestMeasure();
   if(!dialog.open&&!output.open)editor.focus();
   return
 }
 source.dataset.language=mode;
 pane.hidden=false;pane.scrollTop=0;
 if(mode==='latex'){
   languageJob?.terminate();languageJob=null;
   openLatexView(pane);return
 }
 if(mode==='notebook'){
   languageJob?.terminate();languageJob=null;
   openNotebook(pane);return
 }
 pane.setAttribute('aria-label',mode==='ada'?'Explicit [ADA] Fitch proof':'Python commands');
 $('#copyLanguage').disabled=true;
 const doc=editor.state.doc;
 pane.replaceChildren(el('p','languageStatus','Translating the manuscript and checking its written steps…'));
 if(!doc.length){pane.firstChild.textContent='Write a theory or argument in Source first.';return}
 const result=languageTranslation(doc);
 if(result===languageCache){paintLanguage(result);return}
 const current=()=>editor.state.doc===doc&&languageMode===mode;
 result.then(cache=>{
   if(cache&&cache===languageCache&&current())paintLanguage(cache)
 },error=>{
   if(!current())return;
   const again=button('Return to source','square-pen',()=>setLanguage('source'));
   pane.replaceChildren(el('p','languageStatus',error.message),again)
 })
}

// Keep original command addresses for Fitch. A full cached translation
// can supply one proof, but a single proof cannot supply a language tab.
function languageTranslation(doc,group=null){
 const context={doc,owner:active,imports:importSet,selected:sources,boolean:active.boolean,report:lastResult};
 const focus=group?.start;
 const matches=item=>item&&Object.keys(context).every(k=>item[k]===context[k]);
 if(matches(languageCache)&&(languageCache.focus==null||languageCache.focus===focus))return languageCache;
 if(matches(languageJob)&&languageJob.focus===focus)return languageJob.result;
 languageJob?.terminate();languageCache=null;
 const job=languageJob={...context,focus};
 job.result=new Promise((resolve,reject)=>{
   let task;
   function finish(error,cache){
     task?.terminate();
     if(languageJob===job)languageJob=null;
     if(error)reject(error);else resolve(cache)
   }
   job.terminate=()=>finish();
   const fail=reason=>finish(Error(reason||'Unable to translate this draft. Check the source and try again.'));
   async function translate(){
     const meta=structure(doc).rows;
     // Keep earlier local arguments available for the same citations
     // that Confirm resolves, including within a theorem's proof.
     const priorArgument=group?.paper&&meta.some((r,i)=>i<group.start&&r.cmd==='proof'&&
       r.argumentBody?.closed&&r.argumentBody!==group&&r.root===meta[group.start].root);
     const languageGroup=group?.paper&&!priorArgument?group:null;
     if(leoArgumentInput()){
       const request=leoRequest(doc),current=()=>job===languageJob&&request.current();
       const groups=languageGroup?[languageGroup]:unreadProofs(meta);
       if(!await readRequestedProofs(meta,groups,current)||!current()){finish();return}
     }
     const plan=checkingPlan({meta,languageGroup});
     const proofContext={};
     if(group){
       const layout=localLayout(meta,plan);
       const unit=proofAtLine(layout,focus);
       if(!unit)return fail('Reopen the proof to refresh its location.');
       proofContext.deferProofLines=otherProofLines(layout,unit,plan.lines.length);
       includeArgumentContext(layout,unit.claim,proofContext)
     }
     try{task=inPage?pageEngine():workerEngine()}catch{task=pageEngine()}
     task.onerror=task.onmessageerror=()=>fail();
     task.onmessage=({data:m})=>{
       if(job!==languageJob)return;
       if(doc!==editor.state.doc||active!==job.owner||importSet!==job.imports||
          sources!==job.selected||active.boolean!==job.boolean){finish();return}
       if(m.kind==='ready'){
         try{
           task.postMessage({id:'languages',pythonReplay:true,boolean:active.boolean,seconds:0,
             searchLines:[],remembered:Array.from(proofMemory().recipes,([key,item])=>[key,item.value]),
             ...structureScanOptions(plan),...searchFilters(),searchEngine:selectedSearchEngine(),
             lines:plan.lines,numbers:plan.numbers,imports:importPayload,...proofContext})
         }catch(error){finish(error)}
         return
       }
       if(m.kind==='failed'||m.importError){fail(m.importError||m.message);return}
       if(m.kind!=='result')return;
       if(m.rows?.length!==plan.lines.length){fail();return}
       languageCache={...context,focus,meta,plan,m};
       finish(null,languageCache)
     };
     task.postMessage({packed,sources})
   }
   translate().catch(finish)
 });
 return job.result
}

// Map implicit openings and closings to the sentence that produced them.
function manuscriptCommands(meta,plan){
 const locations=[];
 for(const [i,row] of meta.entries()){
   const cell=plan.map[i];
   const place={i,at:row.line.from,text:row.line.text,label:row.stamp,name:row.name,cmd:row.cmd};
   if(!cell.block){locations[cell.at]=place;continue}
   for(const {step,at,structureStart,finish} of cell.steps){
     for(let k=structureStart;k<=(finish?.at(-1)??at);k++)locations[k]={
       i,at:step.from,text:step.raw,label:k===at&&step.stamp?'['+step.stamp+']':''
     }
   }
   if(cell.implicitClose!=null)locations[cell.implicitClose]={...place,label:''};
   if(i===cell.block.g.end&&cell.block.link!=null)locations[cell.block.link]={...place,label:''}
 }
 return locations
}
function editCommand(place){
 setLanguage('source');
 const {state}=editor,line=state.doc.line(place.i+1),effects=[];
 foldedRanges(state).between(line.from,line.from,(from,to)=>{
   if(from<line.from&&line.from<=to)effects.push(unfoldEffect.of({from,to}))
 });
 const anchor=place.at??line.from;
 effects.push(EditorView.scrollIntoView(anchor,{y:'center'}));
 editor.dispatch({selection:{anchor},effects});editor.focus()
}

// Pattern fragments share one tint. Brackets never change order or disappear
// behind a typesetting template.
function colourExpression(value,templates){
 const code=el('code','explicitExpression'),stack=[{token:'',parts:[]}];
 function finish(frame){
   if(!frame.parts.length)return;
   const template=templates?.get(frame.token);
   const fixed=template?.match(/\\(?:textcolor|color)\{(#[A-Fa-f0-9]{6}|[A-Za-z]+)\}/)?.[1];
   let hash=0;
   for(const c of frame.token)hash=(hash*31+c.codePointAt(0))|0;
   const cls=frame.token.includes('[]')?'adaPattern tone'+(Math.abs(hash)%5):'adaAtom';
   for(const part of frame.parts){
     part.className=cls;
     if(fixed&&CSS.supports('color',fixed))part.style.color='color-mix(in srgb, '+fixed+' 40%, white)'
   }
 }
 for(const [piece] of value.matchAll(/\[\]|\[|\]|:|[^\[\]:]+/g)){
   const current=stack.at(-1);
   if(piece==='[]'){current.token+='[]';code.append(el('span','adaSlot',piece))}
   else if(piece==='['){
     current.token+='[]';code.append(el('span','adaBracket level'+(stack.length%4),piece));
     stack.push({token:'',parts:[]})
   }else if(piece===']'){
     if(stack.length>1)finish(stack.pop());
     code.append(el('span','adaBracket level'+(stack.length%4),piece))
   }else if(piece===':'){code.append(el('span','adaColon',piece))}
   else{
     const leaf=el('span','',piece);current.token+=piece;current.parts.push(leaf);code.append(leaf)
   }
 }
 for(const frame of stack)finish(frame);
 return code
}
// Keep the entire proof searchable and selectable even in a book-length
// theory. Only split expressions into coloured spans as they approach the
// viewport. The plain text remains identical.
let languageObserver;
function resetLanguagePaint(){
 languageObserver?.disconnect();
 languageObserver=null
}
// A square opening a local subargument has no number of its own. The
// Notebook and [ADA] views can both point to its first numbered step.
function fitchClosureSource(rows,n){
 if(n.includes('.')){
   const parent=n.slice(0,n.lastIndexOf('.'));
   const steps=rows.find(r=>r.paragraph?.number===parent)?.paragraph.steps||rows;
   const at=steps.findIndex(s=>s.n===n);
   if(steps[at]?.argumentMarker==='open'){
     const first=steps.slice(at+1).find(s=>s.stamp||s.argumentMarker==='close');
     const label=stepDisplay(rows,first);
     return 'the subargument'+(label?' beginning at '+label:'')
   }
 }
 return displayReference(rows,'@'+n)
}
function fitchCommands(host,rows,lines,numbers,source,locations,copy,slice){
 // Match headings by checker address since inherited claims may follow
 // their proofs in the replay. [ADA] always shows the complete proof.
 const headings=new Map();
 if(source){
   const nums=displayNumbering(source);
   for(const entry of source){
     const label=nums.kind(entry);
     if(label)headings.set(String(entry.n),label)
   }
 }
 const lazy=!slice&&rows.length>240&&typeof IntersectionObserver==='function';
 if(lazy&&!languageObserver){
   languageObserver=new IntersectionObserver((entries,observer)=>{
     for(const {target,isIntersecting} of entries){
       if(!isIntersecting||!target.isConnected)continue;
       observer.unobserve(target);
       const i=target.closest('[data-source-line]')?.dataset.sourceLine;
       target.replaceWith(colourExpression(target.textContent,i?visualEnv(i-1)?.templates:null))
     }
   },{root:$('#languageView'),rootMargin:'700px 0px'})
 }
 function expression(value,templates){
   if(slice)return document.createTextNode(value);
   if(!lazy)return colourExpression(value,templates);
   const code=el('code','explicitExpression',value);
   languageObserver.observe(code);
   return code
 }
 const labels=new Map(numbers.map((n,i)=>[String(n),locations?.[i]?.label||'@'+n]));
 const cite=n=>labels.get(String(n))||'@'+n;
 const scopes=[host],maxDepth=rows.reduce((n,r)=>Math.max(n,r.depth),1);
 host.style.setProperty('--scopeWidth','min(23px,'+(32/maxDepth).toFixed(2)+'cqw)');
 const names={proof:'Proof',argument:'Argument',notation:'Formulators',axiom:'Axiom',assume:'Assume',
   definition:'Axiom-Definition',introduce:'Introduce',conclude:'Conclude',prooflink:'Proof link',qed:'QED'};
 for(let k=slice?.from??0;k<(slice?.to??rows.length);k++){
   const r=rows[k];
   const place=locations?.[k],line=lines[k],raw=place?.text?.trim()||line;
   if(line==='!end-draft'||!raw)continue;
   const number=String(numbers[k]);
   const isHeading=r.kind==='theory'||r.kind==='argument';
   const comment=isComment(raw)||r.kind==='comment';
   const depth=r.depth||0;
   scopes.length=Math.min(scopes.length,depth+1);
   while(scopes.length<=depth){
     const child=el('div','explicitScope');
     scopes.at(-1).append(child);scopes.push(child)
   }
   const row=el('div','explicitRow'),body=el('div','explicitBody');
   const address=place?.label||'@'+numbers[k];
   const ref=place?button(address,null,()=>editCommand(place),'explicitRef'):el('span','explicitRef',address);
   if(place){
     ref.title='Edit source line '+(place.i+1);
     ref.setAttribute('aria-label',ref.title+' · '+address);
     row.dataset.sourceLine=place.i+1
   }
   row.dataset.depth=depth;row.dataset.kind=r.kind;
   const claim=/^(notation|definition|introduce|lemma|theorem|corollary|proposition|conjecture|axiom)$/.test(place?.cmd);
   const kind=(claim?place.cmd:r.resultKind)||r.kind;
   const projected=headings.get(number);
   const label=projected||(claim&&kind==='introduce'?'Definition':
     names[kind]||kind.charAt(0).toUpperCase()+kind.slice(1));
   if(place&&claim){
     const score=theoryMarginScore(editor.state.doc,place.i);
     if(score)ref.append(scoreElement(score,place.i))
   }
   const missing=!line.trim()&&!comment;
   if(isHeading||comment||missing){
     row.classList.add(comment?'explicitNote':isHeading?'explicitTitle':'explicitGap');
     body.textContent=place&&tabComment.test(place.text)&&nbProseLine(place.text)?'# '+raw:raw
   }else{
     const goalEntry=r.kind==='goal'&&Number(kernelVersion)>=61&&r.value;
     const empty=r.emptyAssumption?'!':r.emptyConclusion?':':'';
     const short=el('span','explicitKind',empty||(goalEntry?'#':label+(place?.name?' ('+place.name+')':'')));
     if(empty)short.title=r.emptyAssumption?'Empty assumption block':'Empty conclusion block';
     body.append(short);
     const templates=place&&!lazy&&!slice?visualEnv(place.i)?.templates:null;
     if(r.value)body.append(expression(r.value,templates));
     else if(r.kind==='prooflink')body.append(el('span','explicitNote',line.replace(/^Proof of /,'of ').replace(/@([\d.]+)/g,(_,n)=>cite(n))));
     else if(!empty&&!['proof','qed'].includes(kind))body.append(el('span','explicitNote',raw));
     if(r.argumentClosure||r.rule||r.citation||r.uses?.length){
       const why=el('div','explicitReason');
       if(r.argumentClosure){
         const ref=source?fitchClosureSource(source,r.argumentClosure):cite(r.argumentClosure);
         why.append('Closure of '+ref);
         if(r.closureApplied)why.append(' followed by application')
       }else if(r.rule)why.append('Apply ',expression(r.rule,templates));
       else if(r.citation)why.append(r.emptyConclusion?'Citation of the empty statement':'Restate');
       if(r.inputs?.length)why.append('   ',expression(r.inputs.join('   '),templates));
       const uses=r.uses?.filter(n=>String(n)!==r.argumentClosure);
       if(uses?.length)why.append((why.textContent?'  ·  ':'')+'Uses '+uses.map(cite).join(', '));
       body.append(why)
     }
   }
   if(r.gap||missing){
     row.classList.add('explicitGap');
     const message=place&&source?proofStepMessage(source,r.message):r.message;
     body.append(el('div','explicitWarning',message||'Unfinished source'))
   }
   if(['assume','notation','axiom','definition'].includes(r.kind)&&
      !['assume','notation','axiom','definition'].includes(rows[k+1]?.kind))row.classList.add('explicitPremises');
   row.append(ref,body);scopes.at(-1).append(row);
   if(copy||slice){
     const values=Array.from(body.childNodes,n=>n.textContent);
     if(values[0]==='#'&&values[1])values.splice(0,2,'#'+values[1]);
     const text=address+'  '+values.join('  ');
     copy?.push('  '.repeat(depth)+text);
     slice?.commands.set(k,text)
   }
 }
}
function languagePythonComment({plan,m},i,loc){
 if(!loc||plan.lines[i]==='!end-draft')return;
 const r=m.rows[i],text=loc.text.trim();
 if((r.status==='idle'||r.kind==='comment')&&text)
   return (text.startsWith('#')?'':'# ')+(!plan.lines[i]&&!isComment(text)?'Unfinished · ':'')+text.replace(/[\r\n]/g,' ')
}
function paintLanguage(cache){
 const {meta,plan,m}=cache,locations=manuscriptCommands(meta,plan);
 const pane=$('#languageView'),copy=$('#copyLanguage');
 const expanded=new Set(Array.from(pane.querySelectorAll('.explicitImport[open]'),n=>n.dataset.alias));
 pane.replaceChildren();pane.scrollTop=0;
 const draft=meta.some(r=>unfinishedLine(r)||r.proofGroup?.closed===false)||m.rows.some(r=>r.gap);
 if(draft||m.pythonTheoryError&&languageMode==='python'){
   pane.append(el('p','languageStatus','Draft preview · '+(m.pythonTheoryError||'Some sentences are unfinished. Review the source before using this translation.')))
 }
 if(languageMode==='python'){
   const before=new Map();let notes=[];
   for(const [i,loc] of locations.entries()){
     if(!loc||plan.lines[i]==='!end-draft')continue;
     const r=m.rows[i];
     if(r.status==='idle'||r.kind==='comment'){
       const note=languagePythonComment(cache,i,loc);
       if(note)notes.push(note)
     }else if(notes.length){before.set(String(plan.numbers[i]),notes.join('\n'));notes=[]}
   }
   const code=(m.pythonTheory||'').replace(/^# @([\d.]+)$/gm,(s,n)=>before.has(n)?before.get(n)+'\n'+s:s)+notes.join('\n');
   cache.copy=code;
   if(code){
     const view=pythonProofView(code);
     view.setAttribute('aria-label','Python commands for the manuscript');pane.append(view)
   }else pane.append(el('p','languageStatus','No Python commands available for this draft.'))
 }else{
   const parts=[];
   for(const item of m.languageImports||[]){
     const section=el('details','explicitImport'),head=el('summary','','Inherited · '+item.title);
     section.dataset.alias=item.alias;
     section.append(head);pane.append(section);
     const content=el('div');
     section.ontoggle=()=>{
       if(section.open&&!content.childNodes.length){
         fitchCommands(content,item.rows,item.lines,item.numbers,importedSource.get(item.alias+'.'));
         section.append(content)
       }
     };
     if(expanded.has(item.alias))section.open=true
   }
   const local=el('div','explicitLocal');pane.append(local);
   fitchCommands(local,m.rows,plan.lines,plan.numbers,meta,locations,parts);
   cache.copy=parts.join('\n');copy.title='Copy local [ADA] lines including justifications'
 }
 if(languageMode==='python')copy.title='Copy all Python commands';
 copy.disabled=!cache.copy
}
