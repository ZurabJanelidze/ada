// Run via tools/preview_test.py. Let an actual helper finish while the
// editor worker is restarting, with no active lead to receive its result.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const states=()=>[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state).join();
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function set(id,n){
 const input=get(id);
 assert(input&&!input.disabled,id+' unavailable');
 input.value=String(n);
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
const text=[
 'Theory 1 (Resize).','Formulators 1.1. P(), Q(), R(), a, b.',
 'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).','Theorem 1.5. P(a).',
 'Theorem 1.6. Q(a).','Theorem 1.7. R(a).','Theorem 1.8. Q(b).'
].join('\n');
const transfer=new DataTransfer(),input=get('upload');
transfer.items.add(new File([text],'Resize.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&draft().source===text&&states()==='missing,missing,missing,missing');
set('limit',40);set('parallelSearches',3);set('sameProofSearches',1);

const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
const stopped=new Set(),solo=[],team=[],ahead=[];
let pauseBoot=false,resumeBoot;
Worker.prototype.terminate=function(){
 stopped.add(this);
 return terminate.call(this)
};
Worker.prototype.postMessage=function(p,...args){
 const send=()=>post.call(this,p,...args);
 if(pauseBoot&&'packed' in p&&!p.lookAhead){
   pauseBoot=false;resumeBoot=send;return
 }
 if(p.batchPartial&&p.searchLines?.length){
   const jobs=p.cooperate?team:p.probeAt!=null?ahead:solo;
   jobs.push({worker:this,id:p.id,scope:p.provisionalLines?.join(),index:p.cooperate?.index,send});
   return
 }
 return send()
};
try{
 get('computeAllProofs').click();get('adaChatToggle').click();
 await until(()=>!get('proofStage').hidden&&solo.length===1&&ahead.length===2,30000);
 const kept=ahead.find(j=>j.scope==='6'),retired=ahead.find(j=>j.scope==='6,7');
 pauseBoot=true;set('lensSameProof',2);
 await until(()=>resumeBoot,3000);
 assert(stopped.has(solo[0].worker)&&stopped.has(retired.worker)&&!stopped.has(kept.worker),
   'Growing the team should retire only the solo lead and the last helper');
 kept.send();
 await until(()=>ahead.length===3,15000);
 const retry=ahead[2],first=draft();
 assert(retry.worker===kept.worker&&retry.scope===retired.scope&&
   states()==='missing,dependent,missing,missing','Lost a helper result or failed to requeue its peer’s goal');
 resumeBoot();
 await until(()=>team.length===2,30000);
 assert(draft().source===first.source&&ahead.length===3,'Restart lost or repeated the surviving work');

 set('lensSameProof',1);
 await until(()=>ahead.length===4,15000);
 assert(stopped.has(team.find(j=>j.index===1).worker)&&!stopped.has(team.find(j=>j.index===0).worker)&&
   !stopped.has(kept.worker)&&ahead[3].scope==='6,7,8'&&ahead[3].worker!==kept.worker,
   'Shrinking the team did not free a slot for the fourth goal');
 retry.send();
 await until(()=>states()==='missing,dependent,dependent,missing',15000);
 const pending=draft();
 get('stopCompute').click();await until(idle);
 const saved=draft();
 assert([...solo,...team,...ahead].every(j=>stopped.has(j.worker)),'Stop leaked a worker');
 assert(states()==='missing,dependent,dependent,missing'&&saved.source===pending.source&&
   saved.proofs.strategies.length===2&&JSON.stringify(saved.proofs.strategies)===JSON.stringify(pending.proofs.strategies),
   'Stop lost or confirmed a pending proof');
 return {states:states(),ahead:ahead.map(j=>j.id),team:team.map(j=>j.id)}
}catch(error){
 console.error(JSON.stringify({states:states(),source:draft().source,toast:get('toast').textContent,
   jobs:[...solo,...team,...ahead].map(j=>[j.id,j.scope,stopped.has(j.worker)])}));
 throw error
}finally{Worker.prototype.postMessage=post;Worker.prototype.terminate=terminate}
