// Use the same catalogue and parser in the worker and in the synchronous
// path for explicitly requested inspections. No theory, imports, editor
// state or other proof is copied to the worker.
function leoClauseWorker(){
 const constants={roleMarker,commandPattern,nextLead,siblingLead,leoRecapLead};
 const source=Object.entries(constants).map(([name,value])=>'const '+name+'='+value+';').join('\n')+'\n'+
   [leoArgumentEntries,leoReasonMask].join('\n')+'\n'+
   /* LEO_CLAUSE_LIBRARY */ + '\n'+
   'onmessage=({data:{parts}})=>{leoArgumentEntries(parts);leoExpandCompounds(parts);postMessage(parts)}';
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}

function unreadProofs(rows){
 return rows.flatMap(row=>{
   const group=row.proofGroup||row.argumentBody;
   return group?.unread?[group]:[]
 })
}
async function readRequestedProofs(rows,groups,current,signal){
 if(!groups.length)return current();
 const valid=()=>!signal?.aborted&&current();
 let worker;
 try{
   try{worker=leoClauseWorker()}catch{/* A browser can forbid local workers. */}
   let deadline=performance.now()+5;
   for(const group of groups){
     if(!valid())return false;
     if(!group.unread)continue;
     let parts;
     if(worker&&!group.commandProof){
       parts=await new Promise(resolve=>{
         const stop=()=>resolve(null);
         signal?.addEventListener('abort',stop,{once:true});
         const done=value=>{signal?.removeEventListener('abort',stop);resolve(value)};
         worker.onmessage=e=>done(e.data);
         worker.onerror=e=>{e.preventDefault();done(null)};
         worker.onmessageerror=()=>done(null);
         try{worker.postMessage({type:'leo-clauses',parts:group.parts})}catch{done(null)}
       });
       if(!valid())return false;
       if(!parts){worker.terminate();worker=null}
     }
     if(!parts)leoPaperGroup(rows,group);
     else{
       const reading=leoReadingRows(rows,group,parts);
       while(!reading.next().done){
         if(performance.now()<deadline)continue;
         await new Promise(resolve=>setTimeout(resolve,0));
         if(!valid())return false;
         deadline=performance.now()+5
       }
     }
     if(performance.now()>=deadline){
       await new Promise(resolve=>setTimeout(resolve,0));
       deadline=performance.now()+5
     }
   }
   return valid()
 }finally{worker?.terminate()}
}
