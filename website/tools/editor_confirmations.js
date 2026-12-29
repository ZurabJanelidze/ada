// A manuscript can request a check. It cannot supply a confirmation. Only
// strict worker responses enter this cache, scoped to the selected kernel,
// public declarations and actual premises, including implicit ones.
const confirmationMemory=new Map(),confirmationWrites=new Set(),confirmationReleases=new WeakMap();
let confirmationDatabase;
function confirmationStorage(){
 return confirmationDatabase??=new Promise((resolve,reject)=>{
   const open=indexedDB.open('ada-confirmed-proofs',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('proofs',{keyPath:'key'}).createIndex('age','saved');
   open.onblocked=open.onerror=()=>reject(Error('Confirmation storage unavailable.'));
   open.onsuccess=()=>{open.result.onversionchange=()=>open.result.close();resolve(open.result)}
 })
}
function keepConfirmation(key,value){
 confirmationMemory.delete(key);
 confirmationMemory.set(key,value);
 if(confirmationMemory.size>4096)confirmationMemory.delete(confirmationMemory.keys().next().value)
}
async function saveConfirmations(entries){
 if(!entries.length)return;
 const {seal}=await (analysisStorage??=openAnalysisStorage()),db=await confirmationStorage();
 const records=await Promise.all(entries.map(async ([key,value])=>{
   const bytes=analysisBytes(JSON.stringify(['ADA/confirmation',key,value]));
   const mac=await crypto.subtle.sign('HMAC',seal,bytes);
   return {key,value,mac,saved:Date.now()}
 }));
 const store=db.transaction('proofs','readwrite').objectStore('proofs');
 for(const record of records)store.put(record);
 const total=store.count();
 total.onsuccess=()=>{
   if(total.result<=8192)return;
   const oldest=store.index('age').getAllKeys(undefined,total.result-7680);
   oldest.onsuccess=()=>oldest.result.forEach(k=>store.delete(k))
 }
}
async function readConfirmations(keys){
 const missing=keys.filter(k=>!confirmationMemory.has(k));
 if(!missing.length)return;
 const {seal}=await (analysisStorage??=openAnalysisStorage()),db=await confirmationStorage();
 const store=db.transaction('proofs').objectStore('proofs');
 await Promise.all(missing.map(async key=>{
   const record=await new Promise(resolve=>{
     const r=store.get(key);
     r.onsuccess=()=>resolve(r.result);
     r.onerror=()=>resolve()
   });
   if(!record||record.key!==key||confirmationMemory.has(key))return;
   const bytes=analysisBytes(JSON.stringify(['ADA/confirmation',key,record.value]));
   if(await crypto.subtle.verify('HMAC',seal,record.mac,bytes))keepConfirmation(key,record.value)
 }))
}
function confirmationRelease(selected,version){
 if(!confirmationReleases.has(selected)){
   confirmationReleases.set(selected,analysisDigest(JSON.stringify([
     'ADA/confirmed/2',version,window.adaCheckerVersions?.[version],selected['ada.py'],
     selected['ada_editor_engine.py'],$('#worker').textContent
   ])))
 }
 return confirmationReleases.get(selected)
}
const confirmationImports=new WeakMap();
function importIdentity(items,groups){
 if(!confirmationImports.has(items)){
   const signatures=items.map(i=>[i.alias,i.title,i.lines,i.numbers,i.names,i.labels,i.branch,!!i.python,i.replayLines]);
   const vocabulary=items.map((item,i)=>{
     if(item.python||item.branch)return signatures[i];
     const privateRows=new Set();
     for(const [at,closed] of groups[i]||[]){
       if(closed&&/^Theorem\b/i.test(item.lines[at[0]]))for(const k of at)privateRows.add(k)
     }
     // Keep all assumptions, definitions, names and lexical boundaries.
     // Neither a changed rule nor its old proof can introduce a new name.
     return [item.alias,item.title,item.lines.filter((line,k)=>!privateRows.has(k)&&line&&!isComment(line))]
   });
   confirmationImports.set(items,Promise.all([analysisDigest(JSON.stringify(signatures)),analysisDigest(JSON.stringify(vocabulary))]))
 }
 return confirmationImports.get(items)
}
// Bind positions to formal commands. A comment can shift every physical
// address. Resolve a cited address first, preserving its component selector.
async function confirmationIndex(plan,units,imports,selected,version,groups){
 const {lines,numbers}=plan,byNumber=new Map(),byPosition=new Map();
 const [release,[parents,vocabulary]]=await Promise.all([
   confirmationRelease(selected,version),importIdentity(imports,groups||imports.map(i=>i.proofs))
 ]);
 const records=units.map(({at,claim},index)=>{
   const record={at,claim,index};
   at.forEach((k,j)=>{
     const n=String(numbers[k]);
     if(byNumber.has(n))throw Error('Ambiguous proof addresses.');
     byNumber.set(n,[record,j]);byPosition.set(k,record)
   });
   return record
 });
 // The worker's eligibility hint does not change an already checked
 // literal proof. Match prior receipts only in that direction.
 const normalized=k=>localReferences(lines[k].replace(/^(Proof !checking @[\d.]+)\uFE02$/,'$1'),n=>{
   const pos=byNumber.get(n);
   // The final comparison rebinds the actual source of every reference.
   // The lookup itself is insensitive to other proofs being inserted.
   return pos?'@'+(pos[0]===byPosition.get(k)?'self':'other')+'.'+pos[1]:'@?'+n
 });
 const base=await analysisDigest(JSON.stringify([release,vocabulary])),statements=new Map();
 let context=Promise.resolve(base);
 for(const r of records){
   r.statement=normalized(r.at[0]);
   statements.set(r.statement,statements.has(r.statement)?null:r);
   r.context=context;
   if(!r.claim||/^Introduce\b/i.test(r.statement)){
     // Keep references in declarations literal. Root titles are labels.
     const declaration=r.claim?lines[r.at[0]]:r.at.map(k=>/^Theory(?:\s|:|$)/i.test(lines[k])?'Theory':lines[k]);
     context=context.then(prev=>analysisDigest(JSON.stringify([prev,declaration])))
   }
 }
 function binding(n){
   const pair=byNumber.get(String(n));
   if(!pair)return null;
   const [r,j]=pair;
   return [r.index,j,r.statement,j?normalized(r.at[j]):null]
 }
 async function key(r){
   return analysisDigest(JSON.stringify([await r.context,r.at.map(normalized)]))
 }
 return {records,byPosition,binding,key,parents,statements,normalized}
}
function confirmationInputs(receipt,idx){
 const own=new Set(receipt.commands.map(([n])=>n)),dependencies=new Set();
 for(const [n,line] of receipt.commands){
   localReferences(line,ref=>{if(!own.has(ref))dependencies.add(ref);return '@'+ref})
 }
 for(const row of receipt.rows){
   for(const n of row.uses||[])if(!own.has(String(n)))dependencies.add(String(n));
   for(const ref of [row.provedBy,row.proofOrigin])if(ref&&/^@\d/.test(ref)&&!own.has(ref.slice(1)))dependencies.add(ref.slice(1))
 }
 const uses=[];
 for(const n of dependencies){
   const ref=idx.binding(n);
   if(!ref)return null;
   uses.push([n,ref])
 }
 return uses
}
function rememberConfirmations(plan,units,items,selected,version,found){
 if(!found.length)return;
 const owner=active;
 const job=(async()=>{
   const idx=await confirmationIndex(plan,units,items,selected,version,items===importPayload?importProofs:null);
   const entries=[];
   await Promise.all(found.map(async ([head,receipt])=>{
     const r=idx.byPosition.get(head);
     if(!r?.claim||r.at[0]!==head||r.at.length!==receipt.commands.length||
        r.at.some((k,j)=>String(plan.numbers[k])!==receipt.commands[j][0]||plan.lines[k]!==receipt.commands[j][1]))return;
     const uses=confirmationInputs(receipt,idx);
     if(!uses)return;
     const independent=receipt.rows.some(row=>Array.isArray(row.inheritedUses))&&
       receipt.rows.every(row=>!row.inheritedUses?.length)&&
       receipt.commands.every(([,line])=>!/[\$]|@[A-Za-z_]\w*\./.test(line));
     const key=await idx.key(r),value={receipt,uses,parents:independent?null:idx.parents};
     if(JSON.stringify(confirmationMemory.get(key))===JSON.stringify(value))return;
     keepConfirmation(key,value);
     entries.push([key,value])
   }));
   void optionalStorage(()=>saveConfirmations(entries));
   if(entries.length)queueWorkspaceConfirmations(owner)
 })().catch(()=>{});
 confirmationWrites.add(job);
 job.finally(()=>confirmationWrites.delete(job))
}
function captureConfirmations(task,rows){
 if(!task?.layout||typeof task.id!=='number'||task.importSet!==importSet||task.boolean)return;
 const {layout}=task,found=[];
 for(const [i,row] of rows.entries())if(row.confirmedReplay)
   found.push([task.local?.indices[i]??i,row.confirmedReplay]);
 if(!found.length)return;
 const units=layout.units.map(u=>({at:u.at,claim:proofClaim(layout.meta[u.claim])}));
 rememberConfirmations(layout.plan,units,importPayload,sources,kernelVersion,found)
}
// Renumber only generated Python identifiers, never literals inside them.
function rebindConfirmation(value,record,idx,plan,fill){
 const {receipt,uses}=value,remap=new Map(),positions=record.at;
 if(value.parents!==null&&value.parents!==idx.parents||receipt.commands.length!==positions.length)return;
 const span=new Set(positions);
 for(let k=positions[0];k<=positions.at(-1);k++)
   if(!span.has(k)&&plan.lines[k].trim()&&!isComment(plan.lines[k]))return;
 for(const [n,[i,j,statement,part]] of uses){
   const source=idx.records[i]?.statement===statement?idx.records[i]:idx.statements.get(statement);
   const k=source?.at[j];
   if(k==null||k>=positions[0]||j&&idx.normalized(k)!==part||statement.includes('@other.'))return;
   remap.set(n,String(plan.numbers[k]))
 }
 positions.forEach((k,j)=>remap.set(receipt.commands[j][0],String(plan.numbers[k])));
 const ref=n=>remap.get(String(n))??String(n);
 const words=text=>localReferences(text,n=>'@'+ref(n));
 const commands=positions.map(k=>[String(plan.numbers[k]),plan.lines[k]]);
 if(commands.some(([n,line],j)=>{
   const saved=words(receipt.commands[j][1]);
   return saved!==line&&!(line.endsWith('\uFE02')&&/^Proof !checking @[\d.]+$/.test(saved)&&saved+'\uFE02'===line)
 }))return;
 const rows=receipt.rows.map(row=>{
   const copy={...row};
   if(row.uses)copy.uses=row.uses.map(ref);
   for(const name of ['provedBy','proofOrigin'])if(row[name])copy[name]=words(row[name]);
   if(row.provedDefinition)copy.provedDefinition=ref(row.provedDefinition);
   return copy
 });
 for(const [j,[n,line]] of commands.entries())if(/^(Prove|Compute|Similarly)\b/i.test(line)){
   const actual=plan.replayLines?.[n],expected=rows[j].publicationSteps||rows[j].checkedSteps||(/^Prove !choose /i.test(line)?[['choice']]:null);
   if(!actual&&fill&&expected?.length)continue;
   if(!actual||JSON.stringify(actual)!==JSON.stringify(expected))return
 }
 const code=receipt.code.map(text=>text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\b(proof|claim|result)_(\d+(?:_\d+)*)\b/g,
   (s,p,n)=>p?p+'_'+ref(n.replaceAll('_','.')).replaceAll('.','_'):s));
 return {rows,commands,code}
}
function confirmedPublicationReport(plan,response,kernel){
 const {lines,numbers,units,claims,unfinished}=plan;
 /* PUBLICATION_VERDICTS */
 report.kernel=kernel;
 if(response.bodies)report.python={bodies:response.bodies,boolean:false,kernel};
 if(response.pythonTheoryError)report.pythonError=response.pythonTheoryError;
 return report
}
async function publicationMatches(plan,kernel,signal,fill=false){
 const {imports,claims}=plan,selected=sources;
 if(kernel!==kernelVersion||plan.boolean||imports.some(i=>i.python||i.branch))return;
 const byHead=new Map(claims.map(c=>[c.at,c]));
 const units=plan.units.map(({at})=>({at,claim:byHead.get(at[0])}));
 const candidates=units.filter(u=>u.claim),confirmations=[],remaining=[];
 if(candidates.length!==claims.length)return;
 const owner=active;
 const [remote]=await Promise.all([workspaceRecordsFor(owner,kernel),...confirmationWrites]);
 signal.throwIfAborted();
 if(owner!==active||kernel!==kernelVersion)throw Error('The open document or kernel changed.');
 const idx=await confirmationIndex(plan,units,imports,selected,kernel);
 const keys=await Promise.all(candidates.map(u=>idx.key(idx.byPosition.get(u.at[0]))));
 await optionalStorage(()=>readConfirmations(keys));
 signal.throwIfAborted();
 for(const [i,{claim,at}] of candidates.entries()){
   const p=claim.paragraph,closed=!p||p.closed&&!p.unfinished;
   const current=closed&&matchedConfirmation(keys[i],idx.byPosition.get(at[0]),idx,plan,fill,remote)?.receipt;
   if(current)confirmations.push([at,current]);
   else remaining.push([at,closed])
 }
 return {confirmations,remaining,units,candidates,selected}
}
async function checkConfirmedPublication(model,{signal,contexts,kernel,onProgress,report}){
 const plan=model.verification,{imports,lines,numbers,claims}=plan;
 const scope=publicationInputs(plan,contexts);
 let matched;
 try{matched=await publicationMatches(plan,kernel,signal)}
 catch(error){signal.throwIfAborted();if(!imports.length)throw error}
 if(!matched){
   if(!imports.length)return;
   // The optional local proof store may be unavailable. Check just this
   // manuscript against the already bound declarations in the same worker.
   const groups=new Map(plan.units.map(g=>[g.stamp,g.at]));
   const remaining=claims.map(({stamp,at,paragraph:p})=>[groups.get(stamp)||[at],!p||p.closed&&!p.unfinished]);
   matched={confirmations:[],remaining,units:[],candidates:[],selected:sources}
 }
 const {confirmations,remaining,units,candidates,selected}=matched;
 // A cold document with written proofs also benefits from collecting
 // individual confirmations, even if a later theorem blocks this release.
 if(!imports.length&&!confirmations.length&&!candidates.some(({claim})=>claim.paragraph?.closed))return;
 const reused=confirmations.length;
 if(!reused){
   onProgress({checked:0,confirmed:0});
 }else report('Reusing '+reused+' confirmed proof'+(reused===1?'':'s')+
   (remaining.length?' and checking '+remaining.length+' remaining.':'. Preparing the Python download…'));
 const response=await new Promise((resolve,reject)=>{
   const instance=workerEngine();
   const startup=setTimeout(()=>finish(Error('The publication checker could not start.')),180000);
   function finish(error,result){
     clearTimeout(startup);
     signal.removeEventListener('abort',cancel);
     instance.terminate();
     if(error)reject(error);else resolve(result)
   }
   const cancel=()=>finish(signal.reason);
   signal.addEventListener('abort',cancel,{once:true});
   instance.onerror=instance.onmessageerror=()=>finish(Error('The publication checker stopped.'));
   instance.onmessage=({data:m})=>{
     if(m.kind==='ready'){
       clearTimeout(startup);
       instance.postMessage({id:'confirmed-publication',boolean:false,...scope,
         lines,numbers,proofGroups:remaining,seconds:0,searchLines:[],structureReplay:plan.replayLines,
         confirmations,headings:claims.map(c=>[String(c.num),model.rows[c.index].line])});
     }else if(m.kind==='proof-progress')onProgress({...m,checked:m.checked+reused,confirmed:m.confirmed+reused});
     else if(m.kind==='result')finish(null,m);
     else if(m.kind==='failed')finish(Error(m.message))
   };
   instance.postMessage({packed,sources:selected})
 });
 signal.throwIfAborted();
 if(response.importError)throw Error(response.importError);
 if(imports.length&&response.reusedImports!==imports.length)
   throw Error('The inherited statements could not be restored.');
 const result=confirmedPublicationReport(plan,response,kernel);
 // A reused derivation remains on file when a prerequisite is missing,
 // but it cannot be reported as confirmed until that prerequisite passes.
 if(!result.complete){
   const blocked=new Set(Object.keys(result.verdicts).filter(stamp=>result.verdicts[stamp]!=='confirmed'));
   const children=new Map();
   for(const [stamp,parents] of Object.entries(result.prerequisites))for(const parent of parents){
     if(!children.has(parent))children.set(parent,[]);
     children.get(parent).push(stamp)
   }
   for(const stamp of blocked)for(const child of children.get(stamp)||[]){
     if(result.verdicts[child]==='confirmed')result.verdicts[child]='dependent';
     blocked.add(child)
   }
   result.stamps=result.stamps.filter(stamp=>!blocked.has(stamp));
   result.confirmed=result.stamps.length
 }
 if(result.complete&&!result.python&&!imports.length)return;
 if(units.length)rememberConfirmations(plan,units,imports,selected,kernel,response.rows.flatMap((r,k)=>
   r.confirmedReplay?[[k,r.confirmedReplay]]:[]));
 result.reusedProofs=reused;
 return result
}

// After reopening, the worker has no handles. Recover strict receipts from
// this browser or the matching workspace revision, never from the .ada file.
// Every local prerequisite must itself have matching evidence in this pass.
async function sendOpeningEdit(task,prefix){
 const owner=active,selected=sources,kernel=kernelVersion,{layout,prefixEdits}=task;
 const units=layout.units.map(u=>({at:u.at,claim:proofClaim(layout.meta[u.claim])}));
 const snapshot={plan:layout.plan,units,imports:importPayload,groups:importProofs,selected,kernel};
 const confirmations=[],valid=new Set();
 try{
   const [remote]=await Promise.all([workspaceRecordsFor(owner,kernel),...confirmationWrites]);
   const matches=await workspaceMatches(snapshot,remote);
   for(const {index,value} of matches){
     const {at}=units[index];
     if(prefixEdits.has(index)||at.some(k=>k>=prefix.lines.length)||
        value.uses.some(([,ref])=>units[ref[0]].claim&&!valid.has(ref[0])))continue;
     valid.add(index);
     confirmations.push([at,value.receipt])
   }
 }catch{
   // Missing or incompatible records leave the original proof in the
   // verification context. A saved badge is never evidence.
   confirmations.length=0;valid.clear()
 }
 if(running!==task)return;
 if(active!==owner||kernel!==kernelVersion||sources!==selected||
    task.importSet!==importSet||task.revision!==revision){
   running=null;busy(false);
   if(queued&&ready&&!tokenQuery)performCheck();
   return
 }
 // While writing a proof, an absent receipt leaves its claim pending.
 // Never expand a dependency into a second check or retry that proof.
 const view=currentProofView();
 if(!view||task.focusClaim!=null&&!task.manual&&!task.single){
   const packet=checkPayload(task,false,prefix);
   if(confirmations.length){
     const restored=new Set(confirmations.flatMap(([at])=>at.map(k=>String(prefix.numbers[k]))));
     packet.deferProofLines=(packet.deferProofLines||[]).filter(n=>!restored.has(n));
     packet.confirmations=confirmations
   }
   if(task.single)submitProofSearch(task,packet);
   else worker.postMessage(packet);
   return
 }
 // A file can travel to a computer with no receipts. Leave independent
 // paragraphs out of the check and retain their statements as ordinary
 // unproved claims. Only the worker can discharge a required premise.
 const parents=units.map(()=>new Set());
 const byNumber=new Map(),candidates=new Map(),needed=new Set(prefixEdits);
 view.children.forEach((children,i)=>{
   for(const j of children)parents[j].add(i)
 });
 for(const u of layout.units){
   if(u.head>=prefix.lines.length)continue;
   const row=layout.meta[u.claim];
   for(const k of u.at)byNumber.set(String(prefix.numbers[k]),u.index);
   if(valid.has(u.index))continue;
   if(!prefixEdits.has(u.index)&&view.states[u.index]==='confirmed'&&theoremWords.has(row.cmd)&&row.proofGroup?.attached&&row.proofGroup.closed)
     candidates.set(u.index,u.body.map(k=>String(prefix.numbers[k])));
   else if(task.focusClaim==null&&!task.single)needed.add(u.index)
 }
 // An edit can introduce a citation that was absent from the old graph.
 for(const u of layout.units)if(u.head<prefix.lines.length&&!valid.has(u.index)){
   for(const k of u.at)localReferences(prefix.lines[k],n=>{
     if(byNumber.has(n))parents[u.index].add(byNumber.get(n));
     return '@'+n
   })
 }
 task.opening={prefix,confirmations,parents,candidates,byNumber,needed,replays:view.replayLines};
 postOpeningEdit(task)
}
function postOpeningEdit(task){
 const {prefix,confirmations,parents,candidates,needed}=task.opening;
 const required=reach(parents,needed),message=checkPayload(task,false,prefix);
 const deferred=new Set(message.deferProofLines);
 // Only the requested proof may search. For a prerequisite lacking a
 // receipt, replay its stored operations in the current kernel context.
 for(const [at] of confirmations)for(const k of at)deferred.delete(String(prefix.numbers[k]));
 for(const [i,body] of candidates)for(const n of body){
   if(!required.has(i)){deferred.add(n);continue}
   deferred.delete(n);
   const recipe=task.opening.replays?.[n];
   if(recipe)(message.structureReplay??={})[n]=recipe
 }
 if(deferred.size||message.deferProofLines)message.deferProofLines=[...deferred];
 if(confirmations.length)message.confirmations=confirmations;
 task.opening.required=required;
 if(task.single)submitProofSearch(task,message);
 else worker.postMessage(message)
}
// A new implicit premise may only become apparent in the worker's
// provisional derivation. Add that proof and its ancestors, then retry.
// Each retry strictly reduces the number of deferred paragraphs.
function retryOpeningEdit(task,rows){
 const {byNumber,required,candidates,needed}=task.opening;
 let retry=false;
 for(const i of required)for(const k of task.layout.units[i].at)
   for(const n of rows[k]?.dependencies||[]){
     const parent=byNumber.get(String(n));
     if(!required.has(parent)&&candidates.has(parent)){
       needed.add(parent);retry=true
     }
   }
 if(!retry)return false;
 task.id=++seq;
 clearClock();postOpeningEdit(task);
 return true
}
