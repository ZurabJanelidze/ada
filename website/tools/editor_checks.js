// Keep actual edit positions through the debounce. Aligning identical
// unnamed theorems by their statements alone can pair the wrong proofs.
let editedRequests=new Set();
// The caret may move during the debounce. Remember a one-proof edit
// without building a verification plan on each keystroke.
const proofEdits=new WeakMap();
function checkCaretLine(state=editor.state){
 const edit=notebook?.edit;
 if(edit&&!edit.field&&notebook.doc===state.doc)return edit.key;
 return state.doc.lineAt(state.selection.main.head).number-1
}
function proofAtLine(layout,line){
 const row=layout.meta[line];
 if(!row)return;
 const g=row.paragraph;
 if(g?.attached)return layout.units.find(u=>u.claim===g.claim);
 if(g||row.argumentBody||row.cmd==='proof'||row.depth){
   const cell=layout.plan.map[line],at=cell?.block?.begin??cell?.at;
   return layout.units[layout.owner[at]]
 }
}
function trackProofFocus(update,meta){
 if(applying)return;
 const state=update.state;
 let line,group;
 update.changes.iterChangedRanges((_a,_b,from,to)=>{
   const first=state.doc.lineAt(from).number-1,last=state.doc.lineAt(to).number-1;
   const g=meta[first]?.paragraph;
   if(!g||g!==meta[last]?.paragraph||group&&g!==group)line=null;
   else if(line!==null){line=first;group=g}
 });
 if(line!=null)proofEdits.set(state.doc,line);
 cancelOtherAutoCheck(state,meta,line)
}
function cancelOtherAutoCheck(state,meta,line){
 const task=running;
 if(!task||task.manual||task.single&&!task.single.automatic||task.batch||task.proposal||
    task.plan||task.polish||task.discovery||task.shorter||task.comparison||task.pythonReplay)return;
 const rows=meta||structure(state.doc).rows;
 const group=rows[checkCaretLine(state)]?.paragraph||rows[line]?.paragraph;
 if(!group||task.focusClaim===group.claim||task.single?.i===group.claim)return;
 // Stop the old worker itself, not just its progress indicator. Do so
 // outside the current CodeMirror transaction, before the next reply.
 queueMicrotask(()=>{
   if(running!==task)return;
   boot();
   if(!queued){busy(false);setVerification()}
 })
}
function trackRequests(update,meta){
 if(applying){editedRequests.clear();return}
 trackProofFocus(update,meta);
 const doc=update.state.doc;
 editedRequests=new Set(Array.from(editedRequests,pos=>update.changes.mapPos(pos,-1)));
 update.changes.iterChangedRanges((_a,_b,from,to)=>{
   for(let i=doc.lineAt(from).number-1;i<doc.lineAt(to).number;i++){
     const row=meta[i];
     for(const step of row.steps||[row]){
       // Result-first Conclude can carry a rule hint. Record the edit
       // here and let scopeEdit select only actual search commands.
       if(step.waiting||!isSearch(step.cmd)&&!(step.cmd==='conclude'&&/\sby\s/i.test(step.line.text)))continue;
       const start=step.from??row.line.from,end=step.to??row.line.to;
       if(from<end&&(to>start||from===to&&from===start))editedRequests.add(end)
     }
   }
 })
}
// A closed local Argument has no separate statement. Replay it in its
// own scope, before the requested proof. Only the kernel's QED publishes
// a result. Independent root arguments never share a theory context.
const argumentRuns=new WeakMap();
function completeArgument(g){
 return g.closed&&!g.interrupted&&!g.steps.some(s=>s.waiting&&!s.comment)
}
function earlierArguments(layout,claim,end){
 const {meta,plan}=layout,lines=new Set(),skip=[],requests=[];
 for(const {g,begin,checks} of plan.blocks){
   const head=meta[g.argumentHead];
   if(head?.cmd!=='proof'||head.root!==meta[claim]?.root||g.end>=claim||begin>=end)continue;
   if(!completeArgument(g)||!checks.length||checks.at(-1)>=end){
     skip.push(begin);
     for(const k of checks)if(k<end)skip.push(k);
     continue
   }
   lines.add(begin);
   const prior=argumentRun(g);
   for(const k of checks){
     lines.add(k);
     if(/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[k].trimStart()))
       requests.push([String(plan.numbers[k]),prior?.steps.get(k-begin)])
   }
 }
 return {lines,skip,requests}
}
// Search lanes and the proof writer target a single goal. Prerequisite
// deductions run only inside the worker, with the same search settings.
// Prefer checked operations, which the kernel replays in the current scope.
function includeArgumentContext(layout,claim,message,context=earlierArguments(layout,claim,layout.plan.lines.length)){
 const {lines,skip,requests}=context;
 const numbers=layout.plan.numbers;
 if(skip.length||message.deferProofLines?.length){
   const deferred=new Set(message.deferProofLines);
   for(const k of lines)deferred.delete(String(numbers[k]));
   for(const k of skip)deferred.add(String(numbers[k]));
   message.deferProofLines=[...deferred]
 }
 if(requests.length&&message.searchLines?.length)
   message.argumentSearchLines=requests.map(([n])=>n);
 for(const [n,steps] of requests)if(steps&&!message.structureReplay?.[n])
   (message.replayLines??={})[n]??=steps
}
// Remember derivations, never a conclusion to inject as evidence. Capture
// these before a focused check hides the other arguments' display rows.
function argumentRun(g){
 const run=argumentRuns.get(g);
 if(run?.kernel===sources&&run.imports===importSet&&run.boolean===active.boolean)return run
}
function rememberArgumentRuns(layout,rows){
 const {plan}=layout;
 for(const {g,begin,checks} of plan.blocks){
   if(g.argumentHead==null||!verifiedResult(rows[begin])||!completeArgument(g))continue;
   const steps=new Map();
   for(const k of checks){
     const row=rows[k];
     if(verifiedResult(row)&&row.checkedSteps?.length)steps.set(k-begin,row.checkedSteps)
   }
   argumentRuns.set(g,{kernel:sources,imports:importSet,boolean:active.boolean,steps,uses:rows[begin].uses||[]})
 }
}
// Visible for search does not mean used. Invalidate a check for actual
// kernel dependencies and written references, including indirect ones.
const argumentHeadings=new WeakMap();
function argumentDependencies(layout,group,uses){
 const {meta,plan}=layout,groups=new Set();
 let headings=argumentHeadings.get(layout);
 if(!headings){
   headings=new Map();
   for(const block of plan.blocks){
     if(meta[block.g.argumentHead]?.cmd==='proof'&&block.g.closed)
       headings.set(String(plan.numbers[block.begin]),block)
   }
   // After State, the worker can attribute support to the theorem
   // established by the argument instead of its original address.
   for(const unit of layout.units)if(unit.linkedArguments?.size===1){
     const [head]=unit.linkedArguments;
     const block=headings.get(String(meta[head].n));
     if(block)headings.set(String(plan.numbers[unit.head]),block)
   }
   argumentHeadings.set(layout,headings)
 }
 if(!headings.size)return [];
 function collect(g,numbers){
   const own=plan.map[g.start]?.block;
   if(!own)return;
   const visit=n=>{
     const block=headings.get(String(n));
     if(block&&block.checks.at(-1)<own.begin&&meta[block.g.argumentHead].root===meta[group.argumentHead??group.start].root)
       groups.add(block.g);
     return '@'+n
   };
   for(const n of numbers||[])visit(n);
   for(const k of own.checks)localReferences(plan.lines[k],visit)
 }
 collect(group,uses);
 for(const g of groups)collect(g,argumentRun(g)?.uses)
 return [...groups]
}
function otherProofLines(layout,focus,end,selected,needed=earlierArguments(layout,focus.claim,end).lines){
 const lines=[];
 for(const u of layout.units){
   if(u===focus||selected?.has(u.index))continue;
   const skip=u.kind==='proof'||isSearch(u.kind)?u.at:u.body;
   for(const k of skip)if(k<end&&!needed.has(k))lines.push(String(layout.plan.numbers[k]))
 }
 return lines
}
function focusedPrefix(task,unit){
 const {plan}=task.layout;
 task.prefixEdits=new Set([unit.index,...(task.linkedClaims||[])]);
 let end=0;
 for(const i of task.prefixEdits)for(const k of task.layout.units[i].at)end=Math.max(end,k+1);
 return {...plan,lines:plan.lines.slice(0,end),numbers:plan.numbers.slice(0,end)}
}
function dispatchFocusedCheck(task,force){
 // Recheck all starts a fresh pass over the entire manuscript. Only
 // incremental checks use the caret to select a single proof.
 if(task.fullCheck||task.pythonReplay||force?.uniformOnly)return false;
 const {layout}=task;
 const unit=proofAtLine(layout,force?.argumentHead??checkCaretLine())||
   (!force&&proofAtLine(layout,proofEdits.get(editor.state.doc)));
 if(!unit)return false;
 task.focusClaim=unit.claim;
 // The first linked theorem owns the argument's steps. Other theorems
 // can cite the same argument, including a second rendering made by State.
 if(force?.argumentHead!=null){
   for(const u of layout.units)if(u!==unit&&u.linkedArguments?.has(force.argumentHead))
     (task.linkedClaims??=[]).push(u.index)
 }
 busy(true);
 const base=task.linkedClaims?null:currentBase();
 if(base&&base.worker===worker&&sent&&sent.importSet===importSet&&sent.boolean===active.boolean){
   const job=localChanges(base,layout),{diff}=job;
   if(!diff.removed.size&&!diff.statements.size&&[...diff.proofs].every(i=>i===unit.index)){
     // Dependent verdicts may change while this proof is being repaired.
     // None of those proofs is part of this check.
     job.dirty=new Set([unit.index]);
     job.includeOpen=true;
     const packet=localPacket(job);
     if(packet){
       task.local=job;
       worker.postMessage(checkPayload(task,false,packet));
       return true
     }
   }
 }
 const prefix=focusedPrefix(task,unit);
 if(!task.boolean)sendOpeningEdit(task,prefix);
 else worker.postMessage(checkPayload(task,false,prefix));
 return true
}
function requestedDeductions(plan,indices){
 return indices.filter(k=>/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[k].trimStart()))
   .map(k=>String(plan.numbers[k]))
}
// An argument can share a checking unit with a linked theorem. Confirm
// counts only the deductions the author requested in this argument.
function scopeArgumentRequest(task,force){
 const plan=task.layout.plan;
 const block=plan.blocks.find(b=>b.g.argumentHead===force.argumentHead);
 const searchLines=requestedDeductions(plan,block?.checks||[]);
 task.argumentRequest={...force,searchLines};
 if(!searchLines.length)task.seconds=0
}
function scopeFocusedCheck(task,message,plan){
 if(task.focusClaim==null)return;
 const unit=task.layout.units.find(u=>u.claim===task.focusClaim);
 const allowed=new Set(unit.at.map(k=>String(task.layout.plan.numbers[k])));
 message.searchLines=(message.searchLines||[]).filter(n=>allowed.has(n));
 if(task.argumentRequest){
   message.searchLines=task.argumentRequest.searchLines.filter(n=>allowed.has(n));
   message.retry=message.seconds>0&&message.searchLines.length>0
 }else if(task.manual&&!task.plan){
   message.searchLines=requestedDeductions(task.layout.plan,unit.at)
 }
 if(!task.local){
   const claim=task.argumentRequest?.argumentHead??unit.claim;
   const context=earlierArguments(task.layout,claim,plan.lines.length);
   message.deferProofLines=otherProofLines(task.layout,unit,plan.lines.length,task.prefixEdits,context.lines);
   for(const [n] of context.requests){
     allowed.add(n);
     const recipe=task.opening?.replays?.[n];
     if(recipe)(message.structureReplay??={})[n]=recipe
   }
   if(!task.single)includeArgumentContext(task.layout,claim,message,context)
 }
 for(const n of Object.keys(message.replayLines||{}))if(!allowed.has(n))delete message.replayLines[n];
}
// Cache just the presentation for this edit. The verifier still works
// from the last checked snapshot and its own dependency graph.
const editViews=new WeakMap();
function editProofView(doc,meta,layout){
 const base=proofRecord.base,cached=editViews.get(doc);
 if(cached?.base===base&&cached.view.layout.meta===meta)return cached.view;
 const view=projectProofView(base,layout||localLayout(meta,checkingPlan({meta})));
 editViews.set(doc,{base,view});
 return view
}
// Re-read pending generated paragraphs after an earlier gap is filled.
// Their premises can be implicit. Only the checker can release each one.
function selectPendingProofs(layout,selected){
 const saved=proofRecord?.base;
 if(!selected.size||!saved?.states.includes('dependent'))return;
 const {matches,statements,proofs}=compareLocal(saved.layout,layout);
 const affected=reach(saved.children,Array.from(selected,i=>matches.get(i)));
 for(const u of layout.units){
   const i=u.index,old=matches.get(i);
   if(!affected.has(old)||saved.states[old]!=='dependent'||saved.suspended?.has(old)||!saved.generated?.has(old)||
      statements.has(i)||proofs.has(i)||!layout.meta[u.claim].proofGroup?.closed)continue;
   selected.add(i)
 }
}
// Opening a saved file restores the dependency graph, but no worker handles.
// Use that graph to schedule checks, never to supply accepted facts. Include
// indirect uses, including those of a deleted result at its old position.
function openingPrefix(task,plan){
 const saved=proofRecord?.base;
 if(!saved||task.fullCheck||task.pythonReplay||typedTheorem||
    proofRecord.owner!==active||proofRecord.importSet!==importSet)return plan;
 const {layout}=task,{matches,statements,proofs,removed}=compareLocal(saved.layout,layout);
 const selected=new Set([...statements,...proofs]),roots=new Set(removed);
 for(const i of selected){
   if(!localStatement(layout.units[i]))return plan;
   if(matches.has(i))roots.add(matches.get(i))
 }
 if(!selected.size&&!roots.size)return plan;
 for(const i of roots)if(!localStatement(saved.layout.units[i]))return plan;
 const affected=reach(saved.children,roots);
 for(const [i,old] of matches)if(affected.has(old))selected.add(i);
 if(!selected.size)return plan;
 return proofPrefix(task,plan,selected)
}
// Check the editable transcription against exactly the same claims as its
// original command. Use the remapped positions after the command is replaced.
function transcriptionPlan(task,plan){
 const original=task.original;
 if(!task.plan||!original?.prefixEdits)return plan;
 const claims=new Set();
 for(const i of original.prefixEdits){
   const old=original.localLayout.units[i];
   claims.add(task.plan.results[old.claim])
 }
 const selected=new Set(task.layout.units.filter(u=>claims.has(u.claim)).map(u=>u.index));
 if(selected.size!==claims.size||task.plan.blocks.some(b=>!b.paragraph||!claims.has(b.result)))return plan;
 return proofPrefix(task,plan,selected)
}
function proofPrefix(task,plan,selected){
 let end=0;
 for(const i of selected)for(const k of task.layout.units[i].at)end=Math.max(end,k+1);
 // Don't split a detached proof from its theorem.
 if(task.layout.units.some(u=>u.at.some(k=>k<end)&&u.at.some(k=>k>=end)))return plan;
 task.prefixEdits=selected;
 return {...plan,lines:plan.lines.slice(0,end),numbers:plan.numbers.slice(0,end)}
}
function extendPrefix(task,m,received){
 const plan=task.layout.plan,rows=received.rows.slice();
 const scope=rows.at(-1)?.scope||0;
 while(rows.length<plan.lines.length)
   rows.push({kind:'blank',status:'idle',message:'',trace:'',value:'',scope,deferred:true});
 // A successful deduction also confirms the arguments it used. Keep
 // their checked steps for the normal verdict and Fitch projection.
 // Other arguments read to reconstruct scope still remain deferred.
 const used=new Set();
 for(const {g,begin} of plan.blocks){
   if(!task.prefixEdits.has(task.layout.owner[begin])||!verifiedResult(rows[begin]))continue;
   for(const prior of argumentDependencies(task.layout,g,rows[begin].uses)){
     const block=plan.map[prior.start].block;
     if(!verifiedResult(rows[block.begin])||!completeArgument(prior))continue;
     used.add(block.begin);
     for(const k of block.checks)used.add(k)
   }
 }
 for(const u of task.layout.units){
   if(task.prefixEdits.has(u.index))continue;
   const row=task.meta[u.claim];
   if(!proofClaim(row)&&!row.argumentBody)continue;
   for(const k of u.at)if(!used.has(k))rows[k]={kind:'blank',status:'idle',message:'',trace:'',value:'',
     scope:rows[k].scope,deferred:true}
 }
 m.localRaw={...received,rows};
 m.rows=rows.slice();m.partial=true;m.prefixEdits=task.prefixEdits;
 delete m.localRaw.pythonTheory;delete m.localRaw.pythonTheoryError;
 delete m.pythonTheory;delete m.pythonTheoryError;
 projectResult(m,plan)
}
// A proof which already passed is temporarily blocked when a prerequisite
// loses its proof. A new, unverified citation may also be Pending, but must
// never acquire a confirmation just because its prerequisites were checked.
function suspendProofDependents(view,edited,affected){
 if(!edited.size)return;
 for(const i of affected||reach(view.children,edited)){
   if(edited.has(i)){
     view.suspended?.delete(i);
     const state=view.states[i];
     if(state&&state!=='unchecked')view.states[i]='review'
   }else if(view.states[i]==='confirmed'){
     view.states[i]='dependent';
     (view.suspended??=new Set()).add(i)
   }
 }
}
function resumeProofDependents(view){
 if(!view.suspended?.size)return;
 // Keep a result pending while ANY outstanding prerequisite can reach it.
 // Walk the graph once, including indirect and shared dependencies.
 const roots=[];
 view.states.forEach((state,i)=>{
   if(state&&state!=='confirmed'&&!view.suspended.has(i))roots.push(i)
 });
 const blocked=reach(view.children,roots);
 for(const i of view.suspended){
   if(view.states[i]==='dependent'&&blocked.has(i))continue;
   if(view.states[i]==='dependent')view.states[i]='confirmed';
   view.suspended.delete(i)
 }
}
// Only the display record may retain saved verdicts from beyond the
// prefix. Placeholder rows are never premises or successful proof steps.
function keepDeferredStatuses(base,view){
 const deferred=new Set();
 for(const u of base.layout.units)if(base.raw.rows[u.head].deferred)deferred.add(u.index);
 if(!deferred.size&&!base.blocked?.size)return;
 const saved=currentProofView();
 if(!saved)return;
 for(const i of deferred)view.states[i]=saved.states[i];
 saved.children.forEach((children,i)=>{
   for(const j of children)if(deferred.has(j))view.children[i].add(j)
 });
 for(const i of saved.suspended||[]){
   if((deferred.has(i)||base.blocked?.has(i))&&view.states[i]==='dependent')
     (view.suspended??=new Set()).add(i)
 }
 resumeProofDependents(view)
}
function displayVerdicts(rows,meta){
 const view=rows.some(r=>r.deferred)&&currentProofView();
 const saved=view?savedVerdicts(view):[];
 return rows.map((r,i)=>r.deferred?saved[i]:r.verdict||
   (proofClaim(meta[i])?{state:proofState(meta[i],r),message:r.message}:undefined))
}
// Scope an ordinary edit to the search requests it actually introduced.
// Compare formal commands, so adding a sentence to an existing paragraph
// or renumbering a later proof does not turn old requests into new ones.
function scopeEdit(task,message,plan){
 if(task.fullCheck||typeof task.id!=='number'||(task.batch&&!task.checkBase))return;
 const base=task.checkBase||task.local?.base||currentBase()||proofRecord?.base;
 const next=task.layout,prior=base?.layout;
 const diff=prior&&(task.local?.diff||compareLocal(prior,next));
 const previous=new Map();
 if(prior)prior.plan.numbers.forEach((n,k)=>{
   const dest=diff.remap.get(String(n));
   if(dest!=null)previous.set(dest,k)
 });
 const requests=[],replays={};
 const cursor=editor.state.selection.main.head;
 const retry=task.retryCurrent&&editor.state.doc.lineAt(cursor).number-1;
 let last;
 for(let at=0;at<plan.lines.length;at++){
   const n=String(plan.numbers[at]),line=plan.lines[at],old=previous.get(n);
   const same=old!=null&&localReferences(prior.plan.lines[old],ref=>'@'+(diff.remap.get(ref)??ref))===line;
   if(!same&&task.verification.byIndex[at])last=task.verification.byIndex[at];
   if(!/^(?:Prove|Compute|Similarly)\b/i.test(line.trimStart()))continue;
   const item=task.verification.byIndex[at],step=task.meta[item?.index]?.steps?.[item?.sentence];
   if(task.retryCurrent&&item?.index===retry&&base.raw?.rows[old]?.status==='miss'&&
      (!step||step.from<=cursor&&cursor<=step.to)){
     requests.push(n);last=item
   }else if(same){
     // A saved badge is never evidence. Only a strict derivation in the
     // current session can be replayed, under the current assumptions.
     const row=base.raw?.rows[old];
     if(row?.checkedSteps&&verifiedResult(row))replays[n]=row.checkedSteps
   }else if(!task.plan&&!task.polish&&!task.proposal?.compact&&
            (task.proposal?step?.claim===task.proposal.i:editedRequests.has(step?.to??task.meta[item?.index]?.line.to))){
     // Typing the next sentence can supersede the UI while the worker
     // finishes. An unchanged prefix can still replay that deduction.
     if(at<message.cut&&received?.rows[at]?.checkedSteps&&
        verifiedResult(received.rows[at])){
       replays[n]=received.rows[at].checkedSteps;
       continue
     }
     requests.push(n)
   }
 }
 message.replayLines=replays;
 // Batch search is restricted to its current target by runProofBatch.
 if(task.batch)return;
 message.searchLines=requests;
 task.editedEntry=last;
 if(last)setVerification(activity(last.source))
}
// A cut is a position, not evidence that the command which moved into
// that position needs a check. Keep a real marker on its original line.
function movedVerification(previous,tr){
 if(!previous||previous.index>=tr.startState.doc.lines)return null;
 const before=tr.startState.doc.line(previous.index+1);
 const after=tr.newDoc.lineAt(tr.changes.mapPos(before.from,1));
 if(before.text!==after.text)return null;
 return activity(after.number-1,previous.phase)
}
function confirmedManuscript(){
 if(running||queued||typedTheorem||proofRecord?.owner!==active||proofRecord.importSet!==importSet)return false;
 const view=currentProofView();
 if(!view?.states.includes('confirmed')||view.states.some(s=>s&&s!=='confirmed')||
    view.context!==proofContext()||view.layout.meta.some(unfinishedLine))return false;
 if(view===proofRecord.base)return true;
 const diff=compareLocal(proofRecord.base.layout,view.layout);
 return !diff.statements.size&&!diff.proofs.size&&!diff.removed.size
}
