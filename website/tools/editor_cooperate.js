// A team works on one automatic request. Its members exchange recipes for
// subgoals between rounds, never a worker handle or a manuscript verdict.
// The normal editor worker retains the original request for strict replay.
function releaseTeam(pool){
 for(const slot of pool||[]){
   clearTimeout(slot.timer);
   slot.worker?.terminate();slot.worker=null
 }
}
function closeTeam(task,reuse=false){
 const team=task?.team;
 if(!team)return;
 task.team=null;
 const keep=[];
 for(const slot of team.pool){
   if(reuse&&task.batch?.focus>1&&slot.done&&!slot.failed&&!slot.skipped){
     slot.worker.onmessage=slot.worker.onerror=slot.worker.onmessageerror=null;
     keep.push(slot)
   }else releaseTeam([slot])
 }
 if(keep.length)task.batch.idleTeam=keep;
 proofLens.progress(0);
 if(reuse&&task.batch)showSearchSlots(task.batch);
 else proofLens.lanes([])
}
function liveTeam(t){
 return running===t.task&&running.team===t&&revision===running.revision&&
   importSet===running.importSet&&active===t.owner
}
function teamSeconds(t){
 return t.task.batch?batchRemaining(t.task.batch)/1000:
   t.packet.seconds-(t.started==null?0:(performance.now()-t.started)/1000)
}
// A synchronous solo engine cannot accept new work until it returns.
// Switch to a team once, retaining the time already spent on this goal.
// Subsequent changes resize the running team and preserve contributions.
function joinSoloSearch(task){
 restartLeadSearch(task,'Starting parallel searches with the remaining time…')
}
function restartLeadSearch(task,message){
 const {single,batch}=task;
 if(single){
   const used=searching?.id===task.id?(performance.now()-searching.started)/1000:0;
   if(used>=single.seconds)return;
   single.seconds-=used;
   single.priorMillis=(single.priorMillis||0)+used*1000;
   forceRequest={single}
 }else{
   if(!batchCurrent(batch)||batchExpired(batch))return;
   forceRequest={batch}
 }
 queued=true;boot();busy(true);
 summary('waiting',message)
}
function submitProofSearch(task,packet){
 const b=task.batch,single=task.single,count=b?b.focus:parallelSearchCount();
 // On replay, preserve the helper's search policy, even if stream 1
 // uses a different policy. A fresh search follows its lane assignment.
 const fallback=packet.searchEngine;
 if(b||single)task.laneEngine=packet.searchEngine=task.probeEngine??streamEngine(1,fallback);
 const eligible=b?!b.writing:single?.find&&!single.naming&&!single.automatic&&!task.proposal?.compact;
 const line=packet.searchLines?.length===1&&packet.searchLines[0];
 const claim=b?.targets[b.index]?.claim??single?.i??task.proposal?.i;
 const plan=task.layout?.plan,at=line?plan?.numbers.indexOf(line):-1;
 // The worker resolves scope from the manuscript, independently of lane
 // count, pending jobs, engine and whether another lane supplied a recipe.
 if(line&&!task.proposal?.compact&&!single?.naming&&
    (b?!b.writing:single?.find||task.proposal)){
   packet.conditionalLine=line;
   Object.assign(packet,searchScope(task.layout,claim,currentProofView()))
 }
 if(!task.local&&claim!=null)includeArgumentContext(task.layout,claim,packet);
 if(!single?.naming&&!b?.targets[b.index]?.naming){
   const writing=b?b.writing||!b.targets[b.index]:task.proposal?.compact||single&&!single.find;
   proofLens.activity(task,writing?'Checking proof':packet.replayLines?.[line]?'Checking proposed proof':'Preparing context')
 }
 if(!eligible||inPage||!packet.seconds||!(at>=0)||
    !/^\s*Prove\s+@[\d.]+\s*$/i.test(plan.lines[at])||packet.replayLines?.[line]){
   worker.postMessage(packet);
   return
 }
 if(count===1){
   task.soloSearch=true;
   worker.postMessage(packet);return
 }
 const team=task.team={task,packet,fallback,owner:active,line,at,plan,round:0,shared:new Map(),
   pool:[],prior:b?.idleTeam||[],version:0,skipped:new Set()};
 if(b)b.idleTeam=null;
 resizeTeam(team,count);
 releaseTeam(team.prior);team.prior=[]
}
function showTeamChannels(t){
 if(t.task.batch)showSearchSlots(t.task.batch);
 else proofLens.lanes(t.pool.map(slot=>({id:slot.index+1,label:'#'+(slot.index+1),engine:slot.engine,work:slot})))
}
function failTeamChannel(slot){
 slot.failed=slot.done=true;
 releaseTeam([slot]);
 proofLens.activity(slot,'Worker unavailable')
}
function startTeamChannel(t,index,engine,slot={}){
 const pool=t.pool;
 pool[index]=slot;
 slot.index=index;slot.engine=engine;
 slot.done=slot.sent=false;
 // A smaller team can grow again on this same theorem. Only a new
 // theorem releases a skipped channel for automatic assignment.
 if(t.skipped.has(index)){
   slot.skipped=slot.done=true;
   proofLens.activity(slot,'Skipped');
   return
 }
 const current=()=>liveTeam(t)&&pool[index]===slot&&!slot.failed&&!slot.skipped;
 const fail=e=>{
   e?.preventDefault?.();
   if(!current())return;
   failTeamChannel(slot);
   stepTeam(t)
 };
 try{
   slot.worker??=workerEngine();
   slot.worker.onerror=slot.worker.onmessageerror=fail;
   slot.worker.onmessage=({data:m})=>{
     if(!current())return;
     if(m.kind==='failed'||m.importError||m.expired){fail();return}
     if(m.kind==='ready'){
       clearTimeout(slot.timer);
       slot.ready=true;
       proofLens.activity(slot,'Waiting for team');
       stepTeam(t);return
     }
     if(m.id!==slot.job||slot.done)return;
     if(m.kind==='milo'){
       t.advice={...m,id:t.task.id,line:t.line};
       showMiloAdvice(t.advice);
       return
     }
     if(m.kind==='search'){
       proofLens.search(slot,m,t.task.id);
       if(m.seconds&&t.started==null){
         t.started=performance.now();
         if(t.task.batch?.preparing)batchImportProgress(t.task,false);
         searchEvent({id:t.task.id,line:t.line,seconds:teamSeconds(t)})
       }
     }
     if(m.kind==='search-sample')proofLens.sample(m.expression,index+1);
     if(m.kind!=='result')return;
     clearTimeout(slot.timer);
     slot.done=true;
     if(m.recipe?.length){
       proofLens.found(index+1);
       replayTeam(t,m,slot.engine);return
     }
     const part=m.contribution;
     if(part?.goal&&part.recipe?.length&&!t.shared.has(part.goal)&&t.shared.size<24){
       t.shared.set(part.goal,part);
       proofLens.progress(t.shared.size)
     }
     proofLens.activity(slot,'Waiting for team');
     stepTeam(t)
   };
   if(slot.ready)proofLens.activity(slot,'Waiting for team');
   else{
     proofLens.activity(slot,'Starting engine');
     slot.timer=setTimeout(fail,30000);
     slot.worker.postMessage({packed,sources,lookAhead:true})
   }
 }catch{failTeamChannel(slot)}
}
// Keep teammates, shared deductions and the goal's clock intact. A new
// slot object also prevents a late response from changing the replacement.
function changeTeamChannel(t,slot,engine){
 if(!liveTeam(t)||!slot||t.pool[slot.index]!==slot||slot.skipped||slot.failed)return;
 const index=slot.index;
 if(engine!==null){
   engine=engine||streamEngine(index+1,t.fallback);
   if(slot.engine===engine)return;
 }
 releaseTeam([slot]);
 if(engine===null){
   t.skipped.add(index);
   slot.skipped=slot.done=true;
   proofLens.activity(slot,'Skipped')
 }else{
   if(index===0)t.task.laneEngine=t.packet.searchEngine=engine;
   startTeamChannel(t,index,engine)
 }
 showTeamChannels(t);
 stepTeam(t)
}
function resizeTeam(t,count){
 if(!liveTeam(t))return;
 const pool=t.pool;
 while(pool.length>count)releaseTeam([pool.pop()]);
 while(pool.length<count){
   const index=pool.length;
   startTeamChannel(t,index,streamEngine(index+1,t.fallback),t.prior.shift())
 }
 // A mixed team first lets every engine try the entire statement. Keep
 // this pass short so helpers can still exchange checked subproofs.
 if(t.whole===undefined)t.whole=new Set(pool.map(slot=>slot.engine)).size>1;
 showTeamChannels(t);
 stepTeam(t)
}
function stepTeam(t){
 if(!liveTeam(t))return;
 const live=t.pool.filter(s=>!s.failed&&!s.skipped);
 if(!live.length&&t.pool.some(s=>s.skipped)){skipLeadSearch(t.task);return}
 if(!live.length||teamSeconds(t)<=0){replayTeam(t);return}
 if(live.some(s=>!s.ready))return;
 if(live.every(s=>s.done)){
   // Do not spend the whole allowance repeating unproductive short
   // searches. Give the last round all the remaining time.
   if(t.finish){replayTeam(t);return}
   if(t.whole)t.whole=false;
   else{
     t.finish=t.round>=1||t.shared.size===t.version;
     t.round++;t.version=t.shared.size
   }
   for(const slot of live){slot.done=false;slot.sent=false}
 }
 const {packet,plan,at,line}=t;
 const left=teamSeconds(t);
 const seconds=t.whole?Math.min(2,left*.2):
   t.finish?left:Math.min(Math.max(1,Math.min(4,left*.12)),left*.45);
 const shared=[...t.shared.values()];
 for(const slot of live){
   if(slot.sent)continue;
   slot.sent=true;
   proofLens.activity(slot,'Preparing context');
   const previous=slot.job;
   const id=slot.job='together-'+t.task.id+'-'+(t.whole?'whole':t.round)+'-'+slot.index;
   // A fresh round must roll back the old miss, even at equal budgets.
   // Full prefix on first use because checked handles belong to the main worker.
   const cut=slot.lastTask===t.task.id?at:0;
   slot.lastTask=t.task.id;
   // Bound failures that never send a start or a completion (e.g. a
   // browser discarding a worker while it loads a large inherited theory).
   slot.timer=setTimeout(()=>{
     if(liveTeam(t)&&t.pool[slot.index]===slot&&!slot.done&&slot.job===id){
       failTeamChannel(slot);stepTeam(t)
     }
   },Math.ceil(seconds*1000)+180000);
   slot.worker.postMessage({id,previous,...(!previous?{imports:importPayload}:{}),
     boolean:packet.boolean,searchEngine:slot.engine,miloModel:packet.miloModel,
     seconds,watchSearch:true,batchPartial:true,probeAt:at,
     provisionalLines:packet.provisionalLines,deferProofLines:packet.deferProofLines,
     cut,lines:plan.lines.slice(cut,at+1),numbers:plan.numbers.slice(cut,at+1),
     local:{first:at,restore:[],retain:[]},searchLines:[line],replayLines:packet.replayLines,argumentSearchLines:packet.argumentSearchLines,
     cooperate:{index:slot.index,count:t.pool.length,round:t.round,
       shared:slot.engine==='iris'||slot.engine==='tess'?[]:shared,finish:!!t.finish,whole:t.whole}})
 }
}
function replayTeam(t,winner,winnerEngine){
 if(!liveTeam(t))return;
 const {task,packet,line}=t;
 const left=Math.max(0,teamSeconds(t));
 const survivor=t.pool.find(s=>!s.skipped&&!s.failed);
 // The assigned worker lane determines the replay policy independently
 // of the optional strategy history returned with the proof.
 if(winnerEngine||survivor)task.laneEngine=packet.searchEngine=winnerEngine??survivor.engine;
 const elapsed=(task.single?.priorMillis||0)+(t.started==null?0:performance.now()-t.started);
 closeTeam(task,true);
 if(t.started!=null)searchEvent({id:task.id,line,seconds:0,findMillis:elapsed});
 task.searched=false;
 if(winner){
   packet.replayLines={...packet.replayLines,[line]:winner.recipe};
   if(winner.economy){
     const economy={...winner.economy,searchMillis:Math.round(elapsed*1000)/1000};
     task.teamResult={line,economy};
     if(economy.milo?.length&&typeof showMiloAdvice==='function')
       showMiloAdvice({id:task.id,line,picks:economy.milo,theorems:t.advice?.theorems})
   }
 }
 // If the whole goal cannot be replayed, the selected engine may still
 // try it from scratch within the remainder of the same deadline.
 packet.seconds=left;
 if(!left){
   // The final replay cannot search. Preserve the cause of any miss
   // instead of reporting that the author switched off proof search.
   packet.searchLines=[];
   task.teamTimedOut=true
 }
 proofLens.activity(task,winner?'Checking proposed proof':'Preparing context');
 worker.postMessage(packet)
}
function teamEconomy(task,rows){
 if(!task?.teamResult||task.searched)return;
 const {line,economy}=task.teamResult;
 const at=sent.plan.numbers.indexOf(line);
 if(verifiedResult(rows[at])&&rows[at].checkedSteps)
   rows[at]={...rows[at],economy}
}
