// A proof is ready for the private workspace only once both its text and
// its origin/certificate have been committed to the editor. Loading a file,
// restoring badges, checking an existing paragraph and typing do not enqueue.
const proofUploads=new WeakMap();
function proofUploadFor(owner){
 if(proofUploads.has(owner))return proofUploads.get(owner);
 let pending=null,interrupted=null,writing=null,timer,manual=false,blocked=false,next=0,retries=0;
 let status='',message='';
 function warn(event){event.preventDefault();event.returnValue=''}
 function display(){
   if(owner!==active)return;
   const button=$('#workspaceSave');
   button.dataset.proofSave=status;
   button.querySelector('span').textContent=status==='error'?'Proofs not saved':'Save to workspace';
   button.title='Save to workspace'+(message?' · '+message:'');
   button.setAttribute('aria-label',button.title)
 }
 function show(state,text=''){
   status=state;message=text;display();
   if(state==='saving'||state==='error')window.addEventListener('beforeunload',warn);
   else window.removeEventListener('beforeunload',warn)
 }
 function schedule(){
   clearTimeout(timer);
   if(!pending||manual||writing||blocked)return;
   const delay=next-Date.now();
   if(delay>0){timer=setTimeout(schedule,delay);return}
   // When both the acknowledgement and the recovery read were lost,
   // retry the exact earlier file first. Its matching server revision can
   // then be recognized without treating our next proof as a conflict.
   const item=interrupted||pending;
   interrupted=null;
   if(pending===item)pending=null;
   // Do not wait for the end of a batch. If jobs finish faster than the
   // network, one subsequent snapshot contains all the intervening proofs.
   next=Date.now()+600;
   writing=send(item).finally(()=>{writing=null;schedule()})
 }
 async function send(item){
   const {id,title,raw}=item;
   const base=owner.workspaceRevision;
   try{
     if(owner.workspaceId!==id)throw Error('The open draft changed.');
     const draft=await window.ADACloud.autosaveProof(id,base,title,raw,...(item.certificates?[item.certificates]:[]));
     if(owner.workspaceId!==id||owner.workspaceRevision!==base)return;
     owner.workspaceRevision=draft.revision;
     owner.workspaceTitle=draft.title;
     retries=0;
     if(active===owner)save();
     if(!pending)show('saved','Generated proofs saved in revision '+draft.revision+
       (draft.certificateCount===false?' · Save again to sync proof certificates.':''))
   }catch(error){
     pending??=item;
     if(error.status===0||error.status===408||error.status===429||error.status>=500){
       if(error.status!==429)interrupted=item;
       next=Date.now()+(error.status===429?60000:Math.min(30000,1500*2**retries));
       retries++;
       show('saving','Proofs waiting to save. Retrying automatically.');
       if(active===owner&&retries===1)blink(message);
       return
     }
     blocked=true;
     const reason=error.status===409?'A newer workspace revision exists.':
       error.status===401?'Sign in again.':error.message;
     show('error',reason+' Use Save to workspace to keep your proofs.');
     if(active===owner)blink('Proofs not saved. '+message)
   }
 }
 const queue={
   get pending(){return pending},
   enqueue(){
     const title=owner.title.trim()||owner.workspaceTitle;
     pending={id:owner.workspaceId,title,raw:theoryFile(fileCopy(owner))};
     if(typeof workspaceCertificateSave==='function')pending.certificates=workspaceCertificateSave(owner,pending.raw);
     if(blocked)return;
     show('saving','Saving generated proofs…');
     schedule()
   },
   pause(){
     manual=true;clearTimeout(timer);
     return writing
   },
   // Clear only the snapshot covered by this manual save. A proof may
   // have arrived during upload or while reviewing a publication.
   saved(included){
     blocked=false;retries=0;next=0;interrupted=null;
     if(pending===included)pending=null;
     if(!pending)show('');
     else if(pending.id!==owner.workspaceId)queue.enqueue();
     else show('saving','Saving generated proofs…')
   },
   resume(){manual=false;schedule()},
   display
 };
 proofUploads.set(owner,queue);
 return queue
}
onGeneratedProof=()=>{
 if(offlineLibrary||!scopedDraft||!validLibraryId(active.workspaceId)||
    active.workspaceId!==workspaceKey||!Number.isSafeInteger(active.workspaceRevision))return;
 proofUploadFor(active).enqueue()
};
