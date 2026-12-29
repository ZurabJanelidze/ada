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
// Adding a theory preserves the checked outer scopes at the start of the
// list. Match each candidate against the same key used for a full restore.
async function checkedImportPrefix(job){
 if(!job.key)return;
 const {items,imports}=job;
 const lengths=new Set(Array.from(verifiedPlans.values(),entry=>entry.context.length));
 for(const n of Array.from(lengths).sort((a,b)=>b-a)){
   if(!(n>0&&n<imports.length)||job.signal.aborted)continue;
   const key=await analysisKey({...job,items:items.slice(0,n),imports:imports.slice(0,n)});
   const context=verifiedPlans.get(key)?.context;
   if(context?.length===n)return context
 }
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

// Build the interface from the editor's own parsed proof boundaries.
// Keep original addresses and the exact lexical order of public declarations.
// Never send proof bodies, abbreviation operations or a file-supplied verdict.
function publicDeclarations(job,identities){
 if(!identities?.length||identities.length!==job.imports.length||identities.some(id=>!id))return;
 const plan=[];
 for(const [i,item] of job.imports.entries()){
   const groups=job.importProofs[i],omit=new Set(),heads=new Set();
   const report=identities[i].proofStats;
   if(!Array.isArray(groups)||report&&groups.length!==report.theorems)return;
   for(const [at,complete] of groups){
     if(!complete||!at.length||heads.has(at[0])||!/^(?:Theorem|Conclude|Introduce)\b/i.test(item.lines[at[0]]))return;
     heads.add(at[0]);
     for(const k of at.slice(1))omit.add(k)
   }
   const lines=[],numbers=[];
   for(const [k,line] of item.lines.entries()){
     if(omit.has(k)){
       if(heads.has(k))return;
       continue
     }
     if(!line.trim()||isComment(line))continue;
     if(/^(?:Proof|Prove|Compute|Similarly)\b/i.test(line))return;
     lines.push(heads.has(k)?line.replace(/^Introduce !claim /i,'Introduce '):line);
     numbers.push(item.numbers[k])
   }
   const {alias,title,labels,names}=item;
   plan.push({alias,title,labels,names,lines,numbers})
 }
 return plan
}
// An editor scope is enough to check the child. Only a download or
// publication needs the Python bodies. They never come from a draft.
async function preparePythonDownload(job,signal){
 if(!job?.snapshot?.publishedStatements||job.snapshot.pythonImports||job.context)return;
 if(!job.modules){
   job.modules=(async()=>{
     const modules=await publishedPythonImports(job.items,job.version,job.signal,job.identities);
     if(job.signal.aborted)return;
     if(modules){
       job.snapshot.pythonImports=modules;
       return
     }
     // Historical ZIPs, different kernels and reordered chains cannot
     // supply the requested executable. Prepare once on explicit export,
     // keeping the statement scope available to ordinary editor tasks.
     // Publish and Update do not call this download action.
     const replay={items:job.items,imports:job.imports,importProofs:job.importProofs,
       boolean:job.boolean,version:job.version,selected:job.selected,signal:job.signal,explicitReplay:true};
     await analyseImports(replay,false);
     if(job.signal.aborted)return;
     if(replay.context){
       job.context=replay.context;
       job.attachment=replay.attachment
     }else if(replay.snapshot?.pythonImports){
       job.snapshot=replay.snapshot;
       job.declarations=null
     }else throw Error(replay.failure?.importError||'Could not prepare the inherited Python modules.')
   })().finally(()=>{job.modules=null})
 }
 let cancel;
 const stopped=new Promise(resolve=>{cancel=resolve;signal.addEventListener('abort',cancel,{once:true})});
 try{await Promise.race([job.modules,stopped])}
 finally{signal.removeEventListener('abort',cancel)}
 signal.throwIfAborted()
}
// A publication can reuse the editor's strictly checked imports. Compare the
// saved edition against the active job, including the last alias (which a
// general library context is allowed to rebind). The publication worker also
// authenticates the expanded plan hash, kernel and ordered Python modules.
async function checkedPublicationContexts(plan,signal,kernel){
 const job=inheritanceJob;
 const matches=()=>job&&job===inheritanceJob&&!job.signal.aborted&&job.selected===sources&&
   job.version===kernel&&job.items===importList()&&job.imports===importPayload&&
   !plan.boolean&&!job.boolean&&plan.imports.length&&plan.imports.length===job.items.length;
 signal.throwIfAborted();
 if(!matches())return [];
 if(job.ready){
   let cancel;
   const stopped=new Promise(resolve=>{cancel=resolve;signal.addEventListener('abort',cancel,{once:true})});
   try{await Promise.race([job.ready,stopped])}
   finally{signal.removeEventListener('abort',cancel)}
   signal.throwIfAborted()
 }
 if(!matches()||job.failure)return [];
 const commands=i=>JSON.stringify([i.alias,i.title,i.lines,i.numbers,i.names,i.labels,i.replayLines]);
 for(const [index,item] of plan.imports.entries()){
   const original=job.items[index];
   if(!item.inherited||!original.inherited||item.python||original.python||item.branch||original.branch||
      item.useBoolean||original.useBoolean||item.source!==original.source||!item.publicationId||
      original.publicationId&&item.publicationId!==original.publicationId||
      commands(item)!==commands(job.imports[index]))return []
 }
 // A catalogue may have become available since the file opened. Only
 // retry the declaration-only path. Missing trust must never start a check.
 if(job.deferred){
   await startInheritance(job,false,true);
   signal.throwIfAborted();
   if(!matches()||job.failure||job.deferred)return []
 }
 const length=plan.imports.length;
 if(job.context)return [{...job.context,length,kernel}];
 if(!job.snapshot)return [];
 const {languageImports,languageEdits,editorReplay,publicPythonImports,...snapshot}=job.snapshot;
 if(snapshot.publishedStatements){
   if(!job.declarations||job.identities?.length!==length||
       job.identities.some((p,i)=>p?.id!==plan.imports[i].publicationId))return [];
   // An executable parent is optional. When unavailable, the downloaded
   // child explicitly takes the published statements as premises.
   if(!snapshot.pythonImports){
     const modules=await publishedPythonImports(job.items,kernel,signal,job.identities);
     signal.throwIfAborted();
     if(!matches())return [];
     if(modules)job.snapshot.pythonImports=modules;
     snapshot.pythonImports=modules||publicPythonImports
   }
 }
 if(snapshot.bindings?.length!==length||snapshot.pythonImports?.length!==snapshot.scopes?.length||
    !snapshot.pythonImports?.length)return [];
 const token={length,kernel};
 publicationScopes.set(token,{job,plan,snapshot});
 return [token]
}

// Bind live scopes to one reviewed plan. They need no compression or proof
// paragraphs in transit. Sealed contexts still use the worker's plan hash.
const publicationScopes=new WeakMap();
function publicationInputs(plan,contexts){
 const {imports}=plan;
 if(!imports.length)return {imports:[]};
 const context=contexts?.[0];
 if(!context||contexts.length!==1||context.length!==imports.length||context.kernel!==kernelVersion)
   throw Error('A complete set of published statements is required.');
 const live=publicationScopes.get(context);
 if(live){
   if(live.plan!==plan||live.job!==inheritanceJob||live.job.signal.aborted)
     throw Error('The inherited editions changed during publication.');
   return {imports:live.job.declarations||live.job.imports.slice(),snapshot:live.snapshot}
 }
 return {contexts,imports:imports.map(({alias,title,lines,numbers,names,labels,branch,replayLines})=>
   ({alias,title,lines,numbers,names,labels,branch,replayLines}))}
}

// Preparing a new plan uses a dedicated worker, with search disabled.
// It never changes the editor's main worker session or proof history.
async function analyseImports(job,force,progress){
 const {items,selected,imports,importProofs,boolean,signal,version}=job;
 try{job.key=await analysisKey(job)}catch{} // no Web Crypto: reuse only this live job
 if(signal.aborted)return;
 const checked=proposedAnalyses.get(items);
 proposedAnalyses.delete(items);
 if(checked&&checked.selected===selected&&job.key&&checked.key===job.key){
   job.context=checked.context;job.snapshot=checked.snapshot;job.identities=checked.identities;job.declarations=checked.declarations;job.attachment=checked.attachment;return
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
 // On opening, only restore authenticated material or read public
 // declarations. Never start the legacy proof verifier in the background.
 let catalogue;
 if(typeof publishedImportIdentities==='function'&&!job.explicitReplay){
   job.identities=await publishedImportIdentities(items,signal);
   if(signal.aborted)return;
   catalogue=publicDeclarations(job,job.identities)
 }
 if(job.opening&&!catalogue){job.deferred=true;return}
 // On a new device the Lab may already have the entire checked chain or
 // a verified prefix of it. Ask only about pinned public editions. The
 // worker still matches the exact commands before restoring any scope.
 let contexts=[],prefix;
 if(!catalogue)try{prefix=await checkedImportPrefix(job)}catch{}
 if(!catalogue&&items.every(i=>i.inherited&&i.publicationId&&!i.branch&&!i.python&&!i.boundAncestors)){
   try{contexts=await window.adaContexts?.resolve(items,boolean,{signal,kernel:version,forPython:true})||[]}
   catch{} // Offline and uncatalogued manuscripts use the local checker.
 }
 if(prefix)contexts=[...contexts.filter(c=>c.length>prefix.length),prefix];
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
       if(m.kind==='ready'&&catalogue)instance.postMessage({id:'inherit-statements',captureImports:true,boolean,
         seconds:0,searchLines:[],lines:[],numbers:[],imports:catalogue});
       else if(m.kind==='ready')instance.postMessage({id:'inherit-prepare',captureImports:true,boolean,
         seconds:0,searchLines:[],lines:[],numbers:[],imports,importProofs,contexts});
       if(m.kind==='proof-progress'&&m.inherited)progress?.(m.checked,proofCount);
       if(m.kind==='failed')reject(Error(m.message));
       if(m.kind==='result')resolve(m)
     };
     instance.postMessage({packed,sources:selected})
   });
   if(signal.aborted)return;
   if(catalogue&&(result.importError||!result.checkedSnapshot?.publishedStatements)){
     if(job.opening){job.deferred=true;return}
     // Older source dialects can lack a separate public statement. Only
     // an explicit request may then require the original evidence.
     job.explicitReplay=true;return analyseImports(job,force,progress)
   }
   if(result.importError){job.failure={importError:result.importError,alias:result.alias};return}
   if(!Array.isArray(result.rows))throw Error('The proof checker did not finish.');
   if(result.importContext)job.context={...result.importContext,length:imports.length};
   else if(result.checkedSnapshot){
     job.snapshot=result.checkedSnapshot;
     if(catalogue)job.declarations=catalogue
   }
   else if(result.reusedImports===imports.length)job.context=contexts.find(c=>c.length===imports.length)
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
 startInheritance(job,force,true)
}
function startInheritance(job,force,opening){
 job.opening=opening;job.force=force;
 job.deferred=false;
 if(!opening)markInheritance(job,'Preparing local imports…');
 job.ready=Promise.resolve().then(()=>analyseImports(job,force,(n,total)=>
   markInheritance(job,'Checking local imports · '+n+' of '+total)))
   .catch(error=>{
     if(opening)job.deferred=true;
     else job.failure={importError:error?.message||'Could not prepare the inherited theories.'}
   })
   .finally(()=>{
     job.ready=null;
     if(!job.context&&!job.snapshot&&!job.failure&&!job.signal.aborted){
       if(opening)job.deferred=true;
       else job.failure={importError:'Could not prepare the imported declarations.'}
     }
     markInheritance(job,job.failure?.importError||'');
     if(!job.deferred&&!job.failure&&job===inheritanceJob&&typeof scheduleStructure==='function')
       scheduleStructure(350)
   });
 return job.ready
}
function prepareInheritance(){
 if(!importPayload.length)return null;
 if(inheritanceJob?.imports!==importPayload||inheritanceJob?.selected!==sources)resetInheritance();
 const job=inheritanceJob;
 if(job?.deferred&&!job.ready)return startInheritance(job,job.force,false);
 return job?.ready||null
}
function withCheckedImports(instance){
 // Instrument the actual dispatch, after waiting for inherited contexts.
 globalThis.adaLabWork?.track(instance,'proof');
 const send=instance.postMessage.bind(instance),stop=instance.terminate.bind(instance);
 let stopped=false,pending=Promise.resolve(),failure,sentModel;
 instance.terminate=()=>{stopped=true;stop()};
 instance.postMessage=message=>{
   const job=message.id!=='inherit-prepare'&&message.id!=='inherit-statements'&&message.imports?.length&&message.imports===importPayload&&
     !!message.boolean===!!active.boolean?inheritanceJob:null;
   pending=pending.then(async()=>{
     if(stopped)return;
     if(message.imports)failure=null;
     if(job){
       if(job.ready)await job.ready;
       if(stopped)return;
       if(job.deferred&&message.id!=='structure')await startInheritance(job,job.force,false);
       if(stopped)return;
       failure=job.failure;
       if(message.id==='structure'){
         message={...message,noImportReplay:true};
         if(job.deferred)failure={importError:'Local imports are waiting for a check.'}
       }
       if(message.pythonReplay)await preparePythonDownload(job,job.signal);
       if(job.context)message={...message,contexts:[job.context]};
       else if(job.snapshot&&(!message.pythonReplay||job.snapshot.pythonImports)){
         // A public scope has already been bound to this exact import plan.
         // The live worker needs no proof text or archived Python to use it.
         const snapshot=job.snapshot;
         if(job.declarations&&!message.pythonReplay){
           const {pythonImports,publicPythonImports,...publicScope}=snapshot;
           message={...message,imports:job.declarations,snapshot:publicScope}
         }else message={...message,snapshot}
       }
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
