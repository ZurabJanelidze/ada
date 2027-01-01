// Private workspace confirmations belong to one open document. Never copy
// remote records to the shared browser cache or read them from an .ada file.
const workspaceRecords=new WeakMap();
function proofStorePath(id){return 'drafts/'+encodeURIComponent(id)+'/confirmations'}
function workspaceRecordsFor(owner,kernel){
 const state=workspaceRecords.get(owner);
 if(!state||owner.workspaceId!==state.id||owner.workspaceRevision!==state.revision)return;
 if(!state.byKernel.has(kernel)){
   const {id,revision,raw}=state,version=window.adaCheckerVersions?.[kernel];
   const request=(async()=>{
     const [response,hash]=await Promise.all([
       libraryJSON(proofStorePath(id)+'?revision='+revision+'&kernel='+kernel,AbortSignal.timeout(15000)),
       analysisDigest(raw)
     ]);
     if(!version||response.id!==id||response.revision!==revision||response.sourceHash!==hash||
        response.kernel!==kernel||response.version!==version||response.format!==1||
        !Array.isArray(response.entries))return;
     return new Map(response.entries)
   })().catch(()=>{
     // Do not cache a transient failure across a later save or publication.
     state.byKernel.delete(kernel)
   });
   state.byKernel.set(kernel,request)
 }
 return state.byKernel.get(kernel)
}
function loadWorkspaceRecords(owner,draft){
 if(draft.id!==owner.workspaceId||draft.revision!==owner.workspaceRevision)return;
 const state={id:draft.id,revision:draft.revision,raw:draft.raw,byKernel:new Map()};
 workspaceRecords.set(owner,state);
 const restoring=restoreWorkspaceProofs(owner,state,kernelVersion).catch(()=>{});
 globalThis.document?.getElementById?.('editorSplash')?.track?.(restoring)
}

// Leo serialises visible badges into the display header at save time.
// These can change independently of a revision and are never evidence.
function workspaceHeader(prefix){
 return prefix.replace(/^\/\/ @(?:cover|proofs) v1 [^\n]*\n/gm,'')
   .replace(/^\/\/ @displays v1 (.*)$/m,(_,json)=>{
     const {writerProofs,...settings}=JSON.parse(json);
     return '// @displays v1 '+headerJSON(settings)
   })
}
function workspacePlan(owner,raw,formal=false){
 if(owner!==active||owner.boolean||typeof raw!=='string')return;
 const view=currentProofView(),source=editor.state.doc.toString();
 if(!view||!source||!raw.endsWith(source))return;
 const prefix=raw.slice(0,raw.length-source.length);
 const base=theoryFile({...portable(owner),cover:null,proofs:null,source});
 if(workspaceHeader(prefix)!==workspaceHeader(base.slice(0,-source.length)))return;
 const log=prefix.match(/^\/\/ @proofs v1 (.*)$/m);
 const replayLines=log?JSON.parse(log[1])?.replayLines:null;
 let {layout}=view;
 if(formal&&layout.paper){
   // Bind receipts to actual commands. An outline cannot validate a
   // receipt or remap references after edits. Require the same claims.
   const exact=localLayout(layout.meta,checkingPlan({meta:layout.meta}));
   if(exact.units.length!==layout.units.length||
      exact.units.some((u,i)=>u.claim!==layout.units[i].claim))return;
   layout=exact
 }
 if(layout.paper){
   // A paper outline cannot provide evidence. Keep receipts already
   // associated with the same checked source when autosave advances
   // the revision. Rebinding still requires an exact formal plan.
   const previous=proofRecord.base,formal=!previous.layout.paper&&previous.layout;
   const keep=new Set();
   for(const u of layout.units)if(view.states[u.index]==='confirmed'){
     const key=view.receiptKeys?.[u.index];
     if(key)keep.add(key)
   }
   const baseline=formal&&{plan:{...formal.plan,replayLines:previous.replayLines},
     units:formal.units.map(u=>({at:u.at,claim:proofClaim(formal.meta[u.claim])})),
     imports:importPayload,groups:importProofs,kernel:kernelVersion,selected:sources};
   return {paper:true,keep,baseline,kernel:kernelVersion}
 }
 const units=layout.units.map(u=>({at:u.at,claim:proofClaim(layout.meta[u.claim])}));
 return {view,units,plan:{...layout.plan,replayLines},imports:importPayload,groups:importProofs,
   kernel:kernelVersion,selected:sources}
}
function matchedConfirmation(key,record,idx,plan,fill,remote){
 const local=confirmationMemory.get(key);
 if(local){
   const receipt=rebindConfirmation(local,record,idx,plan,fill);
   if(receipt)return {receipt,parents:local.parents}
 }
 const saved=remote?.get(key);
 if(saved)try{
   const receipt=rebindConfirmation(saved,record,idx,plan,fill);
   if(receipt)return {receipt,parents:saved.parents}
 }catch{} // An unreadable optional record is a cache miss.
}
async function workspaceMatches(snapshot,remote,restore=false){
 const {plan,units,imports,groups,kernel,selected}=snapshot;
 const idx=await confirmationIndex(plan,units,imports,selected,kernel,groups);
 const claims=idx.records.filter(r=>r.claim);
 const keys=await Promise.all(claims.map(idx.key));
 if(!restore)await optionalStorage(()=>readConfirmations(keys));
 const matches=[];
 for(const [i,record] of claims.entries()){
   const key=keys[i];
   if(restore&&!remote?.has(key))continue;
   const value=matchedConfirmation(key,record,idx,plan,true,remote);
   if(!value)continue;
   const uses=confirmationInputs(value.receipt,idx);
   if(uses)matches.push({index:record.index,key,value:{...value,uses}})
 }
 return matches
}

// An unchanged saved draft can acquire a certificate when Confirm is used
// after saving. Restore its display and dependency edges only when all
// required local theorems also have matching evidence.
async function restoreWorkspaceProofs(owner,state,kernel){
 const remote=await workspaceRecordsFor(owner,kernel);
 const current=()=>active===owner&&workspaceRecords.get(owner)===state&&kernelVersion===kernel&&
   state.id===owner.workspaceId&&state.revision===owner.workspaceRevision&&!running&&!queued;
 if(!remote?.size||!current())return;
 const snapshot=workspacePlan(owner,state.raw,true);
 if(!snapshot||snapshot.paper)return;
 const {view,units}=snapshot;
 const matches=await workspaceMatches(snapshot,remote,true);
 if(!current()||view!==currentProofView())return;
 const valid=new Set();
 let changed=false;
 for(const {index,value} of matches){
   const parents=value.uses.map(([,binding])=>binding[0]);
   if(parents.some(i=>units[i].claim&&!valid.has(i)))continue;
   valid.add(index);
   if(view.states[index]==='confirmed')continue;
   for(const i of parents)view.children[i].add(index);
   if(value.parents===null)view.independent.add(index);
   if(view.layout.paper)(view.receiptKeys??=[])[index]=proofFingerprint(value.receipt.commands);
   view.states[index]='confirmed';
   changed=true
 }
 if(changed){setProofView(view);showProofView(view,true);save()}
}

// Capture before starting the revision write. This matters for a generated
// batch where a new proof can arrive before the previous upload completes.
function workspaceCertificateSave(owner,raw,formal=false){
 if(!window.ADACloud?.api||offlineLibrary)return;
 let snapshot;
 try{snapshot=workspacePlan(owner,raw,formal)}catch{return}
 if(!snapshot)return;
 const {kernel}=snapshot,version=window.adaCheckerVersions?.[kernel];
 if(!version)return;
 const remote=workspaceRecordsFor(owner,kernel);
 // Only compute the index for snapshots actually being sent. The autosave
 // queue may coalesce many generated proofs into a single revision.
 const writes=[...confirmationWrites];
 async function prepare(){
   const [records]=await Promise.all([remote,...writes]);
   if(snapshot.paper){
     // Only carry records from this workspace or the last verified
     // layout. Never use a file-supplied key to query the local cache.
     const entries=new Map(records);
     if(snapshot.baseline)for(const {key,value} of await workspaceMatches(snapshot.baseline,records))
       entries.set(key,value);
     return [...entries].filter(([,value])=>value?.receipt?.commands&&
       snapshot.keep.has(proofFingerprint(value.receipt.commands)))
   }
   const matches=await workspaceMatches(snapshot,records);
   return [...new Map(matches.map(({key,value})=>[key,value]))]
 }
 const send=async draft=>{
   const {id,revision}=draft;
   if(draft.raw!==raw||!validLibraryId(id)||!Number.isSafeInteger(revision))return;
   const entries=await prepare().catch(()=>null);
   if(!entries)return false;
   let count=0;
   if(entries.length)try{
     const sourceHash=await analysisDigest(raw);
     const result=await window.ADACloud.api(proofStorePath(id),'PUT',
       {format:1,kernel,version,revision,sourceHash,entries},AbortSignal.timeout(30000));
     count=result?.count===entries.length?entries.length:false
   }catch{count=false}
   // The owner still points at its previous revision until this returns.
   // Keep those records accessible to any generated proof queued meanwhile.
   const prior=workspaceRecords.get(owner);
   if(!prior||prior.id===id&&prior.revision<revision||prior.id!==id&&owner.workspaceId===prior.id){
     workspaceRecords.set(owner,{id,revision,raw,byKernel:new Map([[kernel,Promise.resolve(new Map(entries))]])})
   }else if(prior.id===id&&prior.revision===revision){
     prior.byKernel.set(kernel,Promise.resolve(new Map(entries)))
   }
   return count
 };
 // Finish reading the previous revision before replacing it on the server.
 send.loaded=remote;
 return send
}

// A manual confirmation of an already saved manuscript does not change
// that draft's source or revision. Never upload an unsaved edit here.
function queueWorkspaceConfirmations(owner){
 const state=workspaceRecords.get(owner);
 if(!state||owner!==active||publicationKernel||owner.workspaceId!==state.id||
    owner.workspaceRevision!==state.revision)return;
 clearTimeout(state.timer);
 state.timer=setTimeout(async()=>{
   await state.sending;
   if(owner!==active||workspaceRecords.get(owner)!==state||publicationKernel)return;
   const send=workspaceCertificateSave(owner,state.raw);
   if(!send)return;
   state.sending=send(state).catch(()=>false);
   if(await state.sending===false&&owner===active&&workspaceRecords.get(owner)===state)
     blink('Proof certificates could not sync. Save to workspace to try again.')
 },850)
}
