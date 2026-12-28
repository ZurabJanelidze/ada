// The editor reads synchronously while typing. Commit only the active
// manuscript and keep drafts separate for each local HTML location.
const storeKey='ada-local-v1:'+location.pathname,historyKey=storeKey+'-revisions';
let draftDB,localCopy=null,draftWrites=0,draftEpoch=0,checkpointEpoch=0;
function openDraftDB(){
 return new Promise((resolve,reject)=>{
   const r=indexedDB.open(storeKey,1);
   r.onupgradeneeded=()=>{
     r.result.createObjectStore('drafts',{keyPath:'id'});
     r.result.createObjectStore('settings')
   };
   r.onerror=r.onblocked=()=>reject(Error('Could not open local drafts.'));
   r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)}
 })
}
function readLocalCollection(db){
 return new Promise((resolve,reject)=>{
   const tx=db.transaction(['settings','drafts']);
   const prefs=tx.objectStore('settings').get('editor'),all=tx.objectStore('drafts').getAll();
   tx.onabort=()=>reject(tx.error);
   tx.oncomplete=()=>{
     const docs=all.result.sort((a,b)=>(b.updated||0)-(a.updated||0));
     resolve(prefs.result||docs.length?{...prefs.result,docs}:null)
   }
 })
}
try{
 const db=await openDraftDB();
 localCopy=await readLocalCollection(db);
 draftDB=db
}catch{
 // Browsers without IndexedDB retain the standalone localStorage fallback.
}
async function refreshDrafts(){
 if(!draftDB||draftWrites)return;
 const epoch=draftEpoch;
 try{
   const copy=await readLocalCollection(draftDB);
   if(draftEpoch===epoch)localCopy=copy
 }catch{} // The active manuscript and file saving remain available.
}
window.addEventListener('focus',refreshDrafts);
function commitLocalDraft(data,removed){
 const {docs,...prefs}=data;
 const prior=localCopy?.docs.find(d=>d.id===active.id);
 const copy=docs.includes(active)?structuredClone(active):null;
 const epoch=++draftEpoch,checkpoint=checkpointEpoch;
 const tx=draftDB.transaction(['settings','drafts'],'readwrite');
 const drafts=tx.objectStore('drafts');
 let conflict,kept;
 // Check within the write transaction. Preserve both versions if two
 // tabs started from the same snapshot and saved competing edits.
 if(copy){
   const read=drafts.get(copy.id);
   read.onsuccess=()=>{
     const other=read.result;
     if((other||prior)&&!sameDraft(other,prior)&&!sameDraft(other,copy)){
       conflict={original:copy.id,other};
       copy.id=makeDoc({}).id;
       copy.title+=' (recovered copy)';
       if(prefs.current===conflict.original)prefs.current=copy.id
     }
     drafts.put(copy);
     tx.objectStore('settings').put(prefs,'editor')
   }
 }else tx.objectStore('settings').put(prefs,'editor');
 if(removed){
   const read=drafts.get(removed.id);
   read.onsuccess=()=>{
     if(sameDraft(read.result,removed))drafts.delete(removed.id);
     else kept=read.result
   }
 }
 localCopy={...prefs,docs:docs.map(d=>d===active?{...copy}:d)};
 draftWrites++;
 tx.oncomplete=()=>{
   draftWrites--;
   if(conflict){
     const {original,other}=conflict;
     fileTargets.delete(original);
     if(epoch===draftEpoch&&active.id===original){
       active.id=copy.id;active.title=copy.title;
       baseDraft=portable(copy);setTitle(active.title);trackDraft(active.id);
       localCopy.docs=localCopy.docs.filter(d=>d.id!==original);
       localCopy.docs.unshift(copy);
       if(other)localCopy.docs.push(other);
       localCopy.current=prefs.current
     }
     blink('Another tab changed this draft. Your edits are in a recovered copy.')
   }
   if(kept)blink('Another tab changed this draft. It has been kept.');
   if(kept||conflict)refreshDrafts();
   if(checkpoint===checkpointEpoch&&epoch===draftEpoch&&copy&&active.id===copy.id){
     try{sessionStorage.removeItem(checkpointKey)}catch{}
   }
   if(!draftWrites)draftStatus()
 };
 tx.onabort=()=>{
   draftWrites--;
   if(copy)unsyncedDocs.set(copy.id,copy);
   if(active.id===copy?.id)disk=false;
   draftStatus();
   blink('Local draft could not be saved. Use Save .ada to keep a file.');
   refreshDrafts()
 }
}
