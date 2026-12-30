// Offscreen editor integration test. Only delivery of the initial results
// is delayed. Every search, recipe and check comes from a real worker.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const badge=()=>document.querySelector('#editor .proofBadge');
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store?.docs.find(d=>d.id===store.current)
};
const tracks=()=>Array.from(document.querySelectorAll('#proofLens .lensTrack'),
 node=>[node.dataset.engine,node.querySelector('.lensStamp').textContent]);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function set(id,value){
 const input=get(id);
 assert(!input.disabled,'Disabled '+id);
 input.value=value;
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
}
const source=['Theory 1 (Streams).','Formulators 1.1. P(), Q(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).'].join('\n');
const post=Worker.prototype.postMessage,jobs=[],replays=[];
Worker.prototype.postMessage=function(packet,...args){
 if(packet.probeAt==null&&packet.replayLines?.[packet.searchLines?.[0]])replays.push(packet.searchEngine);
 if(packet.cooperate?.whole){
   const job={id:packet.id,engine:packet.searchEngine,goal:packet.searchLines[0]};
   jobs.push(job);
   const receive=this.onmessage;
   this.onmessage=event=>{
     if(event.data.kind!=='result'||event.data.id!==job.id)return receive.call(this,event);
     this.onmessage=receive;
     job.result=event.data;
     job.release=()=>receive.call(this,event)
   }
 }
 return post.call(this,packet,...args)
};
try{
 await until(()=>document.querySelector('.cm-content')&&idle());
 if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
 if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([source],'Streams.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&badge()?.dataset.state==='missing'&&draft()?.source===source);
 set('limit',30);set('searchEngine','leo');set('parallelSearches',2);
 set('streamEngine1','lisa');set('streamEngine2','cole');
 badge().click();
 get('adaChatToggle').click();
 await until(()=>jobs.find(j=>j.engine==='cole')?.result&&tracks().length===2||idle(),40000);
 const visual=tracks(),cole=jobs.find(j=>j.engine==='cole');
 assert(jobs.map(j=>j.engine).join()==='lisa,cole'&&jobs[0].goal===jobs[1].goal,
   'Expected different engines on the same statement');
 assert(visual[0]?.[0]==='lisa'&&visual[0][1].includes('Lisa')&&
   visual[1]?.[0]==='cole'&&visual[1][1].includes('Cole'),'Missing engine labels');
 assert(get('streamEngine1').disabled&&get('streamEngine2').disabled,'Assignments changed while busy');
 assert(!idle()&&badge()?.dataset.state!=='confirmed'&&draft().source===source,
   'A proposal was inserted before replay');
 assert(cole.result?.recipe?.length&&cole.result.economy?.engine==='cole','Missing real Cole proposal');
 cole.release();
 await until(idle,30000);
 assert(replays.join()==='cole','Replay should use the winning lane');
 const written=draft(),record=written.proofs?.strategies?.[0];
 assert(badge()?.dataset.state==='confirmed'&&(written.source.match(/\bQED\./g)||[]).length===1,
   'Expected one checked proof');
 assert(record?.engine==='cole'&&record.engineVersion===1&&record.tree?.length&&
   record.strategy===cole.result.economy.strategy&&!record.contributors,'Incorrect search certificate');
 if(!document.querySelector('#editor .adaQedBadge'))get('renderAll').click();
 await until(()=>document.querySelector('#editor .adaQedBadge'));
 document.querySelector('#editor .adaQedBadge').click();
 const credit=document.querySelector('#adaProofDetails .adaEngineName')?.textContent;
 assert(credit==='Cole v1','Certificate credits '+credit);
 return {visual,credit,state:badge().dataset.state,strategy:record.strategy}
}catch(error){
 console.error(JSON.stringify({state:badge()?.dataset.state,source:draft()?.source,tracks:tracks(),
   jobs:jobs.map(j=>[j.id,j.goal,j.engine,j.result?.recipe?.length,j.result?.economy?.engine]),
   record:draft()?.proofs?.strategies?.[0],notice:get('toast')?.textContent}));
 throw error
}finally{Worker.prototype.postMessage=post}
