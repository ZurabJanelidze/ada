// The editor checks an import plan once. A worker may restore its public
// scope, but it never accepts a proof verdict supplied by a document.
const attachedAnalyses=new WeakMap(),proposedAnalyses=new WeakMap(),verifiedPlans=new Map(),checkerDigests=new WeakMap();
let inheritanceJob,analysisStorage;
const analysisBytes=text=>new TextEncoder().encode(text);
async function analysisDigest(text){
 const data=await crypto.subtle.digest('SHA-256',analysisBytes(text));
 return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('')
}
async function analysisKey(job){
 const {selected,version,items,imports,boolean}=job;
 if(!checkerDigests.has(selected)){
   checkerDigests.set(selected,analysisDigest(JSON.stringify([
     version,selected['ada.py'],selected['ada_editor_engine.py'],$('#worker').textContent
   ])))
 }
 // Include the final alias and title, exact sources and edition bindings
 // as well as the expanded commands, names, branch and replay operations.
 const lineage=items.map(i=>[!!i.inherited,i.publicationId,i.parents,i.boundAncestors,i.source,!!i.useBoolean]);
 return analysisDigest(JSON.stringify([1,await checkerDigests.get(selected),boolean,lineage,imports]))
}

// A file can be edited outside ADA. Authenticate its attachment with a
// non-exportable browser key before letting any worker decompress it.
// Loading the same file on another device simply checks its sources again.
async function openAnalysisStorage(){
 const fresh=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 return new Promise((resolve,reject)=>{
   const request=indexedDB.open('ada-editor-inheritance',1);
   request.onupgradeneeded=()=>{
     const db=request.result;
     db.createObjectStore('keys').add(fresh,'seal');
     db.createObjectStore('plans',{keyPath:'key'}).createIndex('age','saved')
   };
   request.onblocked=request.onerror=()=>reject(Error('Storage unavailable.'));
   request.onsuccess=()=>{
     const db=request.result;
     db.onversionchange=()=>db.close();
     const read=db.transaction('keys').objectStore('keys').get('seal');
     read.onerror=()=>reject(read.error);
     read.onsuccess=()=>resolve({db,seal:read.result})
   }
 })
}
async function optionalStorage(work){
 let timer;
 try{
   return await Promise.race([work(),new Promise(done=>{timer=setTimeout(done,1200)})])
 }catch{}finally{clearTimeout(timer)}
}
function storedAnalysis(db,key,entry){
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('plans',entry?'readwrite':'readonly'),store=tx.objectStore('plans');
   const request=entry?store.put({...entry,saved:Date.now()}):store.get(key);
   if(entry){
     const keys=store.index('age').getAllKeys();
     keys.onsuccess=()=>keys.result.slice(0,-8).forEach(id=>store.delete(id))
   }
   tx.oncomplete=()=>resolve(request.result);
   tx.onabort=()=>reject(tx.error)
 })
}
function analysisData(key,{planHash,gzip}){
 return analysisBytes(JSON.stringify([key,planHash,gzip]))
}
async function trustedAnalysis(job,entry){
 if(entry?.key!==job.key||typeof entry.mac!=='string'||entry.mac.length!==44||
    typeof entry.planHash!=='string'||entry.planHash.length!==64||
    typeof entry.gzip!=='string'||entry.gzip.length>10240000)return;
 const {key,planHash,gzip,mac}=entry;
 const signature=Uint8Array.from(atob(mac),ch=>ch.charCodeAt(0));
 if(await crypto.subtle.verify('HMAC',job.storage.seal,signature,analysisData(key,entry)))
   return {key,planHash,gzip,mac}
}
function keepAnalysis(job){
 if(!job.key||!job.context)return;
 verifiedPlans.set(job.key,{context:job.context,attachment:job.attachment});
 if(verifiedPlans.size>3)verifiedPlans.delete(verifiedPlans.keys().next().value)
}
async function saveAnalysis(job){
 if(!job.storage||!job.context?.gzip)return;
 const {key,storage,context:{planHash,gzip}}=job;
 const signature=await crypto.subtle.sign('HMAC',storage.seal,analysisData(key,job.context));
 if(job.signal.aborted)return;
 job.attachment={key,planHash,gzip,mac:btoa(String.fromCharCode(...new Uint8Array(signature)))};
 keepAnalysis(job);
 await storedAnalysis(storage.db,key,job.attachment)
}
function fileWithAnalysis(d,text){
 const job=inheritanceJob;
 if(!job?.attachment||d.imports!==job.items||job.selected!==sources||job.boolean!==!!d.boolean)return text;
 const header=compactHeaders.get(d.imports);
 if(!header||!text.startsWith('// @imports '+header+'\n'))return text;
 return '// @imports '+headerJSON({...JSON.parse(header),analysis:job.attachment})+text.slice('// @imports '.length+header.length)
}

// Preparing a new plan uses a dedicated worker, with search disabled.
// It never changes the editor's main worker session or proof history.
async function analyseImports(job,force,progress){
 const {items,selected,imports,importProofs,boolean,signal}=job;
 try{job.key=await analysisKey(job)}catch{} // no Web Crypto: reuse only this live job
 if(signal.aborted)return;
 const checked=proposedAnalyses.get(items);
 proposedAnalyses.delete(items);
 if(checked&&checked.selected===selected&&job.key&&checked.key===job.key){
   job.context=checked.context;job.snapshot=checked.snapshot;job.attachment=checked.attachment;return
 }
 if(!force&&verifiedPlans.has(job.key)){
   Object.assign(job,verifiedPlans.get(job.key));return
 }
 if(job.key){
   job.storage=await optionalStorage(()=>analysisStorage??=openAnalysisStorage());
   if(!force&&job.storage){
     const file=attachedAnalyses.get(items);
     const entry=(file&&await optionalStorage(()=>trustedAnalysis(job,file)))||
       await optionalStorage(async()=>trustedAnalysis(job,await storedAnalysis(job.storage.db,job.key)));
     if(entry){
       job.attachment=entry;
       job.context={length:imports.length,planHash:entry.planHash,gzip:entry.gzip};
       keepAnalysis(job);
       return
     }
   }
 }
 if(signal.aborted)return;
 let instance,cancel,watchdog;
 const proofCount=importProofs.reduce((n,p)=>n+p.length,0);
 try{
   try{instance=inPage?pageEngine():workerEngine()}catch{instance=pageEngine()}
   const result=await new Promise((resolve,reject)=>{
     cancel=()=>reject(Error('Check cancelled.'));
     signal.addEventListener('abort',cancel,{once:true});
     instance.onerror=instance.onmessageerror=()=>reject(Error('The proof checker stopped.'));
     // The browser can discard a worker without an error event. A worker
     // that is still reporting progress has no total time limit.
     function heartbeat(){
       clearTimeout(watchdog);
       watchdog=setTimeout(()=>reject(Error('The inheritance checker stopped responding.')),180000)
     }
     heartbeat();
     instance.onmessage=({data:m})=>{
       heartbeat();
       if(m.kind==='ready')instance.postMessage({id:'inherit-prepare',captureImports:true,boolean,
         seconds:0,searchLines:[],lines:[],numbers:[],imports,importProofs});
       if(m.kind==='proof-progress'&&m.inherited)progress?.(m.checked,proofCount);
       if(m.kind==='failed')reject(Error(m.message));
       if(m.kind==='result')resolve(m)
     };
     instance.postMessage({packed,sources:selected})
   });
   if(signal.aborted)return;
   if(result.importError){job.failure={importError:result.importError,alias:result.alias};return}
   if(!Array.isArray(result.rows))throw Error('The proof checker did not finish.');
   if(result.importContext)job.context={...result.importContext,length:imports.length};
   else if(result.checkedSnapshot)job.snapshot=result.checkedSnapshot
 }finally{
   clearTimeout(watchdog);
   if(cancel)signal.removeEventListener('abort',cancel);
   instance?.terminate()
 }
 keepAnalysis(job);
 await optionalStorage(()=>saveAnalysis(job))
}
function markInheritance(job,detail){
 if(job!==inheritanceJob)return;
 let note=$('#inheritanceStatus');
 if(!detail){note?.remove();return}
 if(!note){
   note=el('div','muted');note.id='inheritanceStatus';note.setAttribute('role','status');
   $('#imports').before(note)
 }
 note.classList.toggle('errorText',!!job.failure);
 note.textContent=detail
}
function resetInheritance(force=false){
 inheritanceJob?.controller.abort();
 inheritanceJob=null;
 $('#inheritanceStatus')?.remove();
 if(!importPayload.length)return;
 const controller=new AbortController(),items=importList();
 const job=inheritanceJob={controller,signal:controller.signal,items,imports:importPayload,importProofs,
   selected:sources,version:kernelVersion,boolean:!!active.boolean};
 markInheritance(job,'Preparing inherited theories…');
 // Allow the editor to finish opening the manuscript before hashing it.
 job.ready=Promise.resolve().then(()=>analyseImports(job,force,(n,total)=>
   markInheritance(job,'Checking inherited proofs · '+n+' of '+total)))
   .catch(()=>{}) // Worker/storage failure leaves ordinary verification available.
   .finally(()=>{
     job.ready=null;
     markInheritance(job,job.failure?.importError||'')
   })
}
function prepareInheritance(){
 if(!importPayload.length)return null;
 if(inheritanceJob?.imports!==importPayload||inheritanceJob?.selected!==sources)resetInheritance();
 return inheritanceJob?.ready||null
}
function withCheckedImports(instance){
 const send=instance.postMessage.bind(instance),stop=instance.terminate.bind(instance);
 let stopped=false,pending=Promise.resolve(),failure,sentModel;
 instance.terminate=()=>{stopped=true;stop()};
 instance.postMessage=message=>{
   const job=message.id!=='inherit-prepare'&&message.imports?.length&&message.imports===importPayload&&
     !!message.boolean===!!active.boolean?inheritanceJob:null;
   pending=pending.then(async()=>{
     if(stopped)return;
     if(message.imports)failure=null;
     if(job){
       if(job.ready)await job.ready;
       if(stopped)return;
       failure=job.failure;
       if(job.context)message={...message,contexts:[job.context]};
       else if(job.snapshot)message={...message,snapshot:job.snapshot}
     }
     if(failure&&!message.packed){
       instance.onmessage?.({data:{kind:'result',id:message.id,...failure}});return
     }
     // A worker retains the trained predictor. Send the large table only
     // once per revision, including during batch and cooperative searches.
     const model=message.miloModel;
     if(model&&(message.seconds>0||message.createTheorem>0)){
       if(sentModel===model.trainedAt)message={...message,miloModel:{trainedAt:sentModel}};
       sentModel=model.trainedAt
     }
     send(message)
   }).catch(error=>{if(!stopped)instance.onerror?.(error)})
 };
 return instance
}
