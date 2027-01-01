// The editor worker owns the manuscript. Other workers run on a frozen
// snapshot and can return proposed text and deductions, never proof verdicts.
function activeSearchBatch(){
 return running?.batch||(!running&&queued&&forceRequest?.batch)
}
function changeParallelSearchCount(count,focus=1){
 const batch=activeSearchBatch();
 if(!batch){
   if(running?.team)resizeTeam(running.team,count);
   else if(count>1&&running?.soloSearch)joinSoloSearch(running);
   return
 }
 batch.focus=focus;
 if(batch.started==null)return;
 // Free surplus capacity on either side before assigning new work.
 trimSearchSlots(batch,count-focus);
 if(batch.idleTeam)releaseTeam(batch.idleTeam.splice(focus===1?0:focus));
 if(running?.team)resizeTeam(running.team,focus);
 else if(focus>1&&running?.soloSearch)joinSoloSearch(running);
 if(activeSearchBatch()===batch)syncParallelSearch(batch,count)
}
function closeParallelSearch(b){
 if(b?.idleTeam){releaseTeam(b.idleTeam);b.idleTeam=null}
 if(!b?.pool)return;
 for(const slot of b.pool)retireSearchSlot(slot);
 b.pool=null;
 proofLens.lanes([])
}
function retireSearchSlot(slot){
 slot.closed=true;
 if(slot.job)slot.job.target.claimed=false;
 slot.worker?.terminate()
}
function liveSearchSlot(b,slot){
 return !slot.closed&&activeSearchBatch()===b&&batchCurrent(b)
}
// Team members occupy rows 1..focus. A probe keeps its worker and job
// when the split moves, even if its display row changes.
function probeLane(b,slot){
 return slot.id+(b.focus||1)-1
}
function showSearchSlots(b){
 const lead=running?.batch===b?running:null,team=lead?.team;
 const lanes=team?team.pool.map(slot=>({id:slot.index+1,label:b.label+' · '+(slot.index+1),
     engine:slot.engine,work:slot})):
   [{id:1,label:b.label,work:lead,engine:lead?.laneEngine??streamEngine(1,b.searchEngine)}];
 for(const slot of b.pool||[])if(slot.job)
   lanes.push({id:probeLane(b,slot),label:slot.job.label,work:slot.job,engine:slot.job.engine});
 proofLens.lanes(lanes)
}
function trimSearchSlots(b,ahead){
 const pool=b.pool??=[];
 // Don't run an independent speculative search on a goal the lead has
 // reached. A worker still loading can be reassigned without a restart.
 for(const [i,slot] of pool.entries())if(slot.job?.index<=b.index){
   if(slot.ready){
     retireSearchSlot(slot);
     pool[i]={id:slot.id}
   }else{
     slot.job.target.claimed=false;
     slot.job=null
   }
 }
 // An idle slot can be reassigned without sacrificing a live search.
 if(pool.length>ahead){
   while(pool.length>ahead){
     const idle=pool.findLastIndex(slot=>!slot.job);
     retireSearchSlot(idle<0?pool.pop():pool.splice(idle,1)[0])
   }
   pool.forEach((slot,i)=>slot.id=i+2)
 }
 return pool
}
// A cancelled probe returns to the queue. Finished proposals stay put.
function syncParallelSearch(b,count=parallelSearchCount()){
 if(!b.targets[b.index]){closeParallelSearch(b);return}
 const ahead=count-(b.focus||1),pool=trimSearchSlots(b,ahead);
 let next=b.index+1;
 for(let id=2;id<=ahead+1;id++){
   let slot=pool[id-2];
   if(slot?.closed||slot?.job)continue;
   while(next<b.targets.length&&(b.targets[next].naming||b.targets[next].claimed))next++;
   if(next===b.targets.length)break;
   if(!slot){
     slot={id};
     pool.push(slot)
   }
   const index=next++,target=b.targets[index];
   target.claimed=true;
   // Preserve the engine of an in-flight job if its display row moves.
   // Newly assigned work follows the preference for the new row.
   slot.job={index,target,label:currentNums().stamp(b.meta[target.claim]),
     engine:streamEngine(probeLane(b,slot),b.searchEngine)};
   proofLens.activity(slot.job,slot.ready?'Preparing context':'Starting engine');
   if(!slot.worker)startSearchSlot(b,slot);
   else if(slot.ready)sendSearchProbe(b,slot)
 }
 showSearchSlots(b)
}
function startSearchSlot(b,slot){
 const fail=()=>{
   if(slot.closed)return;
   retireSearchSlot(slot);
   slot.job=null;
   if(running?.batch===b){
     showSearchSlots(b);
     if(!b.warned){
       b.warned=true;
       blink('A parallel worker could not run. The main search will still try every goal.')
     }
   }
 };
 try{
   const instance=slot.worker=workerEngine();
   instance.onerror=e=>{e.preventDefault?.();fail()};
   instance.onmessageerror=fail;
   instance.onmessage=({data:m})=>{
     if(!liveSearchSlot(b,slot))return;
     if(m.kind==='failed'||m.importError){fail();return}
     if(m.kind==='ready'){
       slot.ready=true;
       if(slot.job)sendSearchProbe(b,slot);
       return
     }
     const job=slot.job;
     if(!job||m.id!==job.id)return;
     if(m.kind==='milo'){job.advice=m;return}
     if(m.kind==='search')proofLens.search(job,m);
     if(m.kind==='search-sample')proofLens.sample(m.expression,probeLane(b,slot));
     if(m.kind==='search'&&m.findMillis!=null)addProbeTime(b,m.findMillis);
     if(m.kind!=='result')return;
     if(m.recipe?.length&&job.index>b.index){
       job.target.candidate={recipe:m.recipe,economy:m.economy,engine:job.engine,advice:job.advice};
       if(m.writing)insertPendingProof(b,job,m);
       proofLens.found(probeLane(b,slot))
     }
     slot.job=null;
     syncParallelSearch(b)
   };
   instance.postMessage({packed,sources,lookAhead:true})
 }catch{fail()}
}
function addProbeTime(b,millis){
 const record=b.durations??={find:0,check:0,batch:true,started:b.started};
 record.find+=millis;
 lastProofPhases.set(b.owner,record)
}
function probeRows({doc,meta},claim,compact){
 let rows=meta;
 if(!compact){
   const insert={from:meta[claim].line.to,insert:'\nThe proof is easy.'};
   rows=structure(EditorState.create({doc}).changes(insert).apply(doc)).rows
 }
 return rows
}
// Keep the public statement of each earlier open theorem in the search
// context. Omit its attached proof until confirmed, including paragraphs
// generated with Check after search off. Never alter the manuscript plan.
function searchScope(layout,claim,view,checking){
 const provisionalLines=[],deferProofLines=[];
 const {meta,plan}=layout;
 for(const u of layout.units){
   if(u.claim>=claim)break;
   const r=meta[u.claim];
   if(r.root!==meta[claim].root||!theoremWords.has(r.cmd)||r.depth||r.waiting)continue;
   if(view?.states[u.index]==='confirmed'||checking?.has(u.index))continue;
   provisionalLines.push(String(r.n));
   if(r.proofGroup?.attached&&r.proofGroup.closed)
     for(const k of u.body)deferProofLines.push(String(plan.numbers[k]))
 }
 return {provisionalLines,deferProofLines}
}
function probePlan(b,job){
 const {meta}=b.snapshot,claim=job.target.original;
 const rows=probeRows(b.snapshot,claim,job.target.compact);
 const group=rows[claim]?.proofGroup;
 if(!group?.closed)return null;
 const plan=checkingPlan({meta:rows.slice(0,group.end+1)});
 const at=plan.map[group.start]?.steps?.[0]?.at;
 if(at==null||!/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[at].trimStart()))return null;
 // This snapshot predates the lead's edits. Execute each earlier automatic
 // introduction as a one-step proof on the helper's private branch. A bare
 // !claim only previews the declaration, leaving its symbol free to be
 // renamed in later rules. Keep the line numbers and the goal unchanged.
 for(let i=0;i<job.index;i++){
   const t=b.targets[i],r=meta[t.original];
   if(t.naming){
     const k=plan.map[t.original]?.at;
     if(r.cmd!=='introduce'||k==null||k>=at||!plan.lines[k].startsWith('Introduce !claim '))return null;
     plan.lines[k]='Introduce '+plan.lines[k].slice('Introduce !claim '.length)
   }
 }
 const packet={...searchScope(b.snapshot.layout,claim,b.snapshot),searchLines:[String(plan.numbers[at])]};
 includeArgumentContext({meta:rows,plan},claim,packet);
 return {plan,at,packet}
}
// A proposal is editable text. Only the lead can establish that it works.
// Render it against the current numbering, even when helpers finish out of
// order and earlier insertions have moved the claim and its references.
function insertPendingProof(b,job,m){
 const {target}=job,{claim,compact}=target;
 const rows=probeRows(b,claim,compact),g=rows[claim]?.proofGroup;
 if(!g?.closed||!g.automatic||g.steps.length!==1||!g.steps[0].easy)return;
 const prior=b.snapshot.layout,now=currentProofView().layout;
 const {remap}=compareLocal(prior,now);
 const result=localMove({...m.writing,kind:'prove',status:'ok',economy:m.economy},
   remap,job.number,g.steps[0].n);
 const text=batchParagraph(result,g.start,g.steps[0],rows);
 if(!text)return;
 const edit=proofBatchEdit(batchChange(b,target,text),'input.batchProofs');
 const after=structure(edit.newDoc).rows;
 if(!edit.docChanged||!after[claim]?.proofGroup?.closed)return;
 // A helper must not touch the prefix already being checked by the lead.
 const lead=running,limit=b.meta[b.targets[b.index].claim].line.to;
 if(!b.doc.slice(0,limit).eq(edit.newDoc.slice(0,limit)))return;
 const parents=conditionalParents(b.meta,claim,m.needs,remap);
 commitBatchParagraph(b,edit,target,m.economy?.selected_count);
 target.proposed=true;
 b.pending++;
 // The worker's checked prefix has not changed. Only the document length
 // and the editor's transaction for a future insertion have changed.
 // During a solo-to-team restart the new lead will read the latest draft.
 if(lead?.batch===b){
   lead.revision=revision;
   if(b.writing&&lead.change)lead.edit=proofBatchEdit(lead.change,'input.batchProofs')
 }
 const state=b.defer&&!parents.length?'unchecked':'dependent';
 const view=markAwaitingCheck(new Map([[target.claim,selectedStrategy(result)||true]]),state,parents);
 editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))});
 showProofProgress()
}
function probeSeconds(target,remaining){
 const left=target.searchesLeft;
 if(left===1)return remaining;
 return Math.min(remaining*.9,Math.max(2,2*remaining/left))
}
function sendSearchProbe(b,slot){
 const job=slot.job,remaining=batchRemaining(b)/1000;
 proofLens.activity(job,'Preparing context');
 if(remaining<=0)return;
 try{
   const probe=probePlan(b,job);
   if(probe){
     const {plan,at,packet}=probe;
     job.number=String(plan.numbers[at]);
     const previous=slot.previous;
     job.id='parallel-'+slot.id+'-'+job.index;
     // A probe can spend a bounded share on a goal. Even a miss is
     // retried by the lead without this cap when it reaches that goal.
     const seconds=probeSeconds(job.target,remaining);
     slot.worker.postMessage({id:job.id,previous,...(!previous?{imports:importPayload}:{}),
       boolean:b.boolean,searchEngine:job.engine,seconds,watchSearch:true,batchPartial:true,
       cut:0,lines:plan.lines,numbers:plan.numbers,probeAt:at,...packet});
     slot.previous=job.id;
     return
   }
 }catch{
   // A position that cannot be reconstructed is still tried on the lead.
 }
 slot.job=null;
 queueMicrotask(()=>{if(liveSearchSlot(b,slot))syncParallelSearch(b)})
}

// A control belongs to the assignment that was displayed when it was
// created. Never apply an action from a retired row to its replacement.
function changeSearchChannel(id,work,engine){
 const task=running,b=task?.batch,team=task?.team;
 if(!task||!work||task.revision!==revision||task.importSet!==importSet||
    b&&!batchCurrent(b))return;
 const probe=b?.pool?.find(slot=>slot.job===work&&probeLane(b,slot)===id);
 const member=team?.pool[id-1]===work;
 const lead=id===1&&task===work&&!team&&findingProof(task)&&!directDefinition(task);
 if(!probe&&!member&&!lead)return;
 if(engine){
   const picker=$('#streamEngine'+id);
   if(!Array.from(picker.options).some(option=>option.value===engine&&!option.disabled))return;
   picker.value=engine;picker.onchange()
 }
 if(member)return changeTeamChannel(team,work,engine);
 if(probe){
   const index=b.pool.indexOf(probe);
   retireSearchSlot(probe);
   const slot=b.pool[index]={id:probe.id};
   if(engine){
     work.target.claimed=true;
     slot.job={index:work.index,target:work.target,label:work.label,engine};
     proofLens.activity(slot.job,'Starting engine');
     startSearchSlot(b,slot);
     showSearchSlots(b)
   }else{
     // Skip this theorem throughout the current batch, including the
     // in-order pass. Next time Compute all runs it is eligible again.
     work.target.skipped=work.target.claimed=true;
     syncParallelSearch(b)
   }
   return
 }
 if(!engine)return skipLeadSearch(task);
 proofLens.activity(task,'Restarting search');
 restartLeadSearch(task,'Switching to '+proofEngineName(engine)+'…')
}
function skipLeadSearch(task){
 if(task!==running)return;
 const b=task.batch;
 if(!b){stopCheck('Search skipped. The proof remains open.');return}
 if(!batchCurrent(b)||b.writing||!b.targets[b.index])return;
 b.targets[b.index].skipped=true;
 proofLens.activity(task,'Skipping proof');
 restartLeadSearch(task,'Skipping '+b.label+'…')
}
