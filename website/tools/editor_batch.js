// Run the editor's normal heading and citation filters before checking an edit.
function proofBatchEdit(changes,event){
 return editor.state.update({changes,userEvent:event,annotations:isolateHistory.of('full')})
}
function commitProofBatch(tr){
 save();rememberDraft(active,true);
 applying=true;
 try{editor.dispatch(tr)}finally{applying=false}
 clearTimeout(autoTimer);completed.clear();typedTheorem=null;
 save();rememberDraft(active,true)
}
function resetProofOutput(){
 clearTimeout(proofRefreshTimer);
 lastResult=null;$('#copy').disabled=true;
 outputView.doc=active;outputView.imports=importSet;outputView.report=null;
 outputView.steps=[];outputView.links.clear();
 const list=$('#steps');
 list.replaceChildren();list.style.minHeight='';$('#proof').scrollTop=0
}
function stoppedProofOutput(batch){
 const report=outputView.report;
 // An interrupted recheck on the identical manuscript may retain the
 // entire previous transcript, including its Copy and disclosure controls.
 if(report?.doc===editor.state.doc&&outputView.doc===active&&outputView.imports===importSet){
   lastResult=report.result;$('#copy').disabled=false;return
 }
 const view=currentProofView();
 if(!view)return;
 const checked=batch?.checkedRows&&batchCurrent(batch)?batch.checkedRows:[];
 resetProofOutput();
 // Use the very same projected verdicts as the manuscript. An unfinished
 // command is never reported as a successful or failed search.
 editor.dispatch({effects:validate.of(checked.map((r,i)=>sourceStatus(r,i,view.layout.meta)))});
 showProofView(view,true,checked)
}
function stoppedProofEntry(box,item,line,i,state,checked,meta){
 item.id='step-'+(i+1);
 const g=line.proofGroup;
 if(state!=='confirmed'||!g?.closed||checked[i]?.verdict?.state!=='confirmed'||!checked[g.end])return;
 const details=el('details','checkedParagraph');
 details.append(el('summary','','Checked steps'));
 details.addEventListener('toggle',()=>{
   if(!details.open||details.childElementCount>1||!details.isConnected)return;
   for(let j=g.start;j<=g.end;j++)if(checked[j]?.steps)
     details.append(paragraphOutput(j,checked[j],meta[j]))
 });
 box.append(details)
}
function batchAvailable(){
 if(!editor||running||queued){blink('Wait for the current check to finish or choose Stop.');return false}
 return true
}
// Use the proof's own deductions, independently of the theorem statement.
// A known empty badge, an unassessed proof and a request are distinct.
function proofBadgeGroups(view,proofs,claims=proofs.claims.keys()){
 const units=new Map(view.layout.units.map(u=>[u.claim,u]));
 const groups=new Map();
 for(const claim of claims){
   const unit=units.get(claim);
   const request=unit&&!unitHasWrittenProof(view,unit)&&
     (wholeRequest(view.layout,unit)||isSearch(unit.kind)||view.layout.meta[claim].proofGroup?.automatic);
   const code=request?'request':(proofs.codes.get(unit?.index)??'?')+(view.generated?.has(unit?.index)?'A':'');
   if(!groups.has(code))groups.set(code,[]);
   groups.get(code).push(claim)
 }
 return [...groups].sort(([a],[b])=>proofGroupLabel(a).localeCompare(proofGroupLabel(b),'en',{numeric:true}))
}
function proofGroupLabel(code){
 if(code==='request')return 'Search requests';
 if(code==='?A')return 'Unassessed · A';
 if(code==='?')return 'Unassessed';
 return code||'No badge'
}
function proofGroupMark(code){
 const label=el('span','proofGroupMark',proofGroupLabel(code));
 if(code&&code!=='request'&&!code.startsWith('?')){
   label.classList.add('graded');
   label.title=window.ADAStructure.title(code,'Proof')
 }
 return label
}
function proofQuantity(n){
 return n+(n===1?' proof':' proofs')
}
function removeProofSelection(changes,all=false){
 // One transaction, including folded proofs, preserves the undo boundary.
 const tr=proofBatchEdit(changes,'proofs.remove');
 if(!tr.docChanged){blink('No proofs were removed. The manuscript is unchanged.');return}
 commitProofBatch(tr);
 const next=currentProofView();
 clearTimeout(proofRefreshTimer);
 localBase=checkedMemory=null;
 resetProofOutput();
 if(next){
   if(all&&!next.generated?.size&&
      !next.layout.units.some(u=>u.body.length||isSearch(u.kind)||u.kind==='proof')){
     const bare=newProofView(next.layout);
     setProofView(bare)
   }
   showProofView(currentProofView(),true);save()
 }
 setVerification();busy(false);
 return true
}
async function confirmProofDeletion(){
 if(!batchAvailable())return;
 const doc=editor.state.doc,owner=active,imports=importSet;
 const {claims,skipped}=allProofDeletions(doc);
 if(!claims.size){
   blink(skipped?'No proof can be removed without losing a statement.':'No separate proofs to delete.');return
 }
 showDialog('Delete proofs');
 const panel=el('div','proofSelection'),actions=el('div','headingActions proofActions');
 const cancel=button('Cancel',null,closeDialog);
 cancel.id='cancelDeleteProofs';
 const remove=button('Delete proofs','trash-2',null,'batchDanger');
 remove.id='confirmDeleteProofs';remove.disabled=true;
 actions.append(el('span','grow'),cancel,remove);
 body.append(panel,actions);cancel.focus();
 const current=()=>dialog.open&&panel.isConnected&&active===owner&&editor.state.doc===doc&&importSet===imports;
 function populate(){
   if(!current()){
     if(panel.isConnected)panel.textContent='The manuscript changed. Close this dialog and review it again.';
     return
   }
   const reading=liveStructure(),view=currentProofView();
   if(!view){panel.textContent='Proof readings are unavailable. Close the dialog and try Assign badges.';return}
   // A local import can be deferred or invalid. Keep these proofs in the
   // unassessed group by default, without starting a check from this dialog.
   const groups=proofBadgeGroups(view,reading?.proofs??{codes:new Map()},claims);
   const controls=el('div','proofPresets'),list=el('div'),summary=el('p');
   list.id='proofKeepList';list.setAttribute('role','group');list.setAttribute('aria-label','Proofs to keep');
   summary.id='proofDeleteSummary';summary.setAttribute('aria-live','polite');
   const boxes=new Map();
   function targets(){
     return new Set(groups.flatMap(([code,rows])=>boxes.get(code).checked?[]:rows))
   }
   function refresh(){
     const selected=targets(),requests=groups.find(([code])=>code==='request')?.[1]||[];
     const lost=requests.filter(i=>selected.has(i)).length;
     const count=selected.size-lost,kept=claims.size-requests.length-count;
     summary.textContent=proofQuantity(count)+' will be deleted. '+proofQuantity(kept)+' will be kept.'+
       (requests.length?' '+requests.length+(requests.length===1?' search request':' search requests')+
        ' will be '+(lost?'deleted.':'kept.'):'');
     summary.classList.toggle('removing',!!selected.size);
     remove.disabled=!selected.size;
     remove.textContent=lost?'Delete '+selected.size+(selected.size===1?' item':' items'):
       count?'Delete '+proofQuantity(count):'Delete proofs'
   }
   function preset(name,label,explain,keep){
     const action=button(label,null,()=>{
       for(const [code,box] of boxes)box.checked=keep(code);
       refresh()
     });
     action.id='keep'+name+'Proofs';action.title=explain;
     action.setAttribute('aria-label',explain);
     controls.append(action)
   }
   preset('All','Keep all','Keep every proof and search request',()=>true);
   preset('No','Keep none','Clear every checkbox',()=>false);
   preset('Ada','A','Keep proofs generated by Ada and search requests',code=>code==='request'||code.endsWith('A'));
   preset('Saturated','S','Keep saturated proofs, unassessed proofs and search requests',
     code=>code==='request'||code.startsWith('?')||code.startsWith('S'));
   preset('Standard','I0 or I1','Keep proofs with I0 or I1, unassessed proofs and search requests',
     code=>code==='request'||code.startsWith('?')||/I[01]A?$/.test(code));
   for(const [code,rows] of groups){
     const item=el('label'),box=el('input');
     box.type='checkbox';box.value=code;box.checked=true;box.onchange=refresh;
     boxes.set(code,box);
     item.append(box,proofGroupMark(code),el('span','proofGroupCount',String(rows.length)));
     list.append(item)
   }
   panel.replaceChildren(el('strong','','Which proofs should Ada keep?'),
     el('p','','Keep the checked groups. Ada will delete the rest.'),controls,list,summary,
     el('p','muted','Statements and inherited theories stay in place. Deleting a proof removes the sections and subsections inside it. Undo restores the whole selection.'));
   if(skipped)panel.append(el('p','muted','Excluded '+skipped+' command'+(skipped===1?'':'s')+' that could not be removed safely.'));
   refresh();
   remove.onclick=()=>{
     if(!current()||!batchAvailable()||currentProofView()!==view||liveStructure()!==reading){
       closeDialog();blink('The manuscript or its badges changed. Review the selection again.');return
     }
     const selected=targets();
     if(!selected.size)return;
     const {changes,claims:actual}=allProofDeletions(doc,selected);
     closeDialog();
     if(!changes.length||actual.size!==selected.size||[...actual].some(i=>!selected.has(i))){
       blink('The selection changed. No proofs were removed.');return
     }
     if(!removeProofSelection(changes,selected.size===claims.size&&!skipped))return;
     blink('Selection deleted. Undo restores it.')
   }
 }
 const job=typeof inheritanceJob==='undefined'?null:inheritanceJob;
 if(!liveStructure()&&job?.ready){
   panel.textContent='Reading proof badges…';
   await job.ready;
   if(!current())return
 }
 if(liveStructure()||job?.deferred||job?.failure)populate();
 else{
   panel.textContent='Reading proof badges…';
   const ready=()=>{cleanup();populate()};
   function cleanup(){
     window.removeEventListener('ada-structure-ready',ready);
     dialog.removeEventListener('close',cleanup)
   }
   window.addEventListener('ada-structure-ready',ready);
   dialog.addEventListener('close',cleanup);
   scheduleStructure(0)
 }
}
function computeAllProofs(){
 if(!batchAvailable())return;
 const doc=editor.state.doc,meta=structure(doc).rows;
 const targets=[],layout=localLayout(meta,checkingPlan({meta}));
 for(const {claim,body} of layout.units){
   const r=meta[claim];
   if(!r.proofBadge||r.depth||r.waiting||!citationBody(r).s.trim()||inlineProofStart(meta,claim)>=0)continue;
   // A separate proof or a linked Argument can be well away from its claim.
   const g=r.proofGroup;
   if(g||body.length){
     // A compact search instruction can also be expanded. Leave authored
     // deductions, comments and unfinished attempts in place.
     if(!g?.automatic||g.steps.length!==1||!g.steps[0].easy||g.steps[0].rest)continue;
     targets.push({claim,compact:true});continue
   }
   const naming=r.cmd==='introduce';
   if(!naming||namingInsertion(r))targets.push({claim,naming})
 }
 if(!targets.length){blink('No missing proofs. Existing proof steps have been kept.');return}
 let searches=0;
 for(let i=targets.length-1;i>=0;i--){
   targets[i].original=targets[i].claim;
   if(!targets[i].naming)targets[i].searchesLeft=++searches
 }
 if(!store.seconds&&searches){
   blink('Proof search is off. Set Proof search time above zero to compute proofs.');limit.focus();return
 }
 clearTimeout(autoTimer);clearTimeout(hintTimer);closeCompletion(editor);
 completed.clear();typedTheorem=null;
 const base=currentBase();
 const batch={doc,owner:active,meta,snapshot:{doc,meta,layout,states:currentProofView()?.states.slice()},revision,importSet,boolean:active.boolean,seconds:store.proofSeconds,
   focus:sameProofSearchCount(),
   defer:!store.checkAfterSearch,pending:0,
   replayBase:base?.raw?.rows.some(row=>row?.checkedSteps)?base:null,
   searchEngine:selectedSearchEngine(),targets,index:0,inserted:0};
 sent=null;received=null;checkedMemory=null;
 forceRequest={batch};queued=true;busy(true);
 summary('waiting','Preparing proof search…');
 if(!worker)boot();
 const first=targets[0];
 $('#engine').textContent=first.naming?'Preparing definition…':'Preparing search…';
 proofLens.begin({batch,meta},first.claim,meta[first.claim].n,performance.now());
 proofLens.tick(first.naming?'Preparing definition':'Preparing search','');
 if(ready&&!tokenQuery)performCheck()
}
function batchCurrent(b){
 return active===b.owner&&editor.state.doc===b.doc&&revision===b.revision&&importSet===b.importSet&&active.boolean===b.boolean
}
// Elapsed time includes preparation. The one shared work budget starts
// after the initial import check, then includes all local checks and edits.
// With search off, automatic naming alone needs no proof search budget.
let batchAlarm;
function batchRemaining(b){
 if(!b.seconds)return Infinity;
 return b.seconds*1000-(b.preparing?0:performance.now()-(b.workStarted??b.started))
}
function batchImportProgress(task,inherited){
 const b=task.batch;
 if(!b?.preparing)return;
 if(!inherited){
   b.preparing=false;
   b.workStarted=performance.now()
 }
 armBatchDeadline(task)
}
function batchExpired(b){
 if(batchRemaining(b)>0)return false;
 stopCheck('Batch time limit reached ('+limitText(b.seconds)+'). '+batchKept(b),b);
 return true
}
function batchKept(b){
 if(!b.inserted)return 'No proofs were inserted.';
 const noun=b.inserted===1?' proof':' proofs';
 return b.pending?'Kept '+b.inserted+noun+' ('+b.pending+' unchecked).':
   'Kept '+b.inserted+' checked'+noun+'.'
}
function finishDeferredBatch(b){
 busy(false);setVerification();
 const view=currentProofView();
 if(b.inserted)rememberDraft(active,true);
 if(view)showAwaitingCheck(view,batchKept(b)+(b.pending?' Click a proof status or use Recheck all.':''));
 else blink(batchKept(b))
}
function armBatchDeadline(task){
 clearTimeout(batchAlarm);
 const b=task.batch;
 if(b.preparing){
   // An inherited proof can take longer than a short search allowance.
   // Each import progress event renews this separate inactivity guard.
   batchAlarm=setTimeout(()=>{
     if(running===task)stopCheck('Inherited verification stopped after three minutes without progress.',b)
   },180000);
   return
 }
 if(!b.seconds||batchExpired(b))return;
 // Keep a backstop even while imports are loading or a worker is silent.
 batchAlarm=setTimeout(()=>{
   if(running===task)armBatchDeadline(task)
 },Math.ceil(batchRemaining(b)))
}
function changeBatchTime(seconds){
 const b=running?.batch||forceRequest?.batch;
 if(!b)return;
 b.seconds=seconds;
 if(running?.batch===b)armBatchDeadline(running)
}
function batchChange(b,target,text){
 const row=b.meta[target.claim],g=row.proofGroup;
 return target.compact||target.proposed?
   {from:b.meta[g.start].line.from,to:b.meta[g.end].line.to,insert:text}:
   {from:row.line.to,insert:'\n'+text}
}
function batchParagraph(result,start,step,meta){
 const computed=computedSteps(result);
 if(!computed)return;
 const parts=writtenProofRows(computed,result,start,step,meta);
 if(parts.length&&!parts.some(p=>/^(?:Prove|Compute|Then)\b|\.{3}$/i.test(p.text)))
   return paragraphText(parts)
}
// Send a growing prefix, ending at the proof link. The worker reuses its
// checked prefix and rolls back the temporary search when replaying the text.
function runProofBatch(b,proposal=null){
 if(!batchCurrent(b)){closeParallelSearch(b);busy(false);return}
 b.started??=performance.now();
 if(batchExpired(b))return;
 let meta=b.meta,edit=null,change;
 b.source=[];
 while(b.index<b.targets.length){
   const target=b.targets[b.index],{claim,compact,naming}=target,r=b.meta[claim];
   if(target.skipped){b.index++;proposal=null;continue}
   // Replay the candidate in place of its paragraph on a private branch.
   // The paragraph stays in the document even if the replay cannot succeed.
   change=proposal?.change||(naming?namingInsertion(r):
     compact&&!target.proposed?null:batchChange(b,target,'The proof is easy.'));
   edit=change?proofBatchEdit(change,'input.batchProofs'):null;
   const rows=edit?structure(edit.newDoc).rows:b.meta;
   const g=rows[claim]?.proofGroup;
   if(g?.closed){
     meta=rows.slice(0,g.end+1);
     for(let j=g.start;j<=g.end;j++)b.source[j]=claim;
     break
   }
   b.index++;proposal=null
 }
 const target=b.targets[b.index];
 if(!target)closeParallelSearch(b);
 if(!target&&b.defer)return finishDeferredBatch(b);
 b.writing=!!(proposal||target?.naming);
 b.label=target?currentNums().stamp(b.meta[target.claim]):'';
 b.message=!target?'Finishing proof checks…':
   (target.naming?'Proving ':b.writing?'Checking the written proof of ':'Searching for a proof of ')+
   currentNums().text(resultLabel(b.meta[target.claim]))+'…';
 running={id:++seq,revision,meta,boolean:b.boolean,importSet,seconds:b.seconds,manual:false,
   batch:b,checkBase:b.replayBase,prior:b.meta,edit,change,proposalValue:proposal?.value};
 busy(true);
 if(target&&findingProof(running)){
   $('#engine').textContent=target.naming?'Proving definition…':'Searching…';
   proofLens.begin(running,target.claim,b.label,b.started)
 }
 summary('waiting',b.message);
 const plan=checkingPlan(running);
 running.layout=localLayout(meta,plan);
 const packet=checkPayload(running,false,plan);
 // Never launch an earlier search while reading the prefix, or run a
 // second search while checking written steps. Strict replay is allowed.
 packet.searchLines=[];
 if(target){
   packet.batchPartial=true;
   // The proof counter only needs the current link. Earlier claims are
   // already included in b.index, even when a prior search was unsuccessful.
   packet.proofGroups=packet.proofGroups.slice(-1);
   if(!b.writing)for(const at of packet.proofGroups[0][0]){
     if(/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[at].trimStart()))
       packet.searchLines.push(String(plan.numbers[at]))
   }
 }
 const task=running;
 if(b.preparing===undefined)b.preparing=!!task.inheritedTotal;
 armBatchDeadline(task);
 if(running!==task)return;
 packet.seconds=b.seconds?Math.max(0,batchRemaining(b)/1000):0;
 // The lead gets the entire remaining wall budget. A proposed recipe
 // is replayed on a private branch before search. If replay fails,
 // searchLines stays enabled so ADA tries the goal from scratch.
 if(target?.candidate&&packet.searchLines.length===1){
   const {recipe,economy,engine}=target.candidate;
   packet.replayLines={...packet.replayLines,[packet.searchLines[0]]:recipe};
   task.probeEngine=engine;
   task.probeEconomy=economy;
   if(target.candidate.advice)showMiloAdvice({...target.candidate.advice,id:task.id});
   target.candidate=null
 }
 if(target)syncParallelSearch(b);
 submitProofSearch(task,packet)
}
function commitBatchParagraph(b,edit,target,steps){
 // A helper can write a paragraph before the lead reaches it. Credit the
 // target once, even if the lead then replaces it with a different proof.
 if(!target.naming){
   if(target.selectedSteps==null)b.selectedCount=(b.selectedCount||0)+1;
   const previous=target.selectedSteps??0;
   target.selectedSteps=steps??previous;
   b.selectedSteps=(b.selectedSteps||0)+target.selectedSteps-previous;
   proofLens.totals(b.selectedCount,0,b.selectedSteps)
 }
 if(target.proposed&&edit.newDoc.eq(b.doc))return;
 if(!b.inserted){
   save();rememberDraft(active,true);
   // The old transcript can end on a missing claim. Its positions and
   // actions no longer describe this document after the first insertion.
   resetProofOutput();
   editor.dispatch({effects:validate.of([])});
   localBase=null
 }
 // Progress, folds and selection changes can replace the editor state.
 // Apply the exact filtered changes that were checked, preserving the new
 // selection. CodeMirror's compose event joins even widely spaced edits.
 applying=true;
 try{
   editor.dispatch({changes:edit.changes,filter:false,annotations:isolateHistory.of('full'),
     userEvent:b.inserted?'input.type.compose':'input.batchProofs'})
 }finally{applying=false}
 if(!target.proposed)b.inserted++;
 b.doc=editor.state.doc;b.revision=revision;
 for(const t of b.targets){
   const pos=edit.changes.mapPos(b.meta[t.claim].line.from,-1);
   t.claim=b.doc.lineAt(pos).number-1
 }
 b.meta=structure(b.doc).rows;
}
function insertBatchProof(done,m){
 const defer=done.defer===true;
 const {batch:b,edit}=done,target=b.targets[b.index];
 commitBatchParagraph(b,edit,target,m.rows[target.claim]?.proofCost?.[0]??done.outcome?.deductions);
 if(target.proposed){target.proposed=false;b.pending--}
 // Retain just the last committed prefix for inspecting steps on Stop.
 // Temporary proposals and partial worker results never become evidence.
 b.checkedRows=b.defer?null:m.rows;
 if(defer){
   b.pending++;
   skipWrittenClock(done);
   const view=markAwaitingCheck(new Map([[target.claim,done.outcome||true]]));
   editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))});
   return
 }
 // Persist the verified prefix, including its dependency edges. An edit
 // after Stop must still invalidate any proofs that depend on it.
 clearTimeout(proofRefreshTimer);
 const view=currentProofView();
 if(view){
   const layout=m.localLayout,graph=localGraph({layout,raw:m.localRaw,display:m.rows});
   const byClaim=new Map(view.layout.units.map(u=>[u.claim,u.index]));
   const index=layout.units.map(u=>byClaim.get(u.claim));
   for(const u of layout.units){
     const i=index[u.index];
     if(i==null)continue;
     if(b.defer&&u.claim!==b.targets[b.index].claim)continue;
     // Only the final draft-aware pass can distinguish a still-missing
     // prerequisite from an error in an earlier unconfirmed paragraph.
     if(view.states[i]==='dependent'&&!verifiedResult(m.rows[u.claim]))continue;
     if(view.layout.units[i].at.length===u.at.length)
       view.states[i]=proofState(layout.meta[u.claim],m.rows[u.claim]);
     for(const child of graph.children[u.index])if(index[child]!=null)view.children[i].add(index[child])
   }
   setProofView(view);
   editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))})
 }
 save();onGeneratedProof?.()
}
function finishProofBatch(done,m){
 const b=done.batch;
 if(!batchCurrent(b)){closeParallelSearch(b);return}
 if(batchExpired(b))return;
 if(m.importError||!m.rows||m.expired){
   closeParallelSearch(b);
   const msg=m.importError||'Proof checking was interrupted.';
   setVerification();stoppedProofOutput(b);summary('dirty',msg);blink(msg);return
 }
 const target=b.targets[b.index];
 if(!target){
   // Only the complete, actual document populates the normal checker cache.
   const missing=b.targets.filter(({claim})=>proofState(b.meta[claim],m.rows[claim])!=='confirmed').length;
   // A final replay can confirm earlier pending proofs without editing
   // the manuscript. Keep those verdicts together with the written proofs.
   const previous=active.proofs;
   finishResult({...done,batch:null,prior:null},m);
   if(b.inserted&&JSON.stringify(previous)!==JSON.stringify(active.proofs))onGeneratedProof?.();
   const n=b.inserted;
   if(n)rememberDraft(active,true);
   blink(n?'Inserted '+n+(n===1?' proof.':' proofs.')+(missing?' '+missing+' still open.':'')+
     ' Undo restores the previous text.':'No new proofs were inserted.');
   return
 }
 const {claim,naming}=target,header=m.rows[claim],g=done.meta[claim].proofGroup;
 if(!b.writing&&m.pendingProof&&insertConditionalProof(done,m.pendingProof)){
   b.index++;runProofBatch(b);return
 }
 // A worker already searching when the user extends the batch still
 // has its original deadline. Retry a miss with the newly available time.
 if(!b.writing&&done.seconds<b.seconds&&m.rows[g.start]?.steps?.[0]?.result?.status==='miss'){
   runProofBatch(b);return
 }
 if(header?.verdict?.state==='confirmed'&&verifiedResult(header)){
   if(b.writing){
     if(naming||header.value===done.proposalValue)insertBatchProof(done,m)
   }else{
     const step=m.rows[g.start]?.steps?.[0];
     if(step){
       if(done.probeEconomy&&!done.searched)step.result.economy=done.probeEconomy;
       const text=batchParagraph(step.result,g.start,step.step,done.meta);
       if(text){
         const change=batchChange(b,target,text);
         if(!b.defer){runProofBatch(b,{change,value:header.value});return}
         const edit=proofBatchEdit(change,'input.batchProofs');
         if(edit.docChanged&&structure(edit.newDoc).rows[claim]?.proofGroup?.closed)
           insertBatchProof({...done,edit,defer:true,outcome:compactStrategy(m.rows[g.start])},m)
       }
     }
   }
 }
 b.index++;
 runProofBatch(b)
}
$('#computeAllProofs').onclick=computeAllProofs;
$('#deleteProofs').onclick=confirmProofDeletion;
