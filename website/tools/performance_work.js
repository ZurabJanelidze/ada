// Worker occupancy and main-thread long tasks are separate elapsed-time
// measurements. Neither requires sampling timers or polling idle workers.
(()=>{
 const tracked=new WeakSet();
 const terminal=new Set(['ready','result','context','wording','extensions','failed']);
 let active=0,busyMs=0,at=performance.now(),mainMs=0,observer;
 function sample(){
   const now=performance.now();
   if(active)window.adaLabHistory?.work('busy',at,now,active);
   busyMs+=(now-at)*active;
   at=now
 }
 function record(entries){
   for(const e of entries){
     mainMs+=e.duration;
     window.adaLabHistory?.work('main',e.startTime,e.startTime+e.duration)
   }
 }
 if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
   try{
     observer=new PerformanceObserver(list=>record(list.getEntries()));
     observer.observe({type:'longtask',buffered:true})
   }catch{observer=undefined}
 }
 function track(worker,type){
   // The in-page fallback already runs on the main thread. A reused TeX
   // worker is connected only once. Do not change Worker.prototype.
   if(!worker.addEventListener||tracked.has(worker))return;
   tracked.add(worker);
   const send=worker.postMessage.bind(worker),stop=worker.terminate.bind(worker);
   let pending=0;
   function clear(){
     if(!pending)return;
     sample();active--;pending=0
   }
   worker.addEventListener('error',clear);
   worker.addEventListener('messageerror',clear);
   worker.addEventListener('message',({data})=>{
     if(!pending||!data)return;
     // Progress, samples and search transitions never end a job.
     const done=type==='proof'?terminal.has(data.kind):
       type==='tex'?data.state==='ready'||data.state==='error':
       data.result!==undefined||data.error!==undefined;
     if(!done)return;
     if(pending===1)clear();else pending--
   });
   worker.terminate=()=>{clear();stop()};
   worker.postMessage=(...args)=>{
     // A rejected transfer never became work. Count overlapping requests
     // to one worker as one active lane until its last reply arrives.
     send(...args);
     if(!pending++){sample();active++}
   }
 }
 function snapshot(){
   sample();
   if(observer)record(observer.takeRecords());
   return {busyMs,mainMs,active,cores:navigator.hardwareConcurrency||1,mainSupported:!!observer}
 }
 window.adaLabWork={track,snapshot}
})();
