// Per-draft display only. Never save timers with proof records or search inputs.
const lastProofTimes=new WeakMap(),lastProofPhases=new WeakMap();
function toolbarTime(text){
 const clock=$('#timing');
 if(clock.textContent===text)return;
 clock.replaceChildren();
 if(text){
   const prefix=document.createElement('span'),space=text.indexOf(' ')+1;
   prefix.textContent=text.slice(0,space);
   clock.append(prefix,text.slice(space))
 }
}
function elapsedClock(seconds){
 const two=n=>String(n).padStart(2,'0');
 return Math.floor(seconds/3600)+':'+two(Math.floor(seconds/60)%60)+':'+two(Math.floor(seconds)%60)
}
function timeRemaining(seconds){
 const left=Math.ceil(seconds);
 return left>=600?elapsedClock(left):left+' s'
}
function proofDuration(ms){
 if(ms>=600000)return elapsedClock(ms/1000);
 const seconds=Math.max(0,ms)/1000;
 return seconds<.01?Math.max(1,Math.round(ms))+'\u00a0ms':
    (seconds<1?seconds.toFixed(2):seconds.toFixed(1))+'\u00a0s'
}
function rememberSearchTime(owner,ms){
 lastProofTimes.set(owner,'Last '+proofDuration(ms));
 if(active===owner&&!searching)toolbarTime(lastProofTimes.get(owner))
}
// A batch retains one pair of totals. A follow-up transcription gets the
// same pair as the search that generated it. Prefix and import setup are
// charged to neither phase. They still appear in total elapsed time.
function proofPhases(task){
 return task?.batch?.durations||task?.proposal?.compact?.done?.durations||task?.durations
}
function startFindClock(task,started){
 $('#engine').textContent='Searching…';
 if(task.single)summary('waiting','Searching for a proof…');
 const group=task.batch||task;
 const record=group.durations??={find:0,check:0,batch:!!task.batch,started};
 record.findStart=started;
 lastProofPhases.set(active,record)
}
function startWrittenClock(task){
 const record=proofPhases(task);
 if(!record)return;
 record.checkStart=performance.now();
 record.checked=true
}
function skipWrittenClock(task){
 const record=proofPhases(task);
 if(!record)return;
 record.skipped=true;
 displayProofPhases(record)
}
function finishProofPhase(task,findMillis){
 const record=proofPhases(task);
 if(!record)return;
 if(record.findStart!=null){
   // Measure in the worker. On Stop there may be no closing worker event.
   record.find+=findMillis??performance.now()-record.findStart;
   record.findStart=null
 }
 if(record.checkStart!=null){
   record.check+=performance.now()-record.checkStart;
   record.checkStart=null;
   if(!record.batch&&lastProofPhases.get(active)===record)
     rememberSearchTime(active,performance.now()-record.started)
 }
}
function displayProofPhases(record){
 const pair=$('#proofTimes');
 if(pair.hidden!==!record)pair.hidden=!record;
 if(!record)return;
 const now=performance.now();
 const value=(n,start)=>proofDuration(n+(start==null?0:now-start));
 const find=value(record.find,record.findStart);
 const check=record.checked?value(record.check,record.checkStart):record.skipped?'skipped':'—';
 if($('#findTime').textContent!==find)$('#findTime').textContent=find;
 if($('#checkTime').textContent!==check)$('#checkTime').textContent=check;
 const title=(record.batch?'Batch totals including time across parallel workers':'Proof times')+' · Finding a proof and checking the written steps. Excludes preparation.';
 if(pair.title!==title)pair.title=title
}
function showElapsed(phase,started){
 const elapsed=phase?(performance.now()-started)/1000:0;
 const value=elapsed>=600?elapsedClock(elapsed):(elapsed<100?elapsed.toFixed(1):Math.floor(elapsed))+'\u00a0s';
 const text=phase?phase+' '+value:'';
 toolbarTime(text||lastProofTimes.get(active)||'');
 displayProofPhases(phase?proofPhases(running):lastProofPhases.get(active));
 const output=$('#outputTime');
 if(output.textContent!==text)output.textContent=text;
 if(phase)proofLens.tick(phase,value)
}
function startBatchClock(b,phase){
 const draw=()=>{
   showElapsed(running?.preparingImports?'Preparing':phase,b.started);
   if(b.seconds){
     const left=Math.max(0,batchRemaining(b))/1000;
     $('#timeLeft').textContent=running?.preparingImports?'Batch · '+limitText(b.seconds)+' after preparation':
       'Batch · '+timeRemaining(left)+' left'
   }
 };
 clearInterval(countdown);
 countdown=setInterval(draw,100);
 draw()
}
function startCheckClock(){
 const b=running?.batch;
 const finding=findingProof(running),definition=directDefinition(running);
 const task=running;
 task.preparingImports??=!!(finding&&task.inheritedTotal);
 if(!finding&&!task.discovery&&(b||task.single||task.manual||task.proposal?.compact||task.plan))
   proofLens.checking(task);
 if(b)return startBatchClock(b,definition?'Defining':finding?'Searching':'Checking');
 const started=performance.now();
 const phase=definition?'Defining':finding?(task.durations?'Finishing':'Preparing'):'Checking';
 if(finding)$('#engine').textContent=task.preparingImports?'Preparing proof…':
   definition?'Proving definition…':phase+' search…';
 const draw=()=>showElapsed(task.preparingImports?'Preparing':phase,started);
 clearInterval(countdown);
 countdown=setInterval(draw,100);
 draw()
}
