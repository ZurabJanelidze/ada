// Run with tools/preview_test.py. Gate only outbound search requests.
// Actual workers generate, insert and verify both independent proofs.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const badges=()=>Array.from(document.querySelectorAll('#editor .proofBadge'));
const states=()=>badges().map(node=>node.dataset.state).join();
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(doc=>doc.id===store.current)
};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function set(id,value){
 const node=get(id);
 assert(node&&!node.disabled,'Unavailable control '+id);
 node.value=String(value);
 for(const type of ['input','change'])node.dispatchEvent(new Event(type,{bubbles:true}))
}
const usable=id=>get(id)?.getClientRects().length&&!get(id).disabled&&!get('proofStage').inert;
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
const text=[
 'Theory 1 (Solo).','Formulators 1.1. P(), Q(), R(), a, b.',
 'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).',
 'Theorem 1.5. Q(a).','Theorem 1.6. R(a).','Theorem 1.7. Q(b).'
].join('\n');
const transfer=new DataTransfer(),input=get('upload');
transfer.items.add(new File([text],'Solo.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&draft().source===text&&states()==='missing,missing,missing');
set('parallelSearches',1);set('searchEngine','leo');set('limit',40);

const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
const stopped=new Set(),jobs=[];
Worker.prototype.terminate=function(){
 stopped.add(this);
 return terminate.call(this)
};
Worker.prototype.postMessage=function(p,...args){
 if(p.searchLines?.length){
   jobs.push({worker:this,id:p.id,line:p.searchLines.join(),engine:p.searchEngine,
     seconds:p.seconds,batch:!!p.batchPartial,send:()=>post.call(this,p,...args)});
   return
 }
 return post.call(this,p,...args)
};
const requests=()=>jobs.map(({worker,line,engine,seconds,batch})=>
 ({line,engine,seconds,batch,stopped:stopped.has(worker)}));
try{
 get('computeAllProofs').click();get('adaChatToggle').click();
 await until(()=>jobs.length===1&&usable('lensEngine1'));
 jobs[0].send();
 await until(()=>jobs.length===2&&states()==='confirmed,missing,missing'&&usable('lensEngine1'),30000);
 const first=draft(),lead=jobs[1];
 assert(lead.engine==='leo'&&lead.line!==jobs[0].line&&first.proofs.strategies.length===1,
   'The batch did not advance after the first proof');
 const choices=Array.from(get('lensEngine1').options,o=>o.value);
 assert(['leo','anna','cole','lisa','jake','iris','tess'].every(key=>choices.includes(key)),'Missing engine option');
 await wait(300);
 set('lensEngine1','anna');
 await until(()=>jobs.length===3&&usable('lensSkip1'),30000);
 const replacement=jobs[2];
 assert(stopped.has(lead.worker)&&replacement.worker!==lead.worker&&
   replacement.line===lead.line&&replacement.engine==='anna'&&replacement.seconds<lead.seconds-.2,
   'Changing engine failed to restart the same goal on the remaining clock');
 assert(draft().source===first.source,'Engine change edited an earlier proof');
 await wait(300);
 get('lensSkip1').click();
 await until(()=>jobs.length===4,30000);
 const last=jobs[3];
 assert(stopped.has(replacement.worker)&&jobs.every(j=>j.batch)&&last.seconds>0&&
   last.seconds<replacement.seconds-.2&&last.line!==lead.line&&last.line!==jobs[0].line,
   'Skip repeated a search or reset the batch clock');
 last.send();
 await until(idle,30000);
 const saved=draft(),prefix=first.source.slice(0,first.source.indexOf('Theorem 1.7.'));
 assert(states()==='confirmed,missing,confirmed'&&jobs.length===4&&
   saved.source.startsWith(prefix)&&(saved.source.match(/QED\./g)||[]).length===2&&
   saved.proofs.strategies.length===2&&
   JSON.stringify(saved.proofs.strategies[0])===JSON.stringify(first.proofs.strategies[0]),
   'Skipping the middle theorem altered a proof or blocked the independent last theorem');

 await until(()=>get('proofStage').hidden);
 badges()[1].click();get('adaChatToggle').click();
 await until(()=>jobs.length===5&&usable('lensSkip1'),30000);
 assert(!jobs[4].batch&&jobs[4].line===lead.line,'Find proof targeted the wrong goal');
 assert(jobs[4].engine==='anna'&&get('lensEngine1').value==='anna','Lost the stream assignment');
 set('lensEngine1','tess');
 await until(()=>jobs.length===6&&usable('lensSkip1'),30000);
 assert(stopped.has(jobs[4].worker)&&jobs[5].line===lead.line&&jobs[5].engine==='tess'&&
   get('lensEngine').textContent==='Tess','The live engine change lost the goal or the heading');
 get('lensSkip1').click();
 await until(idle);
 assert(jobs.length===6&&stopped.has(jobs[5].worker)&&states()==='confirmed,missing,confirmed'&&
   draft().source===saved.source&&JSON.stringify(draft().proofs.strategies)===JSON.stringify(saved.proofs.strategies),
   'Single skip left a search running or changed the manuscript');
 return {states:states(),requests:requests()}
}catch(error){
 console.error(JSON.stringify({states:states(),requests:requests(),source:draft().source,
   status:get('checkStatus').textContent,toast:get('toast').textContent}));
 throw error
}finally{Worker.prototype.postMessage=post;Worker.prototype.terminate=terminate}
