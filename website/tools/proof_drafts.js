// A draft holds the last displayed verdicts, never proof evidence. The
// checker, exports and saves continue to use the exact current document.
function draftBadges(current,tr,rows,folds){
 if(applying||running||queued||!current.verdicts.length||
    proofRecord?.owner!==active||proofRecord.importSet!==importSet)return;
 const paper=languageMode==='notebook';
 if(paper&&!nbInput(tr)&&!notebook?.edit&&!tr.isUserEvent('undo')&&!tr.isUserEvent('redo'))return;
 if(!paper&&(languageMode!=='source'||!tr.isUserEvent('input')&&!tr.isUserEvent('delete')&&
    !tr.isUserEvent('undo')&&!tr.isUserEvent('redo')))return;
 // A paragraph can span many physical lines and nested subarguments.
 // Only hold an edit confined to the same attached proof on both sides.
 const before=tr.startState.doc,after=tr.newDoc,old=structure(before).rows;
 const offset=after.lines-before.lines;
 let group;
 tr.changes.iterChangedRanges((a,b,c,d)=>{
   const prev=old[before.lineAt(a).number-1]?.paragraph,next=rows[after.lineAt(c).number-1]?.paragraph;
   if(!prev?.attached||!next?.attached||prev.claim!==next.claim||prev.start!==next.start||
      prev.end+offset!==next.end||before.lineAt(b).number-1>prev.end||after.lineAt(d).number-1>next.end||
      group!==undefined&&group!==next)group=null;
   else group=next
 });
 if(!group||!current.verdicts[group.claim])return;
 if(!paper&&old[before.lineAt(tr.startState.selection.main.head).number-1]?.paragraph?.claim!==group.claim)return;
 const prev=current.draft;
 const draft={paper,claim:group.claim,start:group.start,end:group.end,
   prior:prev&&prev.claim!==group.claim?before:prev?.prior};
 if(!offset)return {draft,verdicts:current.verdicts,decorations:current.decorations.map(tr.changes)};
 const verdicts=moveDraftBadges(current.verdicts,group.end,offset);
 return {...theoremBadgeSet(rows,folds,verdicts,after),draft}
}
function moveDraftBadges(verdicts,end,delta){
 if(!delta||verdicts.length<=end-delta+1)return verdicts;
 const moved=verdicts.slice(0,end-delta+1);
 moved.length=end+1;
 return moved.concat(verdicts.slice(end-delta+1))
}
function insideProofDraft(draft){
 if(draft.paper!==(languageMode==='notebook'))return false;
 const line=draft.paper?notebook?.edit?.key:checkCaretLine();
 return Number.isInteger(line)&&line>=draft.start&&line<=draft.end
}
// Let a move between two fields of the same proof finish before reading
// the destination. Never run the projection in an input or blur handler.
let draftJob;
const draftUpdate=StateEffect.define();
function scheduleProofExit(){
 if(!editor)return;
 const draft=editor.state.field(theoremBadges,false)?.draft;
 if(!draft||draftJob?.draft===draft)return;
 const doc=editor.state.doc,owner=active,imports=importSet;
 const job=draftJob={draft};
 function current(){
   return draftJob===job&&active===owner&&importSet===imports&&editor.state.doc===doc&&
     editor.state.field(theoremBadges).draft===draft
 }
 function finish(){
   if(!current())return;
   draftJob=null;
   if(running||queued)return;
   if(insideProofDraft(draft)){
     // The next proof was edited before the previous idle task ran.
     // Publish only the snapshot taken between the two edits.
     if(!draft.prior)return;
     const prior=editProofView(draft.prior,structure(draft.prior).rows);
     const verdicts=moveDraftBadges(savedVerdicts(prior),draft.end,doc.lines-draft.prior.lines);
     editor.dispatch({effects:draftUpdate.of(verdicts)});
     return
   }
   const view=currentProofView();
   if(!view)return;
   showProofView(view);
   if(autoRecheckEnabled()&&!running&&!queued&&!confirmedManuscript())checkAfterEdit()
 }
 queueMicrotask(()=>{
   if(!current())return;
   if(!draft.prior&&insideProofDraft(draft)){draftJob=null;return}
   whenProofIdle(doc,current,finish)
 })
}
function draftNeedsCheck(i){
 if(!editor.state.field(theoremBadges).draft)return false;
 const view=currentProofView(),unit=view?.layout.units.find(u=>u.claim===i);
 return !!unit&&view.states[unit.index]!=='confirmed'
}

// Large papers can have thousands of lines. Compare their existing text
// indexes and traverse numeric citation edges off the input thread. Never
// send a proof request, parse the other arguments or read worker evidence.
const draftComparisons=new WeakMap(),draftTasks=new WeakMap();
function draftComparison(base,layout){
 const cached=draftComparisons.get(layout);
 if(cached?.previous===base.layout&&cached.children===base.children){
   draftComparisons.delete(layout);
   return cached.diff
 }
 return compareLocal(base.layout,layout)
}
function draftIndex({plan,units,owner,meta}){
 const rows=[];
 for(const u of units){
   const {stamp,name,cmd,waiting,depth,hidden,root}=meta[u.claim];
   rows[u.claim]={stamp,name,cmd,waiting,depth,hidden,root}
 }
 return {plan:{lines:plan.lines,numbers:plan.numbers},owner,meta:rows,
   units:units.map(({index,head,body,kind,claim})=>({index,head,body,kind,claim}))}
}
function compareDraft(doc){
 const base=proofRecord?.base;
 if(doc.lines<120||!base||proofRecord.doc===doc||editViews.get(doc)?.base===base||!leoArgumentInput())return;
 const layout=leoDisplayLayout(structure(doc).rows);
 if(!layout.paper)return;
 const {layout:previous,children}=leoDisplayBase(base,layout);
 if(draftTasks.has(layout))return draftTasks.get(layout);
 const task=new Promise(resolve=>{
   let worker,url,timeout;
   function stop(){
     clearTimeout(timeout);
     worker?.terminate();
     if(url)URL.revokeObjectURL(url);
     resolve()
   }
   const source=[theoryHeading,localReferences,localPairs,compareLocal,reach].join('\n')+
     '\nonmessage=({data:{previous,layout,children}})=>{'+
     'const diff=compareLocal(previous,layout);'+
     'if(!diff.removed.size&&!diff.statements.size&&previous.units.length===layout.units.length)'+
     'diff.affected=reach(children,diff.proofs);postMessage(diff)}';
   try{
     url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
     worker=new Worker(url);
     worker.onmessage=({data:diff})=>{
       if(proofRecord?.base===base&&doc===editor.state.doc)
         draftComparisons.set(layout,{previous,children,diff});
       stop()
     };
     worker.onerror=e=>{e.preventDefault();stop()};
     worker.onmessageerror=stop;
     timeout=setTimeout(stop,1800);
     worker.postMessage({type:'proof-draft-comparison',previous:draftIndex(previous),layout:draftIndex(layout),children})
   }catch{stop()}
 });
 draftTasks.set(layout,task);
 return task
}
function whenProofIdle(doc,current,finish){
 const idle=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:300}):setTimeout(fn,16);
 idle(()=>{
   if(!current())return;
   const task=compareDraft(doc);
   if(task)task.then(()=>idle(()=>{if(current())finish()}));
   else finish()
 })
}
function saveAfterTyping(){
 if(!editor?.state.field(theoremBadges,false)?.draft){save();return}
 const id=saveTimer,doc=editor.state.doc,owner=active;
 whenProofIdle(doc,()=>id===saveTimer&&pendingSave&&active===owner&&editor.state.doc===doc,()=>save())
}
