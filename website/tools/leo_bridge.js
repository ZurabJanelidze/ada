// A request is bound to the manuscript the user asked about. The reader
// gets copied clauses, never a live field or a writable text document.
function leoRequest(doc){
 const owner=active,imports=importSet,kernel=sources;
 return {doc,current:()=>active===owner&&editor.state.doc===doc&&importSet===imports&&
   sources===kernel&&leoArgumentInput()&&!notebook?.typingBatch}
}

let requestedReading;
function cancelRequestedReading(){
 requestedReading?.abort();
 requestedReading=null
}
function prepareRequestedCheck(){
 if(!leoArgumentInput())return false;
 if(requestedReading)return true;
 const request=leoRequest(editor.state.doc),rows=structure(request.doc).rows;
 const groups=unreadProofs(rows);
 if(!groups.length)return false;
 const controller=requestedReading=new AbortController();
 const intent=forceRequest;
 busy(true);
 summary('waiting','Leo is reading the requested manuscript…');
 function complete(ok){
   if(requestedReading!==controller)return;
   requestedReading=null;
   if(!queued||running)return;
   if(intent!==forceRequest){performCheck();return}
   if(ok&&request.current()){dispatchCheck();return}
   queued=false;forceRequest=false;busy(false);setVerification();
   summary('dirty','The manuscript changed. Check the current version when ready.')
 }
 readRequestedProofs(rows,groups,request.current,controller.signal).then(complete,error=>{
   if(requestedReading!==controller)return;
   complete(false);summary('error','Unable to read this proof. '+error.message)
 });
 return true
}

// Pending keystrokes are a newer version even before the history flush.
// The checker can finish, but only the current version can publish badges.
function discardDraftResult(m){
 if(m.kind!=='result'||running?.id!==m.id||!notebook?.typingBatch)return false;
 clearClock();running=null;sent=null;received=null;busy(false);setVerification();
 summary('dirty','The manuscript changed while the check was running.');
 if(queued)performCheck();
 return true
}
